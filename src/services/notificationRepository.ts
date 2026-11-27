import type { SupabaseClient } from '@supabase/supabase-js';
import {
  createDefaultNotificationPreferences,
  detectBrowserTimezone,
  type CreateSnoozeInput,
  type NotificationPreferences,
  type NotificationSnooze,
  type NotificationType,
  type PushSubscriptionRecord,
  type RegisterPushSubscriptionInput,
  type SnoozeMinutes,
  type SnoozeStatus,
  type UpdateNotificationPreferencesInput,
} from '@/types/notification';

export interface ClaimDeliveryInput {
  idempotencyKey: string;
  notificationType: NotificationType;
  activityId?: string;
  scheduledFor: string;
  channel: 'web_push' | 'in_app';
}

export interface NotificationRepository {
  getPreferences(): Promise<NotificationPreferences>;
  savePreferences(
    patch: UpdateNotificationPreferencesInput,
  ): Promise<NotificationPreferences>;
  listSubscriptions(): Promise<PushSubscriptionRecord[]>;
  registerSubscription(
    input: RegisterPushSubscriptionInput,
  ): Promise<PushSubscriptionRecord>;
  setSubscriptionActive(
    id: string,
    isActive: boolean,
  ): Promise<PushSubscriptionRecord>;
  removeSubscription(id: string): Promise<void>;
  deactivateEndpoint(endpoint: string): Promise<void>;
  listPendingSnoozes(): Promise<NotificationSnooze[]>;
  createSnooze(input: CreateSnoozeInput): Promise<NotificationSnooze>;
  markSnoozeSent(id: string): Promise<void>;
  cancelSnooze(id: string): Promise<void>;
  cancelSnoozesForActivity(activityId: string): Promise<void>;
  claimDelivery(input: ClaimDeliveryInput): Promise<boolean>;
  subscribe?(onChange: () => void): () => void;
}

interface PrefRow {
  user_id: string;
  notifications_enabled: boolean;
  timezone: string;
  default_scheduled_reminder_minutes: number | null;
  default_flexible_reminder_time: string | null;
  default_snooze_minutes: number;
  daily_agenda_enabled: boolean;
  daily_agenda_time: string;
  daily_agenda_include_overdue: boolean;
  created_at: string;
  updated_at: string;
}

interface SubRow {
  id: string;
  user_id: string;
  endpoint: string;
  p256dh: string;
  auth: string;
  device_label: string;
  platform: string;
  user_agent: string | null;
  is_active: boolean;
  failure_count: number;
  last_used_at: string;
  created_at: string;
  updated_at: string;
}

interface SnoozeRow {
  id: string;
  user_id: string;
  activity_kind: 'scheduled' | 'flexible';
  activity_id: string;
  activity_title: string;
  activity_date: string;
  snooze_minutes: number;
  fire_at: string;
  status: SnoozeStatus;
  sent_at: string | null;
  created_at: string;
  updated_at: string;
}

function mapPrefRow(row: PrefRow): NotificationPreferences {
  const snooze = [5, 10, 30, 60].includes(row.default_snooze_minutes)
    ? (row.default_snooze_minutes as SnoozeMinutes)
    : 10;

  return {
    userId: row.user_id,
    notificationsEnabled: row.notifications_enabled,
    timezone: row.timezone || detectBrowserTimezone(),
    defaultScheduledReminderMinutes: row.default_scheduled_reminder_minutes,
    defaultFlexibleReminderTime: row.default_flexible_reminder_time,
    defaultSnoozeMinutes: snooze,
    dailyAgendaEnabled: row.daily_agenda_enabled,
    dailyAgendaTime: row.daily_agenda_time,
    dailyAgendaIncludeOverdue: row.daily_agenda_include_overdue,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  };
}

function mapSubRow(row: SubRow): PushSubscriptionRecord {
  return {
    id: row.id,
    userId: row.user_id,
    endpoint: row.endpoint,
    p256dh: row.p256dh,
    auth: row.auth,
    deviceLabel: row.device_label,
    platform: row.platform,
    userAgent: row.user_agent ?? undefined,
    isActive: row.is_active,
    failureCount: row.failure_count,
    lastUsedAt: row.last_used_at,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  };
}

