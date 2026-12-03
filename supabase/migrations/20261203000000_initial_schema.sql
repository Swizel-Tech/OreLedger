-- ============================================================================
-- OreLedger — initial schema
-- Run once in the Supabase SQL editor (or `supabase db push`).
--
-- Principles
--   * Nothing is hard-deleted. Rows are voided (voided_at + void_reason) and
--     there is no DELETE policy, so the API cannot delete anything.
--   * Every insert / update is written to audit_log with who and when.
--   * Prices are stored on each transaction, so later price changes never
--     rewrite history.
--   * Only users listed in app_users can read or write anything.
--   * Plain, well-named tables so the data can migrate to Handswell's
--     in-house ERP later.
-- ============================================================================


-- ---------------------------------------------------------------------------
-- Types
-- ---------------------------------------------------------------------------
create type party_role        as enum ('customer', 'supplier', 'buyer', 'investor');
create type lot_source        as enum ('customer', 'own_purchase');
-- separation_fee : customer pays a flat fee and takes the outputs
-- company_buyout : company buys the outputs; separation cost is absorbed
-- company_own    : the ED's own ore; outputs go straight to stock
create type lot_settlement    as enum ('separation_fee', 'company_buyout', 'company_own');
create type lot_status        as enum ('received', 'processing', 'separated', 'settled', 'closed', 'void');
create type output_destination as enum ('returned_to_customer', 'company_stock', 'discarded');
create type invoice_kind      as enum ('separation_fee', 'buyout_settlement', 'sale', 'investor_statement', 'custom');
create type invoice_status    as enum ('draft', 'issued', 'part_paid', 'paid', 'void');
create type payment_direction as enum ('in', 'out');
create type return_type       as enum ('fixed_rate', 'profit_share');
create type payout_frequency  as enum ('weekly', 'monthly', 'at_maturity');
create type rate_period       as enum ('per_week', 'per_month', 'per_annum', 'whole_term');
create type investment_status as enum ('active', 'matured', 'closed', 'void');
create type dividend_status   as enum ('due', 'paid', 'void');
create type price_side        as enum ('buy', 'sell');

-- ---------------------------------------------------------------------------
-- Access control
-- ---------------------------------------------------------------------------
create table app_users (
  user_id    uuid primary key references auth.users (id) on delete cascade,
  full_name  text not null,
  role       text not null default 'owner' check (role in ('owner', 'admin', 'clerk')),
  created_at timestamptz not null default now()
);

create or replace function is_app_user()
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists (select 1 from public.app_users where user_id = auth.uid());
$$;

-- ---------------------------------------------------------------------------
-- Helpers: updated_at, document numbers
-- ---------------------------------------------------------------------------
create or replace function set_updated_at()
returns trigger language plpgsql as $$
begin
  new.updated_at := now();
  return new;
end $$;

create table doc_counters (
  prefix  text not null,
  year    int  not null,
  last_no int  not null default 0,
  primary key (prefix, year)
);

-- next_doc_no('LOT') -> 'LOT-2026-0001'
create or replace function next_doc_no(p_prefix text)
returns text
language plpgsql
security definer
set search_path = public
as $$
declare
  y int := extract(year from (now() at time zone 'Africa/Lagos'))::int;
  n int;
begin
  insert into doc_counters (prefix, year, last_no) values (p_prefix, y, 1)
  on conflict (prefix, year) do update set last_no = doc_counters.last_no + 1
  returning last_no into n;
  return p_prefix || '-' || y || '-' || lpad(n::text, 4, '0');
end $$;

-- ---------------------------------------------------------------------------
-- Settings (single row) — business details printed on invoices
-- ---------------------------------------------------------------------------
create table settings (
  id                         boolean primary key default true check (id),
  business_name              text not null default 'OreLedger',
  legal_name                 text,
  rc_number                  text,
  address                    text,
  phone                      text,
  email                      text,
  bank_name                  text,
  account_name               text,
  account_number             text,
  default_separation_fee     numeric(14,2) not null default 0 check (default_separation_fee >= 0),
  weight_tolerance_pct       numeric(5,2)  not null default 5 check (weight_tolerance_pct between 0 and 100),
  invoice_footer             text,
  updated_at                 timestamptz not null default now()
);
insert into settings (id) values (true);

