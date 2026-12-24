-- ============================================================================
-- MINERALSERV: MANY COMPANIES, ONE PLATFORM
--
-- Until now the database held one business. This file gives every record an
-- owner company and makes the database itself refuse to show or change another
-- company's records.
--
--   1. companies and platform admins
--   2. every sign-in belongs to one company
--   3. who-am-I helpers now also require the company to be approved
--   4. company_id on every business table, with a rule that fences it in
--   5. settings: one row per company (it was one row for the whole database)
--   6. document numbers and mineral names are unique per company, not globally
--   7. staff-access rules stay inside the company
--   8. approving a company sets up its settings and starting mineral list
--   9. world prices are brought in by the platform, not by each company
--
-- Everything already recorded becomes the first company's (Wendish Global
-- Limited). Nothing is deleted. The app in use before this file keeps working
-- after it. Safe to run more than once.
-- ============================================================================


-- 1. COMPANIES AND PLATFORM ADMINS -------------------------------------------

create table if not exists public.companies (
  id uuid primary key default gen_random_uuid(),
  name text not null check (length(trim(name)) >= 2),
  -- pending: registered, waiting for approval. active: in use.
  -- suspended: switched off by the platform. rejected: registration turned down.
  status text not null default 'pending' check (status in ('pending', 'active', 'suspended', 'rejected')),
  -- What the person who registered told us.
  contact_name text,
  contact_phone text,
  contact_email text,
  shed_address text,
  notes text,
  -- Why it was rejected or suspended, shown to the company.
  status_reason text,
  created_at timestamptz not null default now(),
  decided_at timestamptz,
  decided_by uuid
);

-- The business already in the database is the first company. Its id is fixed so
-- running this file again finds the same row.
insert into public.companies (id, name, status, decided_at)
select '00000000-0000-4000-8000-000000000001',
       coalesce((select business_name from public.settings limit 1), 'Wendish Global Limited'),
       'active', now()
where not exists (select 1 from public.companies);

-- People who run the platform itself: they approve companies and bring in prices.
create table if not exists public.platform_admins (
  user_id uuid primary key references auth.users(id) on delete cascade,
  created_at timestamptz not null default now()
);


-- 2. EVERY SIGN-IN BELONGS TO ONE COMPANY ------------------------------------

alter table public.app_users add column if not exists company_id uuid references public.companies(id);
alter table public.app_users disable trigger user;
update public.app_users set company_id = '00000000-0000-4000-8000-000000000001' where company_id is null;
alter table public.app_users enable trigger user;
alter table public.app_users alter column company_id set not null;
create index if not exists app_users_company on public.app_users (company_id);

-- While there is only one company, a sign-in created without naming its company
-- (as the app did before this file) belongs to that company. Once a second
-- company exists, the company must be named.
create or replace function public.app_users_default_company()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if new.company_id is null and (select count(*) from public.companies) = 1 then
    select id into new.company_id from public.companies;
  end if;
  return new;
end;
$$;

drop trigger if exists app_users_default_company on public.app_users;
create trigger app_users_default_company before insert on public.app_users
  for each row execute function public.app_users_default_company();

-- The first company's owner and admins run the platform. Added once, only while the list is empty.
insert into public.platform_admins (user_id)
select u.user_id from public.app_users u
where u.company_id = '00000000-0000-4000-8000-000000000001' and u.role in ('owner', 'admin') and u.active
  and not exists (select 1 from public.platform_admins);


-- 3. WHO AM I ----------------------------------------------------------------
-- SECURITY DEFINER lets these read app_users and companies without being
-- blocked by those tables' own rules.

-- The company this sign-in belongs to, whatever its status. Used to show
-- "waiting for approval" to a company that cannot see anything else yet.
create or replace function public.my_company_id()
returns uuid language sql stable security definer set search_path = '' as $$
  select u.company_id from public.app_users u where u.user_id = (select auth.uid());
$$;

