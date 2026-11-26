-- ============================================================================
-- DailyFlow — M7.15 Incremental Migration (100% Non-Destructive & Idempotent)
-- ============================================================================
-- Adds:
--   - Overnight Scheduled Events support on `public.scheduled_events`:
--       * Nullable `end_date date` column (backfilled to `date` for existing rows)
--       * Updated time-order check constraint allowing `end_date > date`
--         (e.g. 22:00 on 2026-11-26 -> 01:00 on 2026-11-27) while preserving
--         `end_time > start_time` for same-day events.
--
-- Safety guarantees:
--   - NO DROP TABLE, NO TRUNCATE, NO deletion or alteration of user data.
--   - Preserves all existing rows, relationships, and RLS policies.
--   - Safe to run once or re-run idempotently.
--   - Run `backup-all-users.ps1` BEFORE applying this migration to production.
-- ============================================================================

-- 1. Add end_date column safely
alter table public.scheduled_events
  add column if not exists end_date date;

-- 2. Backfill existing same-day events without modifying any other fields
update public.scheduled_events
  set end_date = date
  where end_date is null;

-- 3. Drop the old same-day-only end_time > start_time check constraint cleanly
do $$
declare
  c_name text;
begin
  for c_name in
    select conname
    from pg_constraint
    where conrelid = 'public.scheduled_events'::regclass
      and contype = 'c'
      and pg_get_constraintdef(oid) ilike '%end_time > start_time%'
  loop
    execute format('alter table public.scheduled_events drop constraint %I', c_name);
  end loop;
end $$;

-- 4. Re-add strict HH:mm format check and overnight-aware date/time order check
alter table public.scheduled_events
  drop constraint if exists scheduled_events_end_time_format,
  drop constraint if exists scheduled_events_time_order_valid;

alter table public.scheduled_events
  add constraint scheduled_events_end_time_format
    check (end_time ~ '^\d{2}:\d{2}$'),
  add constraint scheduled_events_time_order_valid
    check (
      (end_date is not null and end_date > date)
      or ((end_date is null or end_date = date) and end_time > start_time)
    );
