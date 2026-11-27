-- ============================================================================
-- DailyFlow — M7.2 Incremental Migration (100% Non-Destructive & Idempotent)
-- ============================================================================
-- Adds:
--   PART 1 — Stable Completed-Task Ordering & Custom Scheduled Reminder Time:
--     * `completed_at timestamptz` on `scheduled_events` & `flexible_tasks`
--       (backfilled from `updated_at` ONLY for already-completed rows)
--     * `reminder_time text` (HH:mm) on `scheduled_events` for custom clock-time
--       reminders alongside existing `reminder_minutes`
--     * Automatic `completed_at` timestamp triggers on completion toggle
--
--   PART 2 — Smart Reminders, Notifications, Snooze & Web Push (Per-User RLS):
--     * `notification_preferences` (1 row per user: defaults, timezone, agenda)
--     * `push_subscriptions` (per-device Web Push endpoints + account-safe claim RPC)
--     * `notification_snoozes` (independent 5m/10m/30m/1h snoozes + auto-cancel triggers)
--     * `notification_deliveries` (atomic UNIQUE idempotency log preventing duplicates)
--
-- Safety guarantees:
--   - NO DROP TABLE, NO TRUNCATE, NO deletion or reset of existing user data.
--   - Preserves all existing tasks, notes, categories, recurring series & RLS.
--   - Safe to run once or re-run idempotently.
--   - Run `backup-all-users.ps1` BEFORE applying this migration to production.
-- ============================================================================

-- ----------------------------------------------------------------------------
-- PART 1: Completed-Task Ordering Timestamps & Custom Scheduled Reminder Time
-- ----------------------------------------------------------------------------

alter table public.scheduled_events
  add column if not exists completed_at timestamptz;

alter table public.scheduled_events
  add column if not exists reminder_time text;

do $$
begin
  if not exists (
    select 1
    from pg_constraint
    where conrelid = 'public.scheduled_events'::regclass
      and conname = 'scheduled_events_reminder_time_format'
  ) then
    alter table public.scheduled_events
      add constraint scheduled_events_reminder_time_format
      check (reminder_time is null or reminder_time ~ '^\d{2}:\d{2}$');
  end if;
end $$;

alter table public.flexible_tasks
  add column if not exists completed_at timestamptz;

-- Backfill completed_at safely for already-completed records only
update public.scheduled_events
  set completed_at = coalesce(updated_at, created_at, now())
  where completed = true and completed_at is null;

update public.flexible_tasks
  set completed_at = coalesce(updated_at, created_at, now())
  where completed = true and completed_at is null;

-- Keep completed_at synchronized automatically on INSERT / UPDATE
create or replace function public.sync_completed_at()
returns trigger
language plpgsql
as $$
begin
  if tg_op = 'INSERT' then
    if new.completed = true and new.completed_at is null then
      new.completed_at = now();
    elsif new.completed = false then
      new.completed_at = null;
    end if;
  elsif tg_op = 'UPDATE' then
    if new.completed = true and coalesce(old.completed, false) = false then
      new.completed_at = coalesce(new.completed_at, now());
    elsif new.completed = false and coalesce(old.completed, false) = true then
      new.completed_at = null;
    end if;
  end if;
  return new;
end;
$$;

drop trigger if exists trg_scheduled_events_completed_at on public.scheduled_events;
create trigger trg_scheduled_events_completed_at
  before insert or update on public.scheduled_events
  for each row execute function public.sync_completed_at();

drop trigger if exists trg_flexible_tasks_completed_at on public.flexible_tasks;
create trigger trg_flexible_tasks_completed_at
  before insert or update on public.flexible_tasks
  for each row execute function public.sync_completed_at();

-- ----------------------------------------------------------------------------
-- PART 2: Per-User Notification Preferences
-- ----------------------------------------------------------------------------