-- The company whose records this sign-in may use: the person is switched on
-- and the company is approved. Null otherwise, which matches no record at all.
create or replace function public.current_company_id()
returns uuid language sql stable security definer set search_path = '' as $$
  select u.company_id
  from public.app_users u
  join public.companies c on c.id = u.company_id
  where u.user_id = (select auth.uid()) and u.active and c.status = 'active';
$$;

create or replace function public.is_platform_admin()
returns boolean language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.platform_admins p where p.user_id = (select auth.uid()));
$$;

create or replace function public.is_app_user()
returns boolean language sql stable security definer set search_path = '' as $$
  select exists (
    select 1
    from public.app_users u
    join public.companies c on c.id = u.company_id
    where u.user_id = (select auth.uid()) and u.active and c.status = 'active'
  );
$$;

create or replace function public.is_manager()
returns boolean language sql stable security definer set search_path = '' as $$
  select exists (
    select 1
    from public.app_users u
    join public.companies c on c.id = u.company_id
    where u.user_id = (select auth.uid()) and u.active and c.status = 'active'
      and u.role in ('owner', 'admin')
  );
$$;

create or replace function public.has_access(p_feature text)
returns boolean language sql stable security definer set search_path = '' as $$
  select exists (
    select 1
    from public.app_users u
    join public.companies c on c.id = u.company_id
    where u.user_id = (select auth.uid()) and u.active and c.status = 'active'
      and (u.role in ('owner', 'admin') or p_feature = any (u.permissions))
  );
$$;

grant execute on function public.my_company_id() to authenticated;
grant execute on function public.current_company_id() to authenticated;
grant execute on function public.is_platform_admin() to authenticated;


-- 4. COMPANY_ID ON EVERY BUSINESS TABLE --------------------------------------
-- New rows take the signed-in person's company by themselves, so the app does
-- not have to send it. The "_company" rule is restrictive: it is applied on top
-- of every rule a table already has, so nothing that was refused before becomes
-- allowed, and anything outside the person's own company is now refused too.

do $$
declare
  t text;
  tenant_tables text[] := array[
    'settings', 'parties', 'minerals', 'mineral_prices', 'ore_purchases', 'lots', 'lot_outputs',
    'stock_adjustments', 'sales', 'sale_items', 'investments', 'investment_lots', 'dividends',
    'invoices', 'invoice_items', 'payments', 'expenses', 'attachments', 'staff', 'salary_payments',
    'labour_entries', 'capital_spend'
  ];
begin
  foreach t in array tenant_tables loop
    execute format('alter table public.%I add column if not exists company_id uuid references public.companies(id)', t);
    -- Filing existing records under the first company is not a change anyone made:
    -- it must not appear in the activity history or move any "last updated" time.
    execute format('alter table public.%I disable trigger user', t);
    execute format('update public.%I set company_id = %L where company_id is null', t, '00000000-0000-4000-8000-000000000001');
    execute format('alter table public.%I enable trigger user', t);
    execute format('alter table public.%I alter column company_id set default public.current_company_id()', t);
    execute format('alter table public.%I alter column company_id set not null', t);
    execute format('create index if not exists %I on public.%I (company_id)', t || '_company', t);
    execute format('alter table public.%I enable row level security', t);
    execute format('drop policy if exists %I on public.%I', t || '_company', t);
    execute format(
      'create policy %I on public.%I as restrictive for all to authenticated
       using (company_id = (select public.current_company_id()))
       with check (company_id = (select public.current_company_id()))',
      t || '_company', t);
  end loop;
end;
$$;

-- The activity history. Platform work (no company) leaves company_id empty,
-- and an empty one is shown to no company.
alter table public.audit_log add column if not exists company_id uuid references public.companies(id);
update public.audit_log set company_id = '00000000-0000-4000-8000-000000000001' where company_id is null;
create index if not exists audit_log_company on public.audit_log (company_id);

drop policy if exists audit_log_company on public.audit_log;
create policy audit_log_company on public.audit_log
  as restrictive for all to authenticated
  using (company_id = (select public.current_company_id()))
  with check (company_id = (select public.current_company_id()));

