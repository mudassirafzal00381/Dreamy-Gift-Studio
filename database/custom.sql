-- Custom gifts: the customer designs a pen, a mug, a keyring or a frame, and may add a photo.
-- Run this whole file once in the Supabase SQL Editor, after setup.sql, seed.sql, website.sql and offers.sql.
begin;

-- ============================ Which gifts can be designed ============================
-- Empty for a normal gift. js/custom.js explains every setting. Admins change it under Products.
alter table public.products add column custom jsonb check (custom is null or (
  jsonb_typeof(custom) = 'object' and coalesce(custom->>'shape' in ('pen', 'mug', 'round', 'frame'), false)
  and jsonb_typeof(custom->'colors') = 'array' and jsonb_typeof(custom->'fonts') = 'array'
  and jsonb_typeof(custom->'designs') = 'array' and jsonb_typeof(custom->'extras') = 'array'
  and (jsonb_array_length(custom->'colors') > 0 or custom->'any_color' = 'true') and jsonb_array_length(custom->'fonts') > 0
  and char_length(custom::text) <= 20000));

alter table public.orders add column closed_at timestamptz;   -- when it was delivered or cancelled
update public.orders set closed_at = now() where status in ('delivered', 'cancelled');
create function public.note_closed()
returns trigger language plpgsql set search_path = '' as $$
begin
  if new.status not in ('delivered', 'cancelled') then new.closed_at := null;
  elsif old.status is distinct from new.status then new.closed_at := now(); end if;
  return new;
end $$;
create trigger note_closed before update of status on public.orders for each row execute function public.note_closed();
-- One order can have several gifts with a photo. [file names in the private "customer-photos" area]
alter table public.orders add column customer_photos text[] not null default '{}';
update public.orders set customer_photos = array[customer_photo] where customer_photo is not null;
alter table public.orders drop column customer_photo;
create index orders_photos on public.orders using gin (customer_photos);

-- ============================ Customer photos ============================
-- A visitor can add a photo with a random name. A visitor can never open, list, replace or delete one: only admins can.
-- At most 100 new photos in one hour, so nobody can fill the storage.
create function public.photo_room()
returns boolean language sql stable security definer set search_path = '' as $$
  select count(*) < 100 from storage.objects where bucket_id = 'customer-photos' and created_at > now() - interval '1 hour';
$$;
create policy "Visitors add customer photos" on storage.objects for insert to anon, authenticated
  with check (bucket_id = 'customer-photos' and name ~ '^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}\.(jpg|png|webp)$' and public.photo_room());

-- Photos to delete now: 60 days after the order was delivered or cancelled, 60 days after an order that was never confirmed,
-- and photos of people who did not finish their order. Runs with the rights of the caller, so only admins get an answer.
create function public.photos_to_delete()
returns setof text language sql stable set search_path = '' as $$
  select f.name from storage.objects f left join public.orders o on o.customer_photos @> array[f.name]
  where f.bucket_id = 'customer-photos' and case when o.id is null then f.created_at < now() - interval '1 day'
    else coalesce(o.closed_at, case when o.status = 'pending' then o.created_at end) < now() - interval '60 days' end
  limit 500;
$$;
-- After the files are deleted: the orders forget their names
create function public.forget_photos(names text[])
returns void language sql set search_path = '' as $$
  update public.orders set customer_photos = array(select x from unnest(customer_photos) x where x <> all (names)) where customer_photos && names;
$$;

-- ============================ Checking a design ============================
create function public.clean_line(words text)
returns text language sql immutable set search_path = '' as $$
  select trim(regexp_replace(coalesce(words, ''), '[[:space:][:cntrl:]]+', ' ', 'g'));
$$;

-- The website sends only names of choices. Prices, colors and lettering come from the settings of the gift, and are kept in the order.
create function public.check_design(c jsonb, d jsonb)
returns jsonb language plpgsql stable security definer set search_path = '' as $$
declare
  color jsonb;
  lettering jsonb;
  art jsonb;
  words text := public.clean_line(d->>'name');
  message text := public.clean_line(d->>'message');
  photo text := d->>'photo';
  place jsonb := case when jsonb_typeof(d->'place') = 'object' then d->'place' else '{}' end;
  charges jsonb := '[]';
  notes jsonb := '[]';
  e jsonb;
  mine jsonb;
  note text;
