-- Dreamy Gift Studio database. Run this whole file once in the Supabase SQL Editor, then run seed.sql.
-- Rule of the whole file: visitors read published content and place orders. Only people in "admins" change anything.

-- ============================ Admins ============================
create table public.admins (
  user_id uuid primary key references auth.users (id) on delete cascade
);

create function public.is_admin()
returns boolean language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.admins where user_id = (select auth.uid()));
$$;

-- ============================ Content ============================
create table public.pictures (
  id text primary key check (id ~ '^[a-z0-9-]{1,80}$'),
  name text not null check (char_length(name) between 1 and 80),
  kind text not null check (kind in ('product', 'banner', 'category', 'gallery', 'offer', 'logo')),
  alt text not null default '' check (char_length(alt) <= 200),
  srcs jsonb not null check (jsonb_typeof(srcs) = 'object' and srcs <> '{}'::jsonb), -- {"480": "address", "800": "address"}
  cutout boolean not null default false,                                          -- see-through background
  created_at timestamptz not null default now()
);

create table public.categories (
  id text primary key check (id ~ '^[a-z0-9-]{1,60}$'),
  name text not null check (char_length(name) between 1 and 40),
  picture_id text references public.pictures (id) on delete set null,
  hidden boolean not null default false,
  sort integer not null default 0
);

create table public.products (
  id text primary key check (id ~ '^[a-z0-9-]{1,60}$'),
  name text not null check (char_length(name) between 1 and 80),
  category_id text not null references public.categories (id) on delete restrict,
  occasions text[] not null default '{}',
  description text not null default '' check (char_length(description) <= 600),
  inside text[] not null default '{}',
  price numeric check (price > 0 and price <= 1000000),               -- empty means "Price on WhatsApp"
  sale_price numeric check (sale_price > 0),
  stock integer check (stock >= 0),                                   -- empty means not counted
  prep_days integer check (prep_days between 1 and 60),
  note text not null default '' check (char_length(note) <= 200),     -- hint shown in the order form
  option_label text not null default '' check (char_length(option_label) <= 60),
  options jsonb not null default '[]' check (jsonb_typeof(options) = 'array'), -- [{"label": "...", "picture": "picture id"}]
  photos text[] not null default '{}',                                -- picture ids, the first is the main photo
  popular boolean not null default false,
  is_new boolean not null default false,
  offer boolean not null default false,
  hidden boolean not null default false,
  sort integer not null default 0,
  created_at timestamptz not null default now(),
  check (sale_price is null or (price is not null and sale_price < price))
);

-- Fixed places on the website that show one picture
create table public.site_pictures (
  slot text primary key check (slot in ('banner', 'logo', 'mug')),
  picture_id text not null references public.pictures (id) on delete restrict
);

create table public.site_settings (
  key text primary key,
  value jsonb not null
);

-- ============================ Orders and reviews ============================
create table public.orders (
  id text primary key check (id ~ '^DGS-MZG-[2-9A-HJ-NP-Z]{10}$'),
  created_at timestamptz not null default now(),
  customer_name text not null check (char_length(customer_name) between 1 and 80),
  whatsapp_number text not null check (whatsapp_number ~ '^[+]?[0-9 ]{10,18}$'),
  address text not null check (char_length(address) between 1 and 300),
  delivery_date date,
  items jsonb not null check (jsonb_typeof(items) = 'array'), -- [{"product_id", "name", "option", "qty", "unit_price"}]
  instructions text not null default '' check (char_length(instructions) <= 600),
  customer_photo text,                                        -- file in the private "customer-photos" area
  delivery_charge numeric not null default 0 check (delivery_charge >= 0),
  total numeric check (total >= 0 and total <= 10000000),     -- empty until a price is agreed
  status text not null default 'pending' check (status in ('pending', 'confirmed', 'making', 'sent', 'delivered', 'cancelled')),
  courier_tracking text not null default '' check (char_length(courier_tracking) <= 80),
  private_note text not null default '' check (char_length(private_note) <= 1000)
);
create index orders_created_at on public.orders (created_at desc);