-- Each history entry is filed under the company of the record it is about.
create or replace function public.audit_row()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  rid text;
  doc jsonb;
begin
  if tg_op = 'DELETE' then
    doc := to_jsonb(old);
  else
    doc := to_jsonb(new);
  end if;
  rid := doc ->> 'id';

  insert into public.audit_log (table_name, row_id, action, old_data, new_data, company_id)
  values (
    tg_table_name,
    rid,
    lower(tg_op),
    case when tg_op in ('UPDATE', 'DELETE') then to_jsonb(old) end,
    case when tg_op in ('INSERT', 'UPDATE') then to_jsonb(new) end,
    coalesce((doc ->> 'company_id')::uuid, public.current_company_id())
  );

  if tg_op = 'DELETE' then
    return old;
  end if;
  return new;
end;
$$;


-- 5. SETTINGS: ONE ROW PER COMPANY -------------------------------------------
-- The table was built as a single row, keyed on a column that is always true.
-- That column stays (the app asks for "the row where id is true" and the
-- company rule above narrows that to the person's own), but it can no longer
-- be the key.

do $$
declare
  pk text;
begin
  select c.conname into pk
  from pg_constraint c
  where c.conrelid = 'public.settings'::regclass and c.contype = 'p';
  if pk is not null and not exists (
    select 1 from pg_constraint c
    join pg_attribute a on a.attrelid = c.conrelid and a.attnum = any (c.conkey)
    where c.conrelid = 'public.settings'::regclass and c.contype = 'p' and a.attname = 'company_id'
  ) then
    execute format('alter table public.settings drop constraint %I', pk);
    pk := null;
  end if;
  if pk is null then
    alter table public.settings add constraint settings_pkey primary key (company_id);
  end if;
end;
$$;


-- 6. NUMBERS AND NAMES ARE UNIQUE PER COMPANY --------------------------------
-- Two companies can both have GDS-2026-0001, and both can have "Iron ore".

do $$
declare
  r record;
begin
  for r in
    select * from (values
      ('minerals', 'name', 'minerals_name_key'),
      ('ore_purchases', 'purchase_no', 'ore_purchases_purchase_no_key'),
      ('lots', 'lot_no', 'lots_lot_no_key'),
      ('sales', 'sale_no', 'sales_sale_no_key'),
      ('investments', 'investment_no', 'investments_investment_no_key'),
      ('invoices', 'invoice_no', 'invoices_invoice_no_key'),
      ('payments', 'receipt_no', 'payments_receipt_no_key')
    ) as v(tbl, col, old_name)
  loop
    execute format('alter table public.%I drop constraint if exists %I', r.tbl, r.old_name);
    if not exists (select 1 from pg_constraint where conname = r.tbl || '_company_' || r.col || '_key') then
      execute format('alter table public.%I add constraint %I unique (company_id, %I)', r.tbl, r.tbl || '_company_' || r.col || '_key', r.col);
    end if;
  end loop;
end;
$$;

-- Number counters: one run of numbers per company.
alter table public.doc_counters add column if not exists company_id uuid references public.companies(id);
update public.doc_counters set company_id = '00000000-0000-4000-8000-000000000001' where company_id is null;
alter table public.doc_counters alter column company_id set not null;

do $$
begin
  if not exists (
    select 1 from pg_constraint c
    join pg_attribute a on a.attrelid = c.conrelid and a.attnum = any (c.conkey)
    where c.conrelid = 'public.doc_counters'::regclass and c.contype = 'p' and a.attname = 'company_id'
  ) then
    alter table public.doc_counters drop constraint if exists doc_counters_pkey;
    alter table public.doc_counters add constraint doc_counters_pkey primary key (company_id, prefix, year);
  end if;
end;
$$;

-- The next number for a company, e.g. GDS-2026-0001.
create or replace function public.next_doc_no(p_prefix text, p_company uuid)
returns text
language plpgsql
security definer
set search_path = ''
as $$
declare
  y int := extract(year from (now() at time zone 'Africa/Lagos'))::int;
  n int;
begin
  if p_company is null then
    raise exception 'This record has no company, so it cannot be numbered.';
  end if;

  insert into public.doc_counters (company_id, prefix, year, last_no)
  values (p_company, p_prefix, y, 1)
  on conflict (company_id, prefix, year)
  do update set last_no = public.doc_counters.last_no + 1
  returning last_no into n;

  return p_prefix || '-' || y || '-' || lpad(n::text, 4, '0');
end;
$$;

-- The old one-argument form, kept so nothing that still calls it breaks.
create or replace function public.next_doc_no(p_prefix text)
returns text
language sql
security definer
set search_path = ''
as $$
  select public.next_doc_no(p_prefix, public.current_company_id());
$$;

-- Only the numbering triggers below may call these; nobody can use up another company's numbers.
revoke execute on function public.next_doc_no(text, uuid) from public, anon, authenticated;
revoke execute on function public.next_doc_no(text) from public, anon, authenticated;

create or replace function public.assign_doc_no()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  case tg_table_name
    when 'lots' then
      if new.lot_no is null then
        new.lot_no := public.next_doc_no('GDS', new.company_id);
      end if;
    when 'ore_purchases' then
      if new.purchase_no is null then
        new.purchase_no := public.next_doc_no('PUR', new.company_id);
      end if;
    when 'sales' then
      if new.sale_no is null then
        new.sale_no := public.next_doc_no('SAL', new.company_id);
      end if;
    when 'investments' then
      if new.investment_no is null then
        new.investment_no := public.next_doc_no('INVST', new.company_id);
      end if;
    when 'invoices' then
      if new.invoice_no is null then
        new.invoice_no := public.next_doc_no('INV', new.company_id);
      end if;
  end case;
  return new;
end;
$$;

create or replace function public.assign_receipt_no()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if new.receipt_no is null then
    new.receipt_no := public.next_doc_no('RCT', new.company_id);
  end if;
  return new;
end;
$$;


-- 7. STAFF ACCESS STAYS INSIDE THE COMPANY -----------------------------------

-- A person always sees their own access record (even while their company waits
-- for approval). Managers see and change only their own company's people.
drop policy if exists app_users_company on public.app_users;
create policy app_users_company on public.app_users
  as restrictive for all to authenticated
  using (user_id = (select auth.uid()) or company_id = (select public.current_company_id()))
  with check (company_id = (select public.current_company_id()));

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

  -- The server's own key (no signed-in person) is trusted: it creates sign-ins.
  if (select auth.uid()) is null then
    return new;
  end if;

  if new.company_id is distinct from old.company_id then
    raise exception 'A person cannot be moved to another company.';
  end if;

  select role into actor_role
  from public.app_users
  where user_id = (select auth.uid()) and active and company_id = old.company_id;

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


-- 8. COMPANIES: WHO SEES THEM, AND APPROVAL ----------------------------------

alter table public.companies enable row level security;
alter table public.platform_admins enable row level security;

-- A company's people see their own company (so a waiting one can be told it is
-- waiting). Platform admins see them all. Nobody changes a company directly:
-- changes go through the functions below.
drop policy if exists companies_read on public.companies;
create policy companies_read on public.companies
  for select to authenticated
  using (id = (select public.my_company_id()) or (select public.is_platform_admin()));