begin
  if d->'checked' is distinct from 'true' then raise exception 'Please check the spelling and the picture, then tick the box.'; end if;
  select x into color from jsonb_array_elements(c->'colors') x where x->>'name' = d->>'color' limit 1;
  if color is null and c->'any_color' = 'true' and d->>'color' ~ '^#[0-9a-fA-F]{6}$' then
    color := jsonb_build_object('name', 'Own color ' || lower(d->>'color'), 'hex', lower(d->>'color'));
  end if;
  if color is null then raise exception 'This color is not available any more. Please choose another one.'; end if;
  select x into lettering from jsonb_array_elements(c->'fonts') x where x->>'name' = d->>'font' limit 1;
  if lettering is null then raise exception 'This lettering is not available any more. Please choose another one.'; end if;
  if jsonb_array_length(c->'designs') > 0 then
    select x into art from jsonb_array_elements(c->'designs') x where x->>'name' = d->>'design' limit 1;
    if art is null then raise exception 'This design is not available any more. Please choose another one.'; end if;
  end if;
  if char_length(words) > coalesce((c->>'name_max')::integer, 18) then raise exception 'The name can have % letters at most.', coalesce((c->>'name_max')::integer, 18); end if;
  if char_length(message) > coalesce((c->>'message_max')::integer, 0) then raise exception 'The message can have % letters at most.', coalesce((c->>'message_max')::integer, 0); end if;

  if photo is not null then
    if c->'photo' is distinct from 'true' then raise exception 'This gift cannot have a photo.'; end if;
    if not exists (select 1 from storage.objects f where f.bucket_id = 'customer-photos' and f.name = photo)
      or exists (select 1 from public.orders o where o.customer_photos @> array[photo]) then
      raise exception 'We did not receive your photo. Please add it again.';
    end if;
  end if;
  if words = '' and message = '' and photo is null then raise exception 'Please write a name first.'; end if;

  if (color->>'charge')::numeric > 0 then charges := charges || jsonb_build_object('name', 'Color ' || (color->>'name'), 'price', color->'charge'); end if;
  if (lettering->>'charge')::numeric > 0 then charges := charges || jsonb_build_object('name', (lettering->>'name') || ' lettering', 'price', lettering->'charge'); end if;
  if (art->>'charge')::numeric > 0 then charges := charges || jsonb_build_object('name', (art->>'name') || ' design', 'price', art->'charge'); end if;
  if photo is not null and (c->>'photo_charge')::numeric > 0 then charges := charges || jsonb_build_object('name', 'Photo', 'price', c->'photo_charge'); end if;
  for e in select x from jsonb_array_elements(c->'extras') x loop
    select x into mine from jsonb_array_elements(case when jsonb_typeof(d->'extras') = 'array' then d->'extras' else '[]' end) x where x->>'name' = e->>'name' limit 1;
    if mine is not null then
      charges := charges || jsonb_build_object('name', e->>'name', 'price', e->'price');
      note := left(public.clean_line(mine->>'words'), 200);
      if e->'words' = 'true' and note <> '' then notes := notes || jsonb_build_object('name', e->>'name', 'words', note); end if;
    end if;
  end loop;

  return jsonb_strip_nulls(jsonb_build_object('shape', c->'shape', 'print', c->'print', 'box', c->'box', 'color', color - 'charge', 'font', lettering - 'charge', 'design', art - 'charge',
    'name', words, 'message', message, 'photo', photo is not null,
    'place', case when photo is not null then jsonb_build_object(
      'x', greatest(-1.5, least(1.5, coalesce((place->>'x')::numeric, 0))), 'y', greatest(-1.5, least(1.5, coalesce((place->>'y')::numeric, 0))),
      'zoom', greatest(0.3, least(5, coalesce((place->>'zoom')::numeric, 1))), 'turn', greatest(-180, least(180, coalesce((place->>'turn')::numeric, 0)))) end,
    'notes', notes)) || jsonb_build_object('charges', charges);
end $$;

-- Tracking shows the gift, never the words or the photo of the customer
create or replace function public.track_order(order_id text)
returns jsonb language sql stable security definer set search_path = '' as $$
  select jsonb_build_object('id', o.id, 'status', o.status, 'items', (select coalesce(jsonb_agg(case when jsonb_typeof(i) = 'object' then i - 'custom' else i end), '[]') from jsonb_array_elements(o.items) i),
    'total', o.total, 'created_at', o.created_at, 'courier_tracking', o.courier_tracking, 'customer_name', split_part(o.customer_name, ' ', 1))
  from public.orders o where o.id = upper(trim(order_id));
$$;

revoke execute on function public.note_closed(), public.photo_room(), public.photos_to_delete(), public.forget_photos(text[]), public.clean_line(text), public.check_design(jsonb, jsonb) from public, anon, authenticated;
grant execute on function public.photo_room() to anon, authenticated;
grant execute on function public.photos_to_delete(), public.forget_photos(text[]) to authenticated;

