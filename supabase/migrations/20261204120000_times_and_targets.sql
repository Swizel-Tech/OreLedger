-- ============================================================================
-- Times and targets
--   * lots.arrival_time   : time of day the truck was weighed in
--   * lots.separated_at   : exact moment the lot was marked separated
--   * settings.monthly_target_tonnes : the shed's monthly intake goal,
--     shown as a progress ring on the dashboard (0 = no target set)
-- Run once in the Supabase SQL editor, after the first two migration files.
-- ============================================================================

alter table public.lots
  add column if not exists arrival_time time,
  add column if not exists separated_at timestamptz;

alter table public.settings
  add column if not exists monthly_target_tonnes numeric(10,2) not null default 0
    check (monthly_target_tonnes >= 0);

notify pgrst, 'reload schema';
