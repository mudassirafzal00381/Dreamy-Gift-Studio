-- Limits against fake orders, fake reviews and full storage.
-- Run this whole file once in the Supabase SQL Editor, after setup.sql, seed.sql, website.sql, offers.sql, custom.sql and cart.sql.
begin;

-- ============================ Orders ============================
-- 5 orders in one hour from one WhatsApp number, and 60 from everybody together.
-- Code PT429 is not shown as text: the website offers to send the order on WhatsApp instead, so a real customer is never stuck.
create function public.limit_orders()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  perform pg_advisory_xact_lock(hashtext('limit_orders'));
  if (select count(*) >= 60 or count(*) filter (where public.phone_key(o.whatsapp_number) = public.phone_key(new.whatsapp_number)) >= 5
      from public.orders o where o.created_at > now() - interval '1 hour') then
    raise exception 'Too many orders in one hour' using errcode = 'PT429';
  end if;
  return new;
end $$;
create trigger limit_orders before insert on public.orders for each row execute function public.limit_orders();

-- ============================ Reviews ============================
-- 20 new reviews in one hour. Every review still waits for the admin.
create function public.limit_reviews()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  perform pg_advisory_xact_lock(hashtext('limit_reviews'));
  if (select count(*) >= 20 from public.reviews r where r.created_at > now() - interval '1 hour') then
    raise exception 'Too many reviews in one hour' using errcode = 'PT429';
  end if;
  return new;
end $$;
create trigger limit_reviews before insert on public.reviews for each row execute function public.limit_reviews();

-- A review shows only a photo from this project's own storage, with a random name
drop policy "Everyone can send a review" on public.reviews;
create policy "Everyone can send a review" on public.reviews for insert to anon, authenticated with check (
  status = 'pending'
  and (photo_url is null or photo_url ~ '^https://zndthayqpstkesrtbfdu\.supabase\.co/storage/v1/object/public/review-photos/[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}\.(jpg|png|webp)$')
);

-- ============================ Photos ============================
create or replace function public.photo_room()
returns boolean language sql stable security definer set search_path = '' as $$
  select count(*) < 60 and count(*) filter (where created_at > now() - interval '1 hour') < 20
  from storage.objects where bucket_id = 'customer-photos' and created_at > now() - interval '1 day';
$$;
create function public.review_photo_room()
returns boolean language sql stable security definer set search_path = '' as $$
  select count(*) < 40 and count(*) filter (where created_at > now() - interval '1 hour') < 10
  from storage.objects where bucket_id = 'review-photos' and created_at > now() - interval '1 day';
$$;
drop policy "Visitors add review photos" on storage.objects;
create policy "Visitors add review photos" on storage.objects for insert to anon, authenticated
  with check (bucket_id = 'review-photos' and name ~ '^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}\.(jpg|png|webp)$' and public.review_photo_room());
update storage.buckets set file_size_limit = 2097152 where id = 'review-photos';

-- Photos that were uploaded without a review. The admin panel deletes them. Only admins get an answer.
create function public.review_photos_to_delete()
returns setof text language sql stable set search_path = '' as $$
  select f.name from storage.objects f
  where public.is_admin() and f.bucket_id = 'review-photos' and f.created_at < now() - interval '1 day'
    and not exists (select 1 from public.reviews r where r.photo_url like '%/review-photos/' || f.name)
  limit 500;
$$;

revoke execute on function public.limit_orders(), public.limit_reviews(), public.review_photo_room(), public.review_photos_to_delete() from public, anon, authenticated;
grant execute on function public.review_photo_room() to anon, authenticated;
grant execute on function public.review_photos_to_delete() to authenticated;

commit;
