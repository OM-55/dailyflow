// Supabase Edge Function (Deno): DailyFlow Background Web Push Dispatcher
// Invoked every minute by pg_cron + pg_net (with x-cron-secret header)
// OR by an authenticated user with { mode: "test" } for self-test verification.
//
// Required Supabase Secrets (set via `supabase secrets set` — NEVER in frontend):
//   - SUPABASE_URL (provided automatically by Supabase)
//   - SUPABASE_SERVICE_ROLE_KEY (provided automatically by Supabase)
//   - VAPID_PUBLIC_KEY
//   - VAPID_PRIVATE_KEY
//   - VAPID_SUBJECT (e.g. "mailto:you@example.com")
//   - CRON_SECRET (random 32+ char token shared with pg_cron job)

import { createClient } from 'https://esm.sh/@supabase/supabase-js@2';
import webpush from 'npm:web-push@3.6.7';

const corsHeaders = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type, x-cron-secret',
};

interface PrefRow {
  user_id: string;
  notifications_enabled: boolean;
  timezone: string;
  default_snooze_minutes: number;
  daily_agenda_enabled: boolean;
  daily_agenda_time: string;
  daily_agenda_include_overdue: boolean;
}

interface SubRow {
  id: string;
  user_id: string;
  endpoint: string;
  p256dh: string;
  auth: string;
  failure_count: number;
}

function getLocalParts(now: Date, timeZone: string): {
  isoDate: string;
  hhmm: string;
  totalMinutes: number;
  weekday: number;
  dateLabel: string;
} {
  let tz = timeZone || 'UTC';
  try {
    new Intl.DateTimeFormat('en-US', { timeZone: tz }).format(now);
  } catch {
    tz = 'UTC';
  }

  const parts = new Intl.DateTimeFormat('en-CA', {
    timeZone: tz,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
    hourCycle: 'h23',
    weekday: 'short',
  }).formatToParts(now);

  const map: Record<string, string> = {};
  for (const p of parts) {
    if (p.type !== 'literal') map[p.type] = p.value;
  }

  const hour = Number(map.hour ?? '0') % 24;
  const minute = Number(map.minute ?? '0');
  const isoDate = `${map.year}-${map.month}-${map.day}`;
  const hhmm = `${String(hour).padStart(2, '0')}:${String(minute).padStart(2, '0')}`;
  const weekdayMap: Record<string, number> = {
    Sun: 0,
    Mon: 1,
    Tue: 2,
    Wed: 3,
    Thu: 4,
    Fri: 5,
    Sat: 6,
  };
  const dateLabel = new Intl.DateTimeFormat('en-US', {
    timeZone: tz,
    weekday: 'long',
    month: 'long',
    day: 'numeric',
  }).format(now);

  return {
    isoDate,
    hhmm,
    totalMinutes: hour * 60 + minute,
    weekday: weekdayMap[map.weekday ?? 'Sun'] ?? 0,
    dateLabel,
  };
}

function addDaysISO(isoDate: string, delta: number): string {
  const [y, m, d] = isoDate.split('-').map(Number);
  const dt = new Date(Date.UTC(y, m - 1, d + delta));
  return dt.toISOString().slice(0, 10);
}

function timeToMinutes(hhmm: string): number {
  const [h, m] = hhmm.split(':').map(Number);
  return h * 60 + m;
}

function minutesToTime(total: number): string {
  const norm = ((total % 1440) + 1440) % 1440;
  return `${String(Math.floor(norm / 60)).padStart(2, '0')}:${String(norm % 60).padStart(2, '0')}`;
}

function format12h(hhmm: string): string {
  const mins = timeToMinutes(hhmm);
  const h24 = Math.floor(mins / 60);
  const m = mins % 60;
  const period = h24 >= 12 ? 'PM' : 'AM';
  const h12 = h24 % 12 === 0 ? 12 : h24 % 12;
  return `${String(h12).padStart(2, '0')}:${String(m).padStart(2, '0')} ${period}`;
}

function isDueWithinWindow(
  fireDate: string,
  fireTime: string,
  localDate: string,
  localMinutes: number,
  windowMinutes = 5,
): boolean {
  const diffDays = Math.round(
    (Date.parse(`${localDate}T00:00:00Z`) - Date.parse(`${fireDate}T00:00:00Z`)) / 86400000,
  );
  if (diffDays < 0 || diffDays > 1) return false;
  const elapsed = diffDays * 1440 + localMinutes - timeToMinutes(fireTime);
  return elapsed >= 0 && elapsed <= windowMinutes;
}