-- ============================ The mug and the pen ============================
-- Your own changes stay: texts are replaced only when they are still the first ones. The mug is Rs. 1,000, the pen with its box Rs. 700.
update public.products set custom = $j${"shape": "mug", "print": [75, 85], "any_color": true, "name_max": 18, "message_max": 80, "photo": true, "photo_charge": null,
    "colors": [{"name": "White", "hex": "#ffffff"}, {"name": "Black", "hex": "#23262e"}, {"name": "Red", "hex": "#c3272f"}, {"name": "Pink", "hex": "#f2a7bf"}, {"name": "Yellow", "hex": "#f5c94a"}, {"name": "Green", "hex": "#2e7d57"}, {"name": "Blue", "hex": "#2b5fb8"}],
    "fonts": [{"name": "Handwriting", "font": "Dancing Script"}, {"name": "Clean", "font": "Outfit"}, {"name": "Classic", "font": "Playfair Display"}, {"name": "Bold", "font": "Gabarito"}],
    "designs": [{"name": "Birthday", "icon": "cake", "words": "Happy Birthday"}, {"name": "Graduation", "icon": "graduation-cap", "words": "Happy Graduation"}, {"name": "Couple", "icon": "heart", "words": ""}, {"name": "Best friend", "icon": "users", "words": "Best Friends"}, {"name": "Plain", "icon": "", "words": ""}],
    "extras": [{"name": "Gift box", "price": null}, {"name": "Message card", "price": null, "words": true}]}$j$ where id = 'name-mug' and options = '[]';
update public.products set description = 'A mug in the color you choose, printed with a name, a short message and your own photo or design. The name in the photo is a sample.',
    inside = array['Mug in your color', 'Your name, message or photo']
  where id = 'name-mug' and description = 'A white mug printed with a name, a date or a short message. The name in the photo is a sample.';
-- Pictures of the pen and its box
insert into public.pictures (id, name, kind, alt, srcs) values
  ('metallic-pen', 'Name pen with box', 'product', 'A black and a red name pen next to a black pen box with words printed on it', '{"480": "src/opt/hd-metallic-pen-480.webp", "800": "src/opt/hd-metallic-pen-800.webp", "1200": "src/opt/hd-metallic-pen-1200.webp"}'),
  ('metallic-pen-close', 'Name pen, close view', 'product', 'Close view: a black and a red pen with sample names', '{"800": "src/opt/hd-metallic-pen-close-800.webp"}'),
  ('metallic-pen-box', 'Pen box', 'product', 'A black pen box with a sentence printed on it in white', '{"800": "src/opt/hd-metallic-pen-box-800.webp"}');
insert into public.products (id, name, category_id, occasions, description, inside, note, price, photos, popular, sort, custom)
  select 'metallic-pen', 'Metallic Name Pen', 'mugs', array['birthday', 'graduation', 'just-because'],
    'A pen with a name printed on it, in its own box. You can also put a name or a few words on the box. The names in the photos are samples.',
    array['Pen with the name you choose', 'Black box, with your words if you like'], '', 700, array['metallic-pen', 'metallic-pen-close', 'metallic-pen-box'], true,
    coalesce((select sort from public.products where id = 'name-mug'), 0) + 1, $j${"shape": "pen", "print": [60, 7], "box": [120, 28], "any_color": false, "name_max": 18, "message_max": 80, "photo": false, "photo_charge": null,
    "colors": [{"name": "Black", "hex": "#23262e"}, {"name": "Red", "hex": "#c3272f"}, {"name": "Blue", "hex": "#1f4fa8"}, {"name": "Green", "hex": "#1f6b4a"}],
    "fonts": [{"name": "Slanted", "font": "EB Garamond"}, {"name": "Handwriting", "font": "Dancing Script"}, {"name": "Clean", "font": "Outfit"}, {"name": "Classic", "font": "Playfair Display"}, {"name": "Bold", "font": "Gabarito"}],
    "designs": [],
    "extras": [{"name": "Message card", "price": null, "words": true}]}$j$
  where exists (select 1 from public.categories where id = 'mugs') on conflict (id) do nothing;
update public.products set price = 1000 where id = 'name-mug' and price is null;
update public.categories set name = 'Mugs and pens' where id = 'mugs' and name = 'Name mugs';
update public.site_settings s set value = jsonb_set(s.value, '{texts}', s.value->'texts' || (
    select coalesce(jsonb_object_agg(t.key, t.new), '{}') from (values
      ('mug_text', 'Printed with a name, a date or a short message.', 'Add a name, a message and your own photo, and see the mug before you order.'),
      ('mug_button', 'Order a mug', 'Design your mug'),
      ('pen_text', 'A metallic pen with the name you choose. Ask us for the colors we have now.', 'Comes in a box. Write a name on the pen, and your own words on the box.'),
      ('pen_button', 'Order a pen', 'Design your pen')) t (key, old, new)
    where s.value->'texts'->>t.key = t.old))
  where s.key = 'website';

commit;