-- ---------------------------------------------------------------------------
-- Master data
-- ---------------------------------------------------------------------------
create table parties (
  id          uuid primary key default gen_random_uuid(),
  name        text not null,
  roles       party_role[] not null default '{}',
  phone       text,
  email       text,
  address     text,
  notes       text,
  is_active   boolean not null default true,
  created_at  timestamptz not null default now(),
  updated_at  timestamptz not null default now(),
  created_by  uuid default auth.uid()
);

create table minerals (
  id            uuid primary key default gen_random_uuid(),
  name          text not null unique,
  symbol        text,
  can_be_input  boolean not null default false,  -- can arrive on a truck
  can_be_output boolean not null default true,   -- can come out of separation
  is_waste      boolean not null default false,  -- tailings / waste
  notes         text,
  is_active     boolean not null default true,
  created_at    timestamptz not null default now(),
  updated_at    timestamptz not null default now()
);

-- Reference prices per kg. Transactions copy the price they used.
create table mineral_prices (
  id             uuid primary key default gen_random_uuid(),
  mineral_id     uuid not null references minerals (id),
  side           price_side not null,
  price_per_kg   numeric(14,2) not null check (price_per_kg >= 0),
  effective_from date not null default current_date,
  notes          text,
  created_at     timestamptz not null default now(),
  created_by     uuid default auth.uid()
);
create index on mineral_prices (mineral_id, side, effective_from desc);

-- ---------------------------------------------------------------------------
-- Ore the ED buys himself
-- ---------------------------------------------------------------------------
create table ore_purchases (
  id              uuid primary key default gen_random_uuid(),
  purchase_no     text unique,
  purchase_date   date not null default current_date,
  supplier_id     uuid references parties (id),
  site_location   text,
  mineral_id      uuid not null references minerals (id),
  quantity_kg     numeric(14,3) not null check (quantity_kg > 0),
  purchase_amount numeric(14,2) not null check (purchase_amount >= 0),
  transport_cost  numeric(14,2) not null default 0 check (transport_cost >= 0),
  other_costs     numeric(14,2) not null default 0 check (other_costs >= 0),
  notes           text,
  voided_at       timestamptz,
  void_reason     text,
  created_at      timestamptz not null default now(),
  updated_at      timestamptz not null default now(),
  created_by      uuid default auth.uid()
);

-- ---------------------------------------------------------------------------
-- Lots — one per truckload
-- ---------------------------------------------------------------------------
create table lots (
  id                    uuid primary key default gen_random_uuid(),
  lot_no                text unique,
  arrival_date          date not null default current_date,
  source                lot_source not null,
  settlement            lot_settlement,
  customer_id           uuid references parties (id),
  purchase_id           uuid references ore_purchases (id),
  truck_plate           text,
  driver_name           text,
  driver_phone          text,
  input_mineral_id      uuid not null references minerals (id),
  gross_kg              numeric(14,3) not null check (gross_kg > 0),
  tare_kg               numeric(14,3) not null default 0 check (tare_kg >= 0),
  net_kg                numeric(14,3) generated always as (gross_kg - tare_kg) stored,
  input_grade_pct       numeric(5,2) check (input_grade_pct between 0 and 100),
  input_grade_note      text,
  separation_fee        numeric(14,2) not null default 0 check (separation_fee >= 0),
  separated_on          date,
  status                lot_status not null default 'received',
  notes                 text,
  voided_at             timestamptz,
  void_reason           text,
  created_at            timestamptz not null default now(),
  updated_at            timestamptz not null default now(),
  created_by            uuid default auth.uid(),
  constraint lots_net_positive check (gross_kg > tare_kg),
  constraint lots_customer_needs_customer check (source <> 'customer' or customer_id is not null),
  constraint lots_customer_settlement check (
    source <> 'customer' or settlement is null or settlement in ('separation_fee', 'company_buyout')
  ),
  constraint lots_own_settlement check (
    source <> 'own_purchase' or settlement is null or settlement = 'company_own'
  ),
  -- Buy-outs absorb the separation cost, so no fee is charged on them.
  constraint lots_buyout_no_fee check (settlement is distinct from 'company_buyout' or separation_fee = 0),
  constraint lots_void_reason check (voided_at is null or void_reason is not null)
);
create index on lots (arrival_date desc);
create index on lots (customer_id);
create index on lots (status);

