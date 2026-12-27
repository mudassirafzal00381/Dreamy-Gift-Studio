# Supabase Database Setup Guide

This gives you a real order dashboard: orders, reviews and review photos from every customer in one place.

## Step 1: Run the script

1. Open your project in the [Supabase Dashboard](https://supabase.com).
2. Go to **SQL Editor**, click **New Query**, paste the whole script and click **Run**.

It is safe to run on a project that used the older version of this guide. It replaces the old rules, which let anyone read every order.

```sql
-- 1. Tables
create table if not exists public.reviews (
  id uuid default gen_random_uuid() primary key,
  created_at timestamptz default now() not null,
  name text not null,
  rating integer not null check (rating between 1 and 5),
  text text not null,
  photo_url text,
  status text not null default 'pending' check (status in ('pending', 'approved', 'rejected'))
);

create table if not exists public.orders (
  id text primary key,
  created_at timestamptz default now() not null,
  customer_name text not null,
  whatsapp_number text not null,
  address text not null,
  items jsonb not null,
  custom_instructions text,
  total_price numeric not null default 0,
  status text not null default 'pending' check (status in ('pending', 'confirmed', 'delivered', 'cancelled'))
);

-- 2. Only the people listed here are admins. Having an account is not enough.
create table if not exists public.admins (
  user_id uuid primary key references auth.users (id) on delete cascade
);

create or replace function public.is_admin()
returns boolean language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.admins where user_id = (select auth.uid()));
$$;

-- 3. Row Level Security
alter table public.reviews enable row level security;
alter table public.orders enable row level security;
alter table public.admins enable row level security; -- no policies: nobody can read or change it from the website

-- Remove the old, unsafe rules if an earlier version of this script was used
drop policy if exists "Allow public read of approved reviews" on public.reviews;
drop policy if exists "Allow public insert of reviews" on public.reviews;
drop policy if exists "Allow admins full access to reviews" on public.reviews;
drop policy if exists "Allow public insert of orders" on public.orders;
drop policy if exists "Allow public tracking of their own order" on public.orders;
drop policy if exists "Allow admins full access to orders" on public.orders;
drop trigger if exists on_review_insert on public.reviews;
drop function if exists public.handle_new_review();

create policy "Allow public read of approved reviews" on public.reviews
  for select using (status = 'approved');

create policy "Allow public insert of reviews" on public.reviews
  for insert to anon, authenticated with check (
    status = 'pending'
    and char_length(name) between 1 and 80
    and char_length(text) between 1 and 1000
    and (photo_url is null or (char_length(photo_url) < 500 and photo_url like 'https://%.supabase.co/storage/v1/object/public/review-photos/%'))
  );

create policy "Allow admins full access to reviews" on public.reviews
  for all to authenticated using (public.is_admin()) with check (public.is_admin());

create policy "Allow public insert of orders" on public.orders
  for insert to anon, authenticated with check (
    status = 'pending'
    and total_price = 0
    and id ~ '^DGS-MZG-[2-9A-HJ-NP-Z]{10}$'
    and char_length(customer_name) between 1 and 80
    and whatsapp_number ~ '^[+]?[0-9 ]{10,18}$'
    and char_length(address) between 1 and 300
    and char_length(coalesce(custom_instructions, '')) <= 700
    and jsonb_typeof(items) = 'array'
    and char_length(items::text) <= 500
  );

create policy "Allow admins full access to orders" on public.orders
  for all to authenticated using (public.is_admin()) with check (public.is_admin());

-- 4. Tracking: one exact ID gives one order, without phone number, address or full name
create or replace function public.track_order(order_id text)
returns table (id text, status text, items jsonb, total_price numeric, created_at timestamptz, customer_name text)
language sql stable security definer set search_path = '' as $$
  select o.id, o.status, o.items, o.total_price, o.created_at, split_part(o.customer_name, ' ', 1)
  from public.orders o where o.id = upper(order_id);
$$;

-- 5. Review photos: images only, 3 MB at most
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('review-photos', 'review-photos', true, 3145728, array['image/jpeg', 'image/png', 'image/webp'])
on conflict (id) do update set public = true, file_size_limit = 3145728,
  allowed_mime_types = array['image/jpeg', 'image/png', 'image/webp'];

drop policy if exists "Allow public upload of review photos" on storage.objects;
create policy "Allow public upload of review photos" on storage.objects
  for insert to anon, authenticated with check (bucket_id = 'review-photos');
```

## Step 2: Create the admin account

1. Go to **Authentication** > **Users** > **Add User** and create one user with your email and a long password that you use nowhere else.
2. Run this in the SQL Editor, with your email:

```sql
insert into public.admins (user_id)
select id from auth.users where email = 'your-email@example.com';
```

3. In the **Authentication** settings, turn off new user sign-ups.

## Step 3: Connect the website

1. In Supabase, copy the **Project URL** and the **publishable (anon) key**.
2. Put them in `SUPABASE_URL` and `SUPABASE_ANON_KEY` at the top of `js/app.js`.

Never put the `service_role` or secret key in the website. It ignores every rule above.

## Step 4: Check it

- Place a test order. It should appear in the admin dashboard on another device.
- Track it with its ID. The phone number and address must not appear.
- Sign in to the admin page with your **email** (not a username).
