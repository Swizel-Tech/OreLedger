-- ============================================================================
-- Phase 2: invoices, payments, ore purchases, sales, email alerts
-- Run once in the Supabase SQL editor, after the earlier migration files.
--
-- Rules kept in the database so the app cannot get them wrong:
--   * One live invoice per lot. Asking again returns the same invoice.
--   * Separation fee invoice  : customer owes the lot's fee.
--   * Buy-out statement       : Wendish owes minerals bought minus the fee.
--   * Raw purchase statement  : Wendish owes the raw ore value.
--   * A sale cannot take more out of stock than is on hand.
--   * A payment cannot exceed the invoice balance or go the wrong way.
--   * Invoice status (issued / part paid / paid) follows the payments.
-- ============================================================================

-- A deduction line (the separation fee on a buy-out) is a negative amount.
alter table public.invoice_items drop constraint if exists invoice_items_unit_price_check;

-- Where email alerts go.
alter table public.settings
  add column if not exists alert_email text,
  add column if not exists alerts_enabled boolean not null default true;


-- ---------------------------------------------------------------------------
-- Views
-- ---------------------------------------------------------------------------

-- Every invoice with its total, what has been paid, and which way money moves:
--   in  = the customer pays Wendish      out = Wendish pays the customer
create or replace view public.invoice_summary
with (security_invoker = true)
as
select
  i.id,
  i.invoice_no,
  i.kind,
  i.party_id,
  p.name as party_name,
  i.lot_id,
  l.lot_no,
  i.sale_id,
  i.issue_date,
  i.due_date,
  i.status,
  i.notes,
  i.voided_at,
  i.void_reason,
  i.created_at,
  (case when i.kind in ('buyout_settlement', 'raw_purchase') then 'out' else 'in' end)::public.payment_direction as direction,
  coalesce(it.total, 0) as total,
  coalesce(pay.paid, 0) as paid,
  coalesce(it.total, 0) - coalesce(pay.paid, 0) as balance
from public.invoices i
join public.parties p on p.id = i.party_id
left join public.lots l on l.id = i.lot_id
left join (
  select invoice_id, sum(amount) as total
  from public.invoice_items
  group by invoice_id
) it on it.invoice_id = i.id
left join (
  select invoice_id, sum(amount) as paid
  from public.payments
  where voided_at is null
  group by invoice_id
) pay on pay.invoice_id = i.id;

-- Ore Wendish bought itself: full cost, what has been paid, and the lot it became.
create or replace view public.purchase_summary
with (security_invoker = true)
as
select
  op.id,
  op.purchase_no,
  op.purchase_date,
  op.supplier_id,
  s.name as supplier_name,
  op.site_location,
  op.mineral_id,
  m.name as mineral_name,
  op.quantity_kg,
  op.purchase_amount,
  op.transport_cost,
  op.other_costs,
  op.purchase_amount + op.transport_cost + op.other_costs as total_cost,
  coalesce(pay.paid, 0) as paid,
  op.purchase_amount + op.transport_cost + op.other_costs - coalesce(pay.paid, 0) as balance,
  op.notes,
  op.voided_at,
  op.void_reason,
  op.created_at,
  lot.id as lot_id,
  lot.lot_no
from public.ore_purchases op
left join public.parties s on s.id = op.supplier_id
join public.minerals m on m.id = op.mineral_id
left join (
  select purchase_id, sum(amount) as paid
  from public.payments
  where voided_at is null and direction = 'out'
  group by purchase_id
) pay on pay.purchase_id = op.id
left join lateral (
  select l.id, l.lot_no
  from public.lots l
  where l.purchase_id = op.id and l.voided_at is null
  order by l.created_at
  limit 1
) lot on true;


-- ---------------------------------------------------------------------------
-- Payments keep invoices honest
-- ---------------------------------------------------------------------------

create or replace function public.check_payment()
returns trigger
language plpgsql
set search_path = ''
as $$
declare
  inv record;