-- What came out of separation
create table lot_outputs (
  id               uuid primary key default gen_random_uuid(),
  lot_id           uuid not null references lots (id),
  mineral_id       uuid not null references minerals (id),
  weight_kg        numeric(14,3) not null check (weight_kg > 0),
  grade_pct        numeric(5,2) check (grade_pct between 0 and 100),
  grade_note       text,
  destination      output_destination not null,
  -- Set when the company buys this output from the customer (buy-out lots)
  buy_price_per_kg numeric(14,2) check (buy_price_per_kg >= 0),
  buy_amount       numeric(14,2) generated always as (round(weight_kg * coalesce(buy_price_per_kg, 0), 2)) stored,
  notes            text,
  voided_at        timestamptz,
  void_reason      text,
  created_at       timestamptz not null default now(),
  updated_at       timestamptz not null default now(),
  created_by       uuid default auth.uid()
);
create index on lot_outputs (lot_id);
create index on lot_outputs (mineral_id);

-- ---------------------------------------------------------------------------
-- Stock movements other than lots and sales
-- ---------------------------------------------------------------------------
create table stock_adjustments (
  id          uuid primary key default gen_random_uuid(),
  adj_date    date not null default current_date,
  mineral_id  uuid not null references minerals (id),
  weight_kg   numeric(14,3) not null check (weight_kg <> 0),  -- + adds, - removes
  reason      text not null,
  voided_at   timestamptz,
  void_reason text,
  created_at  timestamptz not null default now(),
  updated_at  timestamptz not null default now(),
  created_by  uuid default auth.uid()
);

-- ---------------------------------------------------------------------------
-- Sales of company stock
-- ---------------------------------------------------------------------------
create table sales (
  id          uuid primary key default gen_random_uuid(),
  sale_no     text unique,
  sale_date   date not null default current_date,
  buyer_id    uuid not null references parties (id),
  notes       text,
  voided_at   timestamptz,
  void_reason text,
  created_at  timestamptz not null default now(),
  updated_at  timestamptz not null default now(),
  created_by  uuid default auth.uid()
);

create table sale_items (
  id           uuid primary key default gen_random_uuid(),
  sale_id      uuid not null references sales (id),
  mineral_id   uuid not null references minerals (id),
  lot_id       uuid references lots (id),
  weight_kg    numeric(14,3) not null check (weight_kg > 0),
  grade_pct    numeric(5,2) check (grade_pct between 0 and 100),
  price_per_kg numeric(14,2) not null check (price_per_kg >= 0),
  amount       numeric(14,2) generated always as (round(weight_kg * price_per_kg, 2)) stored,
  created_at   timestamptz not null default now(),
  updated_at   timestamptz not null default now()
);
create index on sale_items (sale_id);

-- ---------------------------------------------------------------------------
-- Investors
-- ---------------------------------------------------------------------------
create table investments (
  id                uuid primary key default gen_random_uuid(),
  investment_no     text unique,
  investor_id       uuid not null references parties (id),
  amount            numeric(14,2) not null check (amount > 0),
  start_date        date not null,
  end_date          date,
  purpose           text,                 -- what the money is invested in
  return_type       return_type not null,
  rate_pct          numeric(7,3) check (rate_pct >= 0),            -- fixed_rate
  rate_period       rate_period,                                    -- fixed_rate
  profit_share_pct  numeric(5,2) check (profit_share_pct between 0 and 100), -- profit_share
  payout_frequency  payout_frequency not null,
  status            investment_status not null default 'active',
  notes             text,
  voided_at         timestamptz,
  void_reason       text,
  created_at        timestamptz not null default now(),
  updated_at        timestamptz not null default now(),
  created_by        uuid default auth.uid(),
  constraint investments_dates check (end_date is null or end_date > start_date),
  constraint investments_fixed check (return_type <> 'fixed_rate' or (rate_pct is not null and rate_period is not null)),
  constraint investments_share check (return_type <> 'profit_share' or profit_share_pct is not null)
);

