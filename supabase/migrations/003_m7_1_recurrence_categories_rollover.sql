-- ============================================================================
-- DailyFlow — M7.1 Incremental Migration (100% Non-Destructive & Idempotent)
-- ============================================================================
-- Adds:
--   1. Optional Recurring Flexible Tasks (`recurring_task_series` + occurrence columns)
--   2. Custom Categories + 7th default category (`Entertainment`)
--   3. Rollover action `move_today` (preserving all historical `move_tomorrow` rows)
--
-- Safety guarantees:
--   - NO DROP TABLE, NO TRUNCATE, NO deletion of existing user records.
--   - Safe to run once or re-run idempotently.
--   - Preserves all existing activities, notes, categories, completion states & RLS.
--   - Run `backup-all-users.ps1` BEFORE applying this migration to production.
-- ============================================================================

-- ----------------------------------------------------------------------------
-- PART 1: Custom Categories + Entertainment Default Category
-- ----------------------------------------------------------------------------

-- 1a. Allow custom category slugs on scheduled_events & flexible_tasks
--     (drop old 6-value check constraints cleanly without touching any rows)
do $$
declare
  c_name text;
begin
  for c_name in
    select conname
    from pg_constraint
    where conrelid = 'public.scheduled_events'::regclass
      and contype = 'c'
      and pg_get_constraintdef(oid) ilike '%category_slug%'
  loop
    execute format('alter table public.scheduled_events drop constraint %I', c_name);
  end loop;

  for c_name in
    select conname
    from pg_constraint
    where conrelid = 'public.flexible_tasks'::regclass
      and contype = 'c'
      and pg_get_constraintdef(oid) ilike '%category_slug%'
  loop
    execute format('alter table public.flexible_tasks drop constraint %I', c_name);
  end loop;
end;
$$;

alter table public.scheduled_events
  add constraint scheduled_events_category_slug_nonempty
  check (char_length(trim(category_slug)) > 0);

alter table public.flexible_tasks
  add constraint flexible_tasks_category_slug_nonempty
  check (char_length(trim(category_slug)) > 0);

-- 1b. Extend categories table with is_default marker & case-insensitive unique name per user
alter table public.categories
  add column if not exists is_default boolean not null default false;

update public.categories
set is_default = true
where slug in ('study', 'work', 'health', 'personal', 'errands', 'entertainment', 'other');

create unique index if not exists idx_categories_user_label_ci
  on public.categories (user_id, lower(trim(label)));

-- 1c. Idempotently add Entertainment to all existing users without modifying existing categories
insert into public.categories (user_id, slug, label, color_token, sort_order, is_default)
select u.id, 'entertainment', 'Entertainment', 'entertainment', 5, true
from auth.users u
where not exists (
  select 1
  from public.categories c
  where c.user_id = u.id
    and (c.slug = 'entertainment' or lower(trim(c.label)) = 'entertainment')
);

-- Keep 'other' ordered after 'entertainment' if still at original default position 5
update public.categories
set sort_order = 6
where slug = 'other' and sort_order = 5;

-- 1d. Update signup bootstrap trigger so all future users receive all 7 default categories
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

  insert into public.categories (user_id, slug, label, color_token, sort_order, is_default)
  values
    (new.id, 'study', 'Study', 'study', 0, true),
    (new.id, 'work', 'Work', 'work', 1, true),
    (new.id, 'health', 'Health', 'health', 2, true),
    (new.id, 'personal', 'Personal', 'personal', 3, true),
    (new.id, 'errands', 'Errands', 'errands', 4, true),
    (new.id, 'entertainment', 'Entertainment', 'entertainment', 5, true),
    (new.id, 'other', 'Other', 'other', 6, true)
  on conflict (user_id, slug) do nothing;

  return new;
end;
$$;

-- ----------------------------------------------------------------------------
-- PART 2: Optional Recurring Flexible Tasks
-- ----------------------------------------------------------------------------