create table public.reviews (
  id uuid primary key default gen_random_uuid(),
  created_at timestamptz not null default now(),
  name text not null check (char_length(name) between 1 and 80),
  rating integer not null check (rating between 1 and 5),
  text text not null check (char_length(text) between 1 and 1000),
  photo_url text,
  status text not null default 'pending' check (status in ('pending', 'approved', 'rejected'))
);

-- ============================ Change history ============================
create table public.change_history (
  id bigint generated always as identity primary key,
  changed_at timestamptz not null default now(),
  changed_by uuid,
  table_name text not null,
  action text not null,
  old_row jsonb,
  new_row jsonb
);

create function public.log_change()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  insert into public.change_history (changed_by, table_name, action, old_row, new_row)
  values (auth.uid(), tg_table_name, tg_op,
    case when tg_op <> 'INSERT' then to_jsonb(old) end,
    case when tg_op <> 'DELETE' then to_jsonb(new) end);
  return null;
end $$;

create trigger log_change after insert or update or delete on public.products for each row execute function public.log_change();
create trigger log_change after insert or update or delete on public.categories for each row execute function public.log_change();
create trigger log_change after insert or update or delete on public.pictures for each row execute function public.log_change();
create trigger log_change after insert or update or delete on public.site_pictures for each row execute function public.log_change();
create trigger log_change after insert or update or delete on public.site_settings for each row execute function public.log_change();

-- ============================ Who can do what ============================
alter table public.admins enable row level security;         -- no rules: nobody reads or changes it from the website
alter table public.pictures enable row level security;
alter table public.categories enable row level security;
alter table public.products enable row level security;
alter table public.site_pictures enable row level security;
alter table public.site_settings enable row level security;
alter table public.orders enable row level security;
alter table public.reviews enable row level security;
alter table public.change_history enable row level security;

revoke all on all tables in schema public from anon, authenticated;
grant select on public.pictures, public.categories, public.products, public.site_pictures, public.site_settings, public.reviews to anon, authenticated;
grant insert (name, rating, text, photo_url) on public.reviews to anon, authenticated;
grant insert, update, delete on public.pictures, public.categories, public.products, public.site_pictures, public.site_settings to authenticated;
grant select, update, delete on public.orders to authenticated;
grant update, delete on public.reviews to authenticated;
grant select on public.change_history to authenticated;

create policy "Everyone sees pictures" on public.pictures for select using (true);
create policy "Everyone sees visible categories" on public.categories for select using (not hidden);
create policy "Everyone sees visible products" on public.products for select using (not hidden);
create policy "Everyone sees site pictures" on public.site_pictures for select using (true);
create policy "Everyone sees site settings" on public.site_settings for select using (true);
create policy "Everyone sees approved reviews" on public.reviews for select using (status = 'approved');
create policy "Everyone can send a review" on public.reviews for insert to anon, authenticated with check (
  status = 'pending'
  and (photo_url is null or (char_length(photo_url) < 500 and photo_url ~ '^https://[a-z0-9]+\.supabase\.co/storage/v1/object/public/review-photos/[a-z0-9.-]+$'))
);

create policy "Admins manage pictures" on public.pictures for all to authenticated using (public.is_admin()) with check (public.is_admin());
create policy "Admins manage categories" on public.categories for all to authenticated using (public.is_admin()) with check (public.is_admin());
create policy "Admins manage products" on public.products for all to authenticated using (public.is_admin()) with check (public.is_admin());
create policy "Admins manage site pictures" on public.site_pictures for all to authenticated using (public.is_admin()) with check (public.is_admin());
create policy "Admins manage site settings" on public.site_settings for all to authenticated using (public.is_admin()) with check (public.is_admin());
create policy "Admins manage orders" on public.orders for all to authenticated using (public.is_admin()) with check (public.is_admin());
create policy "Admins manage reviews" on public.reviews for all to authenticated using (public.is_admin()) with check (public.is_admin());
create policy "Admins see the history" on public.change_history for select to authenticated using (public.is_admin());

