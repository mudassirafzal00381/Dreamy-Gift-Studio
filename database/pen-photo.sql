-- New photos for the Metallic Name Pen. Run once, after the website files are live.
-- Safe to run again. It leaves the picture alone if you have already replaced it in the admin panel.
update public.pictures set
  alt = 'A red name pen lying on its black box with words printed on it, and a black name pen beside it',
  srcs = '{"480": "src/opt/name-pens-480.webp", "800": "src/opt/name-pens-800.webp", "1200": "src/opt/name-pens-1200.webp"}'
  where id = 'metallic-pen' and srcs::text like '%hd-metallic-pen-%';
update public.pictures set srcs = '{"800": "src/opt/name-pens-close-800.webp"}'
  where id = 'metallic-pen-close' and srcs::text like '%hd-metallic-pen-close-%';

-- The pen is shown under "Put their name on it", so it is not needed in Popular gifts.
update public.products set popular = false where id = 'metallic-pen';
