-- ============================================================================
-- Wendish Global Limited (OreLedger)
-- Sales can include other materials: anything typed by name that is not in
-- Wendish stock. Those lines go on the invoice and are paid for like the rest,
-- but nothing is taken out of stock for them.
--
-- p_items: [{"mineral_id": "...", "weight_kg": 500, "price_per_kg": 9000},
--           {"description": "Scrap copper", "weight_kg": 120, "price_per_kg": 4000}]
--
-- Run after 20261216000000_investment_plans.sql. Safe to run twice.
-- ============================================================================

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
    raise exception 'Add at least one item to the sale.';
  end if;

  if exists (
    select 1 from jsonb_to_recordset(p_items) as x(mineral_id uuid, description text, weight_kg numeric, price_per_kg numeric)
    where (x.mineral_id is null and nullif(trim(x.description), '') is null)
       or x.weight_kg is null or x.weight_kg <= 0 or x.price_per_kg is null or x.price_per_kg < 0
  ) then
    raise exception 'Every line needs a material, a weight and a price.';
  end if;

  -- Stock is only checked, and only reduced, for minerals that are in Wendish stock.
  select s.name, s.on_hand_kg, w.wanted
  into short
  from (
    select x.mineral_id, sum(x.weight_kg) as wanted
    from jsonb_to_recordset(p_items) as x(mineral_id uuid, weight_kg numeric)
    where x.mineral_id is not null
    group by x.mineral_id
  ) w
  left join public.stock_on_hand s on s.mineral_id = w.mineral_id
  where w.wanted > coalesce(s.on_hand_kg, 0)
  limit 1;

  if found then
    raise exception 'Not enough % in stock: % kg on hand, % kg wanted.', coalesce(short.name, 'of that mineral'), coalesce(short.on_hand_kg, 0), short.wanted;
  end if;

  insert into public.sales (sale_date, buyer_id, notes)
  values (coalesce(p_date, current_date), p_buyer, p_notes)
  returning id into v_sale;

  insert into public.sale_items (sale_id, mineral_id, weight_kg, price_per_kg)
  select v_sale, x.mineral_id, x.weight_kg, x.price_per_kg
  from jsonb_to_recordset(p_items) as x(mineral_id uuid, weight_kg numeric, price_per_kg numeric)
  where x.mineral_id is not null;

  insert into public.invoices (kind, party_id, sale_id, issue_date, status, notes)
  values ('sale', p_buyer, v_sale, coalesce(p_date, current_date), 'issued', p_notes)
  returning id into v_invoice;

  insert into public.invoice_items (invoice_id, sort_order, description, quantity, unit, unit_price)
  select v_invoice, e.ord, coalesce(m.name, trim(e.item->>'description')), (e.item->>'weight_kg')::numeric, 'kg', (e.item->>'price_per_kg')::numeric
  from jsonb_array_elements(p_items) with ordinality as e(item, ord)
  left join public.minerals m on m.id = nullif(e.item->>'mineral_id', '')::uuid;

  return v_invoice;
end;
$$;

revoke all on function public.create_sale(uuid, date, text, jsonb) from public;
grant execute on function public.create_sale(uuid, date, text, jsonb) to authenticated;

notify pgrst, 'reload schema';
