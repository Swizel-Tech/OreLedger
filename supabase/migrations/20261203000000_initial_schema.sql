
-- ============================================================================
-- Wendish Global Limited — tin shed ERP (OreLedger codebase) — initial schema
-- Supabase PostgreSQL migration. Run once in the Supabase SQL editor.
--
-- Business rules (ED, 3 Dec 2026):
--   * Separation fee = rate per tonne x net tonnes put through separation.
--   * Company buy-out of separated minerals: the separation fee is DEDUCTED
--     from what the company pays the customer (the ED can waive it per lot).
--   * A customer can sell raw ore to the company without separation (raw_buyout).
--   * No grade testing after separation; grade is only noted at intake.
--   * Investments are flexible (fixed or profit share, weekly/monthly/at maturity)
--     and every investment gets an invoice.
--
-- Principles:
--   * Nothing is hard-deleted through the application API.
--   * Rows are voided using voided_at and void_reason.
--   * Inserts, updates and deletes are recorded in audit_log.
--   * Historical transaction prices are preserved.
--   * Only users registered in app_users can access business data.
--   * Role-based permissions will be enforced at the application/policy level.
-- ============================================================================


-- ============================================================================
-- 1. ENUM TYPES
-- ============================================================================

create type party_role as enum ('customer', 'supplier', 'buyer', 'investor');
create type lot_source as enum ('customer', 'own_purchase');
-- separation_fee : customer pays the separation fee and takes the outputs
-- company_buyout : company buys the separated outputs; fee deducted from the payout
-- raw_buyout     : company buys the ore as delivered, no separation
-- company_own    : the ED's own ore; outputs go straight to stock
create type lot_settlement as enum ('separation_fee', 'company_buyout', 'raw_buyout', 'company_own');
create type lot_status as enum ('received', 'processing', 'separated', 'settled', 'closed', 'void');
create type output_destination as enum ('returned_to_customer', 'company_stock', 'discarded');
create type invoice_kind as enum ('separation_fee', 'buyout_settlement', 'raw_purchase', 'sale', 'investment', 'investor_statement', 'custom');
create type invoice_status as enum ('draft', 'issued', 'part_paid', 'paid', 'void');
create type payment_direction as enum ('in', 'out');
create type return_type as enum ('fixed_rate', 'profit_share');
create type payout_frequency as enum ('weekly', 'monthly', 'at_maturity');
create type rate_period as enum ('per_week', 'per_month', 'per_annum', 'whole_term');
create type investment_status as enum ('active', 'matured', 'closed', 'void');
create type dividend_status as enum ('due', 'paid', 'void');
create type price_side as enum ('buy', 'sell');


-- ============================================================================
-- 2. ACCESS CONTROL
-- ============================================================================

create table public.app_users (
  user_id uuid primary key references auth.users(id) on delete cascade,
  full_name text not null,
  role text not null default 'owner'
    check (role in ('owner', 'admin', 'clerk')),
  created_at timestamptz not null default now()
);

-- SECURITY DEFINER allows this helper to check app_users without
-- being blocked by app_users' own RLS policies.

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
  );
$$;

revoke all on function public.is_app_user() from public;
grant execute on function public.is_app_user() to authenticated;


-- ============================================================================
-- 3. HELPER FUNCTIONS
-- ============================================================================

create or replace function public.set_updated_at()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  new.updated_at := now();
  return new;
end;
$$;


-- Document counters

create table public.doc_counters (
  prefix text not null,
  year int not null,
  last_no int not null default 0,
  primary key (prefix, year)
);


-- Generates document numbers such as LOT-2026-0001.

create or replace function public.next_doc_no(p_prefix text)
returns text
language plpgsql
security definer
set search_path = ''
as $$
declare
  y int := extract(year from (now() at time zone 'Africa/Lagos'))::int;
  n int;