-- Investments are tied to specific lots
create table investment_lots (
  investment_id    uuid not null references investments (id),
  lot_id           uuid not null references lots (id),
  allocated_amount numeric(14,2) check (allocated_amount >= 0),
  created_at       timestamptz not null default now(),
  primary key (investment_id, lot_id)
);

create table dividends (
  id            uuid primary key default gen_random_uuid(),
  investment_id uuid not null references investments (id),
  period_start  date not null,
  period_end    date not null,
  due_date      date not null,
  amount_due    numeric(14,2) not null check (amount_due >= 0),
  status        dividend_status not null default 'due',
  notes         text,
  created_at    timestamptz not null default now(),
  updated_at    timestamptz not null default now(),
  constraint dividends_period check (period_end >= period_start)
);
create index on dividends (due_date);

-- ---------------------------------------------------------------------------
-- Invoices
-- ---------------------------------------------------------------------------
create table invoices (
  id            uuid primary key default gen_random_uuid(),
  invoice_no    text unique,
  kind          invoice_kind not null,
  party_id      uuid not null references parties (id),
  lot_id        uuid references lots (id),
  sale_id       uuid references sales (id),
  investment_id uuid references investments (id),
  issue_date    date not null default current_date,
  due_date      date,
  status        invoice_status not null default 'draft',
  notes         text,
  voided_at     timestamptz,
  void_reason   text,
  created_at    timestamptz not null default now(),
  updated_at    timestamptz not null default now(),
  created_by    uuid default auth.uid()
);
create index on invoices (party_id);

create table invoice_items (
  id          uuid primary key default gen_random_uuid(),
  invoice_id  uuid not null references invoices (id),
  sort_order  int not null default 0,
  description text not null,
  quantity    numeric(14,3) not null default 1 check (quantity > 0),
  unit        text,
  unit_price  numeric(14,2) not null check (unit_price >= 0),
  amount      numeric(14,2) generated always as (round(quantity * unit_price, 2)) stored,
  created_at  timestamptz not null default now(),
  updated_at  timestamptz not null default now()
);
create index on invoice_items (invoice_id);

-- ---------------------------------------------------------------------------
-- Payments (money in and out) and expenses
-- ---------------------------------------------------------------------------
create table payments (
  id            uuid primary key default gen_random_uuid(),
  payment_date  date not null default current_date,
  direction     payment_direction not null,
  party_id      uuid references parties (id),
  amount        numeric(14,2) not null check (amount > 0),
  method        text check (method in ('transfer', 'cash', 'pos', 'cheque', 'other')),
  reference     text,
  invoice_id    uuid references invoices (id),
  lot_id        uuid references lots (id),
  sale_id       uuid references sales (id),
  purchase_id   uuid references ore_purchases (id),
  investment_id uuid references investments (id),
  dividend_id   uuid references dividends (id),
  notes         text,
  voided_at     timestamptz,
  void_reason   text,
  created_at    timestamptz not null default now(),
  updated_at    timestamptz not null default now(),
  created_by    uuid default auth.uid()
);
create index on payments (payment_date desc);
create index on payments (invoice_id);

create table expenses (
  id           uuid primary key default gen_random_uuid(),
  expense_date date not null default current_date,
  category     text not null,  -- electricity/diesel, labour, transport, maintenance, other
  description  text,
  amount       numeric(14,2) not null check (amount > 0),
  lot_id       uuid references lots (id),
  paid_to      text,
  voided_at    timestamptz,
  void_reason  text,
  created_at   timestamptz not null default now(),
  updated_at   timestamptz not null default now(),
  created_by   uuid default auth.uid()
);

-- Photos and scans (weighbridge tickets, plates, receipts) kept in Storage
create table attachments (
  id           uuid primary key default gen_random_uuid(),
  entity_table text not null,
  entity_id    uuid not null,
  storage_path text not null,
  caption      text,
  created_at   timestamptz not null default now(),
  created_by   uuid default auth.uid()
);
create index on attachments (entity_table, entity_id);

-- ---------------------------------------------------------------------------
-- Audit log
-- ---------------------------------------------------------------------------
create table audit_log (
  id         bigint generated always as identity primary key,
  at         timestamptz not null default now(),
  actor      uuid default auth.uid(),
  table_name text not null,
  row_id     text,
  action     text not null,
  old_data   jsonb,
  new_data   jsonb
);
create index on audit_log (table_name, row_id);

