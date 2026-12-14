-- ============================================================================
-- Wendish Global Limited (OreLedger)
-- Payback: capital spent on setting up the shed (land, machines and the like),
-- tracked against money coming in until the business is in profit.
--
-- Run after 20261213000000_stock_streamline.sql. Safe to run twice.
-- ============================================================================

create table if not exists public.capital_spend (
  id uuid primary key default gen_random_uuid(),
  spent_on date not null default current_date,
  description text not null,
  amount numeric(16,2) not null check (amount > 0),
  notes text,
  voided_at timestamptz,
  void_reason text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  created_by uuid default auth.uid()
);

-- The day payback starts counting money in and out. Empty means from the first record.
alter table public.settings add column if not exists payback_from date;

drop trigger if exists capital_spend_updated_at on public.capital_spend;
create trigger capital_spend_updated_at before update on public.capital_spend
  for each row execute function public.set_updated_at();

drop trigger if exists capital_spend_audit on public.capital_spend;
create trigger capital_spend_audit after insert or update or delete on public.capital_spend
  for each row execute function public.audit_row();

alter table public.capital_spend enable row level security;

-- Same people who can see Reports.
drop policy if exists capital_spend_read on public.capital_spend;
create policy capital_spend_read on public.capital_spend
  for select to authenticated using (public.has_access('reports'));

drop policy if exists capital_spend_insert on public.capital_spend;
create policy capital_spend_insert on public.capital_spend
  for insert to authenticated with check (public.has_access('reports'));

drop policy if exists capital_spend_update on public.capital_spend;
create policy capital_spend_update on public.capital_spend
  for update to authenticated using (public.has_access('reports')) with check (public.has_access('reports'));
-- No DELETE policy: entries are voided, never deleted.

grant select, insert, update on public.capital_spend to authenticated;

-- The capital already paid before the app was in use. Added once, only if nothing is there yet.
insert into public.capital_spend (spent_on, description, amount, notes)
select current_date, 'Capital expenditure (land, machines and setup)', 80000000,
       'Paid before records started. Split not recorded.'
where not exists (select 1 from public.capital_spend);

notify pgrst, 'reload schema';
