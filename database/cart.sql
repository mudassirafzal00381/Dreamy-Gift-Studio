-- Orders with several gifts, preparation time and the advance payment.
-- Run this whole file once in the Supabase SQL Editor, after setup.sql, seed.sql, website.sql, offers.sql and custom.sql.
begin;

-- The advance to pay before the work starts. Empty when there is no advance rule or the total is not agreed yet.
alter table public.orders add column advance numeric check (advance >= 0);
alter table public.orders add constraint orders_items_count check (jsonb_array_length(items) <= 20);

-- ============================ Prices ============================
-- js/offers.js shows the same numbers. These functions have the final word.

create function public.offer_covers(o public.offers, product_id text, category_id text)
returns boolean language sql immutable set search_path = '' as $$
  select coalesce(o.scope = 'all' or (o.scope = 'categories' and category_id = any (o.categories)) or (o.scope = 'products' and product_id = any (o.products)), false);
$$;
-- These offers count for the whole order. The others change the price of one gift.
create function public.for_whole_order(o public.offers)
returns boolean language sql immutable set search_path = '' as $$
  select o.kind in ('bundle', 'delivery') or (o.kind = 'amount' and o.per_order);
$$;

-- One gift with some price offers. Offers that may be combined start from the sale price, a single offer from the normal price.
create function public.price_line(line jsonb, chosen public.offers[], together boolean)
returns jsonb language plpgsql immutable set search_path = '' as $$
declare
  qty integer := (line->>'qty')::integer;
  sale numeric := (line->>'sale')::numeric;
  unit numeric := case when together then sale else (line->>'price')::numeric end;
  each numeric := unit;
  before numeric;
  o public.offers;
  used jsonb := '[]';
begin
  for o in select * from unnest(chosen) x where not public.for_whole_order(x) and public.offer_covers(x, line->>'id', line->>'category')
      order by array_position(array['price', 'percent', 'amount'], x.kind), x.id loop
    before := each;
    each := case o.kind when 'price' then least(each, o.value) when 'percent' then round(each * (100 - o.value) / 100) else greatest(0, each - o.value) end;
    if each < before then used := used || public.offer_line(o, (before - each) * qty); end if;
  end loop;
  -- The sale price of the gift is already as good as this offer
  if not together and each >= sale then
    unit := sale; each := sale; used := '[]';
  end if;
  return line || jsonb_build_object('unit', unit, 'each', each, 'used', used);
end $$;

-- What a "3 for Rs. 1,000" offer saves. The most expensive gifts go into the bundles first.
create function public.bundle_saves(lines jsonb, o public.offers)
returns numeric language sql immutable set search_path = '' as $$
  select coalesce(sum(greatest(0, t.normal - o.value)), 0) from (
    select sum(u.each) as normal from (
      select (l->>'each')::numeric as each, row_number() over (order by (l->>'each')::numeric desc) - 1 as n
      from jsonb_array_elements(lines) l, generate_series(1, (l->>'qty')::integer)
      where public.offer_covers(o, l->>'id', l->>'category')) u
    group by u.n / o.buy having count(*) = o.buy) t;
$$;

-- The whole order with one choice of offers. Gifts that no order offer covers keep their own best price.
create function public.price_choice(lines jsonb, chosen public.offers[], together boolean, delivery numeric)
returns jsonb language plpgsql immutable set search_path = '' as $$
declare
  priced jsonb;
  whole public.offers[] := array(select x from unnest(chosen) x where public.for_whole_order(x) order by x.id);
  o public.offers;
  used jsonb := '[]';
  goods numeric;
  covered numeric;
  saves numeric;
  best public.offers;
  best_saves numeric := 0;
  sale_goods numeric;
