// Google, WhatsApp and Facebook do not see what comes after "#". So every gift, category and occasion also has its own address:
//   /gift/red-basket   /shop/baskets   /shop/for-birthday   /shop
// server.js answers with the normal page, already filled with that gift or list: title, text, picture and links.
// js/app.js then takes over. It also lists these addresses for Google in /sitemap.xml.
// Everything comes from the database, so new gifts need no work here.
const NAME = 'Dreamy Gift Studio';
const safe = (text) => String(text ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);

// What people search for. A category without a line here gets a title and text made from its name.
const CATEGORIES = {
  baskets: ['Gift Baskets in Pakistan', 'Customized gift baskets with chocolates, snacks and small gifts, tied with net and a satin bow. Made to order in Muzaffargarh and delivered all over Pakistan.'],
  boxes: ['Gift Boxes and Surprise Boxes in Pakistan', 'Customized gift boxes and birthday surprise boxes, some with balloons or fairy lights. Made to order in Muzaffargarh and delivered all over Pakistan.'],
  chocolate: ['Chocolate Bouquets in Pakistan', 'Chocolate bouquets wrapped by hand, with the colors you choose. Made to order in Muzaffargarh and delivered all over Pakistan.'],
  money: ['Money Bouquets and Money Gifts in Pakistan', 'Money bouquets and a birthday money tower, made by hand with the amount you want used. Made in Muzaffargarh and delivered all over Pakistan.'],
  flowers: ['Handmade Flower Bouquets in Pakistan', 'Handmade bouquets, with pipe cleaner tulips, lilies and satin ribbon roses. Choose your flower and ribbon colors. Delivered all over Pakistan.'],
  keyrings: ['Handmade Pipe Cleaner Keyrings in Pakistan', 'Handmade pipe cleaner flower keyrings for keys and bags, in the design and colors you pick. Made in Muzaffargarh and delivered all over Pakistan.'],
  mugs: ['Custom Name Mugs and Name Pens in Pakistan', 'Mugs and metallic pens printed with a name, a message or your own photo. See your design before you order. Delivered all over Pakistan.'],
  teddy: ['Teddy Bear Gifts and Beauty Hampers', 'A teddy bear gift and a beauty hamper, wrapped and ready to give. Packed in Muzaffargarh and delivered all over Pakistan.'],
};
// The same list as OCCASIONS in js/shared.js
const OCCASIONS = {
  birthday: ['Birthday Gifts in Pakistan', 'Birthday surprise boxes, gift baskets, chocolate bouquets, name mugs and more. Customized for them and delivered all over Pakistan.'],
  wedding: ['Wedding Gifts in Pakistan', 'Customized wedding gifts: baskets, gift boxes, money bouquets and handmade flowers. Made to order and delivered all over Pakistan.'],
  graduation: ['Graduation Gifts in Pakistan', 'Graduation bouquets, name mugs, name pens and gift boxes, made to order with their name. Delivered all over Pakistan.'],
  eid: ['Eid Gifts in Pakistan', 'Eid gift baskets, chocolate bouquets, money bouquets and gift boxes, made to order and delivered all over Pakistan.'],
  'just-because': ['Just Because Gifts', 'Small handmade gifts for no special reason: keyrings, chocolate bouquets, name mugs and baskets. Delivered all over Pakistan.'],
};