begin
  if new.invoice_id is null then
    return new;
  end if;

  select * into inv from public.invoice_summary where id = new.invoice_id;

  if not found or inv.voided_at is not null then
    raise exception 'This invoice is void or missing.';
  end if;
  if new.direction <> inv.direction then
    raise exception 'This payment goes the wrong way for %.', inv.invoice_no;
  end if;
  if new.amount > inv.balance + 0.004 then
    raise exception 'That is more than the balance on %.', inv.invoice_no;
  end if;

  new.party_id := coalesce(new.party_id, inv.party_id);
  new.lot_id := coalesce(new.lot_id, inv.lot_id);
  new.sale_id := coalesce(new.sale_id, inv.sale_id);
  return new;
end;
$$;

drop trigger if exists payments_check on public.payments;
create trigger payments_check
before insert on public.payments
for each row execute function public.check_payment();


create or replace function public.refresh_invoice_status()
returns trigger
language plpgsql
set search_path = ''
as $$
declare
  v_invoice uuid := coalesce(new.invoice_id, old.invoice_id);
  inv record;
begin
  if v_invoice is null then
    return null;
  end if;

  select * into inv from public.invoice_summary where id = v_invoice;

  if found and inv.voided_at is null then
    update public.invoices
    set status = (case
      when inv.paid > 0 and inv.balance <= 0.004 then 'paid'
      when inv.paid > 0 then 'part_paid'
      else 'issued'
    end)::public.invoice_status
    where id = v_invoice;
  end if;
  return null;
end;
$$;

drop trigger if exists payments_refresh_invoice on public.payments;
create trigger payments_refresh_invoice
after insert or update on public.payments
for each row execute function public.refresh_invoice_status();


-- ---------------------------------------------------------------------------
-- Creating invoices
-- ---------------------------------------------------------------------------

-- The invoice (or settlement statement) for a lot. Safe to call twice.
create or replace function public.create_lot_invoice(p_lot uuid)
returns uuid
language plpgsql
set search_path = ''
as $$
declare
  l record;
  v_id uuid;
  v_mineral text;
  v_priced int;
  v_unpriced int;
  v_value numeric;
  v_tonnes text;
begin
  select * into l from public.lots where id = p_lot;

  if not found then
    raise exception 'Lot not found.';
  end if;
  if l.voided_at is not null then
    raise exception 'This lot is void.';
  end if;
  if l.settlement is null then
    raise exception 'Choose how this lot settles first.';
  end if;
  if l.settlement = 'company_own' then
    raise exception 'Wendish stock lots are not invoiced.';
  end if;

  select id into v_id from public.invoices where lot_id = p_lot and voided_at is null limit 1;
  if found then
    return v_id;
  end if;

  select name into v_mineral from public.minerals where id = l.input_mineral_id;
  v_tonnes := to_char(l.net_kg / 1000.0, 'FM999,990.000');

  if l.settlement = 'separation_fee' then
    if l.separation_fee <= 0 then
      raise exception 'There is no fee to invoice on this lot (waived or zero rate).';
    end if;

    insert into public.invoices (kind, party_id, lot_id, status)
    values ('separation_fee', l.customer_id, p_lot, 'issued')
    returning id into v_id;

    insert into public.invoice_items (invoice_id, sort_order, description, quantity, unit, unit_price)
    values (
      v_id, 1,
      'Separation of ' || v_tonnes || ' tonnes of ' || v_mineral || ' at '
        || to_char(l.separation_rate_per_tonne, 'FM999,999,999,990.00') || ' per tonne',
      1, 'lot', l.separation_fee
    );

  elsif l.settlement = 'company_buyout' then
    select
      count(*) filter (where lo.buy_price_per_kg is not null),
      count(*) filter (where lo.buy_price_per_kg is null),
      coalesce(sum(lo.buy_amount), 0)
    into v_priced, v_unpriced, v_value
    from public.lot_outputs lo
    join public.minerals m on m.id = lo.mineral_id
    where lo.lot_id = p_lot and lo.voided_at is null and not m.is_waste;

    if v_priced + v_unpriced = 0 then
      raise exception 'Record what came out of separation first.';
    end if;
    if v_unpriced > 0 then
      raise exception 'Set a buy price on every mineral first.';
    end if;
    if v_value - l.separation_fee <= 0 then
      raise exception 'The separation fee is not less than the minerals are worth. Waive the fee, or settle this lot as "customer pays the fee".';
    end if;

    insert into public.invoices (kind, party_id, lot_id, status)
    values ('buyout_settlement', l.customer_id, p_lot, 'issued')
    returning id into v_id;

    insert into public.invoice_items (invoice_id, sort_order, description, quantity, unit, unit_price)
    select v_id, row_number() over (order by lo.created_at), m.name, lo.weight_kg, 'kg', lo.buy_price_per_kg
    from public.lot_outputs lo
    join public.minerals m on m.id = lo.mineral_id
    where lo.lot_id = p_lot and lo.voided_at is null and not m.is_waste;

    if l.separation_fee > 0 then
      insert into public.invoice_items (invoice_id, sort_order, description, quantity, unit, unit_price)
      values (
        v_id, 999,
        'Less: separation of ' || v_tonnes || ' tonnes at '
          || to_char(l.separation_rate_per_tonne, 'FM999,999,999,990.00') || ' per tonne',
        1, 'lot', -l.separation_fee
      );
    end if;

  else
    insert into public.invoices (kind, party_id, lot_id, status)
    values ('raw_purchase', l.customer_id, p_lot, 'issued')
    returning id into v_id;

    insert into public.invoice_items (invoice_id, sort_order, description, quantity, unit, unit_price)
    values (v_id, 1, v_mineral || ' (raw, as delivered)', l.net_kg, 'kg', l.raw_price_per_kg);
  end if;

  return v_id;
