// Supabase Edge Function (Deno): Background Notification Snooze Action
// Allows Android/Windows notification "Snooze" button clicks to schedule a snooze
// even when DailyFlow is completely closed, verified with HMAC-SHA256.

import { createClient } from 'https://esm.sh/@supabase/supabase-js@2';

const corsHeaders = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'content-type',
};

interface SnoozeTokenPayload {
  userId: string;
  activityKind: 'scheduled' | 'flexible';
  activityId: string;
  activityTitle: string;
  activityDate: string;
  exp: number;
}

async function verifySnoozeToken(
  secret: string,
  token: string,
): Promise<SnoozeTokenPayload | null> {
  const parts = token.split('.');
  if (parts.length !== 2) return null;
  const [body, sig] = parts;

  const key = await crypto.subtle.importKey(
    'raw',
    new TextEncoder().encode(secret),
    { name: 'HMAC', hash: 'SHA-256' },
    false,
    ['sign'],
  );
  const expectedBuf = await crypto.subtle.sign('HMAC', key, new TextEncoder().encode(body));
  const expectedSig = btoa(String.fromCharCode(...new Uint8Array(expectedBuf)))
    .replace(/\+/g, '-')
    .replace(/\//g, '_')
    .replace(/=+$/, '');

  if (sig !== expectedSig) return null;

  const padded = body.replace(/-/g, '+').replace(/_/g, '/') + '='.repeat((4 - (body.length % 4)) % 4);
  const decoded = JSON.parse(atob(padded)) as SnoozeTokenPayload;
  if (!decoded.exp || Date.now() > decoded.exp) return null;
  return decoded;
}

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') {
    return new Response('ok', { headers: corsHeaders });
  }

  const supabaseUrl = Deno.env.get('SUPABASE_URL');
  const serviceKey = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY');
  const cronSecret = Deno.env.get('CRON_SECRET');

  if (!supabaseUrl || !serviceKey || !cronSecret) {
    return new Response(JSON.stringify({ error: 'Server secrets not configured' }), {
      status: 500,
      headers: { ...corsHeaders, 'Content-Type': 'application/json' },
    });
  }

  let reqBody: { token?: string; snoozeMinutes?: number };
  try {
    reqBody = await req.json();
  } catch {
    return new Response(JSON.stringify({ error: 'Invalid JSON body' }), {
      status: 400,
      headers: { ...corsHeaders, 'Content-Type': 'application/json' },
    });
  }

  const minutes = [5, 10, 30, 60].includes(Number(reqBody.snoozeMinutes))
    ? Number(reqBody.snoozeMinutes)
    : 10;

  if (!reqBody.token) {
    return new Response(JSON.stringify({ error: 'Missing token' }), {
      status: 400,
      headers: { ...corsHeaders, 'Content-Type': 'application/json' },
    });
  }

  const verified = await verifySnoozeToken(cronSecret, reqBody.token);
  if (!verified) {
    return new Response(JSON.stringify({ error: 'Invalid or expired snooze token' }), {
      status: 401,
      headers: { ...corsHeaders, 'Content-Type': 'application/json' },
    });
  }

  const admin = createClient(supabaseUrl, serviceKey);

  // Cancel any existing pending snooze for the same activity
  await admin
    .from('notification_snoozes')
    .update({ status: 'cancelled' })
    .eq('user_id', verified.userId)
    .eq('activity_id', verified.activityId)
    .eq('status', 'pending');

  const fireAt = new Date(Date.now() + minutes * 60 * 1000).toISOString();
  const { error } = await admin.from('notification_snoozes').insert({
    user_id: verified.userId,
    activity_kind: verified.activityKind,
    activity_id: verified.activityId,
    activity_title: verified.activityTitle,
    activity_date: verified.activityDate,
    snooze_minutes: minutes,
    fire_at: fireAt,
    status: 'pending',
  });

  if (error) {
    return new Response(JSON.stringify({ error: error.message }), {
      status: 500,
      headers: { ...corsHeaders, 'Content-Type': 'application/json' },
    });
  }

  return new Response(JSON.stringify({ ok: true, fireAt, snoozeMinutes: minutes }), {
    headers: { ...corsHeaders, 'Content-Type': 'application/json' },
  });
});