// A few words under the gifts of a category or occasion, so Google and the customer know what we make
const ABOUT = {
  baskets: ['Gift baskets made to order', 'Our baskets hold chocolates, biscuits, chips and snacks, and the kids basket has a soft toy and colors. We cover them with net and tie them with a satin bow. Tell us your budget, your colors and what to put inside.'],
  boxes: ['Surprise boxes for birthdays and more', 'Pick a window box with fairy lights, a hot air balloon box, a clear snack box or a birthday box that opens to a banner. We fill it with chocolates, snacks or small gifts of your choice.'],
  chocolate: ['Chocolate bouquets wrapped by hand', 'A chocolate bouquet looks like flowers but holds chocolate bars, such as Dairy Milk, KitKat, Mars and Snickers. Tell us which chocolates and which wrapping colors you want.'],
  money: ['Money bouquets and money towers', 'We fold or roll the notes by hand and arrange them with flowers. You choose the amount and the colors. A money gift suits birthdays, weddings, graduation and Eid.'],
  flowers: ['Handmade bouquets', 'Tulips and lilies made from pipe cleaner, and roses made from satin ribbon, never fade. Choose the flower, the wrapping and the ribbon color. We do not deliver fresh flowers.'],
  keyrings: ['Pipe cleaner keyrings', 'Each keyring is a soft flower made by hand on a metal ring, for keys or bags. Pick a design and a color, or send us a picture from Pinterest on WhatsApp.'],
  mugs: ['Mugs and pens with a name', 'Write a name and a message, add your own photo to the mug, and see the design before you order. The metallic pen comes in its own box, and the box can carry your words too.'],
  teddy: ['Teddy and beauty gifts', 'A soft red teddy with an embroidered heart, and a beauty hamper with a sheet mask, nail art, a hair bow and earrings, wrapped like a bouquet.'],
  'for-birthday': ['Birthday gift ideas', 'For a surprise, choose a birthday box or a hot air balloon box. For someone who loves sweets, a chocolate bouquet or a snack basket. For something to keep, a mug or a pen with their name.'],
  'for-wedding': ['Wedding gift ideas', 'A money bouquet, a gift box with a satin bow or a handmade bouquet in the wedding colors. Tell us the names and the date, and we agree the details with you on WhatsApp.'],
  'for-graduation': ['Graduation gift ideas', 'A bouquet with a graduation cap, a pen with their name or a money bouquet. We can match the ribbon to the colors of the school or university.'],
  'for-eid': ['Eid gift ideas', 'Baskets and boxes of chocolates for the family, money bouquets for Eidi and small keyrings for friends. Order early, because every gift is made by hand.'],
  'for-just-because': ['Small gifts for any day', 'A keyring, a mug with a name, a small basket or a teddy, to say thank you, sorry or I miss you.'],
};

// Google shows about 60 letters of a title and 160 of a text
const short = (text, most) => text.length <= most ? text : `${text.slice(0, most - 2).replace(/[\s,.]+\S*$/, '')}...`;
const sizesOf = (content, id) => Object.entries(content.pictures[id]?.srcs || {}).sort((a, b) => a[0] - b[0])
  .map(([width, file]) => [Number(width), file.startsWith('https://') ? file : `/${file}`]);
const full = (origin, file) => file && new URL(file, origin).href;
function photo(content, id, sizes, extra) {
  const files = sizesOf(content, id);
  if (!files.length) return '';
  const src = (files.find((f) => f[0] >= 800) || files.at(-1))[1];
  return `<img src="${safe(src)}" srcset="${safe(files.map(([w, f]) => `${f} ${w}w`).join(', '))}" sizes="${sizes}" alt="${safe(content.pictures[id].alt)}" width="800" height="1000" ${extra}>`;
}
const card = (content, gift, i) => `<article class="gift"><a class="gift-link" href="/gift/${safe(gift.id)}"><span class="gift-photo">${photo(content, gift.photos[0], '(max-width: 760px) 46vw, (max-width: 1020px) 31vw, 300px', i < 2 ? 'fetchpriority="high"' : 'loading="lazy"')}</span><h3>${safe(gift.name)}</h3></a></article>`;
// The same rule as moreLike in js/app.js
function moreLike(content, gift) {
  const others = content.products.filter((p) => p.id !== gift.id && sizesOf(content, p.photos?.[0]).length);
  const same = others.filter((p) => p.category_id === gift.category_id);
  const near = others.filter((p) => p.category_id !== gift.category_id && p.occasions?.some((o) => gift.occasions?.includes(o)));
  const list = [...same, ...near].slice(0, 4);
  const small = (p) => { const files = sizesOf(content, p.photos[0]); return (files.find((f) => f[0] >= 480) || files.at(-1))[1]; };
  return list.length ? `<nav class="g-more" aria-label="More gifts"><h3>You may also like</h3><ul>${list.map((p) => `<li><a href="/gift/${safe(p.id)}"><img src="${safe(small(p))}" alt="" width="480" height="600" loading="lazy"><span>${safe(p.name)}</span></a></li>`).join('')}</ul></nav>` : '';
}
// The words under the gifts, with the delivery charge from the settings and links to the other lists
function aboutList(content, id) {
  const charge = Number(content.settings?.website?.delivery?.charge);
  const [title, text] = ABOUT[id] || ['Customized gifts from Muzaffargarh', 'We make every gift after you order it, so you can change the colors, the name and what goes inside.'];
  const links = [...content.categories.filter((c) => c.id !== id && content.products.some((p) => p.category_id === c.id)).map((c) => [`/shop/${c.id}`, c.name]),
    ...Object.keys(OCCASIONS).filter((o) => `for-${o}` !== id && content.products.some((p) => p.occasions?.includes(o))).map((o) => [`/shop/for-${o}`, OCCASIONS[o][0].replace(' in Pakistan', '')])];
  return `<h2>${safe(title)}</h2><p>${safe(text)}</p><p>We make your order in Muzaffargarh and send it to any city in Pakistan. ${charge ? `Delivery is Rs. ${charge.toLocaleString('en-US')}.` : ''} Order here or on WhatsApp, and we confirm the price and the date with you before we start.</p><p>See also: ${links.map(([to, name]) => `<a href="${safe(to)}">${safe(name)}</a>`).join(', ')}.</p>`;
}
const trail = (origin, steps) => ({
  '@context': 'https://schema.org', '@type': 'BreadcrumbList',
  itemListElement: steps.map(([name, path], i) => ({ '@type': 'ListItem', position: i + 1, name, item: origin + path })),
});

