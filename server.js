// The web server of the website. Hostinger starts it with "npm start"; on your computer: node server.js
// It needs no other packages. It sends the files, adds the security rules of _headers,
// and fills the pages of gifts and categories for Google and WhatsApp (server/pages.js).
const http = require('node:http');
const fs = require('node:fs');
const path = require('node:path');
const zlib = require('node:zlib');
const crypto = require('node:crypto');
const { describe, fillPage, fillHome, showOffer, sitemap } = require('./server/pages.js');

const PORT = process.env.PORT || 8000;
const ROOT = __dirname;
const read = (file) => fs.readFileSync(path.join(ROOT, file), 'utf8');

// Only these are the website. Everything else in the repository answers "not found".
const PUBLIC_FILES = ['index.html', '404.html', 'robots.txt', 'sitemap.xml'];
const PUBLIC_FOLDERS = ['admin', 'css', 'js', 'src'];
const TYPES = {
  '.html': 'text/html; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.txt': 'text/plain; charset=utf-8',
  '.xml': 'application/xml; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.webp': 'image/webp',
  '.woff2': 'font/woff2',
};
const TEXT = /^(text\/|application\/xml|image\/svg)/;

// The address of the live website is written once, in index.html
const SITE = new URL(read('index.html').match(/<link rel="canonical" href="([^"]+)"/)[1]).origin;
const config = read('js/config.js');
const DB_URL = config.match(/SUPABASE_URL = '(https?:\/\/[^']+)'/)[1];
const DB_KEY = config.match(/SUPABASE_KEY = '([\w.-]+)'/)[1];

// ---------- Security and caching rules, from _headers ----------
const rules = [];
for (const line of read('_headers').split(/\r?\n/)) {
  if (line.startsWith('/')) rules.push([line.trim().replace(/\*$/, ''), []]);
  else if (/^\s+[\w-]+:/.test(line)) { const i = line.indexOf(':'); rules.at(-1)[1].push([line.slice(0, i).trim(), line.slice(i + 1).trim()]); }
}
// The more exact rule (/src/opt/) wins over the wider one (/src/)
rules.sort((a, b) => a[0].length - b[0].length);
const headersFor = (address) => Object.fromEntries(rules.filter(([start]) => address.startsWith(start)).flatMap(([, list]) => list));

// ---------- Answers ----------
const packed = new Map(); // small versions of text files, made once
function shrink(req, headers, body) {
  if (!TEXT.test(headers['Content-Type']) || body.length < 800) return body;
  headers.Vary = 'Accept-Encoding';
  const accepts = String(req.headers['accept-encoding'] || '');
  const how = /\bbr\b/.test(accepts) ? 'br' : /\bgzip\b/.test(accepts) ? 'gzip' : '';
  if (!how) return body;
  headers['Content-Encoding'] = how;
  const key = how + headers.ETag;
  if (!packed.has(key)) {
    if (packed.size > 300) packed.clear();
    packed.set(key, how === 'br' ? zlib.brotliCompressSync(body, { params: { [zlib.constants.BROTLI_PARAM_QUALITY]: 6 } }) : zlib.gzipSync(body));
  }
  return packed.get(key);
}
function send(req, res, code, address, type, body, extra = {}) {
  body = Buffer.isBuffer(body) ? body : Buffer.from(body);
  // Browsers ask each time if a page or script changed, so a new version shows right away
  const headers = { 'Cache-Control': 'public, max-age=0, must-revalidate', ...headersFor(address), 'Content-Type': type, ...extra };
  if (code !== 200) headers['Cache-Control'] = 'no-store';
  headers.ETag = `W/"${crypto.createHash('sha1').update(body).digest('base64url')}"`;
  if (code === 200 && String(req.headers['if-none-match'] || '').split(/,\s*/).includes(headers.ETag)) {
    delete headers['Content-Type'];
    res.writeHead(304, headers);
    return res.end();
  }
  body = shrink(req, headers, body);
  headers['Content-Length'] = body.length;
  res.writeHead(code, headers);
  res.end(req.method === 'HEAD' ? undefined : body);
}
function redirect(res, code, to) {
  res.writeHead(code, { ...headersFor('/'), Location: to, 'Cache-Control': 'no-store' });
  res.end();
}
const notFound = async (req, res) => send(req, res, 404, '/', TYPES['.html'], await fs.promises.readFile(path.join(ROOT, '404.html')));

// ---------- Gifts and categories from the database ----------
// Kept for a minute. When the database does not answer, the last known gifts are used and it asks again soon.
function remember(seconds, load) {
  let value, next = 0, busy;
  return async () => {
    if (Date.now() > next) {
      busy ??= load().then((x) => { value = x; next = Date.now() + seconds * 1000; }, (error) => { console.error('Database:', error.message); next = Date.now() + 3000; })
        .finally(() => { busy = null; });
      if (value === undefined) await busy; // the first visitor waits, later ones get the last answer at once
    }
    return value;
  };
}
async function ask(address) {
  const answer = await fetch(DB_URL + address, { headers: { apikey: DB_KEY }, signal: AbortSignal.timeout(8000) });
  if (!answer.ok) throw new Error(`answered ${answer.status}`);
  return answer.json();
}
const readContent = remember(60, () => ask('/rest/v1/rpc/site_content'));

