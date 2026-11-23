-- ============================================================================
-- DailyFlow — Grant Table Privileges to Supabase `authenticated` Role
-- ============================================================================
-- Run this in Supabase Dashboard -> SQL Editor if you already ran 001_initial_schema.sql.
-- Row Level Security (RLS) still strictly restricts every row to auth.uid() = user_id.
-- ============================================================================

grant usage on schema public to authenticated;

grant select, insert, update, delete on table
  public.profiles,
  public.categories,
  public.scheduled_events,
  public.flexible_tasks,
  public.rollover_decisions,
  public.daily_notes
to authenticated;
