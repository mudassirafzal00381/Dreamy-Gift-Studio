-- Website settings: colors, delivery, contact, texts, sections, questions, drafts and history.
-- Run this whole file once in the Supabase SQL Editor, after setup.sql and seed.sql.
begin;

-- ============================ Pictures ============================
-- New kind "share": the picture shown when the website link is sent on WhatsApp or Facebook
alter table public.pictures drop constraint pictures_kind_check;
alter table public.pictures add constraint pictures_kind_check check (kind in ('product', 'banner', 'category', 'gallery', 'offer', 'logo', 'share'));
alter table public.site_pictures drop constraint site_pictures_slot_check;
alter table public.site_pictures add constraint site_pictures_slot_check check (slot in ('banner', 'logo', 'mug', 'icon', 'share'));
insert into public.pictures (id, name, kind, alt, srcs) values
  ('share', 'Sharing picture', 'share', 'Dreamy Gift Studio gifts', '{"1200": "src/og-image-2.jpg"}');
insert into public.site_pictures (slot, picture_id)
  select 'icon', picture_id from public.site_pictures where slot = 'logo' union all select 'share', 'share';

-- ============================ Checks ============================
-- Only real colors, numbers and names. The website shows every text as plain text, never as code.
create function public.valid_website(w jsonb)
returns boolean language sql immutable set search_path = '' as $$
  select coalesce(
    char_length(w::text) <= 100000
    and (select bool_and(w->'theme'->>k ~ '^#[0-9a-fA-F]{6}$') from unnest(array['main', 'accent', 'bg', 'text', 'button', 'button_text', 'button_hover']) k)
    and w->'theme'->>'shape' in ('pill', 'soft', 'square')
    and w->'theme'->>'font' in ('Gabarito', 'Poppins', 'Quicksand', 'Baloo 2', 'Playfair Display')
    and w->'delivery'->>'charge' ~ '^[0-9]{1,5}$'
    and coalesce(w->'delivery'->>'free_above', '1') ~ '^[1-9][0-9]{0,6}$'
    and jsonb_typeof(w->'delivery'->'cities') = 'array'
    and not exists (select 1 from jsonb_array_elements(w->'delivery'->'cities') c
      where not coalesce(char_length(trim(c->>'name')) between 1 and 60 and c->>'charge' ~ '^[0-9]{1,5}$', false))
    and char_length(w->'delivery'->>'note') between 1 and 200
    and w->'contact'->>'whatsapp' ~ '^[1-9][0-9]{9,14}$'
    and w->'contact'->>'instagram' ~ '^[A-Za-z0-9._]{0,30}$'
    and jsonb_typeof(w->'sections') = 'array' and jsonb_typeof(w->'faq') = 'array'
    and jsonb_typeof(coalesce(w->'payment', '{}')) = 'object' and coalesce(w->'payment'->>'advance', '1') ~ '^([1-9][0-9]?|100)$'
    and jsonb_typeof(w->'texts') = 'object' and jsonb_typeof(w->'policies') = 'object',
  false);
$$;
alter table public.site_settings add constraint website_is_valid check (key <> 'website' or public.valid_website(value));

-- ============================ Draft and history ============================
create table public.site_draft (
  id integer primary key default 1 check (id = 1),
  content jsonb not null check (char_length(content::text) <= 100000),
  saved_at timestamptz not null default now()
);
create table public.site_versions (
  id bigint generated always as identity primary key,
  published_at timestamptz not null default now(),
  content jsonb not null
);
alter table public.site_draft enable row level security;
alter table public.site_versions enable row level security;
revoke all on public.site_draft, public.site_versions from anon, authenticated;
grant select, insert, update, delete on public.site_draft to authenticated;
grant select, insert, delete on public.site_versions to authenticated;
create policy "Admins manage the draft" on public.site_draft for all to authenticated using (public.is_admin()) with check (public.is_admin());
create policy "Admins manage versions" on public.site_versions for all to authenticated using (public.is_admin()) with check (public.is_admin());