create table if not exists public.recurring_task_series (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users (id) on delete cascade,
  title text not null check (char_length(trim(title)) > 0),
  estimated_minutes integer
    check (estimated_minutes is null or (estimated_minutes > 0 and estimated_minutes <= 1440)),
  category_slug text not null default 'other'
    check (char_length(trim(category_slug)) > 0),
  category_id uuid references public.categories (id) on delete set null,
  priority text not null default 'medium'
    check (priority in ('low', 'medium', 'high')),
  description text,
  notes text,
  reminder_time text check (reminder_time is null or reminder_time ~ '^\d{2}:\d{2}$'),
  -- Weekday numbers: 0=Sunday, 1=Monday, ..., 6=Saturday (any non-empty subset)
  weekdays smallint[] not null
    check (
      array_length(weekdays, 1) >= 1
      and weekdays <@ array[0, 1, 2, 3, 4, 5, 6]::smallint[]
    ),
  start_date date not null,
  end_date date check (end_date is null or end_date >= start_date),
  is_active boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists idx_recurring_task_series_user_active
  on public.recurring_task_series (user_id, is_active, start_date);

drop trigger if exists trg_recurring_task_series_updated_at on public.recurring_task_series;
create trigger trg_recurring_task_series_updated_at
  before update on public.recurring_task_series
  for each row execute function public.set_updated_at();

-- Enable strict per-user RLS on recurring_task_series
alter table public.recurring_task_series enable row level security;

drop policy if exists "recurring_task_series_select_own" on public.recurring_task_series;
create policy "recurring_task_series_select_own" on public.recurring_task_series
  for select using ((select auth.uid()) = user_id);

drop policy if exists "recurring_task_series_insert_own" on public.recurring_task_series;
create policy "recurring_task_series_insert_own" on public.recurring_task_series
  for insert with check ((select auth.uid()) = user_id);

drop policy if exists "recurring_task_series_update_own" on public.recurring_task_series;
create policy "recurring_task_series_update_own" on public.recurring_task_series
  for update using ((select auth.uid()) = user_id)
  with check ((select auth.uid()) = user_id);

drop policy if exists "recurring_task_series_delete_own" on public.recurring_task_series;
create policy "recurring_task_series_delete_own" on public.recurring_task_series
  for delete using ((select auth.uid()) = user_id);

grant select, insert, update, delete on table public.recurring_task_series to authenticated;

-- Extend flexible_tasks with recurrence links & idempotent duplicate-prevention key
-- (reuses existing `recurrence_rule` and `recurrence_parent_id` columns cleanly)
alter table public.flexible_tasks
  add column if not exists recurrence_series_id uuid references public.recurring_task_series (id) on delete set null;

alter table public.flexible_tasks
  add column if not exists recurrence_occurrence_date date;

alter table public.flexible_tasks
  add column if not exists recurrence_customized boolean not null default false;

-- Allow 'skipped' status on flexible_tasks so skipped occurrences never regenerate
do $$
declare
  c_name text;
begin
  for c_name in
    select conname
    from pg_constraint
    where conrelid = 'public.flexible_tasks'::regclass
      and contype = 'c'
      and pg_get_constraintdef(oid) ilike '%status%'
  loop
    execute format('alter table public.flexible_tasks drop constraint %I', c_name);
  end loop;
end;
$$;

alter table public.flexible_tasks
  add constraint flexible_tasks_status_valid
  check (status in ('active', 'discarded', 'skipped'));

-- Database-level duplicate prevention for recurring occurrences:
-- Allows unlimited non-recurring tasks (NULL series_id) while guaranteeing
-- at most ONE occurrence row per (user_id, recurrence_series_id, recurrence_occurrence_date),
-- even if that occurrence is later moved to a different date or skipped.
do $$
begin
  if not exists (
    select 1
    from pg_constraint
    where conrelid = 'public.flexible_tasks'::regclass
      and conname = 'flexible_tasks_unique_series_occurrence'
  ) then
    alter table public.flexible_tasks
      add constraint flexible_tasks_unique_series_occurrence
      unique (user_id, recurrence_series_id, recurrence_occurrence_date);
  end if;
end;
$$;

create index if not exists idx_flexible_tasks_series_lookup
  on public.flexible_tasks (user_id, recurrence_series_id, recurrence_occurrence_date)
  where recurrence_series_id is not null;

-- ----------------------------------------------------------------------------
-- PART 3: Rollover Action Update (`move_today` + backward-compatible history)
-- ----------------------------------------------------------------------------
do $$
declare
  c_name text;
begin
  for c_name in
    select conname
    from pg_constraint
    where conrelid = 'public.rollover_decisions'::regclass
      and contype = 'c'
      and pg_get_constraintdef(oid) ilike '%action%'
  loop
    execute format('alter table public.rollover_decisions drop constraint %I', c_name);
  end loop;
end;
$$;

alter table public.rollover_decisions
  add constraint rollover_decisions_action_valid
  check (action in ('move_today', 'move_tomorrow', 'move_custom', 'keep_original', 'discard'));

-- ----------------------------------------------------------------------------
-- PART 4: Realtime Publication for Categories & Recurring Series
-- ----------------------------------------------------------------------------
do $$
declare
  tbl text;
begin
  foreach tbl in array array[
    'categories',
    'recurring_task_series'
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
