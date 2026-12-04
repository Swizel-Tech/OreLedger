-- ============================================================================
-- Wendish Global Limited (OreLedger)
-- Receipts, payroll (permanent staff + daily labour register) and staff access
--
-- Run this AFTER 20261204150000_phase2_money.sql.
-- Safe to read top to bottom: each section says what it adds.
-- ============================================================================


-- ============================================================================
-- 1. MINERALS: monazite can also arrive in a truck
-- ============================================================================

update public.minerals
set can_be_input = true, can_be_output = true
where lower(name) = 'monazite';

insert into public.minerals (name, symbol, can_be_input, can_be_output, is_waste)
select 'Monazite', null, true, true, false
where not exists (select 1 from public.minerals where lower(name) = 'monazite');


-- ============================================================================
-- 2. RECEIPTS: every payment gets its own receipt number (RCT-2026-0001)
-- ============================================================================

alter table public.payments add column if not exists receipt_no text unique;

create or replace function public.assign_receipt_no()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if new.receipt_no is null then
    new.receipt_no := public.next_doc_no('RCT');
  end if;
  return new;
end;
$$;

drop trigger if exists payments_receipt_no on public.payments;
create trigger payments_receipt_no
before insert on public.payments
for each row execute function public.assign_receipt_no();

-- Number the payments recorded before today, oldest first.
do $$
declare
  r record;
begin
  for r in select id from public.payments where receipt_no is null order by created_at, id loop
    update public.payments set receipt_no = public.next_doc_no('RCT') where id = r.id;
  end loop;
end;
$$;


-- ============================================================================
-- 3. STAFF ACCESS
--    owner  = the ED. Everything, always.
--    admin  = full access, can manage staff accounts (cannot touch the owner).
--    staff  = only the features switched on in `permissions`.
-- ============================================================================

alter table public.app_users drop constraint if exists app_users_role_check;
update public.app_users set role = 'staff' where role = 'clerk';
alter table public.app_users
  add constraint app_users_role_check check (role in ('owner', 'admin', 'staff'));

alter table public.app_users
  add column if not exists email text,
  add column if not exists permissions text[] not null default '{}',
  add column if not exists active boolean not null default true,
  add column if not exists updated_at timestamptz not null default now();

update public.app_users u
set email = lower(a.email)
from auth.users a
where a.id = u.user_id and u.email is null;

-- A switched-off account can no longer read or write anything.
create or replace function public.is_app_user()
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1
    from public.app_users
    where user_id = (select auth.uid())
      and active
  );
$$;

create or replace function public.is_manager()
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1
    from public.app_users
    where user_id = (select auth.uid())
      and active
      and role in ('owner', 'admin')
  );
$$;

-- True when the signed-in person may use a feature
-- (lots, purchases, stock, sales, invoices, expenses, payroll, investors,
--  contacts, reports, settings).
create or replace function public.has_access(p_feature text)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1
    from public.app_users
    where user_id = (select auth.uid())
      and active
      and (role in ('owner', 'admin') or p_feature = any (permissions))
  );
$$;

revoke all on function public.is_manager() from public;
revoke all on function public.has_access(text) from public;
grant execute on function public.is_manager() to authenticated;
grant execute on function public.has_access(text) to authenticated;

-- Managers can see every account and change staff access.
drop policy if exists app_users_read_managers on public.app_users;
create policy app_users_read_managers
on public.app_users
for select
to authenticated
using (public.is_manager());

drop policy if exists app_users_update_managers on public.app_users;
create policy app_users_update_managers
on public.app_users
for update
to authenticated
using (public.is_manager())
with check (public.is_manager());

grant update (full_name, role, permissions, active) on public.app_users to authenticated;

-- Rules nobody can get around from the app:
--   * nobody changes their own role or switches themselves off
--   * only the owner can change the owner, or make / unmake an admin
--   * there is one owner
create or replace function public.protect_app_users()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  actor_role text;
begin
  new.updated_at := now();

  -- The SQL editor and the server's secret key have no signed-in user.
  if (select auth.uid()) is null then
    return new;
  end if;

  select role into actor_role
  from public.app_users
  where user_id = (select auth.uid()) and active;

  if actor_role is null or actor_role not in ('owner', 'admin') then
    raise exception 'Only the owner or an admin can change staff access.';
  end if;
  if old.user_id = (select auth.uid()) and (new.role <> old.role or not new.active) then
    raise exception 'You cannot change your own access.';
  end if;
  if old.role = 'owner' and (new.role <> 'owner' or not new.active) then
    raise exception 'The owner account cannot be downgraded or switched off.';
  end if;
  if new.role = 'owner' and old.role <> 'owner' then
    raise exception 'There can be only one owner.';
  end if;
  if actor_role <> 'owner' and (old.role <> 'staff' or new.role <> 'staff') then
    raise exception 'Only the owner can change an admin or make someone an admin.';
  end if;
  return new;
end;
$$;

drop trigger if exists app_users_protect on public.app_users;
create trigger app_users_protect
before update on public.app_users
for each row execute function public.protect_app_users();


-- Sensitive areas are locked in the database as well as in the menus.
-- "restrictive" means: on top of the normal rule, the person also needs the feature.

