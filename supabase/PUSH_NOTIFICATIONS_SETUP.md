# DailyFlow Background Web Push Setup (Supabase Free Plan)

DailyFlow delivers background Web Push notifications (even when the browser/PWA is closed) using:
- Custom Service Worker (`src/sw.ts`) with VAPID Web Push
- Supabase Edge Functions (`send-reminders` + `snooze-action`)
- Supabase `pg_cron` + `pg_net` 1-minute scheduler (zero always-running server, fits comfortably inside Supabase Free plan's 500,000 Edge Function invocations/month)

---

## 1. Generate Free VAPID Keys (One-Time)

Run once locally (never commit the private key):

```powershell
npx web-push generate-vapid-keys
```

Also generate a random `CRON_SECRET`:

```powershell
node -e "console.log(require('crypto').randomBytes(32).toString('hex'))"
```

---

## 2. Configure Secrets

### A. Supabase Edge Function Secrets (Server-Side Only — NEVER put in frontend)
In **Supabase Dashboard → Edge Functions → Secrets** (or via `supabase secrets set`):
- `VAPID_PUBLIC_KEY` = `<your generated public key>`
- `VAPID_PRIVATE_KEY` = `<your generated private key>`
- `VAPID_SUBJECT` = `mailto:your-email@example.com`
- `CRON_SECRET` = `<your generated 64-char hex secret>`

(`SUPABASE_URL` and `SUPABASE_SERVICE_ROLE_KEY` are injected automatically by Supabase.)

### B. Frontend Environment Variable (Public Key ONLY)
Add to `dailyflow/.env.local` (for local testing) AND **Vercel → Project Settings → Environment Variables**:
```env
VITE_VAPID_PUBLIC_KEY=<your generated public key>
```

---

## 3. Deploy Edge Functions

Using Supabase CLI (or Supabase Dashboard → Edge Functions):

```powershell
supabase functions deploy send-reminders --no-verify-jwt
supabase functions deploy snooze-action --no-verify-jwt
```

(`send-reminders` validates either a valid user Bearer JWT for `mode: "test"` or `x-cron-secret` for cron runs; `snooze-action` validates the HMAC-SHA256 signed snooze token.)

---

## 4. Enable `pg_cron` + `pg_net` Schedule (Supabase SQL Editor)

Enable `pg_cron` and `pg_net` in **Supabase Dashboard → Database → Extensions**, then run once in SQL Editor (replacing `<YOUR_PROJECT_REF>` and `<YOUR_CRON_SECRET>`):

```sql
create extension if not exists pg_cron;
create extension if not exists pg_net;

-- Remove old schedule if re-running
select cron.unschedule('dailyflow-send-reminders')
where exists (select 1 from cron.job where jobname = 'dailyflow-send-reminders');

-- Trigger background reminder check every minute (~43,200 calls/month; Free limit = 500,000/mo)
select cron.schedule(
  'dailyflow-send-reminders',
  '* * * * *',
  $$
  select net.http_post(
    url := 'https://<YOUR_PROJECT_REF>.supabase.co/functions/v1/send-reminders',
    headers := jsonb_build_object(
      'Content-Type', 'application/json',
      'x-cron-secret', '<YOUR_CRON_SECRET>'
    ),
    body := '{}'::jsonb
  );
  $$
);
```

---

## 5. Free-Plan Expectations & Limitations
- **Delivery precision:** `pg_cron` runs every 1 minute, so notifications typically arrive within 0–60 seconds of the target minute.
- **Inactivity pause:** Supabase Free pauses projects with 0 activity for 7 consecutive days.
- **OS power saving:** Android OEM Doze / Battery Optimization and Windows Focus Assist can occasionally delay push delivery until the device wakes.
- **Multi-user safety:** Logging out deactivates that browser endpoint for the outgoing account; signing into another account on the same device claims the endpoint strictly for `auth.uid()`.