drop policy if exists platform_admins_read_self on public.platform_admins;
create policy platform_admins_read_self on public.platform_admins
  for select to authenticated
  using (user_id = (select auth.uid()));

grant select on public.companies to authenticated;
grant select on public.platform_admins to authenticated;

-- The server (registration, and creating sign-ins) works with its secret key.
do $$
begin
  if exists (select 1 from pg_roles where rolname = 'service_role') then
    grant select, insert, update on public.companies to service_role;
    grant select, insert, update, delete on public.platform_admins to service_role;
  end if;
end;
$$;

-- What a company needs before its first sign-in is useful: its settings row
-- and the starting list of minerals. Does nothing where they already exist.
create or replace function public.provision_company(p_company uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_name text;
begin
  select name into v_name from public.companies where id = p_company;
  if not found then
    raise exception 'Company not found.';
  end if;

  insert into public.settings (company_id, business_name)
  values (p_company, v_name)
  on conflict (company_id) do nothing;

  if not exists (select 1 from public.minerals where company_id = p_company) then
    insert into public.minerals (company_id, name, symbol, can_be_input, can_be_output, is_waste)
    values
      (p_company, 'Mixed ore', null, true, false, false),
      (p_company, 'Iron ore', 'Fe', true, true, false),
      (p_company, 'Tin (cassiterite)', 'Sn', true, true, false),
      (p_company, 'Columbite', 'Nb', true, true, false),
      (p_company, 'Tantalite', 'Ta', true, true, false),
      (p_company, 'Ilmenite', 'Ti', false, true, false),
      (p_company, 'Rutile', 'Ti', false, true, false),
      (p_company, 'Zircon', 'Zr', false, true, false),
      (p_company, 'Monazite', null, true, true, false),
      (p_company, 'Copper', 'Cu', true, true, false),
      (p_company, 'Lead', 'Pb', true, true, false),
      (p_company, 'Zinc', 'Zn', true, true, false),
      (p_company, 'Wolframite', 'W', true, true, false),
      (p_company, 'Tailings (waste)', null, false, true, true);
  end if;
end;
$$;

revoke execute on function public.provision_company(uuid) from public, anon, authenticated;

-- Approve, reject, suspend or bring back a company. Platform admins only.
create or replace function public.platform_set_company_status(p_company uuid, p_status text, p_reason text default null)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  if not public.is_platform_admin() then
    raise exception 'Only a platform admin can do this.';
  end if;
  if p_status not in ('active', 'suspended', 'rejected') then
    raise exception 'Unknown status.';
  end if;
  if p_status in ('suspended', 'rejected') and (p_reason is null or length(trim(p_reason)) < 3) then
    raise exception 'Give a reason. The company will see it.';
  end if;
  if p_company = public.my_company_id() and p_status <> 'active' then
    raise exception 'You cannot switch off your own company.';
  end if;

  update public.companies
  set status = p_status,
      status_reason = case when p_status = 'active' then null else trim(p_reason) end,
      decided_at = now(),
      decided_by = (select auth.uid())
  where id = p_company;
  if not found then
    raise exception 'Company not found.';
  end if;

  if p_status = 'active' then
    perform public.provision_company(p_company);
  end if;
end;
$$;

revoke execute on function public.platform_set_company_status(uuid, text, text) from public, anon;
grant execute on function public.platform_set_company_status(uuid, text, text) to authenticated;

-- For the platform page: each company with how many people it has.
create or replace function public.platform_companies()
returns table (
  id uuid, name text, status text, status_reason text, contact_name text, contact_phone text,
  contact_email text, shed_address text, notes text, created_at timestamptz, decided_at timestamptz, people bigint
)
language sql
stable
security definer
set search_path = ''
as $$
  select c.id, c.name, c.status, c.status_reason, c.contact_name, c.contact_phone, c.contact_email,
         c.shed_address, c.notes, c.created_at, c.decided_at,
         (select count(*) from public.app_users u where u.company_id = c.id)
  from public.companies c
  where public.is_platform_admin()
  order by (c.status = 'pending') desc, c.created_at desc;
$$;

revoke execute on function public.platform_companies() from public, anon;
grant execute on function public.platform_companies() to authenticated;


-- 9. WORLD PRICES ARE THE PLATFORM'S -----------------------------------------
-- They are the same for every company, so one company's manager must not be
-- able to change what every other company sees.

do $$
begin
  if to_regclass('public.market_prices') is not null then
    drop policy if exists market_prices_insert on public.market_prices;
    create policy market_prices_insert on public.market_prices
      for insert to authenticated with check (public.is_platform_admin());

    drop policy if exists market_prices_update on public.market_prices;
    create policy market_prices_update on public.market_prices
      for update to authenticated using (public.is_platform_admin()) with check (public.is_platform_admin());
  end if;
end;
$$;

notify pgrst, 'reload schema';
