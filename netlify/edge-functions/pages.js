// Google, WhatsApp and Facebook do not see what comes after "#". So every gift, category and occasion also has its own address:
//   /gift/red-basket   /shop/baskets   /shop/for-birthday   /shop
// This function answers with the normal page, already filled with that gift or list: title, text, picture and links.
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

let database; // the address and public key do not change while this copy of the website is online
async function readContent(origin) {
  if (!database) {
    const config = await (await fetch(`${origin}/js/config.js`)).text();
    database = [config.match(/SUPABASE_URL = '(https:\/\/[a-z0-9]+\.supabase\.co)'/)[1], config.match(/SUPABASE_KEY = '([\w.-]+)'/)[1]];
  }
  const [url, key] = database;
  const answer = await fetch(`${url}/rest/v1/rpc/site_content`, { headers: { apikey: key }, signal: AbortSignal.timeout(4000) });
  if (!answer.ok) throw new Error(`Database answered ${answer.status}`);
  return answer.json();
}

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
const trail = (origin, steps) => ({
  '@context': 'https://schema.org', '@type': 'BreadcrumbList',
  itemListElement: steps.map(([name, path], i) => ({ '@type': 'ListItem', position: i + 1, name, item: origin + path })),
});

// What this address shows, or null when the gift or category does not exist
export function describe(content, kind, id, origin) {
  if (kind === 'gift') {
    const gift = content.products.find((p) => p.id === id);
    if (!gift) return null;
    const category = content.categories.find((c) => c.id === gift.category_id);
    const text = [gift.description, 'Made to order and delivered all over Pakistan.'].filter(Boolean).join(' ');
    return {
      title: `${gift.name}${gift.name.length < 28 ? ' in Pakistan' : ''} | ${NAME}`,
      text: short(text, 160),
      image: full(origin, sizesOf(content, gift.photos[0]).at(-1)?.[1]),
      gift: `<div class="gift-view"><div><div class="g-pic">${photo(content, gift.photos[0], '(max-width: 760px) 92vw, 440px', 'class="g-main" fetchpriority="high"')}</div></div>
    <div class="g-info"><h1 id="gift-name">${safe(gift.name)}</h1><p class="g-text">${safe(gift.description)}</p>${gift.inside?.length ? `<h3>${gift.options?.length || gift.custom ? 'What you get' : 'In this photo'}</h3><ul class="g-inside">${gift.inside.map((x) => `<li>${safe(x)}</li>`).join('')}</ul>` : ''}${category ? `<p>More: <a href="/shop/${safe(category.id)}">${safe(category.name)}</a></p>` : ''}</div></div>`,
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
    data: trail(origin, [['Home', '/'], ['All gifts', '/shop'], ...(id ? [[heading, `/shop/${id}`]] : [])]),
  };
}

export function fillPage(html, page, address) {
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
  return html.replace('<div class="gifts" id="shop-list"></div>', () => `<div class="gifts" id="shop-list">${page.list}</div>`);
}

export function sitemap(content, origin) {
  const filled = content.categories.filter((c) => content.products.some((p) => p.category_id === c.id));
  const occasions = Object.keys(OCCASIONS).filter((o) => content.products.some((p) => p.occasions?.includes(o)));
  const paths = ['/', '/shop', ...filled.map((c) => `/shop/${c.id}`), ...occasions.map((o) => `/shop/for-${o}`), ...content.products.map((p) => `/gift/${p.id}`)];
  return `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${paths.map((p) => `  <url><loc>${safe(origin + p)}</loc></url>`).join('\n')}\n</urlset>\n`;
}

export default async (request, context) => {
  const { origin, pathname } = new URL(request.url);
  if (pathname === '/sitemap.xml') {
    try {
      return new Response(sitemap(await readContent(origin), origin), { headers: { 'Content-Type': 'application/xml; charset=utf-8', 'Cache-Control': 'public, max-age=3600' } });
    } catch { return context.next(); } // the small sitemap.xml file
  }
  const [, kind, id] = pathname.match(/^\/(gift|shop)(?:\/([a-z0-9-]+))?\/?$/) || [];
  if (!kind || (kind === 'gift' && !id)) return Response.redirect(`${origin}/#shop`, 302);
  const [home, content] = await Promise.all([fetch(`${origin}/`), readContent(origin).catch(() => null)]);
  const page = content && describe(content, kind, id, origin);
  // A gift that was removed or never existed
  if (content && !page) return Response.redirect(`${origin}/#shop`, 302);

  const headers = new Headers(home.headers); // the security rules of _headers come along
  ['content-length', 'content-encoding', 'etag', 'age', 'cache-status'].forEach((name) => headers.delete(name));
  // Netlify keeps a finished page for a minute, and may show it once more while it makes a new one
  if (page && home.ok) headers.set('Netlify-CDN-Cache-Control', 'public, s-maxage=60, stale-while-revalidate=3600');
  const html = await home.text();
  return new Response(page ? fillPage(html, page, `${origin}/${kind}${id ? `/${id}` : ''}`) : html, { status: home.status, headers });
};

export const config = { path: ['/gift/*', '/shop', '/shop/*', '/sitemap.xml'], cache: 'manual' };
