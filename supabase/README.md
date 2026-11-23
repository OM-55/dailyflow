# DailyFlow Supabase Setup

## 1. Environment Variables

Copy `.env.example` to `.env.local` inside `dailyflow/`:

```env
VITE_SUPABASE_URL=https://your-project-id.supabase.co
VITE_SUPABASE_ANON_KEY=your-supabase-publishable-or-anon-key
```

> Never place `service_role` keys or database passwords in frontend `.env` files.

## 2. Run the SQL Migration

1. Open your Supabase project dashboard -> **SQL Editor**.
2. Paste and execute [`migrations/001_initial_schema.sql`](./migrations/001_initial_schema.sql).
3. Confirm the 6 tables (`profiles`, `categories`, `scheduled_events`, `flexible_tasks`, `rollover_decisions`, `daily_notes`) exist under **Table Editor** with **RLS Enabled**.

## 3. Authentication Settings

1. Go to **Authentication -> Providers -> Email** and ensure Email/Password sign-in is enabled.
2. For rapid local testing without waiting for email links, you may optionally disable **Confirm email** under **Authentication -> Providers -> Email** (leave it enabled in production).

## 4. Realtime Multi-Device Sync

`001_initial_schema.sql` automatically adds `scheduled_events`, `flexible_tasks`, `rollover_decisions`, and `daily_notes` to the `supabase_realtime` publication so changes propagate live across signed-in devices.