-- An empty draft removes the draft
create function public.save_draft(content jsonb)
returns void language plpgsql set search_path = '' as $$
begin
  if not public.is_admin() then raise exception 'Only an admin can do this'; end if;
  if content is null then delete from public.site_draft where id = 1;
  else
    insert into public.site_draft (id, content) values (1, save_draft.content)
    on conflict (id) do update set content = excluded.content, saved_at = now();
  end if;
end $$;

-- Puts a version on the website, keeps the last 20 and removes the draft. "content" also holds the chosen pictures.
create function public.publish_website(content jsonb)
returns void language plpgsql set search_path = '' as $$
begin
  if not public.is_admin() then raise exception 'Only an admin can do this'; end if;
  if not public.valid_website(content) then raise exception 'Something in the settings is not valid. Check the colors, numbers and links.'; end if;
  if exists (select 1 from jsonb_each_text(content->'pictures') x where not exists (select 1 from public.pictures p where p.id = x.value)) then
    raise exception 'A chosen picture was deleted. Choose another one.';
  end if;
  update public.site_pictures s set picture_id = content->'pictures'->>s.slot
    where content->'pictures'->>s.slot is not null and s.picture_id <> content->'pictures'->>s.slot;
  insert into public.site_settings (key, value) values ('website', content - 'pictures')
    on conflict (key) do update set value = excluded.value;
  insert into public.site_versions (content) values (publish_website.content);
  delete from public.site_versions where id not in (select v.id from public.site_versions v order by v.id desc limit 20);
  delete from public.site_draft where id = 1;
end $$;

-- ============================ Delivery and orders ============================
alter table public.orders add column city text not null default '' check (char_length(city) <= 60);

-- The charge for one order. js/website.js shows the same number.
create function public.delivery_for(city text, subtotal numeric)
returns numeric language sql stable set search_path = '' as $$
  select case
    when (d->>'free_above')::numeric <= subtotal then 0
    else coalesce((select (c->>'charge')::numeric from jsonb_array_elements(d->'cities') c
      where lower(regexp_replace(trim(c->>'name'), '\s+', ' ', 'g')) = lower(regexp_replace(trim(city), '\s+', ' ', 'g')) limit 1), (d->>'charge')::numeric)
  end
  from (select value->'delivery' as d from public.site_settings where key = 'website') s;
$$;

revoke execute on function public.valid_website(jsonb), public.save_draft(jsonb), public.publish_website(jsonb), public.delivery_for(text, numeric) from public, anon, authenticated;
grant execute on function public.valid_website(jsonb), public.save_draft(jsonb), public.publish_website(jsonb) to authenticated;