function mapSnoozeRow(row: SnoozeRow): NotificationSnooze {
  const snooze = [5, 10, 30, 60].includes(row.snooze_minutes)
    ? (row.snooze_minutes as SnoozeMinutes)
    : 10;

  return {
    id: row.id,
    userId: row.user_id,
    activityKind: row.activity_kind,
    activityId: row.activity_id,
    activityTitle: row.activity_title,
    activityDate: row.activity_date,
    snoozeMinutes: snooze,
    fireAt: row.fire_at,
    status: row.status,
    sentAt: row.sent_at ?? undefined,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  };
}

function isMissingTableError(error: { code?: string; message?: string } | null): boolean {
  if (!error) return false;
  return (
    error.code === '42P01' ||
    error.code === 'PGRST205' ||
    Boolean(error.message?.includes('notification_preferences'))
  );
}

export class SupabaseNotificationRepository implements NotificationRepository {
  private readonly client: SupabaseClient;
  private readonly userId: string;

  constructor(client: SupabaseClient, userId: string) {
    this.client = client;
    this.userId = userId;
  }

  async getPreferences(): Promise<NotificationPreferences> {
    const { data, error } = await this.client
      .from('notification_preferences')
      .select('*')
      .eq('user_id', this.userId)
      .maybeSingle();

    if (error) {
      if (isMissingTableError(error)) {
        return createDefaultNotificationPreferences(this.userId);
      }
      throw new Error(`Failed to load notification preferences: ${error.message}`);
    }

    if (!data) {
      return createDefaultNotificationPreferences(this.userId);
    }

    return mapPrefRow(data as PrefRow);
  }

  async savePreferences(
    patch: UpdateNotificationPreferencesInput,
  ): Promise<NotificationPreferences> {
    const existing = await this.getPreferences();
    const merged: NotificationPreferences = {
      ...existing,
      ...patch,
      userId: this.userId,
      timezone: patch.timezone ?? existing.timezone ?? detectBrowserTimezone(),
    };

    const { data, error } = await this.client
      .from('notification_preferences')
      .upsert(
        {
          user_id: this.userId,
          notifications_enabled: merged.notificationsEnabled,
          timezone: merged.timezone,
          default_scheduled_reminder_minutes: merged.defaultScheduledReminderMinutes,
          default_flexible_reminder_time: merged.defaultFlexibleReminderTime,
          default_snooze_minutes: merged.defaultSnoozeMinutes,
          daily_agenda_enabled: merged.dailyAgendaEnabled,
          daily_agenda_time: merged.dailyAgendaTime,
          daily_agenda_include_overdue: merged.dailyAgendaIncludeOverdue,
        },
        { onConflict: 'user_id' },
      )
      .select('*')
      .single();

    if (error || !data) {
      throw new Error(
        `Failed to save notification preferences: ${error?.message ?? 'Unknown error'}`,
      );
    }

    return mapPrefRow(data as PrefRow);
  }

  async listSubscriptions(): Promise<PushSubscriptionRecord[]> {
    const { data, error } = await this.client
      .from('push_subscriptions')
      .select('*')
      .eq('user_id', this.userId)
      .order('last_used_at', { ascending: false });

    if (error) {
      if (isMissingTableError(error)) return [];
      throw new Error(`Failed to load registered devices: ${error.message}`);
    }

    return ((data ?? []) as SubRow[]).map(mapSubRow);
  }

  async registerSubscription(
    input: RegisterPushSubscriptionInput,
  ): Promise<PushSubscriptionRecord> {
    const { data, error } = await this.client.rpc('register_push_subscription', {
      p_endpoint: input.endpoint,
      p_p256dh: input.p256dh,
      p_auth: input.auth,
      p_device_label: input.deviceLabel,
      p_platform: input.platform,
      p_user_agent: input.userAgent ?? null,
    });

    if (error || !data) {
      throw new Error(
        `Failed to register push device: ${error?.message ?? 'Unknown error'}`,
      );
    }

    return mapSubRow(data as SubRow);
  }