// What this address shows, or null when the gift or category does not exist
function describe(content, kind, id, origin) {
  if (kind === 'gift') {
    const gift = content.products.find((p) => p.id === id);
    if (!gift) return null;
    const category = content.categories.find((c) => c.id === gift.category_id);
    const text = [String(gift.description || '').split(/(?<=\.)\s+/).filter((s) => !/\bsamples?\b/.test(s)).join(' '), 'Made to order and delivered all over Pakistan.'].filter(Boolean).join(' ');
    return {
      title: `${gift.name}${gift.name.length < 28 ? ' in Pakistan' : ''} | ${NAME}`,
      text: short(text, 160),
      image: full(origin, sizesOf(content, gift.photos[0]).at(-1)?.[1]),
      gift: `<div class="gift-view"><div><div class="g-pic">${photo(content, gift.photos[0], '(max-width: 760px) 92vw, 440px', 'class="g-main" fetchpriority="high"')}</div></div>
    <div class="g-info"><h1 id="gift-name">${safe(gift.name)}</h1><p class="g-text">${safe(gift.description)}</p>${gift.inside?.length ? `<h3>${gift.options?.length || gift.custom ? 'What you get' : 'In this photo'}</h3><ul class="g-inside">${gift.inside.map((x) => `<li>${safe(x)}</li>`).join('')}</ul>` : ''}${category ? `<p>More: <a href="/shop/${safe(category.id)}">${safe(category.name)}</a></p>` : ''}</div></div>${moreLike(content, gift)}`,
      data: trail(origin, [['Home', '/'], ...(category ? [[category.name, `/shop/${category.id}`]] : []), [gift.name, `/gift/${gift.id}`]]),
    };
  }
  let gifts = content.products;
  let [heading, text] = ['Customized Gifts in Pakistan', 'Gift baskets, gift boxes, bouquets, name mugs and pens, made to order in Muzaffargarh and delivered all over Pakistan.'];
  if (id) {
    const occasion = id.startsWith('for-') && OCCASIONS[id.slice(4)];
    const category = content.categories.find((c) => c.id === id);
    if (!occasion && !category) return null;
    gifts = gifts.filter((p) => occasion ? p.occasions?.includes(id.slice(4)) : p.category_id === id);
    [heading, text] = occasion || CATEGORIES[id] || [`${category.name} in Pakistan`, `${category.name} from ${NAME}. Made to order in Muzaffargarh and delivered all over Pakistan.`];
  }
  return {
    title: `${heading} | ${NAME}`, text, heading,
    image: full(origin, sizesOf(content, gifts[0]?.photos[0]).at(-1)?.[1]),
    list: gifts.map((p, i) => card(content, p, i)).join(''),
    about: aboutList(content, id),
    data: trail(origin, [['Home', '/'], ['All gifts', '/shop'], ...(id ? [[heading, `/shop/${id}`]] : [])]),
  };
}