async function signSnoozeToken(
  secret: string,
  payload: Record<string, unknown>,
): Promise<string> {
  const body = btoa(JSON.stringify(payload))
    .replace(/\+/g, '-')
    .replace(/\//g, '_')
    .replace(/=+$/, '');
  const key = await crypto.subtle.importKey(
    'raw',
    new TextEncoder().encode(secret),
    { name: 'HMAC', hash: 'SHA-256' },
    false,
    ['sign'],
  );
  const sigBuf = await crypto.subtle.sign('HMAC', key, new TextEncoder().encode(body));
  const sig = btoa(String.fromCharCode(...new Uint8Array(sigBuf)))
    .replace(/\+/g, '-')
    .replace(/\//g, '_')
    .replace(/=+$/, '');
  return `${body}.${sig}`;
}

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') {
    return new Response('ok', { headers: corsHeaders });
  }

  const supabaseUrl = Deno.env.get('SUPABASE_URL');
  const serviceKey = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY');
  const vapidPublic = Deno.env.get('VAPID_PUBLIC_KEY');
  const vapidPrivate = Deno.env.get('VAPID_PRIVATE_KEY');
  const vapidSubject = Deno.env.get('VAPID_SUBJECT') || 'mailto:dailyflow@example.com';
  const cronSecret = Deno.env.get('CRON_SECRET');

  if (!supabaseUrl || !serviceKey || !vapidPublic || !vapidPrivate) {
    return new Response(
      JSON.stringify({ error: 'Missing required server notification secrets.' }),
      { status: 500, headers: { ...corsHeaders, 'Content-Type': 'application/json' } },
    );
  }

  webpush.setVapidDetails(vapidSubject, vapidPublic, vapidPrivate);
  const admin = createClient(supabaseUrl, serviceKey);

  let body: { mode?: string } = {};
  try {
    if (req.method === 'POST') body = await req.json();
  } catch {
    body = {};
  }

  // Path A: Authenticated user self-test notification from Settings
  if (body.mode === 'test') {
    const authHeader = req.headers.get('authorization');
    if (!authHeader?.startsWith('Bearer ')) {
      return new Response(JSON.stringify({ error: 'Unauthorized' }), {
        status: 401,
        headers: { ...corsHeaders, 'Content-Type': 'application/json' },
      });
    }
    const jwt = authHeader.slice(7);
    const { data: userData, error: userErr } = await admin.auth.getUser(jwt);
    if (userErr || !userData.user) {
      return new Response(JSON.stringify({ error: 'Invalid session' }), {
        status: 401,
        headers: { ...corsHeaders, 'Content-Type': 'application/json' },
      });
    }

    const userId = userData.user.id;
    const { data: subs } = await admin
      .from('push_subscriptions')
      .select('id, user_id, endpoint, p256dh, auth, failure_count')
      .eq('user_id', userId)
      .eq('is_active', true);

    let sent = 0;
    for (const sub of (subs ?? []) as SubRow[]) {
      const ok = await deliverPush(admin, sub, {
        title: 'DailyFlow – Test Push',
        body: 'Background Web Push notifications are active on this device.',
        tag: `dailyflow-test-${Date.now()}`,
        url: '/app',
      });
      if (ok) sent += 1;
    }

    return new Response(JSON.stringify({ ok: true, sent }), {
      headers: { ...corsHeaders, 'Content-Type': 'application/json' },
    });
  }

  // Path B: Scheduled cron dispatch (strictly requires CRON_SECRET)
  const providedSecret = req.headers.get('x-cron-secret');
  if (!cronSecret || providedSecret !== cronSecret) {
    return new Response(JSON.stringify({ error: 'Forbidden' }), {
      status: 403,
      headers: { ...corsHeaders, 'Content-Type': 'application/json' },
    });
  }

  const now = new Date();
  const snoozeEndpoint = `${supabaseUrl}/functions/v1/snooze-action`;

  // Load only users who enabled notifications AND have at least one active push device
  const { data: activeSubs, error: subsErr } = await admin
    .from('push_subscriptions')
    .select('id, user_id, endpoint, p256dh, auth, failure_count')
    .eq('is_active', true);

  if (subsErr) {
    return new Response(JSON.stringify({ error: subsErr.message }), {
      status: 500,
      headers: { ...corsHeaders, 'Content-Type': 'application/json' },
    });
  }

  const subsByUser = new Map<string, SubRow[]>();
  for (const sub of (activeSubs ?? []) as SubRow[]) {
    const list = subsByUser.get(sub.user_id) ?? [];
    list.push(sub);
    subsByUser.set(sub.user_id, list);
  }

  if (subsByUser.size === 0) {
    return new Response(JSON.stringify({ ok: true, sent: 0, usersChecked: 0 }), {
      headers: { ...corsHeaders, 'Content-Type': 'application/json' },
    });
  }

  const userIds = Array.from(subsByUser.keys());
  const { data: prefsRows } = await admin
    .from('notification_preferences')
    .select('*')
    .in('user_id', userIds)
    .eq('notifications_enabled', true);

  let totalSent = 0;

  for (const pref of (prefsRows ?? []) as PrefRow[]) {
    const userSubs = subsByUser.get(pref.user_id) ?? [];
    if (userSubs.length === 0) continue;

    const local = getLocalParts(now, pref.timezone);
    const tomorrowIso = addDaysISO(local.isoDate, 1);

    // 1. Auto-materialize today's active recurring flexible task occurrences idempotently
    //    so recurring task reminders fire even if the user hasn't opened DailyFlow today.
    const { data: activeSeries } = await admin
      .from('recurring_task_series')
      .select('*')
      .eq('user_id', pref.user_id)
      .eq('is_active', true)
      .lte('start_date', local.isoDate);

    for (const s of activeSeries ?? []) {
      if (s.end_date && local.isoDate > s.end_date) continue;
      if (!Array.isArray(s.weekdays) || !s.weekdays.includes(local.weekday)) continue;
      await admin.from('flexible_tasks').upsert(
        {
          user_id: pref.user_id,
          title: s.title,
          date: local.isoDate,
          category_slug: s.category_slug,
          category_id: s.category_id,
          priority: s.priority,
          estimated_minutes: s.estimated_minutes,
          description: s.description,
          notes: s.notes,
          reminder_time: s.reminder_time,
          completed: false,
          status: 'active',
          position: 0,
          recurrence_series_id: s.id,
          recurrence_occurrence_date: local.isoDate,
          recurrence_customized: false,
        },
        {
          onConflict: 'user_id,recurrence_series_id,recurrence_occurrence_date',
          ignoreDuplicates: true,
        },
      );
    }

    // 2. Scheduled Events (check today + tomorrow for early-morning reminders crossing midnight)
    const { data: scheduledEvents } = await admin
      .from('scheduled_events')
      .select('*')
      .eq('user_id', pref.user_id)
      .eq('completed', false)
      .in('date', [local.isoDate, tomorrowIso]);

    for (const ev of scheduledEvents ?? []) {
      let fireDate: string | null = null;
      let fireTime: string | null = null;

      if (ev.reminder_time) {
        fireDate = ev.date;
        fireTime = ev.reminder_time;
      } else if (ev.reminder_minutes !== null && ev.reminder_minutes !== undefined) {
        const rawMin = timeToMinutes(ev.start_time) - Number(ev.reminder_minutes);
        const dayOffset = Math.floor(rawMin / 1440);
        fireDate = dayOffset === 0 ? ev.date : addDaysISO(ev.date, dayOffset);
        fireTime = minutesToTime(rawMin);
      }

      if (!fireDate || !fireTime) continue;
      if (!isDueWithinWindow(fireDate, fireTime, local.isoDate, local.totalMinutes)) continue;

      const key = `scheduled:${ev.id}:${fireDate}:${fireTime}`;
      const claimed = await claimDelivery(admin, pref.user_id, key, 'scheduled', ev.id, now);
      if (!claimed) continue;

      const snoozeToken = await signSnoozeToken(cronSecret, {
        userId: pref.user_id,
        activityKind: 'scheduled',
        activityId: ev.id,
        activityTitle: ev.title,
        activityDate: ev.date,
        exp: Date.now() + 24 * 60 * 60 * 1000,
      });

      for (const sub of userSubs) {
        const ok = await deliverPush(admin, sub, {
          title: ev.title,
          body: `Scheduled at ${format12h(ev.start_time)}${ev.location ? ` · ${ev.location}` : ''}`,
          tag: key,
          url: `/app?date=${ev.date}&activity=${ev.id}&kind=scheduled`,
          date: ev.date,
          activityId: ev.id,
          activityKind: 'scheduled',
          notificationType: 'scheduled',
          defaultSnoozeMinutes: pref.default_snooze_minutes,
          snoozeEndpoint,
          snoozeToken,
        });
        if (ok) totalSent += 1;
      }
    }

    // 3. Flexible Tasks (including recurring occurrences)
    const { data: flexibleTasks } = await admin
      .from('flexible_tasks')
      .select('*')
      .eq('user_id', pref.user_id)
      .eq('date', local.isoDate)
      .eq('status', 'active')
      .eq('completed', false)
      .not('reminder_time', 'is', null);

    for (const task of flexibleTasks ?? []) {
      if (!task.reminder_time) continue;
      if (!isDueWithinWindow(task.date, task.reminder_time, local.isoDate, local.totalMinutes)) {
        continue;
      }

      const key = `flexible:${task.id}:${task.date}:${task.reminder_time}`;
      const claimed = await claimDelivery(admin, pref.user_id, key, 'flexible', task.id, now);
      if (!claimed) continue;

      const snoozeToken = await signSnoozeToken(cronSecret, {
        userId: pref.user_id,
        activityKind: 'flexible',
        activityId: task.id,
        activityTitle: task.title,
        activityDate: task.date,
        exp: Date.now() + 24 * 60 * 60 * 1000,
      });

      for (const sub of userSubs) {
        const ok = await deliverPush(admin, sub, {
          title: task.title,
          body: `Flexible task reminder (${format12h(task.reminder_time)})`,
          tag: key,
          url: `/app?date=${task.date}&activity=${task.id}&kind=flexible`,
          date: task.date,
          activityId: task.id,
          activityKind: 'flexible',
          notificationType: 'flexible',
          defaultSnoozeMinutes: pref.default_snooze_minutes,
          snoozeEndpoint,
          snoozeToken,
        });
        if (ok) totalSent += 1;
      }
    }

    // 4. Due Snoozed Reminders
    const { data: dueSnoozes } = await admin
      .from('notification_snoozes')
      .select('*')
      .eq('user_id', pref.user_id)
      .eq('status', 'pending')
      .lte('fire_at', now.toISOString());

    for (const sn of dueSnoozes ?? []) {
      // Double-check underlying activity still exists, is active, and is incomplete
      const table = sn.activity_kind === 'scheduled' ? 'scheduled_events' : 'flexible_tasks';
      const { data: target } = await admin
        .from(table)
        .select('id, completed' + (table === 'flexible_tasks' ? ', status' : ''))
        .eq('user_id', pref.user_id)
        .eq('id', sn.activity_id)
        .maybeSingle();

      const stillActive =
        Boolean(target) &&
        !(target as { completed?: boolean }).completed &&
        (table === 'scheduled_events' || (target as { status?: string }).status === 'active');

      if (!stillActive) {
        await admin
          .from('notification_snoozes')
          .update({ status: 'cancelled' })
          .eq('id', sn.id);
        continue;
      }

      const key = `snooze:${sn.id}`;
      const claimed = await claimDelivery(
        admin,
        pref.user_id,
        key,
        'snooze',
        sn.activity_id,
        now,
      );
      await admin
        .from('notification_snoozes')
        .update({ status: 'sent', sent_at: now.toISOString() })
        .eq('id', sn.id);
      if (!claimed) continue;

      const snoozeToken = await signSnoozeToken(cronSecret, {
        userId: pref.user_id,
        activityKind: sn.activity_kind,
        activityId: sn.activity_id,
        activityTitle: sn.activity_title,
        activityDate: sn.activity_date,
        exp: Date.now() + 24 * 60 * 60 * 1000,
      });

      for (const sub of userSubs) {
        const ok = await deliverPush(admin, sub, {
          title: sn.activity_title,
          body: `Snoozed reminder (${sn.snooze_minutes}m later)`,
          tag: key,
          url: `/app?date=${sn.activity_date}&activity=${sn.activity_id}&kind=${sn.activity_kind}`,
          date: sn.activity_date,
          activityId: sn.activity_id,
          activityKind: sn.activity_kind,
          notificationType: 'snooze',
          defaultSnoozeMinutes: pref.default_snooze_minutes,
          snoozeEndpoint,
          snoozeToken,
        });
        if (ok) totalSent += 1;
      }
    }

    // 5. Daily Agenda Notification
    if (
      pref.daily_agenda_enabled &&
      pref.daily_agenda_time &&
      isDueWithinWindow(local.isoDate, pref.daily_agenda_time, local.isoDate, local.totalMinutes, 10)
    ) {
      const agendaKey = `agenda:${local.isoDate}:${pref.daily_agenda_time}`;
      const claimed = await claimDelivery(
        admin,
        pref.user_id,
        agendaKey,
        'daily_agenda',
        null,
        now,
      );
      if (claimed) {
        const [{ data: todaySched }, { data: todayFlex }, { data: overdueFlex }] =
          await Promise.all([
            admin
              .from('scheduled_events')
              .select('title, start_time')
              .eq('user_id', pref.user_id)
              .eq('date', local.isoDate)
              .eq('completed', false)
              .order('start_time', { ascending: true }),
            admin
              .from('flexible_tasks')
              .select('title, reminder_time')
              .eq('user_id', pref.user_id)
              .eq('date', local.isoDate)
              .eq('status', 'active')
              .eq('completed', false)
              .order('position', { ascending: true }),
            pref.daily_agenda_include_overdue
              ? admin
                  .from('flexible_tasks')
                  .select('title')
                  .eq('user_id', pref.user_id)
                  .lt('date', local.isoDate)
                  .eq('status', 'active')
                  .eq('completed', false)
                  .limit(5)
              : Promise.resolve({ data: [] }),
          ]);

        const lines: string[] = [local.dateLabel];
        const schedList = todaySched ?? [];
        const flexList = todayFlex ?? [];
        const overdueList = overdueFlex ?? [];

        if (schedList.length === 0 && flexList.length === 0 && overdueList.length === 0) {
          lines.push('No tasks planned for today. Enjoy a light day or plan your priorities.');
        } else {
          if (schedList.length > 0) {
            lines.push('Scheduled:');
            for (const ev of schedList.slice(0, 6)) {
              lines.push(`• ${format12h(ev.start_time)} – ${ev.title}`);
            }
          }
          if (flexList.length > 0) {
            lines.push('Flexible:');
            for (const t of flexList.slice(0, 6)) {
              lines.push(
                t.reminder_time
                  ? `• ${t.title} (${format12h(t.reminder_time)})`
                  : `• ${t.title}`,
              );
            }
          }
          if (overdueList.length > 0) {
            lines.push(`Unfinished earlier: ${overdueList.length} task(s)`);
          }
        }

        for (const sub of userSubs) {
          const ok = await deliverPush(admin, sub, {
            title: 'DailyFlow – Your Day',
            body: lines.join('\n'),
            tag: agendaKey,
            url: `/app?date=${local.isoDate}`,
            date: local.isoDate,
            notificationType: 'daily_agenda',
          });
          if (ok) totalSent += 1;
        }
      }
    }
  }

  return new Response(
    JSON.stringify({ ok: true, sent: totalSent, usersChecked: (prefsRows ?? []).length }),
    { headers: { ...corsHeaders, 'Content-Type': 'application/json' } },
  );
});