begin
  insert into public.doc_counters (prefix, year, last_no)
  values (p_prefix, y, 1)
  on conflict (prefix, year)
  do update set last_no = public.doc_counters.last_no + 1
  returning last_no into n;

  return p_prefix || '-' || y || '-' || lpad(n::text, 4, '0');
end;
$$;

revoke execute on function public.next_doc_no(text) from public, anon, authenticated;


-- ============================================================================
-- 4. BUSINESS SETTINGS
-- ============================================================================

create table public.settings (
  id boolean primary key default true check (id),
  business_name text not null default 'Wendish Global Limited',
  legal_name text,
  rc_number text,
  address text,
  phone text,
  email text,
  bank_name text,
  account_name text,
  account_number text,
  default_separation_rate_per_tonne numeric(14,2) not null default 0
    check (default_separation_rate_per_tonne >= 0),
  weight_tolerance_pct numeric(5,2) not null default 5
    check (weight_tolerance_pct between 0 and 100),
  invoice_footer text,
  updated_at timestamptz not null default now()
);

insert into public.settings (id) values (true);


-- ============================================================================
-- 5. MASTER DATA
-- ============================================================================

create table public.parties (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  roles party_role[] not null default '{}',
  phone text,
  email text,
  address text,
  notes text,
  is_active boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  created_by uuid default auth.uid()
);