begin
  select jsonb_agg(case when exists (select 1 from unnest(whole) w where public.offer_covers(w, l->>'id', l->>'category')) then public.price_line(l, chosen, together) else l end order by n)
    into priced from jsonb_array_elements(lines) with ordinality t(l, n);
  -- A single order offer starts from the normal price
  if not together and cardinality(whole) > 0 then
    select jsonb_agg(case when public.offer_covers(whole[1], l->>'id', l->>'category') then l || jsonb_build_object('unit', l->'price', 'each', l->'price') else l end order by n)
      into priced from jsonb_array_elements(priced) with ordinality t(l, n);
  end if;
  select coalesce(sum((l->>'each')::numeric * (l->>'qty')::integer), 0) into goods from jsonb_array_elements(priced) l;

  -- Of several bundles only the best one counts
  foreach o in array whole loop
    if o.kind = 'bundle' then
      saves := public.bundle_saves(priced, o);
      if saves > best_saves then best_saves := saves; best := o; end if;
    end if;
  end loop;
  if best_saves > 0 then used := used || public.offer_line(best, best_saves); goods := goods - best_saves; end if;
  foreach o in array whole loop
    if o.kind = 'amount' then
      select coalesce(sum((l->>'each')::numeric * (l->>'qty')::integer), 0) into covered from jsonb_array_elements(priced) l where public.offer_covers(o, l->>'id', l->>'category');
      saves := least(o.value, covered, goods);
      if saves > 0 then used := used || public.offer_line(o, saves); goods := goods - saves; end if;
    end if;
  end loop;

  -- The sale prices are already as good as this offer
  if not together and cardinality(whole) > 0 then
    select sum((case when public.offer_covers(whole[1], l->>'id', l->>'category') then l->>'sale' else l->>'each' end)::numeric * (l->>'qty')::integer) into sale_goods from jsonb_array_elements(priced) l;
    if goods >= sale_goods then
      goods := sale_goods; used := '[]';
      select jsonb_agg(case when public.offer_covers(whole[1], l->>'id', l->>'category') then l || jsonb_build_object('unit', l->'sale', 'each', l->'sale') else l end order by n)
        into priced from jsonb_array_elements(priced) with ordinality t(l, n);
    end if;
  end if;
  foreach o in array whole loop
    if o.kind = 'delivery' and delivery > 0 then used := used || public.offer_line(o, delivery); delivery := 0; end if;
  end loop;
  -- Offers of the single gifts come first
  used := coalesce((select jsonb_agg(u order by n, m) from jsonb_array_elements(priced) with ordinality t(l, n), jsonb_array_elements(l->'used') with ordinality s(u, m)), '[]') || used;
  return jsonb_build_object('lines', priced, 'used', used, 'goods', goods, 'delivery', delivery);
end $$;

-- lines: [{"id", "category", "price", "sale", "qty", "extra"}]. The best price for the customer.
-- Each gift gets its own best offer. After that one order offer, or all offers that may be combined, if that is cheaper.
-- extra: what the customer added to one gift (a photo, a card). Offers never make it cheaper. Null means it is agreed on WhatsApp.
create function public.price_cart(lines jsonb, city text, coupon text)
returns jsonb language plpgsql stable set search_path = '' as $$
declare
  found_offers public.offers[];
  known numeric;      -- all gifts with a price at their sale price, with what was added
  added numeric;
  all_known boolean;  -- every gift has a price
  no_extra_open boolean;
  delivery numeric;
  o public.offers;
  l jsonb;
  best_line jsonb;
  try jsonb;
  best jsonb;
  ready jsonb := '[]';
  later jsonb := '[]';