  async setSubscriptionActive(
    id: string,
    isActive: boolean,
  ): Promise<PushSubscriptionRecord> {
    const { data, error } = await this.client
      .from('push_subscriptions')
      .update({
        is_active: isActive,
        ...(isActive ? { failure_count: 0, last_used_at: new Date().toISOString() } : {}),
      })
      .eq('user_id', this.userId)
      .eq('id', id)
      .select('*')
      .single();

    if (error || !data) {
      throw new Error(
        `Failed to update push device: ${error?.message ?? 'Unknown error'}`,
      );
    }

    return mapSubRow(data as SubRow);
  }

  async removeSubscription(id: string): Promise<void> {
    const { error } = await this.client
      .from('push_subscriptions')
      .delete()
      .eq('user_id', this.userId)
      .eq('id', id);

    if (error) {
      throw new Error(`Failed to remove push device: ${error.message}`);
    }
  }

  async deactivateEndpoint(endpoint: string): Promise<void> {
    if (!endpoint.trim()) return;
    await this.client
      .from('push_subscriptions')
      .delete()
      .eq('user_id', this.userId)
      .eq('endpoint', endpoint.trim());
  }

  async listPendingSnoozes(): Promise<NotificationSnooze[]> {
    const { data, error } = await this.client
      .from('notification_snoozes')
      .select('*')
      .eq('user_id', this.userId)
      .eq('status', 'pending')
      .order('fire_at', { ascending: true });

    if (error) {
      if (isMissingTableError(error)) return [];
      throw new Error(`Failed to load snoozed reminders: ${error.message}`);
    }

    return ((data ?? []) as SnoozeRow[]).map(mapSnoozeRow);
  }

  async createSnooze(input: CreateSnoozeInput): Promise<NotificationSnooze> {
    const fireAt =
      input.fireAt ??
      new Date(Date.now() + input.snoozeMinutes * 60 * 1000).toISOString();

    // Cancel any existing pending snooze for this same activity so duplicates never stack
    await this.client
      .from('notification_snoozes')
      .update({ status: 'cancelled' })
      .eq('user_id', this.userId)
      .eq('activity_id', input.activityId)
      .eq('status', 'pending');

    const { data, error } = await this.client
      .from('notification_snoozes')
      .insert({
        user_id: this.userId,
        activity_kind: input.activityKind,
        activity_id: input.activityId,
        activity_title: input.activityTitle,
        activity_date: input.activityDate,
        snooze_minutes: input.snoozeMinutes,
        fire_at: fireAt,
        status: 'pending',
      })
      .select('*')
      .single();

    if (error || !data) {
      throw new Error(`Failed to snooze reminder: ${error?.message ?? 'Unknown error'}`);
    }

    return mapSnoozeRow(data as SnoozeRow);
  }

  async markSnoozeSent(id: string): Promise<void> {
    await this.client
      .from('notification_snoozes')
      .update({ status: 'sent', sent_at: new Date().toISOString() })
      .eq('user_id', this.userId)
      .eq('id', id)
      .eq('status', 'pending');
  }

  async cancelSnooze(id: string): Promise<void> {
    const { error } = await this.client
      .from('notification_snoozes')
      .update({ status: 'cancelled' })
      .eq('user_id', this.userId)
      .eq('id', id);

    if (error) {
      throw new Error(`Failed to cancel snooze: ${error.message}`);
    }
  }

  async cancelSnoozesForActivity(activityId: string): Promise<void> {
    await this.client
      .from('notification_snoozes')
      .update({ status: 'cancelled' })
      .eq('user_id', this.userId)
      .eq('activity_id', activityId)
      .eq('status', 'pending');
  }

