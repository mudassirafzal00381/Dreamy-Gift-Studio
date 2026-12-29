# Database setup

The website and the admin panel (`/admin`) use one Supabase project that belongs only to Dreamy Gift Studio.
Do not use another business's project: `database/setup.sql` expects an empty one.

## 1. Create the tables

In the Supabase dashboard open **SQL Editor** and run these files once, in this order:

1. `database/setup.sql`: tables, security rules, order and tracking functions, picture storage
2. `database/seed.sql`: the current gifts, categories, pictures, New Year offer and Rs. 300 delivery charge
3. `database/website.sql`: website settings (colors, delivery, contact, texts), drafts and history. If files 1 and 2 were already run, continue here.
4. `database/offers.sql`: offers, events and coupon codes. It moves the New Year offer to the new Offers page.
5. `database/custom.sql`: pens, mugs and other gifts that customers design, and private customer photos
6. `database/cart.sql`: orders with several gifts, preparation days and the advance payment. Orders work again only after this file, so run files 3 to 6 right after each other.
7. `database/security.sql`: limits against fake orders, fake reviews and too many photos.
8. `database/pen-photo.sql`: the new photos of the name pen, and takes the pen out of Popular gifts. Run it once, last.

If files 1 and 2 were already run, this PowerShell command copies files 3 to 7 as one text. Paste it in the SQL Editor and press Run once. If anything fails, nothing is changed.

```powershell
$d = 'D:\Projects\Dreamy Gift Studio Website\database'; $t = ('website','offers','custom','cart','security' | ForEach-Object { Get-Content "$d\$_.sql" -Raw -Encoding UTF8 }) -join "`n"; "begin;`n" + ($t -replace '(?m)^(begin|commit);\r?$', '') + "`ncommit;" | Set-Clipboard
```

Customer photos are private: a visitor can send one, but only the admin can open it. Photos are deleted 60 days after an order is delivered or cancelled. This happens when the admin panel is opened, so open it at least once a week.

## 2. Create the admin

1. **Authentication > Users > Add user**: the admin's email and a long password used nowhere else.
2. Run this in the SQL Editor with that email:

```sql
insert into public.admins (user_id)
select id from auth.users where email = 'your-email@example.com';
```

3. In the **Authentication** settings, turn off new user sign-ups.
4. In **Authentication > URL Configuration**, set the Site URL to `https://dreamy-gift-studio.netlify.app` and add
   `https://dreamy-gift-studio.netlify.app/admin/` to the redirect URLs. The "Forgot password?" link needs it.

## 3. Connect the website

Put the **Project URL** and the **publishable (anon) key** in `js/config.js`, then publish the website.
Never put the `service_role` or secret key in the website. It ignores every security rule.

## 4. Check it

- Place an order on a phone. It appears in `/admin` on a computer.
- Order two gifts together, one of them without a price. The website, WhatsApp and `/admin` show the same details.
- Track it with its ID. The phone number and address do not appear.
- Add a product with three photos and a price in `/admin`, then find it in the shop.

## Good to know

- Until `js/config.js` is filled, the website shows the content in `js/catalog.js`, orders arrive only by WhatsApp, and `/admin` says the database is not connected.
- If the database cannot be reached, visitors see the last content their browser loaded, and can still order by WhatsApp.
- `js/catalog.js` is a copy of the first content. After connecting, change gifts in `/admin`, not in that file.