end;
$$;


-- A sale of Wendish stock. p_items: [{"mineral_id": "...", "weight_kg": 100, "price_per_kg": 15000}]
create or replace function public.create_sale(p_buyer uuid, p_date date, p_notes text, p_items jsonb)
returns uuid
language plpgsql
set search_path = ''
as $$
declare
  v_sale uuid;
  v_invoice uuid;
  short record;
begin
  if p_items is null or jsonb_array_length(p_items) = 0 then
    raise exception 'Add at least one mineral to the sale.';
  end if;

  select s.name, s.on_hand_kg, w.wanted
  into short
  from (
    select x.mineral_id, sum(x.weight_kg) as wanted
    from jsonb_to_recordset(p_items) as x(mineral_id uuid, weight_kg numeric, price_per_kg numeric)
    group by x.mineral_id
  ) w
  join public.stock_on_hand s on s.mineral_id = w.mineral_id
  where w.wanted > s.on_hand_kg
  limit 1;

  if found then
    raise exception 'Not enough % in stock: % kg on hand, % kg wanted.', short.name, short.on_hand_kg, short.wanted;
  end if;

  insert into public.sales (sale_date, buyer_id, notes)
  values (coalesce(p_date, current_date), p_buyer, p_notes)
  returning id into v_sale;

  insert into public.sale_items (sale_id, mineral_id, weight_kg, price_per_kg)
  select v_sale, x.mineral_id, x.weight_kg, x.price_per_kg
  from jsonb_to_recordset(p_items) as x(mineral_id uuid, weight_kg numeric, price_per_kg numeric);

  insert into public.invoices (kind, party_id, sale_id, issue_date, status, notes)
  values ('sale', p_buyer, v_sale, coalesce(p_date, current_date), 'issued', p_notes)
  returning id into v_invoice;

  insert into public.invoice_items (invoice_id, sort_order, description, quantity, unit, unit_price)
  select v_invoice, row_number() over (), m.name, x.weight_kg, 'kg', x.price_per_kg
  from jsonb_to_recordset(p_items) as x(mineral_id uuid, weight_kg numeric, price_per_kg numeric)
  join public.minerals m on m.id = x.mineral_id;

  return v_invoice;