-- ============================ Website content in one call ============================
create function public.site_content()
returns jsonb language sql stable set search_path = '' as $$
  select jsonb_build_object(
    'categories', (select coalesce(jsonb_agg(jsonb_build_object('id', c.id, 'name', c.name, 'picture', c.picture_id) order by c.sort, c.name), '[]')
      from public.categories c where not c.hidden),
    'products', (select coalesce(jsonb_agg(to_jsonb(p) - 'hidden' - 'sort' - 'created_at' order by p.sort, p.created_at desc), '[]')
      from public.products p where not p.hidden
      and exists (select 1 from public.categories c where c.id = p.category_id and not c.hidden)),
    'pictures', (select coalesce(jsonb_object_agg(i.id, jsonb_build_object('srcs', i.srcs, 'alt', i.alt, 'cutout', i.cutout)), '{}') from public.pictures i),
    'site', (select coalesce(jsonb_object_agg(s.slot, s.picture_id), '{}') from public.site_pictures s),
    'settings', (select coalesce(jsonb_object_agg(t.key, t.value), '{}') from public.site_settings t)
  );
$$;

-- ============================ Prices ============================
-- The lowest of: normal price, sale price, running offer. js/shared.js shows the same number.
create function public.price_now(p public.products)
returns numeric language sql stable set search_path = '' as $$
  select least(p.price, p.sale_price,
    (select round(p.price * (1 - (value->>'percent')::numeric / 100)) from public.site_settings
      where key = 'offer' and p.offer and now() < (value->>'until')::timestamptz));
$$;

