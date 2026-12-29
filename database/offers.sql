-- Offers, events and coupons.
-- Run this whole file once in the Supabase SQL Editor, after setup.sql, seed.sql and website.sql.
begin;

-- ============================ Offers ============================
create table public.offers (
  id text primary key check (id ~ '^[a-z0-9-]{1,60}$'),
  name text not null check (char_length(name) between 1 and 40),
  text text not null default '' check (char_length(text) <= 140),
  event text not null default '' check (event ~ '^[a-z-]{0,30}$'),            -- ready design, see EVENTS in js/offers.js
  kind text not null check (kind in ('percent', 'amount', 'price', 'delivery', 'bundle')),
  value numeric check (value = round(value) and value between 1 and 1000000), -- percent, rupees off, special price or price of the bundle
  per_order boolean not null default false,                                   -- rupees off the whole order instead of each gift
  buy integer check (buy between 2 and 100),                                  -- how many gifts are in the bundle
  scope text not null default 'all' check (scope in ('all', 'categories', 'products')),
  categories text[] not null default '{}',
  products text[] not null default '{}',
  min_order numeric check (min_order > 0 and min_order <= 10000000),          -- gifts before the discount, without delivery
  usage_limit integer check (usage_limit between 1 and 1000000),
  code text unique check (code ~ '^[A-Z0-9]{3,20}$'),                         -- empty means the offer works without a code
  once_each boolean not null default false,                                   -- one use for each WhatsApp number
  combine boolean not null default false,                                     -- may be added to other offers that allow it
  starts_at timestamptz not null,
  ends_at timestamptz not null,
  paused boolean not null default false,
  picture text references public.pictures (id) on delete set null,
  main_color text check (main_color ~ '^#[0-9a-fA-F]{6}$'),
  ribbon_color text check (ribbon_color ~ '^#[0-9a-fA-F]{6}$'),
  whole_site boolean not null default false,                                  -- the website wears these colors while the offer runs
  created_at timestamptz not null default now(),
  constraint offer_dates check (ends_at > starts_at),
  constraint offer_value check ((kind = 'delivery') = (value is null) and (kind <> 'percent' or value <= 100)),
  constraint offer_bundle check ((kind = 'bundle') = (buy is not null)),
  constraint offer_scope check ((scope <> 'categories' or categories <> '{}') and (scope <> 'products' or products <> '{}')),
  constraint offer_once check (code is not null or not once_each),
  constraint offer_colors check ((main_color is null) = (ribbon_color is null))
);

-- Only admins see this table. Visitors get running offers from site_content(), never a coupon code.
alter table public.offers enable row level security;
revoke all on public.offers from anon, authenticated;
grant select, insert, update, delete on public.offers to authenticated;
create policy "Admins manage offers" on public.offers for all to authenticated using (public.is_admin()) with check (public.is_admin());
create trigger log_change after insert or update or delete on public.offers for each row execute function public.log_change();

-- What each order got: [{"id", "name", "kind", "value", "buy", "per_order", "min_order", "code", "saved"}]
alter table public.orders add column offers jsonb not null default '[]' check (jsonb_typeof(offers) = 'array');
-- Taken off the gifts. Empty while the price is not agreed.
alter table public.orders add column discount numeric check (discount >= 0);

-- ============================ The New Year offer moves here ============================
insert into public.offers (id, name, text, event, kind, value, scope, products, starts_at, ends_at)
  select 'new-year', coalesce(nullif(trim(regexp_replace(value->>'label', ':?\s*\d+% off$', '')), ''), 'Sale'), value->>'text', 'new-year',
    'percent', (value->>'percent')::numeric, 'products', array(select p.id from public.products p where p.offer order by p.sort),
    least(now(), (value->>'until')::timestamptz - interval '1 day'), (value->>'until')::timestamptz
  from public.site_settings where key = 'offer' and exists (select 1 from public.products p where p.offer);
delete from public.site_settings where key = 'offer';
drop function public.price_now(public.products);
alter table public.products drop column offer;

-- ============================ Which offers count ============================
create function public.offer_runs(o public.offers)
returns boolean language sql stable set search_path = '' as $$
  select not o.paused and o.starts_at <= now() and now() < o.ends_at;
$$;

