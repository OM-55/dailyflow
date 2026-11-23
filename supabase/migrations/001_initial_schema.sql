-- ============================================================================
-- DailyFlow — Initial Supabase PostgreSQL Schema (Milestone 5)
-- ============================================================================
-- Run this script once in your Supabase Dashboard -> SQL Editor.
-- Features:
--   - UUID primary keys and strict user ownership (user_id -> auth.users)
--   - Separate tables for Scheduled Events and Flexible Tasks
--   - Dedicated Categories, Rollover Decisions (history), Daily Notes, Profiles
--   - Future-ready recurrence columns (recurrence_rule, recurrence_parent_id)
--   - Full Row Level Security (RLS) on every user-owned table
--   - Idempotent LocalStorage migration keys (client_local_id)
--   - Realtime publication enabled for multi-device synchronization
-- ============================================================================

create extension if not exists pgcrypto;

-- ----------------------------------------------------------------------------
-- Helper trigger: automatically bump updated_at on row modification
-- ----------------------------------------------------------------------------
create or replace function public.set_updated_at()
returns trigger
language plpgsql
as $$
begin
  new.updated_at = now();
  return new;
end;
$$;

-- ----------------------------------------------------------------------------
-- 1. User Profiles
-- ----------------------------------------------------------------------------
create table if not exists public.profiles (
  id uuid primary key references auth.users (id) on delete cascade,
  email text,
  display_name text,
  preferred_day_range smallint not null default 5
    check (preferred_day_range in (3, 5, 7)),
  preferred_theme text not null default 'light'
    check (preferred_theme in ('light', 'dark')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

drop trigger if exists trg_profiles_updated_at on public.profiles;
create trigger trg_profiles_updated_at
  before update on public.profiles
  for each row execute function public.set_updated_at();

-- ----------------------------------------------------------------------------
-- 2. Categories (User-owned, pre-seeded with DailyFlow defaults on signup)
-- ----------------------------------------------------------------------------
create table if not exists public.categories (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users (id) on delete cascade,
  slug text not null check (char_length(trim(slug)) > 0),
  label text not null check (char_length(trim(label)) > 0),
  color_token text not null,
  sort_order integer not null default 0,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint categories_user_slug_unique unique (user_id, slug)
);

create index if not exists idx_categories_user_sort
  on public.categories (user_id, sort_order);

drop trigger if exists trg_categories_updated_at on public.categories;
create trigger trg_categories_updated_at
  before update on public.categories
  for each row execute function public.set_updated_at();

-- ----------------------------------------------------------------------------
-- 3. Scheduled Events (Fixed start & end times; NEVER roll over automatically)
-- ----------------------------------------------------------------------------
create table if not exists public.scheduled_events (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users (id) on delete cascade,
  client_local_id text,
  title text not null check (char_length(trim(title)) > 0),
  date date not null,
  start_time text not null check (start_time ~ '^\d{2}:\d{2}$'),
  end_time text not null check (end_time ~ '^\d{2}:\d{2}$' and end_time > start_time),
  category_slug text not null default 'other'
    check (category_slug in ('study', 'work', 'health', 'personal', 'errands', 'other')),
  category_id uuid references public.categories (id) on delete set null,
  location text,
  description text,
  reminder_minutes integer
    check (reminder_minutes is null or (reminder_minutes >= 0 and reminder_minutes <= 1440)),
  completed boolean not null default false,
  -- Recurrence-ready extension columns (unused in M5)
  recurrence_rule text,
  recurrence_parent_id uuid references public.scheduled_events (id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint scheduled_events_user_local_id_unique unique (user_id, client_local_id)
);

create index if not exists idx_scheduled_events_user_date
  on public.scheduled_events (user_id, date, start_time);

drop trigger if exists trg_scheduled_events_updated_at on public.scheduled_events;
create trigger trg_scheduled_events_updated_at
  before update on public.scheduled_events
  for each row execute function public.set_updated_at();

-- ----------------------------------------------------------------------------
-- 4. Flexible Tasks (Date-bound, no fixed start time, ordered, manual rollover)
-- ----------------------------------------------------------------------------
create table if not exists public.flexible_tasks (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users (id) on delete cascade,
  client_local_id text,
  title text not null check (char_length(trim(title)) > 0),
  date date not null,
  estimated_minutes integer
    check (estimated_minutes is null or (estimated_minutes > 0 and estimated_minutes <= 1440)),
  category_slug text not null default 'other'
    check (category_slug in ('study', 'work', 'health', 'personal', 'errands', 'other')),
  category_id uuid references public.categories (id) on delete set null,
  priority text not null default 'medium'
    check (priority in ('low', 'medium', 'high')),
  description text,
  notes text,
  reminder_time text check (reminder_time is null or reminder_time ~ '^\d{2}:\d{2}$'),
  completed boolean not null default false,
  status text not null default 'active'
    check (status in ('active', 'discarded')),
  position integer not null default 0 check (position >= 0),
  original_date date,
  -- Recurrence-ready extension columns (unused in M5)
  recurrence_rule text,
  recurrence_parent_id uuid references public.flexible_tasks (id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint flexible_tasks_user_local_id_unique unique (user_id, client_local_id)
);

create index if not exists idx_flexible_tasks_user_date_pos
  on public.flexible_tasks (user_id, date, status, position);

create index if not exists idx_flexible_tasks_rollover_lookup
  on public.flexible_tasks (user_id, status, completed, date);

drop trigger if exists trg_flexible_tasks_updated_at on public.flexible_tasks;
create trigger trg_flexible_tasks_updated_at
  before update on public.flexible_tasks
  for each row execute function public.set_updated_at();

-- ----------------------------------------------------------------------------
-- 5. Rollover Decisions & History (Strictly linked to flexible_tasks only)
-- ----------------------------------------------------------------------------
create table if not exists public.rollover_decisions (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users (id) on delete cascade,
  task_id uuid not null references public.flexible_tasks (id) on delete cascade,
  action text not null
    check (action in ('move_tomorrow', 'move_custom', 'keep_original', 'discard')),
  reviewed_on_date date not null,
  from_date date not null,
  to_date date,
  decided_at timestamptz not null default now()
);

create index if not exists idx_rollover_decisions_task
  on public.rollover_decisions (user_id, task_id, decided_at desc);

-- ----------------------------------------------------------------------------
-- 6. Daily Notes (One note per user per calendar date)
-- ----------------------------------------------------------------------------
create table if not exists public.daily_notes (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users (id) on delete cascade,
  date date not null,
  content text not null check (char_length(trim(content)) > 0),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint daily_notes_user_date_unique unique (user_id, date)
);

create index if not exists idx_daily_notes_user_date
  on public.daily_notes (user_id, date);

drop trigger if exists trg_daily_notes_updated_at on public.daily_notes;
create trigger trg_daily_notes_updated_at
  before update on public.daily_notes
  for each row execute function public.set_updated_at();

-- ----------------------------------------------------------------------------
-- Auto-bootstrap Profile & Default Categories on New User Signup
-- ----------------------------------------------------------------------------
create or replace function public.handle_new_user()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  insert into public.profiles (id, email, display_name)
  values (
    new.id,
    new.email,
    coalesce(new.raw_user_meta_data ->> 'display_name', split_part(new.email, '@', 1))
  )
  on conflict (id) do nothing;

  insert into public.categories (user_id, slug, label, color_token, sort_order)
  values
    (new.id, 'study', 'Study', 'study', 0),
    (new.id, 'work', 'Work', 'work', 1),
    (new.id, 'health', 'Health', 'health', 2),
    (new.id, 'personal', 'Personal', 'personal', 3),
    (new.id, 'errands', 'Errands', 'errands', 4),
    (new.id, 'other', 'Other', 'other', 5)
  on conflict (user_id, slug) do nothing;

  return new;
end;
$$;

drop trigger if exists on_auth_user_created on auth.users;
create trigger on_auth_user_created
  after insert on auth.users
  for each row execute function public.handle_new_user();

-- Backfill profiles & default categories for any pre-existing auth.users rows
insert into public.profiles (id, email, display_name)
select
  u.id,
  u.email,
  coalesce(u.raw_user_meta_data ->> 'display_name', split_part(u.email, '@', 1))
from auth.users u
on conflict (id) do nothing;

insert into public.categories (user_id, slug, label, color_token, sort_order)
select u.id, c.slug, c.label, c.color_token, c.sort_order
from auth.users u
cross join (
  values
    ('study', 'Study', 'study', 0),
    ('work', 'Work', 'work', 1),
    ('health', 'Health', 'health', 2),
    ('personal', 'Personal', 'personal', 3),
    ('errands', 'Errands', 'errands', 4),
    ('other', 'Other', 'other', 5)
) as c(slug, label, color_token, sort_order)
on conflict (user_id, slug) do nothing;

-- ----------------------------------------------------------------------------
-- Row Level Security (RLS) — Strict Per-User Isolation on Every Table
-- ----------------------------------------------------------------------------
alter table public.profiles enable row level security;
alter table public.categories enable row level security;
alter table public.scheduled_events enable row level security;
alter table public.flexible_tasks enable row level security;
alter table public.rollover_decisions enable row level security;
alter table public.daily_notes enable row level security;

-- Profiles policies
drop policy if exists "profiles_select_own" on public.profiles;
create policy "profiles_select_own" on public.profiles
  for select using ((select auth.uid()) = id);

drop policy if exists "profiles_insert_own" on public.profiles;
create policy "profiles_insert_own" on public.profiles
  for insert with check ((select auth.uid()) = id);

drop policy if exists "profiles_update_own" on public.profiles;
create policy "profiles_update_own" on public.profiles
  for update using ((select auth.uid()) = id)
  with check ((select auth.uid()) = id);

drop policy if exists "profiles_delete_own" on public.profiles;
create policy "profiles_delete_own" on public.profiles
  for delete using ((select auth.uid()) = id);

-- Categories policies
drop policy if exists "categories_select_own" on public.categories;
create policy "categories_select_own" on public.categories
  for select using ((select auth.uid()) = user_id);

drop policy if exists "categories_insert_own" on public.categories;
create policy "categories_insert_own" on public.categories
  for insert with check ((select auth.uid()) = user_id);

drop policy if exists "categories_update_own" on public.categories;
create policy "categories_update_own" on public.categories
  for update using ((select auth.uid()) = user_id)
  with check ((select auth.uid()) = user_id);

drop policy if exists "categories_delete_own" on public.categories;
create policy "categories_delete_own" on public.categories
  for delete using ((select auth.uid()) = user_id);

-- Scheduled Events policies
drop policy if exists "scheduled_events_select_own" on public.scheduled_events;
create policy "scheduled_events_select_own" on public.scheduled_events
  for select using ((select auth.uid()) = user_id);

drop policy if exists "scheduled_events_insert_own" on public.scheduled_events;
create policy "scheduled_events_insert_own" on public.scheduled_events
  for insert with check ((select auth.uid()) = user_id);

drop policy if exists "scheduled_events_update_own" on public.scheduled_events;
create policy "scheduled_events_update_own" on public.scheduled_events
  for update using ((select auth.uid()) = user_id)
  with check ((select auth.uid()) = user_id);

drop policy if exists "scheduled_events_delete_own" on public.scheduled_events;
create policy "scheduled_events_delete_own" on public.scheduled_events
  for delete using ((select auth.uid()) = user_id);

-- Flexible Tasks policies
drop policy if exists "flexible_tasks_select_own" on public.flexible_tasks;
create policy "flexible_tasks_select_own" on public.flexible_tasks
  for select using ((select auth.uid()) = user_id);

drop policy if exists "flexible_tasks_insert_own" on public.flexible_tasks;
create policy "flexible_tasks_insert_own" on public.flexible_tasks
  for insert with check ((select auth.uid()) = user_id);

drop policy if exists "flexible_tasks_update_own" on public.flexible_tasks;
create policy "flexible_tasks_update_own" on public.flexible_tasks
  for update using ((select auth.uid()) = user_id)
  with check ((select auth.uid()) = user_id);

drop policy if exists "flexible_tasks_delete_own" on public.flexible_tasks;
create policy "flexible_tasks_delete_own" on public.flexible_tasks
  for delete using ((select auth.uid()) = user_id);

-- Rollover Decisions policies
drop policy if exists "rollover_decisions_select_own" on public.rollover_decisions;
create policy "rollover_decisions_select_own" on public.rollover_decisions
  for select using ((select auth.uid()) = user_id);

drop policy if exists "rollover_decisions_insert_own" on public.rollover_decisions;
create policy "rollover_decisions_insert_own" on public.rollover_decisions
  for insert with check ((select auth.uid()) = user_id);

drop policy if exists "rollover_decisions_update_own" on public.rollover_decisions;
create policy "rollover_decisions_update_own" on public.rollover_decisions
  for update using ((select auth.uid()) = user_id)
  with check ((select auth.uid()) = user_id);

drop policy if exists "rollover_decisions_delete_own" on public.rollover_decisions;
create policy "rollover_decisions_delete_own" on public.rollover_decisions
  for delete using ((select auth.uid()) = user_id);

-- Daily Notes policies
drop policy if exists "daily_notes_select_own" on public.daily_notes;
create policy "daily_notes_select_own" on public.daily_notes
  for select using ((select auth.uid()) = user_id);

drop policy if exists "daily_notes_insert_own" on public.daily_notes;
create policy "daily_notes_insert_own" on public.daily_notes
  for insert with check ((select auth.uid()) = user_id);

drop policy if exists "daily_notes_update_own" on public.daily_notes;
create policy "daily_notes_update_own" on public.daily_notes
  for update using ((select auth.uid()) = user_id)
  with check ((select auth.uid()) = user_id);

drop policy if exists "daily_notes_delete_own" on public.daily_notes;
create policy "daily_notes_delete_own" on public.daily_notes
  for delete using ((select auth.uid()) = user_id);

-- ----------------------------------------------------------------------------
-- Realtime Publication (Multi-Device Sync)
-- ----------------------------------------------------------------------------
do $$
declare
  tbl text;
begin
  foreach tbl in array array[
    'scheduled_events',
    'flexible_tasks',
    'rollover_decisions',
    'daily_notes'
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
end;
$$;


-- ----------------------------------------------------------------------------
-- Table Grants for Supabase `authenticated` Role (RLS still enforces ownership)
-- ----------------------------------------------------------------------------
grant usage on schema public to authenticated;

grant select, insert, update, delete on table
  public.profiles,
  public.categories,
  public.scheduled_events,
  public.flexible_tasks,
  public.rollover_decisions,
  public.daily_notes
to authenticated;