// The picture WhatsApp and Facebook show for the website link, chosen in /admin
const sharePicture = remember(600, async () => {
  const start = { type: 'image/jpeg', body: fs.readFileSync(path.join(ROOT, 'src/og-image-2.jpg')) };
  try {
    const chosen = Object.values((await ask('/rest/v1/site_pictures?slot=eq.share&select=pictures(srcs)'))[0].pictures.srcs).at(-1);
    if (!chosen.startsWith(`${DB_URL}/storage/v1/object/public/`)) return start;
    const image = await fetch(chosen, { signal: AbortSignal.timeout(6000) });
    const type = image.headers.get('Content-Type') || '';
    return image.ok && /^image\/(jpeg|png|webp)$/.test(type) ? { type, body: Buffer.from(await image.arrayBuffer()) } : start;
  } catch { return start; }
});

async function answer(req, res) {
  if (req.method !== 'GET' && req.method !== 'HEAD') {
    res.writeHead(405, { ...headersFor('/'), Allow: 'GET, HEAD' });
    return res.end();
  }
  const [raw, query] = req.url.split(/\?(.*)/s);
  let address;
  try { address = decodeURIComponent(raw); } catch { return send(req, res, 400, '/', TYPES['.txt'], 'Bad Request'); }
  if (/[\0\\]/.test(address)) return notFound(req, res);

  // One address for Google: www goes to the address without www, or the other way round
  const host = String(req.headers['x-forwarded-host'] || req.headers.host || '').toLowerCase();
  const own = new URL(SITE).host;
  if (host !== own && host.replace(/^www\./, '') === own.replace(/^www\./, '')) return redirect(res, 301, SITE + (raw.startsWith('//') ? '/' : req.url));

  if (address === '/admin') return redirect(res, 301, '/admin/');
  if (address === '/index.html') return redirect(res, 301, `/${query ? `?${query}` : ''}`);
  if (address === '/share-image.jpg') {
    const { type, body } = await sharePicture();
    return send(req, res, 200, address, type, body, { 'Cache-Control': 'public, max-age=3600' });
  }
  if (address === '/sitemap.xml') {
    const content = await readContent();
    if (content) return send(req, res, 200, address, TYPES['.xml'], sitemap(content, SITE), { 'Cache-Control': 'public, max-age=3600' });
  }
  if (/^\/(gift|shop)(\/|$)/.test(address)) {
    const [, kind, id] = address.match(/^\/(gift|shop)(?:\/([a-z0-9-]+))?\/?$/) || [];
    if (!kind || (kind === 'gift' && !id)) return redirect(res, 302, '/#shop');
    const [home, content] = await Promise.all([fs.promises.readFile(path.join(ROOT, 'index.html'), 'utf8'), readContent()]);
    const page = content && describe(content, kind, id, SITE);
    if (content && !page) return redirect(res, 302, '/#shop'); // a gift that was removed or never existed
    return send(req, res, 200, address, TYPES['.html'], page ? showOffer(fillPage(home, page, `${SITE}/${kind}${id ? `/${id}` : ''}`), content) : home);
  }

  if (address === '/') {
    // When the gifts are not here within half a second, the page goes out without them and js/app.js adds them
    const [home, content] = await Promise.all([fs.promises.readFile(path.join(ROOT, 'index.html'), 'utf8'), Promise.race([readContent(), new Promise((done) => { setTimeout(done, 500); })])]);
    return send(req, res, 200, address, TYPES['.html'], content ? showOffer(fillHome(home, content), content) : home);
  }

  const file = path.normalize(address.endsWith('/') ? `${address}index.html` : address).split(path.sep).filter(Boolean);
  const type = TYPES[path.extname(file.at(-1) || '').toLowerCase()];
  const allowed = file.length === 1 ? PUBLIC_FILES.includes(file[0]) : PUBLIC_FOLDERS.includes(file[0]);
  if (!type || !allowed || file.some((part) => part.startsWith('.'))) return notFound(req, res);
  let body;
  try { body = await fs.promises.readFile(path.join(ROOT, ...file)); } catch { return notFound(req, res); }
  return send(req, res, 200, address, type, body);
}

const server = http.createServer((req, res) => {
  answer(req, res).catch((error) => {
    console.error(req.method, req.url.slice(0, 200), error);
    if (res.headersSent) return res.destroy();
    res.writeHead(500, { ...headersFor('/'), 'Content-Type': TYPES['.txt'], 'Cache-Control': 'no-store' });
    res.end('Something went wrong. Please try again.');
  });
});
// On your computer only you can open it; on the hosting the provider gives the port
const ready = () => { console.log(`Dreamy Gift Studio is running on port ${PORT}`); readContent(); };
if (process.env.PORT) server.listen(PORT, ready); else server.listen(PORT, '127.0.0.1', ready);