begin
  found_offers := array(select f from public.offers f
    where public.offer_runs(f) and (f.code is null or f.code = coupon) and (f.usage_limit is null or public.offer_used(f.id) < f.usage_limit)
      and exists (select 1 from jsonb_array_elements(lines) x where public.offer_covers(f, x->>'id', x->>'category'))
    order by f.code is not null, f.id);

  -- A gift without a price can get one from a special price offer. That is its final price.
  for l in select * from jsonb_array_elements(lines) loop
    if l->>'price' is null then
      select * into o from unnest(found_offers) x where x.kind = 'price' and x.min_order is null and public.offer_covers(x, l->>'id', l->>'category') order by x.value, x.id limit 1;
      if found then
        l := l || jsonb_build_object('price', o.value, 'sale', o.value, 'unit', o.value, 'each', o.value, 'used', jsonb_build_array(public.offer_line(o, 0)), 'special', true);
      end if;
    end if;
    ready := ready || jsonb_build_array(l);
  end loop;
  lines := ready;
  ready := '[]';

  select bool_and(x->>'price' is not null), bool_and(x->>'extra' is not null), coalesce(sum(coalesce((x->>'extra')::numeric, 0) * (x->>'qty')::integer), 0),
      sum((x->>'sale')::numeric * (x->>'qty')::integer)
    into all_known, no_extra_open, added, known from jsonb_array_elements(lines) x;
  delivery := public.delivery_for(city, nullif(coalesce(known, 0) + added, 0));

  -- The best price of each gift: no offer, one offer, or all offers that may be combined
  for l in select * from jsonb_array_elements(lines) loop
    if l->>'price' is not null and l->'special' is null then
      best_line := public.price_line(l, '{}', true);
      foreach o in array found_offers loop
        if not o.combine and not public.for_whole_order(o) and (o.min_order is null or known + added >= o.min_order) then
          try := public.price_line(l, array[o], false);
          if (try->>'each')::numeric < (best_line->>'each')::numeric then best_line := try; end if;
        end if;
      end loop;
      try := public.price_line(l, array(select x from unnest(found_offers) x where x.combine and (x.min_order is null or known + added >= x.min_order)), true);
      if (try->>'each')::numeric < (best_line->>'each')::numeric then best_line := try; end if;
      l := best_line;
    end if;
    ready := ready || jsonb_build_array(l);
  end loop;

  if not all_known then
    -- Offers that can still count are written on the order and taken off when the price is agreed
    later := (select coalesce(jsonb_agg(public.offer_line(x, null) order by x.code is not null, x.id), '[]') from unnest(found_offers) x
      where (x.min_order is null or x.code is not null)
        and (x.kind <> 'bundle' or (select sum((y->>'qty')::integer) from jsonb_array_elements(ready) y where public.offer_covers(x, y->>'id', y->>'category')) >= x.buy)
        and (public.for_whole_order(x) or exists (select 1 from jsonb_array_elements(ready) y where y->>'price' is null and public.offer_covers(x, y->>'id', y->>'category'))));
    later := (select coalesce(jsonb_agg(u), '[]') from jsonb_array_elements(ready) y, jsonb_array_elements(coalesce(y->'used', '[]')) u) || later;
    if jsonb_array_length(later) = 1 and later->0->>'kind' = 'delivery' and later->0->>'min_order' is null then delivery := 0; end if;
    return jsonb_build_object('units', (select jsonb_agg(y->'unit' order by n) from jsonb_array_elements(ready) with ordinality t(y, n)),
      'discount', null, 'offers', public.join_offers(later), 'delivery_charge', delivery, 'total', null);
  end if;

  best := public.price_choice(ready, '{}', true, delivery);
  found_offers := array(select x from unnest(found_offers) x where x.min_order is null or known + added >= x.min_order);
  -- A special price of a gift without a normal price stays as it is
  if not exists (select 1 from jsonb_array_elements(ready) y where y->'special' is not null) then
    foreach o in array found_offers loop
      if public.for_whole_order(o) and not o.combine then
        try := public.price_choice(ready, array[o], false, delivery);
        if (try->>'goods')::numeric + (try->>'delivery')::numeric < (best->>'goods')::numeric + (best->>'delivery')::numeric then best := try; end if;
      end if;
    end loop;
    try := public.price_choice(ready, array(select x from unnest(found_offers) x where x.combine), true, delivery);
    if (try->>'goods')::numeric + (try->>'delivery')::numeric < (best->>'goods')::numeric + (best->>'delivery')::numeric then best := try; end if;
  end if;
  return jsonb_build_object(
    'units', (select jsonb_agg(y->'unit' order by n) from jsonb_array_elements(best->'lines') with ordinality t(y, n)),
    'discount', (select sum((y->>'unit')::numeric * (y->>'qty')::integer) from jsonb_array_elements(best->'lines') y) - (best->>'goods')::numeric,
    'offers', public.join_offers(best->'used'), 'delivery_charge', best->'delivery',
    'total', case when no_extra_open then (best->>'goods')::numeric + (best->>'delivery')::numeric + added end);
end $$;

-- The same offer on two gifts is written once
create function public.join_offers(used jsonb)
returns jsonb language sql immutable set search_path = '' as $$
  select coalesce(jsonb_agg(case when t.saved is null then t.one - 'saved' else t.one || jsonb_build_object('saved', t.saved) end order by t.n), '[]')
  from (select (array_agg(u order by n))[1] as one, sum((u->>'saved')::numeric) as saved, min(n) as n from jsonb_array_elements(used) with ordinality x(u, n) group by u->>'id') t;
$$;

-- ============================ Placing an order ============================
-- The website sends gifts, quantities, maybe a coupon code and maybe designs. It never sends a price.
-- gifts: [{"product_id", "name", "option", "qty", "message", "design"}]. Name is only for something that is not in the shop, such as a printed card.
drop function public.place_order(text, text, text, text, integer, text, text, text, date, text);
drop function if exists public.price_now(public.products);
create function public.place_order(
  order_id text, gifts jsonb, customer_name text, whatsapp_number text, city text, address text, delivery_date date, instructions text, coupon text default null
) returns jsonb language plpgsql security definer set search_path = '' as $$
declare
  today date := (now() at time zone 'Asia/Karachi')::date;
  g jsonb;
  p public.products;
  o public.offers;
  made jsonb;
  extra numeric;
  words text;
  lines jsonb := '[]';
  items jsonb := '[]';
  photos text[] := '{}';
  prep integer := 0;
  slowest text;
  percent numeric;
  bill jsonb;
  wanted record;