create or replace function audit_row()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  rid text;
begin
  rid := coalesce(to_jsonb(new) ->> 'id', to_jsonb(old) ->> 'id');
  insert into audit_log (table_name, row_id, action, old_data, new_data)
  values (
    tg_table_name,
    rid,
    lower(tg_op),
    case when tg_op in ('UPDATE', 'DELETE') then to_jsonb(old) end,
    case when tg_op in ('INSERT', 'UPDATE') then to_jsonb(new) end
  );
  return coalesce(new, old);
end $$;

-- ---------------------------------------------------------------------------
-- Document numbering triggers
-- ---------------------------------------------------------------------------
create or replace function assign_doc_no()
returns trigger language plpgsql as $$
begin
  case tg_table_name
    when 'lots'          then if new.lot_no        is null then new.lot_no        := next_doc_no('LOT'); end if;
    when 'ore_purchases' then if new.purchase_no   is null then new.purchase_no   := next_doc_no('PUR'); end if;
    when 'sales'         then if new.sale_no       is null then new.sale_no       := next_doc_no('SAL'); end if;
    when 'investments'   then if new.investment_no is null then new.investment_no := next_doc_no('INVST'); end if;
    when 'invoices'      then if new.invoice_no    is null then new.invoice_no    := next_doc_no('INV'); end if;
  end case;
  return new;
end $$;

create trigger lots_no          before insert on lots          for each row execute function assign_doc_no();
create trigger ore_purchases_no before insert on ore_purchases for each row execute function assign_doc_no();
create trigger sales_no         before insert on sales         for each row execute function assign_doc_no();
create trigger investments_no   before insert on investments   for each row execute function assign_doc_no();
create trigger invoices_no      before insert on invoices      for each row execute function assign_doc_no();

-- ---------------------------------------------------------------------------
-- updated_at, audit and row-level security on every business table
-- ---------------------------------------------------------------------------
do $$
declare
  t text;
  business_tables text[] := array[
    'settings', 'parties', 'minerals', 'mineral_prices', 'ore_purchases', 'lots',
    'lot_outputs', 'stock_adjustments', 'sales', 'sale_items', 'investments',
    'investment_lots', 'dividends', 'invoices', 'invoice_items', 'payments',
    'expenses', 'attachments'
  ];
begin
  foreach t in array business_tables loop
    if exists (
      select 1 from information_schema.columns
      where table_schema = 'public' and table_name = t and column_name = 'updated_at'
    ) then
      execute format(
        'create trigger %I before update on %I for each row execute function set_updated_at()',
        t || '_updated_at', t);
    end if;

    execute format(
      'create trigger %I after insert or update or delete on %I for each row execute function audit_row()',
      t || '_audit', t);

    execute format('alter table %I enable row level security', t);
    execute format('create policy %I on %I for select to authenticated using (is_app_user())', t || '_read', t);
    execute format('create policy %I on %I for insert to authenticated with check (is_app_user())', t || '_insert', t);
    execute format(
      'create policy %I on %I for update to authenticated using (is_app_user()) with check (is_app_user())',
      t || '_update', t);
    -- No delete policy: nothing can be deleted through the API. Void instead.
  end loop;
end $$;

-- settings is a single row: block inserts beyond the seeded one
drop policy settings_insert on settings;

alter table app_users enable row level security;
create policy app_users_read_self on app_users for select to authenticated using (user_id = auth.uid());

alter table audit_log enable row level security;
create policy audit_log_read on audit_log for select to authenticated using (is_app_user());

alter table doc_counters enable row level security;  -- no policies: only reachable via next_doc_no()

revoke execute on function next_doc_no(text) from public, anon;

-- ---------------------------------------------------------------------------
-- Views (security_invoker so the same access rules apply)
-- ---------------------------------------------------------------------------