-- ============================ The current website as version 1 ============================
insert into public.site_settings (key, value) values ('website', '{
 "theme": {
  "main": "#2456e6",
  "accent": "#1f86f2",
  "bg": "#f5f9ff",
  "text": "#0f1a3d",
  "button": "#2456e6",
  "button_text": "#ffffff",
  "button_hover": "#1b44bd",
  "shape": "pill",
  "font": "Gabarito"
 },
 "delivery": {
  "charge": 300,
  "free_above": null,
  "cities": [],
  "days": "",
  "note": "We do not deliver cakes or fresh flowers."
 },
 "contact": {
  "whatsapp": "923336861680",
  "instagram": "dreamygift_studio",
  "address": "Muzaffargarh, Punjab",
  "hours": ""
 },
 "sections": [
  {
   "id": "categories",
   "show": true
  },
  {
   "id": "occasions",
   "show": true
  },
  {
   "id": "popular",
   "show": true
  },
  {
   "id": "customize",
   "show": true
  },
  {
   "id": "how",
   "show": true
  },
  {
   "id": "delivery",
   "show": true
  },
  {
   "id": "reviews",
   "show": true
  },
  {
   "id": "faq",
   "show": true
  },
  {
   "id": "contact",
   "show": true
  }
 ],
 "texts": {
  "hero_title": "Gifts sent all over Pakistan",
  "hero_text": "Handmade baskets, bouquets, gift boxes, name mugs and pens, made to order in Muzaffargarh.",
  "hero_button": "Shop gifts",
  "hero_button2": "Customize a gift",
  "categories_title": "What would you like to give?",
  "occasions_title": "What are you celebrating?",
  "occasions_text": "Pick the occasion and see gifts that suit it.",
  "popular_title": "Popular gifts",
  "popular_text": "Every gift is made after you order, so you can change the colors and what goes inside.",
  "popular_button": "See all gifts",
  "customize_title": "Put their name on it",
  "customize_text": "Tell us the name, the words or the design. We confirm the spelling with you before we start.",
  "mug_title": "Name mug",
  "mug_text": "Printed with a name, a date or a short message.",
  "mug_button": "Order a mug",
  "pen_title": "Metallic name pen",
  "pen_text": "A metallic pen with the name you choose. Ask us for the colors we have now.",
  "pen_button": "Order a pen",
  "card_title": "Printed card",
  "card_text": "Your own words on a card, with a gift or on its own.",
  "card_button": "Order a card",
  "pipe_title": "Pipe cleaner designs",
  "pipe_text": "Tap a keyring to order it in any color. Saw another design on Pinterest? Send us the picture on WhatsApp.",
  "pipe_button": "Send your own",
  "how_title": "How to order",
  "step1_title": "Choose your gifts",
  "step1_text": "Press Order on a gift. You can add more gifts to the same order.",
  "step2_title": "Tell us the details",
  "step2_text": "Add your colors, names, address and delivery date.",
  "step3_title": "Confirm on WhatsApp",
  "step3_text": "We agree the price with you, then we start making it.",
  "delivery_title": "We deliver all over Pakistan",
  "delivery_text": "Packed in Muzaffargarh and sent to any city.",
  "reviews_title": "Bought a gift from us?",
  "reviews_text": "Tell other customers how it went. We show reviews here after we check them.",
  "reviews_button": "Write a review",
  "reviews_title_full": "What customers say",
  "reviews_text_full": "Reviews from people who ordered from us.",
  "faq_title": "Questions and answers",
  "contact_title": "Have an idea of your own?",
  "form_title": "Send us your idea",
  "form_button": "Send via WhatsApp",
  "footer_text": "Handmade gifts from Muzaffargarh, delivered all over Pakistan."
 },
 "faq": [
  {
   "q": "How do I place an order?",
   "a": "Tap Order on any gift and fill in the short form, or message us on WhatsApp at {whatsapp}. We confirm the price and delivery date with you before we start."
  },
  {
   "q": "Can I choose the colors and design?",
   "a": "Yes. Tell us your colors, theme and budget. For pipe cleaner keyrings you can also send a Pinterest picture or your own drawing."
  },
  {
   "q": "Where do you deliver?",
   "a": "We deliver all over Pakistan. Delivery charges are {delivery charge}. {not delivered}"
  },
  {
   "q": "How do I check my order?",
   "a": "You get a tracking ID after ordering. Press Track order on this page, or send the ID to us on WhatsApp."
  },
  {
   "q": "How is my information used?",
   "a": "Your name, number, address and any photo you send are used only to prepare and deliver your order. We delete your photo 60 days after delivery."
  }
 ],
 "policies": {
  "privacy": "Your name, number, address and any photo you send are used only to prepare and deliver your order. We delete your photo 60 days after delivery.",
  "returns": ""
 }
}');
delete from public.site_settings where key = 'delivery_charge'; -- now part of "website"
insert into public.site_versions (content)
  select value || jsonb_build_object('pictures', (select jsonb_object_agg(slot, picture_id) from public.site_pictures))
  from public.site_settings where key = 'website';

commit;