begin
  -- The answer got lost on the way and the customer pressed the button again: give the saved order, do not add another one
  select (jsonb_build_object('id', x.id, 'items', (select jsonb_agg(i - 'photo') from jsonb_array_elements(x.items) i), 'offers', x.offers, 'discount', x.discount,
      'delivery_charge', x.delivery_charge, 'total', x.total, 'advance', x.advance)) into bill
    from public.orders x where x.id = order_id and x.whatsapp_number = trim(place_order.whatsapp_number);
  if found then return bill; end if;

  if jsonb_typeof(gifts) is distinct from 'array' or jsonb_array_length(gifts) = 0 then raise exception 'Please choose a gift'; end if;
  if jsonb_array_length(gifts) > 20 then raise exception 'One order can have 20 different gifts at most.'; end if;
  if char_length(coalesce(trim(customer_name), '')) not between 1 and 80 then raise exception 'Please write your name'; end if;
  if coalesce(trim(whatsapp_number), '') !~ '^[+]?[0-9 ]{10,18}$' then raise exception 'Please check your WhatsApp number'; end if;
  if char_length(coalesce(trim(city), '')) not between 1 and 60 then raise exception 'Please write your city'; end if;
  if char_length(coalesce(trim(address), '')) not between 1 and 300 then raise exception 'Please write your address'; end if;

  -- Two orders with the same photo wait for each other
  perform pg_advisory_xact_lock(hashtext('photo'), hashtext(x->'design'->>'photo')) from jsonb_array_elements(gifts) x where x->'design'->>'photo' is not null order by x->'design'->>'photo';

  for g in select * from jsonb_array_elements(gifts) loop
    if coalesce(g->>'qty', '') !~ '^[0-9]{1,3}$' or (g->>'qty')::integer not between 1 and 100 then raise exception 'Quantity must be between 1 and 100'; end if;
    p := null; made := null; extra := 0;
    if g->>'product_id' is not null then
      select * into p from public.products x where x.id = g->>'product_id' and not x.hidden;
      if not found then raise exception 'One of your gifts is not available any more. Please remove it: %', coalesce(nullif(left(g->>'name', 80), ''), 'a gift'); end if;
      if jsonb_array_length(p.options) > 0 and not exists (select 1 from jsonb_array_elements(p.options) x where x->>'label' = g->>'option') then
        raise exception 'Please pick a design for the %', p.name;
      end if;
      if p.prep_days > prep then prep := p.prep_days; slowest := p.name; end if;
      if p.custom is not null and jsonb_typeof(g->'design') = 'object' then
        made := public.check_design(p.custom, g->'design');
        if g->'design'->>'photo' is not null then
          if g->'design'->>'photo' = any (photos) then raise exception 'We did not receive your photo. Please add it again.'; end if;
          photos := photos || (g->'design'->>'photo');
        end if;
        -- One charge without a price makes the whole sum unknown
        select case when bool_or(c->'price' = 'null') then null else coalesce(sum((c->>'price')::numeric), 0) end into extra from jsonb_array_elements(made->'charges') c;
      end if;
    elsif char_length(public.clean_line(g->>'name')) not between 1 and 80 then raise exception 'Please choose a gift';
    end if;
    words := trim(coalesce(g->>'message', ''));
    if char_length(words) > 300 or char_length(coalesce(g->>'option', '')) > 80 then raise exception 'The gift message can have 300 letters at most.'; end if;
    lines := lines || jsonb_build_object('id', p.id, 'category', p.category_id, 'price', p.price, 'sale', coalesce(p.sale_price, p.price), 'qty', (g->>'qty')::integer, 'extra', extra);
    items := items || (jsonb_build_object('product_id', p.id, 'name', coalesce(p.name, public.clean_line(g->>'name')), 'qty', (g->>'qty')::integer,
        'option', coalesce(made->'color'->>'name', case when p.id is null or jsonb_array_length(p.options) > 0 then g->>'option' end, ''))
      || case when words = '' then '{}' else jsonb_build_object('message', words) end
      || case when made is null then '{}' else jsonb_build_object('custom', made) end
      || case when g->'design'->>'photo' is null or made is null then '{}' else jsonb_build_object('photo', g->'design'->>'photo') end);
  end loop;

  -- The same gift can be in the order more than once, with other names or colors
  for wanted in select x.name, x.stock, sum((l->>'qty')::integer) as qty from jsonb_array_elements(lines) l join public.products x on x.id = l->>'id' group by x.id loop
    if wanted.stock = 0 then raise exception 'The % is sold out. Please remove it.', wanted.name; end if;
    if wanted.stock < wanted.qty then raise exception 'We have only % of the % left.', wanted.stock, wanted.name; end if;
  end loop;
  if delivery_date is null then raise exception 'Please choose a delivery date'; end if;
  if delivery_date < today then raise exception 'The delivery date is in the past'; end if;
  if delivery_date < today + prep then
    raise exception 'The % takes % to make. Please choose % or later.', slowest, case when prep = 1 then '1 day' else prep || ' days' end, to_char(today + prep, 'FMDD FMMonth YYYY');
  end if;

  -- Two orders at the same moment wait for each other here, so the last use of an offer is given only once
  coupon := nullif(upper(trim(coupon)), '');
  perform 1 from public.offers x where public.offer_runs(x) and (x.code = coupon or (x.code is null and x.usage_limit is not null)) order by x.id for update;
  if coupon is not null then
    perform public.check_coupon(coupon);
    select * into o from public.offers x where x.code = coupon;
    if o.once_each and exists (select 1 from public.orders x where x.status <> 'cancelled' and x.offers @> jsonb_build_array(jsonb_build_object('id', o.id))
        and public.phone_key(x.whatsapp_number) = public.phone_key(place_order.whatsapp_number)) then
      raise exception 'This coupon was already used with this WhatsApp number.';
    end if;
  end if;

  bill := public.price_cart(lines, city, coupon);
  select (value->'payment'->>'advance')::numeric into percent from public.site_settings where key = 'website';
  bill := bill || jsonb_build_object('advance', round((bill->>'total')::numeric * percent / 100));
  items := (select jsonb_agg(i || jsonb_build_object('unit_price', bill->'units'->(n - 1)::integer) order by n) from jsonb_array_elements(items) with ordinality t(i, n));
  insert into public.orders (id, customer_name, whatsapp_number, city, address, delivery_date, items, instructions, offers, discount, delivery_charge, total, advance, customer_photos)
  values (order_id, trim(customer_name), trim(whatsapp_number), trim(city), trim(address), delivery_date, items,
    coalesce(trim(instructions), ''), bill->'offers', (bill->>'discount')::numeric, (bill->>'delivery_charge')::numeric, (bill->>'total')::numeric, (bill->>'advance')::numeric, photos);
  return (bill - 'units') || jsonb_build_object('id', order_id, 'items', (select jsonb_agg(i - 'photo') from jsonb_array_elements(items) i));