-- Weight check per lot: everything that came out (minerals + tailings)
-- against the net weight that went in. Flagged past the tolerance in settings.
create view lot_weight_check with (security_invoker = true) as
select
  l.id                                        as lot_id,
  l.lot_no,
  l.status,
  l.net_kg,
  coalesce(o.minerals_kg, 0)                  as minerals_kg,
  coalesce(o.waste_kg, 0)                     as waste_kg,
  coalesce(o.minerals_kg, 0) + coalesce(o.waste_kg, 0)            as accounted_kg,
  l.net_kg - coalesce(o.minerals_kg, 0) - coalesce(o.waste_kg, 0) as variance_kg,
  round(100 * (l.net_kg - coalesce(o.minerals_kg, 0) - coalesce(o.waste_kg, 0)) / l.net_kg, 2) as variance_pct,
  round(100 * coalesce(o.minerals_kg, 0) / l.net_kg, 2)          as recovery_pct,
  case
    when l.status in ('received', 'processing') then null
    else abs(l.net_kg - coalesce(o.minerals_kg, 0) - coalesce(o.waste_kg, 0)) / l.net_kg * 100
         > (select weight_tolerance_pct from settings)
  end                                         as flagged
from lots l
left join (
  select lo.lot_id,
         sum(lo.weight_kg) filter (where not m.is_waste) as minerals_kg,
         sum(lo.weight_kg) filter (where m.is_waste)     as waste_kg
  from lot_outputs lo
  join minerals m on m.id = lo.mineral_id
  where lo.voided_at is null
  group by lo.lot_id
) o on o.lot_id = l.id
where l.voided_at is null;

-- Company stock on hand per mineral
create view stock_on_hand with (security_invoker = true) as
with movements as (
  select lo.mineral_id, lo.weight_kg as kg
  from lot_outputs lo
  join lots l on l.id = lo.lot_id
  where lo.destination = 'company_stock' and lo.voided_at is null and l.voided_at is null
  union all
  select si.mineral_id, -si.weight_kg
  from sale_items si
  join sales s on s.id = si.sale_id
  where s.voided_at is null
  union all
  select mineral_id, weight_kg
  from stock_adjustments
  where voided_at is null
)
select m.id as mineral_id, m.name, coalesce(sum(mv.kg), 0) as on_hand_kg
from minerals m
left join movements mv on mv.mineral_id = m.id
where m.is_waste = false
group by m.id, m.name;

-- Invoice totals and balance
create view invoice_balances with (security_invoker = true) as
select
  i.id as invoice_id,
  i.invoice_no,
  i.kind,
  i.party_id,
  i.status,
  coalesce(it.total, 0)                         as total,
  coalesce(p.paid, 0)                           as paid,
  coalesce(it.total, 0) - coalesce(p.paid, 0)   as balance
from invoices i
left join (select invoice_id, sum(amount) as total from invoice_items group by invoice_id) it
  on it.invoice_id = i.id
left join (select invoice_id, sum(amount) as paid from payments where voided_at is null group by invoice_id) p
  on p.invoice_id = i.id
where i.voided_at is null;

-- ---------------------------------------------------------------------------
-- Storage bucket for attachments (private)
-- ---------------------------------------------------------------------------
insert into storage.buckets (id, name, public)
values ('attachments', 'attachments', false)
on conflict (id) do nothing;

create policy attachments_bucket_read on storage.objects
  for select to authenticated using (bucket_id = 'attachments' and public.is_app_user());
create policy attachments_bucket_insert on storage.objects
  for insert to authenticated with check (bucket_id = 'attachments' and public.is_app_user());

-- ---------------------------------------------------------------------------
-- Starting minerals list (edit freely on the Settings page later)
-- ---------------------------------------------------------------------------
insert into minerals (name, symbol, can_be_input, can_be_output, is_waste) values
  ('Mixed ore',              null, true,  false, false),
  ('Iron ore',               'Fe', true,  true,  false),
  ('Tin (cassiterite)',      'Sn', true,  true,  false),
  ('Columbite',              'Nb', true,  true,  false),
  ('Tantalite',              'Ta', true,  true,  false),
  ('Ilmenite',               'Ti', false, true,  false),
  ('Rutile',                 'Ti', false, true,  false),
  ('Zircon',                 'Zr', false, true,  false),
  ('Monazite',               null, false, true,  false),
  ('Copper',                 'Cu', true,  true,  false),
  ('Lead',                   'Pb', true,  true,  false),
  ('Zinc',                   'Zn', true,  true,  false),
  ('Wolframite',             'W',  true,  true,  false),
  ('Tailings (waste)',       null, false, true,  true);