create table if not exists public.notification_preferences (
  user_id uuid primary key references auth.users (id) on delete cascade,
  notifications_enabled boolean not null default false,
  timezone text not null default 'UTC' check (char_length(trim(timezone)) > 0),
  default_scheduled_reminder_minutes integer default 15
    check (
      default_scheduled_reminder_minutes is null
      or (default_scheduled_reminder_minutes >= 0 and default_scheduled_reminder_minutes <= 1440)
    ),
  default_flexible_reminder_time text
    check (
      default_flexible_reminder_time is null
      or default_flexible_reminder_time ~ '^\d{2}:\d{2}$'
    ),
  default_snooze_minutes smallint not null default 10
    check (default_snooze_minutes in (5, 10, 30, 60)),
  daily_agenda_enabled boolean not null default false,
  daily_agenda_time text not null default '08:00'
    check (daily_agenda_time ~ '^\d{2}:\d{2}$'),
  daily_agenda_include_overdue boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

drop trigger if exists trg_notification_preferences_updated_at on public.notification_preferences;
create trigger trg_notification_preferences_updated_at
  before update on public.notification_preferences
  for each row execute function public.set_updated_at();

alter table public.notification_preferences enable row level security;

drop policy if exists "notification_preferences_select_own" on public.notification_preferences;
create policy "notification_preferences_select_own" on public.notification_preferences
  for select using ((select auth.uid()) = user_id);

drop policy if exists "notification_preferences_insert_own" on public.notification_preferences;
create policy "notification_preferences_insert_own" on public.notification_preferences
  for insert with check ((select auth.uid()) = user_id);

drop policy if exists "notification_preferences_update_own" on public.notification_preferences;
create policy "notification_preferences_update_own" on public.notification_preferences
  for update using ((select auth.uid()) = user_id)
  with check ((select auth.uid()) = user_id);

drop policy if exists "notification_preferences_delete_own" on public.notification_preferences;
create policy "notification_preferences_delete_own" on public.notification_preferences
  for delete using ((select auth.uid()) = user_id);

grant select, insert, update, delete on table public.notification_preferences to authenticated;

-- ----------------------------------------------------------------------------
-- PART 3: Per-Device Web Push Subscriptions (With Safe Account-Switch Claim)
-- ----------------------------------------------------------------------------

create table if not exists public.push_subscriptions (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users (id) on delete cascade,
  endpoint text not null unique,
  p256dh text not null,
  auth text not null,
  device_label text not null default 'Web Browser',
  platform text not null default 'web',
  user_agent text,
  is_active boolean not null default true,
  failure_count smallint not null default 0,
  last_used_at timestamptz not null default now(),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists idx_push_subscriptions_user_active
  on public.push_subscriptions (user_id, is_active);

drop trigger if exists trg_push_subscriptions_updated_at on public.push_subscriptions;
create trigger trg_push_subscriptions_updated_at
  before update on public.push_subscriptions
  for each row execute function public.set_updated_at();

alter table public.push_subscriptions enable row level security;

drop policy if exists "push_subscriptions_select_own" on public.push_subscriptions;
create policy "push_subscriptions_select_own" on public.push_subscriptions
  for select using ((select auth.uid()) = user_id);

drop policy if exists "push_subscriptions_insert_own" on public.push_subscriptions;
create policy "push_subscriptions_insert_own" on public.push_subscriptions
  for insert with check ((select auth.uid()) = user_id);

drop policy if exists "push_subscriptions_update_own" on public.push_subscriptions;
create policy "push_subscriptions_update_own" on public.push_subscriptions
  for update using ((select auth.uid()) = user_id)
  with check ((select auth.uid()) = user_id);

drop policy if exists "push_subscriptions_delete_own" on public.push_subscriptions;
create policy "push_subscriptions_delete_own" on public.push_subscriptions
  for delete using ((select auth.uid()) = user_id);

grant select, insert, update, delete on table public.push_subscriptions to authenticated;

-- Safely claim/update a browser push endpoint for the currently authenticated user.
-- Ensures that switching accounts on the same device reassigns the browser endpoint
-- cleanly so the previous account can NEVER push notifications to the new user.
create or replace function public.register_push_subscription(
  p_endpoint text,
  p_p256dh text,
  p_auth text,
  p_device_label text default 'Web Browser',
  p_platform text default 'web',
  p_user_agent text default null
)
returns public.push_subscriptions
language plpgsql
security definer
set search_path = public
as $$
declare
  v_user_id uuid := auth.uid();
  v_row public.push_subscriptions;
begin
  if v_user_id is null then
    raise exception 'Authentication required';
  end if;

  insert into public.push_subscriptions (
    user_id,
    endpoint,
    p256dh,
    auth,
    device_label,
    platform,
    user_agent,
    is_active,
    failure_count,
    last_used_at
  )
  values (
    v_user_id,
    trim(p_endpoint),
    trim(p_p256dh),
    trim(p_auth),
    coalesce(nullif(trim(p_device_label), ''), 'Web Browser'),
    coalesce(nullif(trim(p_platform), ''), 'web'),
    p_user_agent,
    true,
    0,
    now()
  )
  on conflict (endpoint) do update set
    user_id = v_user_id,
    p256dh = excluded.p256dh,
    auth = excluded.auth,
    device_label = excluded.device_label,
    platform = excluded.platform,
    user_agent = excluded.user_agent,
    is_active = true,
    failure_count = 0,
    last_used_at = now(),
    updated_at = now()
  returning * into v_row;

  return v_row;
end;
$$;

grant execute on function public.register_push_subscription(text, text, text, text, text, text) to authenticated;

-- ----------------------------------------------------------------------------
-- PART 4: Independent Snoozed Reminders + Auto-Cancel on Complete/Delete/Skip
-- ----------------------------------------------------------------------------

create table if not exists public.notification_snoozes (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users (id) on delete cascade,
  activity_kind text not null check (activity_kind in ('scheduled', 'flexible')),
  activity_id uuid not null,
  activity_title text not null,
  activity_date date not null,
  snooze_minutes smallint not null check (snooze_minutes in (5, 10, 30, 60)),
  fire_at timestamptz not null,
  status text not null default 'pending' check (status in ('pending', 'sent', 'cancelled')),
  sent_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists idx_notification_snoozes_due
  on public.notification_snoozes (fire_at)
  where status = 'pending';

create index if not exists idx_notification_snoozes_user_activity
  on public.notification_snoozes (user_id, activity_id, status);

drop trigger if exists trg_notification_snoozes_updated_at on public.notification_snoozes;
create trigger trg_notification_snoozes_updated_at
  before update on public.notification_snoozes
  for each row execute function public.set_updated_at();

alter table public.notification_snoozes enable row level security;

drop policy if exists "notification_snoozes_select_own" on public.notification_snoozes;
create policy "notification_snoozes_select_own" on public.notification_snoozes
  for select using ((select auth.uid()) = user_id);

drop policy if exists "notification_snoozes_insert_own" on public.notification_snoozes;
create policy "notification_snoozes_insert_own" on public.notification_snoozes
  for insert with check ((select auth.uid()) = user_id);

drop policy if exists "notification_snoozes_update_own" on public.notification_snoozes;
create policy "notification_snoozes_update_own" on public.notification_snoozes
  for update using ((select auth.uid()) = user_id)
  with check ((select auth.uid()) = user_id);

drop policy if exists "notification_snoozes_delete_own" on public.notification_snoozes;
create policy "notification_snoozes_delete_own" on public.notification_snoozes
  for delete using ((select auth.uid()) = user_id);

grant select, insert, update, delete on table public.notification_snoozes to authenticated;

-- Automatically cancel pending snoozes whenever the underlying task is completed,
-- skipped/discarded, or deleted.
create or replace function public.cancel_snoozes_for_scheduled_event()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  if tg_op = 'DELETE' then
    update public.notification_snoozes
      set status = 'cancelled', updated_at = now()
      where user_id = old.user_id
        and activity_kind = 'scheduled'
        and activity_id = old.id
        and status = 'pending';
    return old;
  end if;

  if new.completed = true then
    update public.notification_snoozes
      set status = 'cancelled', updated_at = now()
      where user_id = new.user_id
        and activity_kind = 'scheduled'
        and activity_id = new.id
        and status = 'pending';
  end if;

  return new;
end;
$$;

drop trigger if exists trg_scheduled_events_cancel_snoozes on public.scheduled_events;
create trigger trg_scheduled_events_cancel_snoozes
  after update or delete on public.scheduled_events
  for each row execute function public.cancel_snoozes_for_scheduled_event();

create or replace function public.cancel_snoozes_for_flexible_task()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  if tg_op = 'DELETE' then
    update public.notification_snoozes
      set status = 'cancelled', updated_at = now()
      where user_id = old.user_id
        and activity_kind = 'flexible'
        and activity_id = old.id
        and status = 'pending';
    return old;
  end if;

  if new.completed = true or new.status <> 'active' then
    update public.notification_snoozes
      set status = 'cancelled', updated_at = now()
      where user_id = new.user_id
        and activity_kind = 'flexible'
        and activity_id = new.id
        and status = 'pending';
  end if;

  return new;
end;
$$;

drop trigger if exists trg_flexible_tasks_cancel_snoozes on public.flexible_tasks;
create trigger trg_flexible_tasks_cancel_snoozes
  after update or delete on public.flexible_tasks
  for each row execute function public.cancel_snoozes_for_flexible_task();

-- ----------------------------------------------------------------------------
-- PART 5: Atomic Notification Delivery Idempotency Log (Zero Duplicates)
-- ----------------------------------------------------------------------------

create table if not exists public.notification_deliveries (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users (id) on delete cascade,
  idempotency_key text not null,
  notification_type text not null
    check (notification_type in ('scheduled', 'flexible', 'snooze', 'daily_agenda')),
  activity_id uuid,
  scheduled_for timestamptz not null,
  delivered_at timestamptz not null default now(),
  channel text not null default 'web_push'
    check (channel in ('web_push', 'in_app')),
  constraint notification_deliveries_user_key_unique unique (user_id, idempotency_key)
);

create index if not exists idx_notification_deliveries_user_time
  on public.notification_deliveries (user_id, delivered_at desc);

alter table public.notification_deliveries enable row level security;

drop policy if exists "notification_deliveries_select_own" on public.notification_deliveries;
create policy "notification_deliveries_select_own" on public.notification_deliveries
  for select using ((select auth.uid()) = user_id);

drop policy if exists "notification_deliveries_insert_own" on public.notification_deliveries;
create policy "notification_deliveries_insert_own" on public.notification_deliveries
  for insert with check ((select auth.uid()) = user_id);

drop policy if exists "notification_deliveries_delete_own" on public.notification_deliveries;
create policy "notification_deliveries_delete_own" on public.notification_deliveries
  for delete using ((select auth.uid()) = user_id);

grant select, insert, delete on table public.notification_deliveries to authenticated;

-- ----------------------------------------------------------------------------
-- PART 6: Realtime Publication for Notification Preferences & Snoozes
-- ----------------------------------------------------------------------------

do $$
declare
  tbl text;
begin
  foreach tbl in array array[
    'notification_preferences',
    'push_subscriptions',
    'notification_snoozes'
  ]
  loop
    if not exists (
      select 1
      from pg_publication_tables
      where pubname = 'supabase_realtime'
        and schemaname = 'public'
        and tablename = tbl
    ) then
      execute format('alter publication supabase_realtime add table public.%I', tbl);
    end if;
  end loop;
end $$;