-- ============================ Placing an order ============================
-- The website sends a product id and a quantity. The price always comes from this database.
create function public.place_order(
  order_id text, product_id text, item_name text, item_option text, qty integer,
  customer_name text, whatsapp_number text, address text, delivery_date date, instructions text
) returns jsonb language plpgsql security definer set search_path = '' as $$
declare
  p public.products;
  unit numeric;
  charge numeric := coalesce((select (value #>> '{}')::numeric from public.site_settings where key = 'delivery_charge'), 0);
begin
  if qty is null or qty < 1 or qty > 100 then raise exception 'Quantity must be between 1 and 100'; end if;
  if delivery_date < (now() at time zone 'Asia/Karachi')::date then raise exception 'The delivery date is in the past'; end if;
  if product_id is not null then
    select * into p from public.products x where x.id = product_id and not x.hidden;
    if not found then raise exception 'This gift is not available any more'; end if;
    if p.stock < qty then raise exception 'Only % left of this gift', p.stock; end if;
    if jsonb_array_length(p.options) > 0 and not exists (select 1 from jsonb_array_elements(p.options) o where o->>'label' = item_option) then
      raise exception 'Please pick a design';
    end if;
    item_name := p.name;
    unit := public.price_now(p);
  end if;
  if item_name is null or char_length(item_name) not between 1 and 80 or char_length(coalesce(item_option, '')) > 80 then
    raise exception 'Please choose a gift';
  end if;
  insert into public.orders (id, customer_name, whatsapp_number, address, delivery_date, items, instructions, delivery_charge, total)
  values (order_id, trim(customer_name), trim(whatsapp_number), trim(address), delivery_date,
    jsonb_build_array(jsonb_build_object('product_id', product_id, 'name', item_name, 'option', coalesce(item_option, ''), 'qty', qty, 'unit_price', unit)),
    coalesce(trim(instructions), ''), charge, unit * qty + charge);
  return jsonb_build_object('id', order_id, 'unit_price', unit, 'delivery_charge', charge, 'total', unit * qty + charge);
end $$;

-- Tracking: one exact ID gives one order, without phone number, address or full name
create function public.track_order(order_id text)
returns jsonb language sql stable security definer set search_path = '' as $$
  select jsonb_build_object('id', o.id, 'status', o.status, 'items', o.items, 'total', o.total, 'created_at', o.created_at,
    'courier_tracking', o.courier_tracking, 'customer_name', split_part(o.customer_name, ' ', 1))
  from public.orders o where o.id = upper(trim(order_id));
$$;

-- Stock goes down when an order is confirmed, and comes back when it is cancelled or deleted
create function public.move_stock()
returns trigger language plpgsql security definer set search_path = '' as $$
declare
  was boolean := old.status not in ('pending', 'cancelled');
  is_now boolean := tg_op = 'UPDATE' and new.status not in ('pending', 'cancelled');
begin
  if was <> is_now then
    update public.products p set stock = greatest(0, p.stock + case when was then 1 else -1 end * (i->>'qty')::integer)
    from jsonb_array_elements(old.items) i where p.id = i->>'product_id' and p.stock is not null;
  end if;
  return null;
end $$;
create trigger move_stock after update of status or delete on public.orders for each row execute function public.move_stock();

-- ============================ Admin helpers ============================
create function public.save_order(list_name text, ids text[])
returns void language plpgsql set search_path = '' as $$
begin
  if not public.is_admin() then raise exception 'Only an admin can do this'; end if;
  if list_name = 'products' then
    update public.products t set sort = x.n from unnest(ids) with ordinality x(id, n) where t.id = x.id and t.sort <> x.n;
  elsif list_name = 'categories' then
    update public.categories t set sort = x.n from unnest(ids) with ordinality x(id, n) where t.id = x.id and t.sort <> x.n;
  else raise exception 'Unknown list';
  end if;
end $$;

-- Deletes a picture and takes it out of every product. Main banner and logo must be changed first.
create function public.delete_picture(picture text)
returns void language plpgsql set search_path = '' as $$
begin
  if not public.is_admin() then raise exception 'Only an admin can do this'; end if;
  if exists (select 1 from public.site_pictures where picture_id = picture) then
    raise exception 'This picture is on the home page. Choose another picture there first.';
  end if;
  update public.products set photos = array_remove(photos, picture) where picture = any (photos);
  update public.products set options = (select jsonb_agg(case when o->>'picture' = picture then o - 'picture' else o end order by n)
      from jsonb_array_elements(options) with ordinality e(o, n))
    where options @> jsonb_build_array(jsonb_build_object('picture', picture));
  delete from public.pictures where id = picture;
end $$;

revoke execute on all functions in schema public from public, anon, authenticated;
grant execute on function public.is_admin(), public.site_content(), public.track_order(text),
  public.place_order(text, text, text, text, integer, text, text, text, date, text) to anon, authenticated;
grant execute on function public.save_order(text, text[]), public.delete_picture(text) to authenticated;

-- ============================ Picture storage ============================
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types) values
  ('site-pictures', 'site-pictures', true, 5242880, array['image/jpeg', 'image/png', 'image/webp']),
  ('review-photos', 'review-photos', true, 3145728, array['image/jpeg', 'image/png', 'image/webp']),
  ('customer-photos', 'customer-photos', false, 10485760, array['image/jpeg', 'image/png', 'image/webp']);

create policy "Admins manage site pictures" on storage.objects for all to authenticated
  using (bucket_id = 'site-pictures' and public.is_admin()) with check (bucket_id = 'site-pictures' and public.is_admin());
create policy "Visitors add review photos" on storage.objects for insert to anon, authenticated
  with check (bucket_id = 'review-photos');
create policy "Admins manage review photos" on storage.objects for all to authenticated
  using (bucket_id = 'review-photos' and public.is_admin()) with check (bucket_id = 'review-photos' and public.is_admin());
create policy "Admins manage customer photos" on storage.objects for all to authenticated
  using (bucket_id = 'customer-photos' and public.is_admin()) with check (bucket_id = 'customer-photos' and public.is_admin());