end $$;

-- Tracking shows the gifts, never the words or the photos of the customer
create or replace function public.track_order(order_id text)
returns jsonb language sql stable security definer set search_path = '' as $$
  select jsonb_build_object('id', o.id, 'status', o.status, 'items', (select coalesce(jsonb_agg(case when jsonb_typeof(i) = 'object' then i - 'custom' - 'message' - 'photo' else i end), '[]') from jsonb_array_elements(o.items) i),
    'total', o.total, 'created_at', o.created_at, 'courier_tracking', o.courier_tracking, 'customer_name', split_part(o.customer_name, ' ', 1))
  from public.orders o where o.id = upper(trim(order_id));
$$;

-- Stock goes down when an order is confirmed, and comes back when it is cancelled or deleted.
-- The same gift can be in one order several times, so the numbers are added up first.
create or replace function public.move_stock()
returns trigger language plpgsql security definer set search_path = '' as $$
declare
  was boolean := old.status not in ('pending', 'cancelled');
  is_now boolean := tg_op = 'UPDATE' and new.status not in ('pending', 'cancelled');
begin
  if was <> is_now then
    update public.products p set stock = greatest(0, p.stock + case when was then 1 else -1 end * i.qty)
    from (select x->>'product_id' as id, sum((x->>'qty')::integer) as qty from jsonb_array_elements(old.items) x where jsonb_typeof(x) = 'object' group by 1) i
    where p.id = i.id and p.stock is not null;
  end if;
  return null;
end $$;

revoke execute on function public.offer_covers(public.offers, text, text), public.for_whole_order(public.offers), public.price_line(jsonb, public.offers[], boolean),
  public.bundle_saves(jsonb, public.offers), public.price_choice(jsonb, public.offers[], boolean, numeric), public.price_cart(jsonb, text, text), public.join_offers(jsonb),
  public.place_order(text, jsonb, text, text, text, text, date, text, text) from public, anon, authenticated;
grant execute on function public.place_order(text, jsonb, text, text, text, text, date, text, text) to anon, authenticated;

commit;