async function claimDelivery(
  admin: ReturnType<typeof createClient>,
  userId: string,
  idempotencyKey: string,
  notificationType: 'scheduled' | 'flexible' | 'snooze' | 'daily_agenda',
  activityId: string | null,
  now: Date,
): Promise<boolean> {
  const { error } = await admin.from('notification_deliveries').insert({
    user_id: userId,
    idempotency_key: idempotencyKey,
    notification_type: notificationType,
    activity_id: activityId,
    scheduled_for: now.toISOString(),
    channel: 'web_push',
  });
  return !error;
}

async function deliverPush(
  admin: ReturnType<typeof createClient>,
  sub: SubRow,
  payload: Record<string, unknown>,
): Promise<boolean> {
  try {
    await webpush.sendNotification(
      {
        endpoint: sub.endpoint,
        keys: { p256dh: sub.p256dh, auth: sub.auth },
      },
      JSON.stringify(payload),
      { TTL: 3600 },
    );

    if (sub.failure_count > 0) {
      await admin
        .from('push_subscriptions')
        .update({ failure_count: 0, last_used_at: new Date().toISOString() })
        .eq('id', sub.id);
    }
    return true;
  } catch (err) {
    const statusCode = (err as { statusCode?: number }).statusCode ?? 0;
    // 404 / 410 = subscription expired or browser permission revoked -> deactivate cleanly
    if (statusCode === 404 || statusCode === 410) {
      await admin
        .from('push_subscriptions')
        .update({ is_active: false, failure_count: sub.failure_count + 1 })
        .eq('id', sub.id);
    } else {
      const nextFailures = sub.failure_count + 1;
      await admin
        .from('push_subscriptions')
        .update({
          failure_count: nextFailures,
          is_active: nextFailures < 5,
        })
        .eq('id', sub.id);
    }
    return false;
  }
}