// The offer line at the top is there from the start, so the page does not jump. js/app.js adds the exact words and colors.
function showOffer(html, content) {
  const offer = content.offers?.find((o) => Date.now() < Date.parse(o.ends_at));
  if (!offer) return html;
  return html.replace('aria-label="Offer" hidden>', 'aria-label="Offer">')
    .replace('<strong id="offer-label"></strong>', () => `<strong id="offer-label">${safe(offer.name)}</strong>`)
    .replace('<span id="offer-text"></span>', () => `<span id="offer-text">${safe(offer.text)}</span>`);
}
function fillPage(html, page, address) {
  const put = (text, pattern, value) => text.replace(pattern, (all, before, after) => before + safe(value) + after);
  html = put(html, /(<title>)[^<]*(<\/title>)/, page.title);
  html = put(html, /(<meta name="description" content=")[^"]*(")/, page.text);
  html = put(html, /(<link rel="canonical" href=")[^"]*(")/, address);
  html = put(html, /(<meta property="og:title" content=")[^"]*(")/, page.title);
  html = put(html, /(<meta property="og:description" content=")[^"]*(")/, page.text);
  html = put(html, /(<meta property="og:url" content=")[^"]*(")/, address);
  if (page.image) html = put(html, /(<meta property="og:image" content=")[^"]*(")/, page.image);
  // The big picture of the home page is not needed first here
  html = html.replace(/\s*<link rel="preload" as="image"[^>]*>/, '');
  html = html.replace('</head>', () => `<script type="application/ld+json">${JSON.stringify(page.data).replace(/</g, '\\u003c')}</script>\n</head>`);
  // Open the shop, not the home page
  html = html.replace('<div id="home">', '<div id="home" hidden>').replace('<section id="shop-view" class="shop" hidden>', '<section id="shop-view" class="shop">');
  if (page.gift) return html.replace('<div id="gift-modal" class="modal-overlay"', '<div id="gift-modal" class="modal-overlay active"').replace('<div id="gift-body"></div>', () => `<div id="gift-body">${page.gift}</div>`);
  html = put(html, /(<h1 id="shop-title"[^>]*>)[^<]*(<\/h1>)/, page.heading);
  html = html.replace('<p id="shop-intro" hidden></p>', () => `<p id="shop-intro">${safe(page.text)}</p>`);
  html = html.replace('<div id="shop-about" hidden></div>', () => `<div id="shop-about">${page.about}</div>`);
  return html.replace('<div class="gifts" id="shop-list"></div>', () => `<div class="gifts" id="shop-list">${page.list}</div>`);
}

// The home page with its categories and popular gifts already in it. js/app.js draws them again with prices and buttons.
function fillHome(html, content) {
  const popular = content.products.filter((p) => p.popular);
  return html
    .replace('<div class="cats" id="cats"></div>', () => `<div class="cats" id="cats">${content.categories.map((c) => `<a class="cat" href="/shop/${safe(c.id)}"><span>${safe(c.name)}</span></a>`).join('')}</div>`)
    .replace('<div class="gifts" id="popular-list"></div>', () => `<div class="gifts" id="popular-list">${popular.map((p) => card(content, p, 9)).join('')}</div>`);
}

// All addresses for Google, and the photos of every gift for Google Images
function sitemap(content, origin) {
  const filled = content.categories.filter((c) => content.products.some((p) => p.category_id === c.id));
  const occasions = Object.keys(OCCASIONS).filter((o) => content.products.some((p) => p.occasions?.includes(o)));
  const paths = ['/', '/shop', ...filled.map((c) => `/shop/${c.id}`), ...occasions.map((o) => `/shop/for-${o}`), ...content.products.map((p) => `/gift/${p.id}`)];
  const photos = Object.fromEntries(content.products.map((p) => [`/gift/${p.id}`, (p.photos || []).map((id) => full(origin, sizesOf(content, id).at(-1)?.[1])).filter(Boolean)]));
  return `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9" xmlns:image="http://www.google.com/schemas/sitemap-image/1.1">\n${paths.map((p) => `  <url><loc>${safe(origin + p)}</loc>${(photos[p] || []).map((x) => `<image:image><image:loc>${safe(x)}</image:loc></image:image>`).join('')}</url>`).join('\n')}\n</urlset>\n`;
}

module.exports = { describe, fillPage, fillHome, showOffer, sitemap };