-- Cancelled and deleted orders give their use back
create function public.offer_used(offer_id text)
returns bigint language sql stable set search_path = '' as $$
  select count(*) from public.orders x where x.status <> 'cancelled' and x.offers @> jsonb_build_array(jsonb_build_object('id', offer_id));
$$;

-- 0300 1234567, +92 300 1234567 and 0092 300 1234567 are the same person
create function public.phone_key(phone text)
returns text language sql immutable set search_path = '' as $$
  select regexp_replace(regexp_replace(phone, '\D', '', 'g'), '^(0092|92|0)', '');
$$;

create function public.offer_json(o public.offers)
returns jsonb language sql stable set search_path = '' as $$
  select to_jsonb(o) - array['code', 'usage_limit', 'once_each', 'starts_at', 'paused', 'created_at'];
$$;

create function public.running_offers()
returns jsonb language sql stable security definer set search_path = '' as $$
  select coalesce(jsonb_agg(public.offer_json(o) order by o.ends_at, o.id), '[]') from public.offers o
  where o.code is null and public.offer_runs(o) and (o.usage_limit is null or public.offer_used(o.id) < o.usage_limit);
$$;

-- When the next offer starts or ends. An open page then asks again. It does not say which offer.
create function public.next_offer_change()
returns timestamptz language sql stable security definer set search_path = '' as $$
  select min(t) from public.offers o, unnest(array[o.starts_at, o.ends_at]) t where o.code is null and not o.paused and t > now();
$$;

create or replace function public.site_content()
returns jsonb language sql stable set search_path = '' as $$
  select jsonb_build_object(
    'categories', (select coalesce(jsonb_agg(jsonb_build_object('id', c.id, 'name', c.name, 'picture', c.picture_id) order by c.sort, c.name), '[]')
      from public.categories c where not c.hidden),
    'products', (select coalesce(jsonb_agg(to_jsonb(p) - 'hidden' - 'sort' - 'created_at' order by p.sort, p.created_at desc), '[]')
      from public.products p where not p.hidden
      and exists (select 1 from public.categories c where c.id = p.category_id and not c.hidden)),
    'pictures', (select coalesce(jsonb_object_agg(i.id, jsonb_build_object('srcs', i.srcs, 'alt', i.alt, 'cutout', i.cutout)), '{}') from public.pictures i),
    'site', (select coalesce(jsonb_object_agg(s.slot, s.picture_id), '{}') from public.site_pictures s),
    'settings', (select coalesce(jsonb_object_agg(t.key, t.value), '{}') from public.site_settings t),
    'offers', public.running_offers(),
    'next_change', public.next_offer_change(),
    'now', now()
  );
$$;

-- A code typed by a customer. Gives back the offer, or the reason why it does not work.
create function public.check_coupon(code text)
returns jsonb language plpgsql stable security definer set search_path = '' as $$
declare o public.offers;
begin
  select * into o from public.offers x where x.code = upper(trim(check_coupon.code)) and public.offer_runs(x);
  if not found then raise exception 'This coupon code does not work. Check the spelling, or it may have ended.'; end if;
  if public.offer_used(o.id) >= o.usage_limit then raise exception 'This coupon was already used the maximum number of times.'; end if;
  return public.offer_json(o) || jsonb_build_object('code', o.code);
end $$;

-- One used offer, as it is written on an order
create function public.offer_line(o public.offers, saved numeric)
returns jsonb language sql immutable set search_path = '' as $$
  select jsonb_strip_nulls(jsonb_build_object('id', o.id, 'name', o.name, 'kind', o.kind, 'value', o.value, 'buy', o.buy,
    'per_order', nullif(o.per_order, false), 'min_order', o.min_order, 'code', o.code, 'saved', saved));
$$;

-- For the admin panel: how many orders used each offer
create function public.offer_uses()
returns jsonb language sql stable set search_path = '' as $$
  select coalesce(jsonb_object_agg(o.id, public.offer_used(o.id)), '{}') from public.offers o;
$$;

revoke execute on function public.offer_runs(public.offers), public.offer_used(text), public.phone_key(text), public.offer_json(public.offers),
  public.running_offers(), public.next_offer_change(), public.check_coupon(text), public.offer_line(public.offers, numeric), public.offer_uses() from public, anon, authenticated;
grant execute on function public.running_offers(), public.next_offer_change(), public.check_coupon(text) to anon, authenticated;
grant execute on function public.offer_uses(), public.offer_used(text) to authenticated;

commit;