  async claimDelivery(input: ClaimDeliveryInput): Promise<boolean> {
    const { error } = await this.client.from('notification_deliveries').insert({
      user_id: this.userId,
      idempotency_key: input.idempotencyKey,
      notification_type: input.notificationType,
      activity_id: input.activityId ?? null,
      scheduled_for: input.scheduledFor,
      channel: input.channel,
    });

    if (!error) return true;
    // PostgreSQL unique_violation (23505) means another tab or background push already delivered it
    if (error.code === '23505') return false;
    // Fail safe: do not duplicate if table unavailable
    return false;
  }

  subscribe(onChange: () => void): () => void {
    const channel = this.client
      .channel(`dailyflow-notifications-${this.userId}`)
      .on(
        'postgres_changes',
        {
          event: '*',
          schema: 'public',
          table: 'notification_preferences',
          filter: `user_id=eq.${this.userId}`,
        },
        onChange,
      )
      .on(
        'postgres_changes',
        {
          event: '*',
          schema: 'public',
          table: 'push_subscriptions',
          filter: `user_id=eq.${this.userId}`,
        },
        onChange,
      )
      .on(
        'postgres_changes',
        {
          event: '*',
          schema: 'public',
          table: 'notification_snoozes',
          filter: `user_id=eq.${this.userId}`,
        },
        onChange,
      )
      .subscribe();

    return () => {
      void this.client.removeChannel(channel);
    };
  }
}

const LOCAL_PREFS_KEY = 'dailyflow:v1:notification_prefs';
const LOCAL_SUBS_KEY = 'dailyflow:v1:push_subs';
const LOCAL_SNOOZES_KEY = 'dailyflow:v1:notification_snoozes';
const LOCAL_DELIVERIES_KEY = 'dailyflow:v1:notification_deliveries';

function readLocal<T>(key: string, fallback: T): T {
  try {
    const raw = window.localStorage.getItem(key);
    return raw ? (JSON.parse(raw) as T) : fallback;
  } catch {
    return fallback;
  }
}

function writeLocal<T>(key: string, value: T): void {
  window.localStorage.setItem(key, JSON.stringify(value));
}

function genLocalId(): string {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return crypto.randomUUID();
  }
  return `notif_${Date.now()}_${Math.random().toString(36).slice(2, 9)}`;
}

export class LocalStorageNotificationRepository implements NotificationRepository {
  async getPreferences(): Promise<NotificationPreferences> {
    const defaults = createDefaultNotificationPreferences('local');
    const saved = readLocal<Partial<NotificationPreferences> | null>(
      LOCAL_PREFS_KEY,
      null,
    );
    return saved ? { ...defaults, ...saved, userId: 'local' } : defaults;
  }

  async savePreferences(
    patch: UpdateNotificationPreferencesInput,
  ): Promise<NotificationPreferences> {
    const current = await this.getPreferences();
    const next: NotificationPreferences = {
      ...current,
      ...patch,
      userId: 'local',
      updatedAt: new Date().toISOString(),
    };
    writeLocal(LOCAL_PREFS_KEY, next);
    return next;
  }

  async listSubscriptions(): Promise<PushSubscriptionRecord[]> {
    return readLocal<PushSubscriptionRecord[]>(LOCAL_SUBS_KEY, []);
  }

  async registerSubscription(
    input: RegisterPushSubscriptionInput,
  ): Promise<PushSubscriptionRecord> {
    const now = new Date().toISOString();
    const list = await this.listSubscriptions();
    const existing = list.find((s) => s.endpoint === input.endpoint);
    const record: PushSubscriptionRecord = {
      id: existing?.id ?? genLocalId(),
      userId: 'local',
      endpoint: input.endpoint,
      p256dh: input.p256dh,
      auth: input.auth,
      deviceLabel: input.deviceLabel,
      platform: input.platform,
      userAgent: input.userAgent,
      isActive: true,
      failureCount: 0,
      lastUsedAt: now,
      createdAt: existing?.createdAt ?? now,
      updatedAt: now,
    };
    const next = existing
      ? list.map((s) => (s.id === existing.id ? record : s))
      : [record, ...list];
    writeLocal(LOCAL_SUBS_KEY, next);
    return record;
  }