create table public.minerals (
  id uuid primary key default gen_random_uuid(),
  name text not null unique,
  symbol text,
  can_be_input boolean not null default false,
  can_be_output boolean not null default true,
  is_waste boolean not null default false,
  notes text,
  is_active boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table public.mineral_prices (
  id uuid primary key default gen_random_uuid(),
  mineral_id uuid not null references public.minerals(id),
  side price_side not null,
  price_per_kg numeric(14,2) not null check (price_per_kg >= 0),
  effective_from date not null default current_date,
  notes text,
  created_at timestamptz not null default now(),
  created_by uuid default auth.uid()
);

create index on public.mineral_prices (mineral_id, side, effective_from desc);


-- ============================================================================
-- 6. ORE PURCHASES
-- ============================================================================

create table public.ore_purchases (
  id uuid primary key default gen_random_uuid(),
  purchase_no text unique,
  purchase_date date not null default current_date,
  supplier_id uuid references public.parties(id),
  site_location text,
  mineral_id uuid not null references public.minerals(id),
  quantity_kg numeric(14,3) not null check (quantity_kg > 0),
  purchase_amount numeric(14,2) not null check (purchase_amount >= 0),
  transport_cost numeric(14,2) not null default 0 check (transport_cost >= 0),
  other_costs numeric(14,2) not null default 0 check (other_costs >= 0),
  notes text,
  voided_at timestamptz,
  void_reason text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  created_by uuid default auth.uid()
);


-- ============================================================================
-- 7. LOTS / TRUCKLOADS
-- ============================================================================

create table public.lots (
  id uuid primary key default gen_random_uuid(),
  lot_no text unique,
  arrival_date date not null default current_date,
  source lot_source not null,
  settlement lot_settlement,
  customer_id uuid references public.parties(id),
  purchase_id uuid references public.ore_purchases(id),
  truck_plate text,
  driver_name text,
  driver_phone text,
  input_mineral_id uuid not null references public.minerals(id),
  gross_kg numeric(14,3) not null check (gross_kg > 0),
  tare_kg numeric(14,3) not null default 0 check (tare_kg >= 0),
  net_kg numeric(14,3) generated always as (gross_kg - tare_kg) stored,
  input_grade_pct numeric(5,2) check (input_grade_pct between 0 and 100),
  input_grade_note text,
  -- Separation fee: rate per tonne x net tonnes in. Not charged on raw buy-outs
  -- or the ED's own ore, or when the ED waives it.
  separation_rate_per_tonne numeric(14,2) not null default 0
    check (separation_rate_per_tonne >= 0),
  separation_fee_waived boolean not null default false,
  separation_fee numeric(14,2) generated always as (
    case
      when separation_fee_waived or settlement in ('raw_buyout', 'company_own') then 0
      else round((gross_kg - tare_kg) / 1000.0 * separation_rate_per_tonne, 2)
    end
  ) stored,
  -- Raw buy-out: price per kg the company pays for the ore as delivered.
  raw_price_per_kg numeric(14,2) check (raw_price_per_kg >= 0),
  raw_buy_amount numeric(14,2) generated always as (
    round((gross_kg - tare_kg) * coalesce(raw_price_per_kg, 0), 2)
  ) stored,
  separated_on date,
  status lot_status not null default 'received',
  notes text,
  voided_at timestamptz,
  void_reason text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  created_by uuid default auth.uid(),

  constraint lots_net_positive check (gross_kg > tare_kg),
  constraint lots_customer_needs_customer
    check (source <> 'customer' or customer_id is not null),
  constraint lots_customer_settlement
    check (source <> 'customer' or settlement is null
      or settlement in ('separation_fee', 'company_buyout', 'raw_buyout')),
  constraint lots_own_settlement
    check (source <> 'own_purchase' or settlement is null
      or settlement = 'company_own'),
  constraint lots_raw_needs_price
    check (settlement is distinct from 'raw_buyout' or raw_price_per_kg is not null),
  constraint lots_void_reason
    check (voided_at is null or void_reason is not null)
);

create index on public.lots (arrival_date desc);
create index on public.lots (customer_id);
create index on public.lots (status);


-- ============================================================================
-- 8. LOT OUTPUTS / SEPARATION RESULTS
-- ============================================================================

create table public.lot_outputs (
  id uuid primary key default gen_random_uuid(),
  lot_id uuid not null references public.lots(id),
  mineral_id uuid not null references public.minerals(id),
  weight_kg numeric(14,3) not null check (weight_kg > 0),
  destination output_destination not null,
  buy_price_per_kg numeric(14,2) check (buy_price_per_kg >= 0),
  buy_amount numeric(14,2)
    generated always as (round(weight_kg * coalesce(buy_price_per_kg, 0), 2)) stored,
  notes text,
  voided_at timestamptz,
  void_reason text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  created_by uuid default auth.uid()
);

create index on public.lot_outputs (lot_id);
create index on public.lot_outputs (mineral_id);


-- ============================================================================
-- 9. STOCK ADJUSTMENTS
-- ============================================================================

create table public.stock_adjustments (
  id uuid primary key default gen_random_uuid(),
  adj_date date not null default current_date,
  mineral_id uuid not null references public.minerals(id),
  weight_kg numeric(14,3) not null check (weight_kg <> 0),
  reason text not null,
  voided_at timestamptz,
  void_reason text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  created_by uuid default auth.uid()
);


-- ============================================================================
-- 10. SALES
-- ============================================================================

create table public.sales (
  id uuid primary key default gen_random_uuid(),
  sale_no text unique,
  sale_date date not null default current_date,
  buyer_id uuid not null references public.parties(id),
  notes text,
  voided_at timestamptz,
  void_reason text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  created_by uuid default auth.uid()
);

create table public.sale_items (
  id uuid primary key default gen_random_uuid(),
  sale_id uuid not null references public.sales(id),
  mineral_id uuid not null references public.minerals(id),
  lot_id uuid references public.lots(id),
  weight_kg numeric(14,3) not null check (weight_kg > 0),
  grade_pct numeric(5,2) check (grade_pct between 0 and 100),
  price_per_kg numeric(14,2) not null check (price_per_kg >= 0),
  amount numeric(14,2)
    generated always as (round(weight_kg * price_per_kg, 2)) stored,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index on public.sale_items (sale_id);


-- ============================================================================
-- 11. INVESTMENTS
-- ============================================================================

create table public.investments (
  id uuid primary key default gen_random_uuid(),
  investment_no text unique,
  investor_id uuid not null references public.parties(id),
  amount numeric(14,2) not null check (amount > 0),
  start_date date not null,
  end_date date,
  purpose text,
  return_type return_type not null,
  rate_pct numeric(7,3) check (rate_pct >= 0),
  rate_period rate_period,
  profit_share_pct numeric(5,2) check (profit_share_pct between 0 and 100),
  payout_frequency payout_frequency not null,
  status investment_status not null default 'active',
  notes text,
  voided_at timestamptz,
  void_reason text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  created_by uuid default auth.uid(),

  constraint investments_dates
    check (end_date is null or end_date > start_date),
  constraint investments_fixed
    check (return_type <> 'fixed_rate' or (rate_pct is not null and rate_period is not null)),
  constraint investments_share
    check (return_type <> 'profit_share' or profit_share_pct is not null)
);

create table public.investment_lots (
  investment_id uuid not null references public.investments(id),
  lot_id uuid not null references public.lots(id),
  allocated_amount numeric(14,2) check (allocated_amount >= 0),
  created_at timestamptz not null default now(),
  primary key (investment_id, lot_id)
);

create table public.dividends (
  id uuid primary key default gen_random_uuid(),
  investment_id uuid not null references public.investments(id),
  period_start date not null,
  period_end date not null,
  due_date date not null,
  amount_due numeric(14,2) not null check (amount_due >= 0),
  status dividend_status not null default 'due',
  notes text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint dividends_period check (period_end >= period_start)
);

create index on public.dividends (due_date);


-- ============================================================================
-- 12. INVOICES
-- ============================================================================

create table public.invoices (
  id uuid primary key default gen_random_uuid(),
  invoice_no text unique,
  kind invoice_kind not null,
  party_id uuid not null references public.parties(id),
  lot_id uuid references public.lots(id),
  sale_id uuid references public.sales(id),
  investment_id uuid references public.investments(id),
  issue_date date not null default current_date,
  due_date date,
  status invoice_status not null default 'draft',
  notes text,
  voided_at timestamptz,
  void_reason text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  created_by uuid default auth.uid()
);

create index on public.invoices (party_id);

create table public.invoice_items (
  id uuid primary key default gen_random_uuid(),
  invoice_id uuid not null references public.invoices(id),
  sort_order int not null default 0,
  description text not null,
  quantity numeric(14,3) not null default 1 check (quantity > 0),
  unit text,
  unit_price numeric(14,2) not null check (unit_price >= 0),
  amount numeric(14,2)
    generated always as (round(quantity * unit_price, 2)) stored,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index on public.invoice_items (invoice_id);


-- ============================================================================
-- 13. PAYMENTS
-- ============================================================================

create table public.payments (
  id uuid primary key default gen_random_uuid(),
  payment_date date not null default current_date,
  direction payment_direction not null,
  party_id uuid references public.parties(id),
  amount numeric(14,2) not null check (amount > 0),
  method text check (method in ('transfer', 'cash', 'pos', 'cheque', 'other')),
  reference text,
  invoice_id uuid references public.invoices(id),
  lot_id uuid references public.lots(id),
  sale_id uuid references public.sales(id),
  purchase_id uuid references public.ore_purchases(id),
  investment_id uuid references public.investments(id),
  dividend_id uuid references public.dividends(id),
  notes text,
  voided_at timestamptz,
  void_reason text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  created_by uuid default auth.uid()
);

create index on public.payments (payment_date desc);
create index on public.payments (invoice_id);


-- ============================================================================
-- 14. EXPENSES
-- ============================================================================

create table public.expenses (
  id uuid primary key default gen_random_uuid(),
  expense_date date not null default current_date,
  category text not null,
  description text,
  amount numeric(14,2) not null check (amount > 0),
  lot_id uuid references public.lots(id),
  paid_to text,
  voided_at timestamptz,
  void_reason text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  created_by uuid default auth.uid()
);


-- ============================================================================
-- 15. ATTACHMENTS
-- ============================================================================

create table public.attachments (
  id uuid primary key default gen_random_uuid(),
  entity_table text not null,
  entity_id uuid not null,
  storage_path text not null,
  caption text,
  created_at timestamptz not null default now(),
  created_by uuid default auth.uid()
);

create index on public.attachments (entity_table, entity_id);


-- ============================================================================
-- 16. AUDIT LOG
-- ============================================================================

create table public.audit_log (
  id bigint generated always as identity primary key,
  at timestamptz not null default now(),
  actor uuid default auth.uid(),
  table_name text not null,
  row_id text,
  action text not null,
  old_data jsonb,
  new_data jsonb
);

create index on public.audit_log (table_name, row_id);

create or replace function public.audit_row()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  rid text;
begin
  if tg_op = 'DELETE' then
    rid := to_jsonb(old) ->> 'id';
  else
    rid := to_jsonb(new) ->> 'id';
  end if;

  insert into public.audit_log (
    table_name,
    row_id,
    action,
    old_data,
    new_data
  )
  values (
    tg_table_name,
    rid,
    lower(tg_op),
    case when tg_op in ('UPDATE', 'DELETE') then to_jsonb(old) end,
    case when tg_op in ('INSERT', 'UPDATE') then to_jsonb(new) end
  );

  if tg_op = 'DELETE' then
    return old;
  end if;

  return new;
end;
$$;


-- ============================================================================
-- 17. DOCUMENT NUMBERING FUNCTION
-- ============================================================================

-- SECURITY DEFINER is required because next_doc_no execution is revoked
-- from application users. The trigger executes with its owner's privileges.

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
        new.lot_no := public.next_doc_no('LOT');
      end if;

    when 'ore_purchases' then
      if new.purchase_no is null then
        new.purchase_no := public.next_doc_no('PUR');
      end if;

    when 'sales' then
      if new.sale_no is null then
        new.sale_no := public.next_doc_no('SAL');
      end if;

    when 'investments' then
      if new.investment_no is null then
        new.investment_no := public.next_doc_no('INVST');
      end if;

    when 'invoices' then
      if new.invoice_no is null then
        new.invoice_no := public.next_doc_no('INV');
      end if;
  end case;

  return new;
end;
$$;

create trigger lots_no
before insert on public.lots
for each row execute function public.assign_doc_no();

create trigger ore_purchases_no
before insert on public.ore_purchases
for each row execute function public.assign_doc_no();

create trigger sales_no
before insert on public.sales
for each row execute function public.assign_doc_no();

create trigger investments_no
before insert on public.investments
for each row execute function public.assign_doc_no();

create trigger invoices_no
before insert on public.invoices
for each row execute function public.assign_doc_no();


-- ============================================================================
-- 18. UPDATED_AT, AUDIT AND ROW LEVEL SECURITY
-- ============================================================================

do $$
declare
  t text;

  business_tables text[] := array[
    'settings',
    'parties',
    'minerals',
    'mineral_prices',
    'ore_purchases',
    'lots',
    'lot_outputs',
    'stock_adjustments',
    'sales',
    'sale_items',
    'investments',
    'investment_lots',
    'dividends',
    'invoices',
    'invoice_items',
    'payments',
    'expenses',
    'attachments'
  ];

begin
  foreach t in array business_tables loop

    -- Updated-at triggers where the column exists.

    if exists (
      select 1
      from information_schema.columns
      where table_schema = 'public'
        and table_name = t
        and column_name = 'updated_at'
    ) then

      execute format(
        'create trigger %I before update on public.%I
         for each row execute function public.set_updated_at()',
        t || '_updated_at',
        t
      );

    end if;

    -- Audit triggers.

    execute format(
      'create trigger %I after insert or update or delete on public.%I
       for each row execute function public.audit_row()',
      t || '_audit',
      t
    );

    -- Enable RLS.

    execute format(
      'alter table public.%I enable row level security',
      t
    );

    -- Read access.

    execute format(
      'create policy %I on public.%I
       for select to authenticated
       using (public.is_app_user())',
      t || '_read',
      t
    );

    -- Insert access.

    execute format(
      'create policy %I on public.%I
       for insert to authenticated
       with check (public.is_app_user())',
      t || '_insert',
      t
    );

    -- Update access.

    execute format(
      'create policy %I on public.%I
       for update to authenticated
       using (public.is_app_user())
       with check (public.is_app_user())',
      t || '_update',
      t
    );

    -- Intentionally no DELETE policy.

  end loop;
end;
$$;


-- Settings is a single-row table.
-- Remove the normal insert policy after the initial seed.

drop policy settings_insert on public.settings;


-- App users: users can read only their own profile.

alter table public.app_users enable row level security;

create policy app_users_read_self
on public.app_users
for select
to authenticated
using (user_id = (select auth.uid()));


-- Audit log: application users can read audit records.

alter table public.audit_log enable row level security;

create policy audit_log_read
on public.audit_log
for select
to authenticated
using (public.is_app_user());


-- Document counters: no direct API policies.
-- They are accessed through the protected numbering function.

alter table public.doc_counters enable row level security;


-- ============================================================================
-- 19. VIEWS
-- ============================================================================

-- Lot weight check.

create view public.lot_weight_check
with (security_invoker = true)
as
select
  l.id as lot_id,
  l.lot_no,
  l.status,
  l.net_kg,

  coalesce(o.minerals_kg, 0) as minerals_kg,
  coalesce(o.waste_kg, 0) as waste_kg,

  coalesce(o.minerals_kg, 0) + coalesce(o.waste_kg, 0)
    as accounted_kg,

  l.net_kg
    - coalesce(o.minerals_kg, 0)
    - coalesce(o.waste_kg, 0)
    as variance_kg,

  round(
    100 * (
      l.net_kg
      - coalesce(o.minerals_kg, 0)
      - coalesce(o.waste_kg, 0)
    ) / l.net_kg,
    2
  ) as variance_pct,

  round(
    100 * coalesce(o.minerals_kg, 0) / l.net_kg,
    2
  ) as recovery_pct,

  case
    when l.status in ('received', 'processing') then null
    else
      abs(
        l.net_kg
        - coalesce(o.minerals_kg, 0)
        - coalesce(o.waste_kg, 0)
      ) / l.net_kg * 100
      > (select weight_tolerance_pct from public.settings)
  end as flagged

from public.lots l

left join (
  select
    lo.lot_id,

    sum(lo.weight_kg)
      filter (where not m.is_waste) as minerals_kg,

    sum(lo.weight_kg)
      filter (where m.is_waste) as waste_kg

  from public.lot_outputs lo

  join public.minerals m
    on m.id = lo.mineral_id

  where lo.voided_at is null

  group by lo.lot_id

) o on o.lot_id = l.id

where l.voided_at is null
  and l.settlement is distinct from 'raw_buyout';


-- Company stock on hand.

create view public.stock_on_hand
with (security_invoker = true)
as
with movements as (

  select
    lo.mineral_id,
    lo.weight_kg as kg

  from public.lot_outputs lo

  join public.lots l
    on l.id = lo.lot_id

  where lo.destination = 'company_stock'
    and lo.voided_at is null
    and l.voided_at is null

  union all

  -- Raw ore bought as delivered
  select
    l.input_mineral_id,
    l.net_kg

  from public.lots l

  where l.settlement = 'raw_buyout'
    and l.voided_at is null

  union all

  select
    si.mineral_id,
    -si.weight_kg

  from public.sale_items si

  join public.sales s
    on s.id = si.sale_id

  where s.voided_at is null

  union all

  select
    mineral_id,
    weight_kg

  from public.stock_adjustments

  where voided_at is null

)

select
  m.id as mineral_id,
  m.name,
  coalesce(sum(mv.kg), 0) as on_hand_kg

from public.minerals m

left join movements mv
  on mv.mineral_id = m.id

where m.is_waste = false

group by m.id, m.name;


-- What each lot is worth to each side.
--   separation_fee : customer owes the fee
--   company_buyout : company owes outputs value minus the fee
--   raw_buyout     : company owes the raw ore value

create view public.lot_settlement_summary
with (security_invoker = true)
as
select
  l.id as lot_id,
  l.lot_no,
  l.settlement,
  l.customer_id,
  l.net_kg,
  round(l.net_kg / 1000.0, 3) as net_tonnes,
  l.separation_rate_per_tonne,
  l.separation_fee_waived,
  l.separation_fee,

  case
    when l.settlement = 'company_buyout' then coalesce(o.outputs_value, 0)
    when l.settlement = 'raw_buyout' then l.raw_buy_amount
    else 0
  end as purchase_value,

  case
    when l.settlement = 'separation_fee' then l.separation_fee
    else 0
  end as customer_owes,

  case
    when l.settlement = 'company_buyout' then coalesce(o.outputs_value, 0) - l.separation_fee
    when l.settlement = 'raw_buyout' then l.raw_buy_amount
    else 0
  end as company_owes

from public.lots l

left join (
  select
    lot_id,
    sum(buy_amount) as outputs_value
  from public.lot_outputs
  where voided_at is null
  group by lot_id
) o on o.lot_id = l.id

where l.voided_at is null;


-- Invoice totals and balances.

create view public.invoice_balances
with (security_invoker = true)
as
select
  i.id as invoice_id,
  i.invoice_no,
  i.kind,
  i.party_id,
  i.status,

  coalesce(it.total, 0) as total,
  coalesce(p.paid, 0) as paid,

  coalesce(it.total, 0) - coalesce(p.paid, 0) as balance

from public.invoices i

left join (
  select
    invoice_id,
    sum(amount) as total
  from public.invoice_items
  group by invoice_id
) it on it.invoice_id = i.id

left join (
  select
    invoice_id,
    sum(amount) as paid
  from public.payments
  where voided_at is null
  group by invoice_id
) p on p.invoice_id = i.id

where i.voided_at is null;


-- ============================================================================
-- 20. PRIVATE STORAGE BUCKET
-- ============================================================================

insert into storage.buckets (id, name, public)
values ('attachments', 'attachments', false)
on conflict (id) do nothing;


create policy attachments_bucket_read
on storage.objects
for select
to authenticated
using (
  bucket_id = 'attachments'
  and public.is_app_user()
);


create policy attachments_bucket_insert
on storage.objects
for insert
to authenticated
with check (
  bucket_id = 'attachments'
  and public.is_app_user()
);


-- ============================================================================
-- 21. STARTING MINERAL LIST
-- ============================================================================

insert into public.minerals (
  name,
  symbol,
  can_be_input,
  can_be_output,
  is_waste
)
values

  ('Mixed ore', null, true, false, false),
  ('Iron ore', 'Fe', true, true, false),
  ('Tin (cassiterite)', 'Sn', true, true, false),
  ('Columbite', 'Nb', true, true, false),
  ('Tantalite', 'Ta', true, true, false),
  ('Ilmenite', 'Ti', false, true, false),
  ('Rutile', 'Ti', false, true, false),
  ('Zircon', 'Zr', false, true, false),
  ('Monazite', null, false, true, false),
  ('Copper', 'Cu', true, true, false),
  ('Lead', 'Pb', true, true, false),
  ('Zinc', 'Zn', true, true, false),
  ('Wolframite', 'W', true, true, false),
  ('Tailings (waste)', null, false, true, true);


-- ============================================================================
-- END OF ORELEDGER INITIAL SCHEMA
-- ============================================================================
