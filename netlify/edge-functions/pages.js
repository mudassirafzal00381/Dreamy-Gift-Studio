// Google, WhatsApp and Facebook do not see what comes after "#". So every gift and category also has its own address:
//   /gift/red-basket   /shop/baskets   /shop
// This function answers with the normal page, but with the title, text and picture of that gift. js/app.js then opens it.
// It also lists these addresses for Google in /sitemap.xml. Everything comes from the database, so new gifts need no work here.
const NAME = 'Dreamy Gift Studio';
const safe = (text) => String(text ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);

async function readContent(origin) {
  const config = await (await fetch(`${origin}/js/config.js`)).text();
  const [, url] = config.match(/SUPABASE_URL = '(https:\/\/[a-z0-9]+\.supabase\.co)'/);
  const [, key] = config.match(/SUPABASE_KEY = '([\w.-]+)'/);
  const answer = await fetch(`${url}/rest/v1/rpc/site_content`, { headers: { apikey: key }, signal: AbortSignal.timeout(4000) });
  if (!answer.ok) throw new Error(`Database answered ${answer.status}`);
  return answer.json();
}

// What this address shows, or null when the gift or category does not exist
export function describe(content, kind, id, origin) {
  if (kind === 'gift') {
    const gift = content.products.find((p) => p.id === id);
    if (!gift) return null;
    const files = Object.entries(content.pictures[gift.photos[0]]?.srcs || {}).sort((a, b) => a[0] - b[0]);
    const file = files.at(-1)?.[1];
    return {
      title: `${gift.name} | ${NAME}`,
      text: [gift.description, 'Delivered all over Pakistan.'].filter(Boolean).join(' '),
      image: file && (file.startsWith('https://') ? file : `${origin}/${file}`),
    };
  }
  if (!id) return { title: `All gifts | ${NAME}`, text: 'Handmade gifts from Muzaffargarh, delivered all over Pakistan.' };
  const category = content.categories.find((c) => c.id === id);
  return category && { title: `${category.name} | ${NAME}`, text: `${category.name} from ${NAME}. Handmade in Muzaffargarh, delivered all over Pakistan.` };
}

export function fillPage(html, page, address) {
  const put = (text, pattern, value) => text.replace(pattern, (all, before, after) => before + safe(value) + after);
  html = put(html, /(<title>)[^<]*(<\/title>)/, page.title);
  html = put(html, /(<meta name="description" content=")[^"]*(")/, page.text);
  html = put(html, /(<link rel="canonical" href=")[^"]*(")/, address);
  html = put(html, /(<meta property="og:title" content=")[^"]*(")/, page.title);
  html = put(html, /(<meta property="og:description" content=")[^"]*(")/, page.text);
  html = put(html, /(<meta property="og:url" content=")[^"]*(")/, address);
  return page.image ? put(html, /(<meta property="og:image" content=")[^"]*(")/, page.image) : html;
}

export function sitemap(content, origin) {
  const filled = content.categories.filter((c) => content.products.some((p) => p.category_id === c.id));
  const paths = ['/', '/shop', ...filled.map((c) => `/shop/${c.id}`), ...content.products.map((p) => `/gift/${p.id}`)];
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
  let page = null;
  let reached = true;
  try { page = kind && describe(await readContent(origin), kind, id, origin); } catch { reached = false; }
  // A gift that was removed or never existed
  if (!kind || (kind === 'gift' && !id) || (reached && !page)) return Response.redirect(`${origin}/#shop`, 302);

  const home = await fetch(`${origin}/`);
  const headers = new Headers(home.headers); // the security rules of _headers come along
  ['content-length', 'content-encoding', 'etag', 'age', 'cache-status'].forEach((name) => headers.delete(name));
  const html = await home.text();
  return new Response(page ? fillPage(html, page, `${origin}/${kind}${id ? `/${id}` : ''}`) : html, { status: home.status, headers });
};

export const config = { path: ['/gift/*', '/shop', '/shop/*', '/sitemap.xml'] };