drop policy if exists investments_feature on public.investments;
create policy investments_feature on public.investments
as restrictive for all to authenticated
using (public.has_access('investors')) with check (public.has_access('investors'));

drop policy if exists investment_lots_feature on public.investment_lots;
create policy investment_lots_feature on public.investment_lots
as restrictive for all to authenticated
using (public.has_access('investors')) with check (public.has_access('investors'));

drop policy if exists dividends_feature on public.dividends;
create policy dividends_feature on public.dividends
as restrictive for all to authenticated
using (public.has_access('investors')) with check (public.has_access('investors'));

drop policy if exists expenses_feature on public.expenses;
create policy expenses_feature on public.expenses
as restrictive for all to authenticated
using (public.has_access('expenses')) with check (public.has_access('expenses'));

drop policy if exists settings_feature on public.settings;
create policy settings_feature on public.settings
as restrictive for update to authenticated
using (public.has_access('settings')) with check (public.has_access('settings'));


-- ============================================================================
-- 4. PAYROLL
-- ============================================================================

-- Permanent staff: on a monthly salary.
create table if not exists public.staff (
  id uuid primary key default gen_random_uuid(),
  full_name text not null check (length(trim(full_name)) >= 2),
  job_title text,
  phone text,
  monthly_salary numeric(14,2) not null default 0 check (monthly_salary >= 0),
  start_date date,
  active boolean not null default true,
  notes text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  created_by uuid default auth.uid()
);

-- What a permanent staff member was actually paid, month by month.
create table if not exists public.salary_payments (
  id uuid primary key default gen_random_uuid(),
  staff_id uuid not null references public.staff(id),
  period date not null check (extract(day from period) = 1),
  kind text not null default 'salary' check (kind in ('salary', 'advance', 'bonus')),
  amount numeric(14,2) not null check (amount > 0),
  payment_date date not null default current_date,
  method text not null default 'transfer' check (method in ('transfer', 'cash', 'pos', 'cheque', 'other')),
  reference text,
  notes text,
  voided_at timestamptz,
  void_reason text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  created_by uuid default auth.uid()
);

create index if not exists salary_payments_staff_idx on public.salary_payments (staff_id, period desc);

-- Daily register: temporary workers and labourers, who change from day to day.
-- One line per person per job: who, what for, how much, and when it was logged.
create table if not exists public.labour_entries (
  id uuid primary key default gen_random_uuid(),
  work_date date not null default ((now() at time zone 'Africa/Lagos')::date),
  worker_name text not null check (length(trim(worker_name)) >= 2),
  phone text,
  task text not null check (length(trim(task)) >= 2),
  lot_id uuid references public.lots(id),
  time_in time,
  time_out time,
  amount numeric(14,2) not null check (amount > 0),
  method text not null default 'cash' check (method in ('transfer', 'cash', 'pos', 'cheque', 'other')),
  reference text,
  notes text,
  logged_at timestamptz not null default now(),
  voided_at timestamptz,
  void_reason text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  created_by uuid default auth.uid()
);

create index if not exists labour_entries_date_idx on public.labour_entries (work_date desc, logged_at desc);

do $$
declare
  t text;
begin
  foreach t in array array['staff', 'salary_payments', 'labour_entries'] loop
    execute format('drop trigger if exists %I on public.%I', t || '_updated_at', t);
    execute format(
      'create trigger %I before update on public.%I for each row execute function public.set_updated_at()',
      t || '_updated_at', t);

    execute format('drop trigger if exists %I on public.%I', t || '_audit', t);
    execute format(
      'create trigger %I after insert or update or delete on public.%I for each row execute function public.audit_row()',
      t || '_audit', t);

    execute format('alter table public.%I enable row level security', t);

    execute format('drop policy if exists %I on public.%I', t || '_read', t);
    execute format(
      'create policy %I on public.%I for select to authenticated using (public.has_access(''payroll''))',
      t || '_read', t);

    execute format('drop policy if exists %I on public.%I', t || '_insert', t);
    execute format(
      'create policy %I on public.%I for insert to authenticated with check (public.has_access(''payroll''))',
      t || '_insert', t);

    execute format('drop policy if exists %I on public.%I', t || '_update', t);
    execute format(
      'create policy %I on public.%I for update to authenticated using (public.has_access(''payroll'')) with check (public.has_access(''payroll''))',
      t || '_update', t);
    -- No DELETE policy: entries are voided, never deleted.
  end loop;
end;
$$;

grant select, insert, update on public.staff, public.salary_payments, public.labour_entries to authenticated;


-- The activity history must not leak what a person is not allowed to open.
drop policy if exists audit_log_feature on public.audit_log;
create policy audit_log_feature on public.audit_log
as restrictive for select to authenticated
using (
  case
    when table_name in ('investments', 'investment_lots', 'dividends') then public.has_access('investors')
    when table_name in ('staff', 'salary_payments', 'labour_entries') then public.has_access('payroll')
    when table_name = 'expenses' then public.has_access('expenses')
    else true
  end
);


-- Tell the Data API about the new tables and columns.
notify pgrst, 'reload schema';