  async setSubscriptionActive(
    id: string,
    isActive: boolean,
  ): Promise<PushSubscriptionRecord> {
    const list = await this.listSubscriptions();
    const target = list.find((s) => s.id === id);
    if (!target) throw new Error('Subscription not found');
    const updated: PushSubscriptionRecord = {
      ...target,
      isActive,
      updatedAt: new Date().toISOString(),
    };
    writeLocal(
      LOCAL_SUBS_KEY,
      list.map((s) => (s.id === id ? updated : s)),
    );
    return updated;
  }

  async removeSubscription(id: string): Promise<void> {
    const list = await this.listSubscriptions();
    writeLocal(
      LOCAL_SUBS_KEY,
      list.filter((s) => s.id !== id),
    );
  }

  async deactivateEndpoint(endpoint: string): Promise<void> {
    const list = await this.listSubscriptions();
    writeLocal(
      LOCAL_SUBS_KEY,
      list.filter((s) => s.endpoint !== endpoint),
    );
  }

  async listPendingSnoozes(): Promise<NotificationSnooze[]> {
    const list = readLocal<NotificationSnooze[]>(LOCAL_SNOOZES_KEY, []);
    return list
      .filter((s) => s.status === 'pending')
      .sort((a, b) => a.fireAt.localeCompare(b.fireAt));
  }

  async createSnooze(input: CreateSnoozeInput): Promise<NotificationSnooze> {
    const now = new Date().toISOString();
    const fireAt =
      input.fireAt ??
      new Date(Date.now() + input.snoozeMinutes * 60 * 1000).toISOString();
    const list = readLocal<NotificationSnooze[]>(LOCAL_SNOOZES_KEY, []).map((s) =>
      s.activityId === input.activityId && s.status === 'pending'
        ? { ...s, status: 'cancelled' as const, updatedAt: now }
        : s,
    );
    const created: NotificationSnooze = {
      id: genLocalId(),
      userId: 'local',
      activityKind: input.activityKind,
      activityId: input.activityId,
      activityTitle: input.activityTitle,
      activityDate: input.activityDate,
      snoozeMinutes: input.snoozeMinutes,
      fireAt,
      status: 'pending',
      createdAt: now,
      updatedAt: now,
    };
    writeLocal(LOCAL_SNOOZES_KEY, [...list, created]);
    return created;
  }

  async markSnoozeSent(id: string): Promise<void> {
    const now = new Date().toISOString();
    const list = readLocal<NotificationSnooze[]>(LOCAL_SNOOZES_KEY, []);
    writeLocal(
      LOCAL_SNOOZES_KEY,
      list.map((s) =>
        s.id === id ? { ...s, status: 'sent' as const, sentAt: now, updatedAt: now } : s,
      ),
    );
  }

  async cancelSnooze(id: string): Promise<void> {
    const now = new Date().toISOString();
    const list = readLocal<NotificationSnooze[]>(LOCAL_SNOOZES_KEY, []);
    writeLocal(
      LOCAL_SNOOZES_KEY,
      list.map((s) =>
        s.id === id ? { ...s, status: 'cancelled' as const, updatedAt: now } : s,
      ),
    );
  }

  async cancelSnoozesForActivity(activityId: string): Promise<void> {
    const now = new Date().toISOString();
    const list = readLocal<NotificationSnooze[]>(LOCAL_SNOOZES_KEY, []);
    writeLocal(
      LOCAL_SNOOZES_KEY,
      list.map((s) =>
        s.activityId === activityId && s.status === 'pending'
          ? { ...s, status: 'cancelled' as const, updatedAt: now }
          : s,
      ),
    );
  }

  async claimDelivery(input: ClaimDeliveryInput): Promise<boolean> {
    const keys = readLocal<string[]>(LOCAL_DELIVERIES_KEY, []);
    if (keys.includes(input.idempotencyKey)) return false;
    const trimmed = [...keys.slice(-250), input.idempotencyKey];
    writeLocal(LOCAL_DELIVERIES_KEY, trimmed);
    return true;
  }
}