end;
$$;


-- A free-form invoice. p_items: [{"description": "...", "quantity": 1, "unit": "trip", "unit_price": 50000}]
create or replace function public.create_custom_invoice(p_party uuid, p_issue date, p_due date, p_notes text, p_items jsonb)
returns uuid
language plpgsql
set search_path = ''
as $$
declare
  v_invoice uuid;
begin
  if p_items is null or jsonb_array_length(p_items) = 0 then
    raise exception 'Add at least one line to the invoice.';
  end if;

  insert into public.invoices (kind, party_id, issue_date, due_date, status, notes)
  values ('custom', p_party, coalesce(p_issue, current_date), p_due, 'issued', p_notes)
  returning id into v_invoice;

  insert into public.invoice_items (invoice_id, sort_order, description, quantity, unit, unit_price)
  select v_invoice, row_number() over (), x.description, x.quantity, nullif(x.unit, ''), x.unit_price
  from jsonb_to_recordset(p_items) as x(description text, quantity numeric, unit text, unit_price numeric);

  return v_invoice;
end;
$$;


-- Voids an invoice that has no payments. A sale's stock goes back on hand.
create or replace function public.void_invoice(p_invoice uuid, p_reason text)
returns void
language plpgsql
set search_path = ''
as $$
declare
  inv record;
begin
  if p_reason is null or length(trim(p_reason)) < 3 then
    raise exception 'Give a reason for voiding this invoice.';
  end if;

  select * into inv from public.invoice_summary where id = p_invoice;

  if not found or inv.voided_at is not null then
    raise exception 'This invoice is already void or missing.';
  end if;
  if inv.paid > 0 then
    raise exception 'This invoice has payments on it. Void the payments first.';
  end if;

  update public.invoices
  set voided_at = now(), void_reason = trim(p_reason), status = 'void'
  where id = p_invoice;

  if inv.sale_id is not null then
    update public.sales
    set voided_at = now(), void_reason = trim(p_reason)
    where id = inv.sale_id;
  end if;
end;
$$;


-- ---------------------------------------------------------------------------
-- Stock cannot go below zero
-- ---------------------------------------------------------------------------

-- A stock adjustment that removes weight is refused when there is not that
-- much of the mineral on hand.
create or replace function public.check_stock_adjustment()
returns trigger
language plpgsql
set search_path = ''
as $$
declare
  v_name text;
  v_on_hand numeric;
begin
  if new.weight_kg >= 0 then
    return new;
  end if;

  select name, on_hand_kg into v_name, v_on_hand
  from public.stock_on_hand
  where mineral_id = new.mineral_id;

  if coalesce(v_on_hand, 0) + new.weight_kg < 0 then
    raise exception 'Only % kg of % is in stock, so % kg cannot be removed.',
      coalesce(v_on_hand, 0), coalesce(v_name, 'that mineral'), abs(new.weight_kg);
  end if;
  return new;
end;
$$;

drop trigger if exists stock_adjustments_check on public.stock_adjustments;
create trigger stock_adjustments_check
before insert on public.stock_adjustments
for each row execute function public.check_stock_adjustment();


-- ---------------------------------------------------------------------------
-- Access for signed-in users (row-level security still applies underneath)
-- ---------------------------------------------------------------------------

grant select on public.invoice_summary, public.purchase_summary to authenticated;

revoke all on function public.create_lot_invoice(uuid) from public;
revoke all on function public.create_sale(uuid, date, text, jsonb) from public;
revoke all on function public.create_custom_invoice(uuid, date, date, text, jsonb) from public;
revoke all on function public.void_invoice(uuid, text) from public;

grant execute on function public.create_lot_invoice(uuid) to authenticated;
grant execute on function public.create_sale(uuid, date, text, jsonb) to authenticated;
grant execute on function public.create_custom_invoice(uuid, date, date, text, jsonb) to authenticated;
grant execute on function public.void_invoice(uuid, text) to authenticated;

notify pgrst, 'reload schema';
