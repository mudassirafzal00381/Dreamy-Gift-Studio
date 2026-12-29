// =========================================================================
// ADMIN PANEL (/admin)
// The database decides who may change what (database/setup.sql). Nothing here is a secret.
// =========================================================================

let db = null;
const data = { orders: [], products: [], categories: [], pictures: [], reviews: [], offers: [], uses: {}, offersReady: false, site: {}, settings: {}, draft: null, versions: [], siteReady: false };
const view = byId('view');
const panel = byId('panel');

// Shapes used on the website. "sharp" is the width a picture needs to look clear.
const KINDS = {
  product: { name: 'Product', ratio: 4 / 5, sizes: [480, 800, 1200], sharp: 800 },
  banner: { name: 'Main banner', ratio: 15 / 17, sizes: [600, 1000], sharp: 1000 },
  category: { name: 'Category', ratio: 1, sizes: [480], sharp: 480, whole: true },
  gallery: { name: 'Keyring and design', ratio: 1, sizes: [400, 800], sharp: 400 },
  offer: { name: 'Offer', ratio: 2, sizes: [800, 1600], sharp: 1200 },
  logo: { name: 'Logo', ratio: 1, sizes: [96, 256], sharp: 192, whole: true },
  // Apps that show link pictures understand JPG best
  share: { name: 'Sharing picture', ratio: 1200 / 630, sizes: [1200], sharp: 1200, jpeg: true },
};
const SLOTS = { banner: 'Main picture', logo: 'Logo', mug: 'Name mug picture', icon: 'Browser icon', share: 'Sharing picture' };

// =========================================================================
// SMALL HELPERS
// =========================================================================

function toast(text, bad = false) {
  const box = byId('toasts');
  const p = document.createElement('p');
  p.setAttribute('role', bad ? 'alert' : 'status');
  p.className = bad ? 'bad' : '';
  p.textContent = text;
  box.append(p);
  // Shown again each time, so it sits above an open window
  if (box.matches(':popover-open')) box.hidePopover();
  box.showPopover();
  setTimeout(() => { p.remove(); if (!box.children.length) box.hidePopover(); }, bad ? 7000 : 3500);
}

function errorText(error) {
  const text = error?.message || String(error);
  if (/fetch|network|load failed/i.test(text)) return 'No connection. Check your internet and try again.';
  if (/jwt|token|session/i.test(text)) return 'You were signed out. Please sign in again.';
  if (/sale_price/.test(text)) return 'The sale price must be lower than the normal price.';
  if (/offers_code_key/.test(text)) return 'Another coupon already has this code. Write a different one.';
  if (/row-level security|permission denied/i.test(text)) return 'This account is not allowed to change the website.';
  return text;
}

// Runs one database change. Shows the result, and returns true only when something was really saved.
async function save(query, message) {
  let result;
  try { result = await query; } catch (error) { result = { error }; }
  const nothing = Array.isArray(result.data) && !result.data.length;
  if (result.error || nothing) {
    toast(`Not saved. ${nothing ? 'It was already deleted, or you were signed out.' : errorText(result.error)}`, true);
    return false;
  }
  if (message) toast(message);
  return true;
}

// hold: for things that cannot be undone. The button must be held for a moment, so a wrong tap does nothing.
const resetHold = holdToConfirm(byId('ask-yes'));
function ask(title, text, button, hold = false) {
  const box = byId('ask');
  byId('ask-title').textContent = title;
  byId('ask-text').textContent = text;
  byId('ask-yes').textContent = hold ? `Hold to ${button[0].toLowerCase()}${button.slice(1)}` : button;
  byId('ask-yes').toggleAttribute('data-hold', hold);
  byId('ask-hint').hidden = !hold;
  resetHold();
  box.returnValue = 'no';
  box.showModal();
  growFromPress(box);
  return new Promise(resolve => box.addEventListener('close', () => resolve(box.returnValue === 'yes'), { once: true }));
}

const newId = (name, taken) => {
  const base = name.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 40) || 'item';
  let id = base;
  for (let n = 2; taken.some(x => x.id === id); n++) id = `${base}-${n}`;
  return id;
};
const options = (list, chosen) => list.map(([value, name]) => `<option value="${escapeHtml(value)}"${value === chosen ? ' selected' : ''}>${escapeHtml(name)}</option>`).join('');
const pictureOf = (id) => data.pictures.find(p => p.id === id);
const thumb = (id, cls = 'thumb') => {
  const src = pictureAt(pictureOf(id), 200);
  return src ? `<img class="${cls}" src="${escapeHtml(src)}" alt="" loading="lazy">` : `<span class="${cls}"><i class="ph ph-image" aria-hidden="true"></i></span>`;
};
const empty = (icon, text) => `<div class="empty"><i class="ph ph-${icon}" aria-hidden="true"></i><p>${text}</p></div>`;

// Days and months are counted in Pakistan time
const day = (date) => new Date(date).toLocaleDateString('en-CA', { timeZone: 'Asia/Karachi' });
const niceDate = (date) => new Date(date).toLocaleString('en-GB', { timeZone: 'Asia/Karachi', day: 'numeric', month: 'short', hour: 'numeric', minute: '2-digit', hour12: true });
const deliveryDay = (date) => date ? new Date(`${date}T12:00:00Z`).toLocaleDateString('en-GB', { weekday: 'short', day: 'numeric', month: 'short', year: 'numeric' }) : 'Not given';

// =========================================================================
// SIGN IN
// =========================================================================

const recovering = /type=recovery/.test(location.hash);
const linkProblem = new URLSearchParams(location.hash.slice(1)).get('error_description');

function gate(show) {
  byId('gate').hidden = !show;
  byId('app').hidden = Boolean(show);
  ['gate-loading', 'gate-off', 'login-form', 'password-form'].forEach(id => { byId(id).hidden = id !== show; });
}
function say(id, text, good = false) {
  const box = byId(id);
  box.textContent = text;
  box.classList.toggle('good', good);
  box.hidden = !text;
}

async function start() {
  db = await dbReady;
  if (!db) {
    if (DB_CONFIGURED) {
      byId('gate-off').querySelector('h1').textContent = 'No connection';
      byId('gate-off-text').textContent = 'The database cannot be reached. Check your internet and open this page again.';
    }
    return gate('gate-off');
  }
  db.auth.onAuthStateChange((event) => {
    if (event === 'PASSWORD_RECOVERY') gate('password-form');
    if (event === 'SIGNED_OUT') { site = null; closeAll(); gate('login-form'); }
  });
  const { data: { session } } = await db.auth.getSession();
  if (recovering && session) return gate('password-form');
  if (!session) {
    gate('login-form');
    if (linkProblem) say('login-message', `${linkProblem}. Press "Forgot password?" to get a new link.`);
    return;
  }
  enter();
}

async function enter() {
  gate('gate-loading');
  const { data: isAdmin, error } = await db.rpc('is_admin');
  if (error || isAdmin !== true) {
    if (!error) await db.auth.signOut();
    gate('login-form');
    return say('login-message', error ? errorText(error) : 'This account is not an admin of the studio.');
  }
  // The panel opens at once with grey rows in the shape of the list, and the real list fades in over them
  loading = true;
  view.innerHTML = `<p class="sr-only" role="status">Opening the admin panel</p><div aria-hidden="true"><div class="skeleton sk-head"></div><div class="skeleton sk-tools"></div><div class="rows">${'<div class="skeleton sk-row"></div>'.repeat(6)}</div></div>`;
  gate('');
  const ready = await load();
  loading = false;
  if (!ready) return gate('login-form');
  route();
  if (!calm.matches) view.animate([{ opacity: 0 }, { opacity: 1 }], { duration: 320, easing: 'ease-out' });
  cleanPhotos();
}

byId('login-form').addEventListener('submit', async (e) => {
  e.preventDefault();
  say('login-message', '');
  const button = e.target.querySelector('[type="submit"]');
  if (button.disabled) return;
  const progress = progressButton(button, 'Signing in');
  const { error } = await db.auth.signInWithPassword({ email: byId('login-email').value.trim(), password: byId('login-password').value }).finally(progress.end);
  if (error) return say('login-message', /invalid/i.test(error.message) ? 'Wrong email or password.' : errorText(error));
  byId('login-password').value = '';
  enter();
});

byId('password-form').addEventListener('submit', async (e) => {
  e.preventDefault();
  const { error } = await db.auth.updateUser({ password: byId('new-password').value });
  if (error) return say('password-message', error.message);
  byId('new-password').value = '';
  history.replaceState(null, '', location.pathname);
  toast('New password saved');
  enter();
});

async function forgot() {
  const email = byId('login-email');
  if (!email.value || !email.reportValidity()) { email.focus(); return say('login-message', 'Write your email first, then press "Forgot password?".'); }
  const { error } = await db.auth.resetPasswordForEmail(email.value.trim(), { redirectTo: `${location.origin}/admin/` });
  say('login-message', error ? errorText(error) : 'If this email belongs to an admin, a link to choose a new password is on its way.', !error);
}

// =========================================================================
// DATA AND PAGES
// =========================================================================

async function load() {
  const results = await Promise.all([
    db.from('orders').select('*').order('created_at', { ascending: false }).limit(1000),
    db.from('products').select('*').order('sort').order('created_at', { ascending: false }),
    db.from('categories').select('*').order('sort').order('name'),
    db.from('pictures').select('*').order('created_at', { ascending: false }).order('id'),
    db.from('reviews').select('*').order('created_at', { ascending: false }).limit(1000),
    db.from('site_pictures').select('*'),
    db.from('site_settings').select('*'),
  ]);
  const [drafts, versions, offers, uses] = await Promise.all([
    db.from('site_draft').select('*'),
    db.from('site_versions').select('*').order('id', { ascending: false }).limit(20),
    db.from('offers').select('*'),
    db.rpc('offer_uses'),
  ]);
  const failed = results.find(r => r.error);
  if (failed) { toast(`Could not load. ${errorText(failed.error)}`, true); return false; }
  const [orders, products, categories, pictures, reviews, site, settings] = results.map(r => r.data);
  Object.assign(data, { orders, products, categories, pictures, reviews });
  data.site = Object.fromEntries(site.map(s => [s.slot, s.picture_id]));
  data.settings = Object.fromEntries(settings.map(s => [s.key, s.value]));
  data.siteReady = !drafts.error && !versions.error;
  data.offersReady = !offers.error && !uses.error;
  // Before database/offers.sql: the one offer of the old settings, only to show prices
  data.offers = data.offersReady ? offers.data : offersIn({ settings: data.settings, products }).map(o => ({ ...o, starts_at: 0 }));
  data.uses = uses.data || {};
  data.draft = drafts.data?.[0] || null;
  data.versions = versions.data || [];
  badges();
  return true;
}
function badges() {
  [['orders', data.orders], ['reviews', data.reviews]].forEach(([name, list]) => {
    const n = list.filter(x => x.status === 'pending').length;
    byId(`badge-${name}`).textContent = n;
    byId(`badge-${name}`).hidden = !n;
  });
}
async function refresh() { await load(); render(); }

const PAGES = { orders: ordersPage, products: productsPage, categories: categoriesPage, pictures: picturesPage, reviews: reviewsPage, offers: offersPage, website: websitePage };
let page = 'orders';
let loading = false;
const find = { orders: { q: '', status: '', period: '' }, products: { q: '', cat: '' }, pictures: { kind: '' }, reviews: { status: 'pending' } };

function route() {
  const name = location.hash.slice(1);
  page = Object.hasOwn(PAGES, name) ? name : 'orders';
  document.querySelectorAll('.tabs a').forEach(a => a.hash === `#${page}` ? a.setAttribute('aria-current', 'page') : a.removeAttribute('aria-current'));
  glidePill(document.querySelector('.tabs'));
  render();
  window.scrollTo(0, 0);
}
function render() { if (!byId('app').hidden && !loading) PAGES[page](); }
window.addEventListener('hashchange', () => { if (!byId('app').hidden) route(); });

// New orders appear without reloading the page
setInterval(async () => {
  if (document.hidden || byId('app').hidden || loading || document.querySelector('dialog[open]')) return;
  const { data: orders, error } = await db.from('orders').select('*').order('created_at', { ascending: false }).limit(1000);
  if (error || JSON.stringify(orders) === JSON.stringify(data.orders) || document.querySelector('dialog[open]')) return;
  const fresh = orders.filter(o => !data.orders.some(x => x.id === o.id)).length;
  data.orders = orders;
  badges();
  if (page === 'orders') listOrders();
  if (fresh) toast(fresh === 1 ? 'New order' : `${fresh} new orders`);
}, 30000);

// One click listener: data-do names the action, data-id what it works on
const DO = {
  forgot, signOut: () => db.auth.signOut(), refresh: async () => { await refresh(); toast('Up to date'); },
  openOrder, printSlip, deleteOrder, downloadOrders, statOrders,
  editProduct, newProduct: () => editProduct(''), copyProduct, hideProduct, deleteProduct,
  editCategory, newCategory: () => editCategory(''), hideCategory, deleteCategory, categoryPicture, categoryLibrary,
  addPicture, openPicture, replacePicture, deletePicture,
  uploadPhotos, libraryPhotos, mainPhoto, removePhoto, addOption, removeOption, optionPicture,
  reviewStatus, deleteReview, closePanel,
  addOwn, removeOwn, ownPicture, savePrint, savePhoto, savePreview,
  newOffer, startOffer, editOffer, copyOffer, pauseOffer, deleteOffer, offerPictureChoose,
  openSiteTab, useTheme, defaultTheme, fixColor, sitePicture, addCity, removeCity, toggleSection, addQuestion, moveQuestion, removeQuestion,
  previewSize, openPreview, closePreview, saveDraft, discardDraft, publishSite, restoreSite,
};
document.addEventListener('click', async (e) => {
  const el = e.target.closest('[data-do]');
  if (!el || !Object.hasOwn(DO, el.dataset.do) || el.getAttribute('aria-busy') === 'true') return;
  // A second tap while the first is still working does nothing
  el.setAttribute('aria-busy', 'true');
  try { await DO[el.dataset.do](el.dataset.id, el); }
  catch (error) { toast(errorText(error), true); }
  finally { el.removeAttribute('aria-busy'); }
});

// ---------- The main window ----------
let dirty = false;
function openPanel(title, body, footer) {
  panel.innerHTML = `<form class="sheet" novalidate>
    <header><h2 id="panel-title">${escapeHtml(title)}</h2><button type="button" class="icon" data-do="closePanel" aria-label="Close"><i class="ph ph-x" aria-hidden="true"></i></button></header>
    <div class="body">${body}</div>
    ${footer ? `<footer>${footer}</footer>` : ''}
  </form>`;
  dirty = false;
  if (!panel.open) { panel.showModal(); growFromPress(panel); }
  const form = panel.querySelector('form');
  form.addEventListener('input', () => { dirty = true; });
  return form;
}
async function closePanel() {
  if (dirty && !await ask('Close without saving?', 'Your changes in this window will be lost.', 'Close without saving')) return;
  dirty = false;
  panel.close();
}
function closeAll() { dirty = false; document.querySelectorAll('dialog[open]').forEach(d => d.close()); }
panel.addEventListener('cancel', (e) => { if (e.target === panel) { e.preventDefault(); closePanel(); } });

// Saves the form once, with the button disabled meanwhile
function onSave(form, work) {
  form.addEventListener('submit', async (e) => {
    e.preventDefault();
    const wrong = form.querySelector(':invalid');
    if (wrong) { wrong.scrollIntoView({ block: 'center' }); wrong.reportValidity(); return; }
    const button = form.querySelector('footer [type="submit"]');
    if (button.disabled) return;
    const progress = progressButton(button, 'Saving');
    try {
      if (await work()) { await progress.done('Saved'); dirty = false; panel.close(); await refresh(); }
    } catch (error) { toast(`Not saved. ${errorText(error)}`, true); }
    progress.end();
  });
}

// ---------- Drag to change order (also arrow keys on the handle) ----------
// onMove is a list name in the database, or a function that takes the new order
function sortable(list, onMove) {
  const ids = () => [...list.children].map(x => x.dataset.id);
  let before = ids();
  const done = async () => {
    const now = ids();
    if (now.join() === before.join()) return;
    before = now;
    if (typeof onMove === 'function') return onMove(now);
    await save(db.rpc('save_order', { list_name: onMove, ids: now }), 'Order saved');
    await load();
  };
  // The dragged row stays in the page and its neighbours move past it, so the finger never loses it
  const step = (row, down) => {
    const other = down ? row.nextElementSibling : row.previousElementSibling;
    if (!other) return false;
    if (down) row.before(other); else row.after(other);
    return true;
  };
  list.addEventListener('pointerdown', (e) => {
    const handle = e.target.closest('.handle');
    if (!handle || e.button) return;
    e.preventDefault();
    const row = handle.closest('.row');
    row.classList.add('dragging');
    let y = e.clientY;
    const place = () => {
      for (;;) {
        const next = row.nextElementSibling?.getBoundingClientRect();
        const prev = row.previousElementSibling?.getBoundingClientRect();
        if (next && y > next.top + next.height / 2) step(row, true);
        else if (prev && y < prev.top + prev.height / 2) step(row, false);
        else return;
      }
    };
    const timer = setInterval(() => {
      const edge = 110;
      if (y < edge) window.scrollBy(0, -14); else if (y > innerHeight - edge) window.scrollBy(0, 14); else return;
      place();
    }, 16);
    const move = (ev) => { if (ev.pointerId === e.pointerId) { y = ev.clientY; place(); } };
    const end = (ev) => {
      if (ev.pointerId !== e.pointerId) return;
      clearInterval(timer);
      row.classList.remove('dragging');
      ['pointermove', 'pointerup', 'pointercancel'].forEach(t => document.removeEventListener(t, t === 'pointermove' ? move : end));
      done();
    };
    document.addEventListener('pointermove', move);
    document.addEventListener('pointerup', end);
    document.addEventListener('pointercancel', end);
  });
  let wait;
  list.addEventListener('keydown', (e) => {
    const handle = e.target.closest('.handle');
    if (!handle || !['ArrowUp', 'ArrowDown'].includes(e.key)) return;
    e.preventDefault();
    if (step(handle.closest('.row'), e.key === 'ArrowDown')) { clearTimeout(wait); wait = setTimeout(done, 700); }
  });
}
const handleFor = (name) => `<button type="button" class="icon handle" aria-label="Move ${escapeHtml(name)}. Drag, or use the up and down arrow keys."><i class="ph ph-dots-six-vertical" aria-hidden="true"></i></button>`;

// =========================================================================
// ORDERS
// =========================================================================

function ordersPage() {
  const today = day(Date.now());
  const month = today.slice(0, 7);
  const sold = data.orders.filter(o => !['pending', 'cancelled'].includes(o.status) && day(o.created_at).startsWith(month));
  const noTotal = sold.filter(o => o.total === null).length;
  const sales = sold.reduce((sum, o) => sum + Number(o.total || 0), 0);
  view.innerHTML = `<div class="view-head"><h1>Orders</h1>
      <button type="button" class="icon" data-do="refresh" aria-label="Refresh"><i class="ph ph-arrows-clockwise" aria-hidden="true"></i></button>
      <button type="button" class="btn btn-ghost" data-do="downloadOrders"><i class="ph ph-download-simple" aria-hidden="true"></i> Download</button></div>
    <div class="stats">
      <button type="button" class="stat" data-do="statOrders" data-id="today"><strong>${data.orders.filter(o => day(o.created_at) === today).length}</strong><span>new today</span></button>
      <button type="button" class="stat" data-do="statOrders" data-id="pending"><strong>${data.orders.filter(o => o.status === 'pending').length}</strong><span>pending</span></button>
      <div class="stat"><strong>${rupees(sales)}</strong><span>sales this month, confirmed orders with delivery${noTotal ? `. ${noTotal} without a total ${noTotal === 1 ? 'is' : 'are'} not counted` : ''}</span></div>
    </div>
    <div class="filters">
      <input class="field" type="search" id="order-search" placeholder="Name, number, ID or gift" aria-label="Search orders" value="${escapeHtml(find.orders.q)}">
      <select class="field" id="order-status" aria-label="Status">${options([['', 'Any status'], ...Object.entries(ORDER_STATUS)], find.orders.status)}</select>
      <select class="field" id="order-period" aria-label="Date">${options([['', 'Any date'], ['today', 'Today'], ['week', 'Last 7 days'], ['month', 'This month']], find.orders.period)}</select>
    </div>
    <div class="rows" id="list"></div>`;
  byId('order-search').oninput = (e) => { find.orders.q = e.target.value; listOrders(); };
  byId('order-status').onchange = (e) => { find.orders.status = e.target.value; listOrders(); };
  byId('order-period').onchange = (e) => { find.orders.period = e.target.value; listOrders(); };
  listOrders();
}

function statOrders(which) {
  find.orders = { q: '', status: which === 'pending' ? 'pending' : '', period: which === 'today' ? 'today' : '' };
  ordersPage();
}

function chosenOrders() {
  const { q, status, period } = find.orders;
  const today = day(Date.now());
  const digits = q.replace(/\D/g, '').replace(/^(92|0)/, '');
  return data.orders.filter(o => {
    if (status && o.status !== status) return false;
    const d = day(o.created_at);
    if (period === 'today' && d !== today) return false;
    if (period === 'week' && d <= day(Date.now() - 7 * 864e5)) return false;
    if (period === 'month' && !d.startsWith(today.slice(0, 7))) return false;
    const text = [o.id, o.customer_name, o.city, o.address, o.courier_tracking, ...o.items.map(itemText)].join(' ').toLowerCase();
    return !q || text.includes(q.trim().toLowerCase()) || (digits.length > 3 && o.whatsapp_number.replace(/\D/g, '').includes(digits));
  });
}

function listOrders() {
  const list = chosenOrders();
  byId('list').innerHTML = list.map(o => `<button type="button" class="row" data-do="openOrder" data-id="${o.id}">
      <span class="grow"><strong>${escapeHtml(o.customer_name)}</strong><p>${escapeHtml(o.items.map(itemText).join(', '))}</p><p>${niceDate(o.created_at)}</p></span>
      <span class="end"><span class="status-badge status-${o.status}">${ORDER_STATUS[o.status]}</span><p>${o.total === null ? 'No total yet' : rupees(o.total)}</p></span>
    </button>`).join('') || empty('package', data.orders.length ? 'No order matches this search.' : 'No orders yet. New orders from the website appear here.');
}

const localPhone = (n) => { const d = n.replace(/\D/g, ''); return d.startsWith('92') ? `0${d.slice(2)}` : d; };
function whatsappLink(o, status, total, courier) {
  const what = o.items.map(itemText).join(', ');
  const price = total ? ` The total with delivery is ${rupees(total)}.` : '';
  const text = {
    pending: `Thank you for your order ${o.id}: ${what}.${price} Shall we start making it?`,
    confirmed: `Your order ${o.id} is confirmed: ${what}.${price}`,
    making: `We are making your order ${o.id} now: ${what}.`,
    sent: `Your order ${o.id} is on its way.${courier ? ` Courier tracking number: ${courier}.` : ''}`,
    delivered: `Your order ${o.id} was delivered. Thank you for choosing us! We would love your review on our website.`,
    cancelled: `Your order ${o.id} is cancelled. Message us here if you have a question.`,
  }[status];
  return `https://wa.me/${localPhone(o.whatsapp_number).replace(/^0/, '92')}?text=${encodeURIComponent(`Hi ${o.customer_name}! This is Dreamy Gift Studio. ${text}`)}`;
}

function openOrder(id) {
  const o = data.orders.find(x => x.id === id);
  const form = openPanel(o.customer_name, `
    <dl class="facts">
      <dt>Order</dt><dd>${o.id}</dd>
      <dt>Placed</dt><dd>${niceDate(o.created_at)}</dd>
      <dt>Notes</dt><dd>${escapeHtml(o.instructions || 'None')}</dd>
      <dt>Delivery date</dt><dd>${deliveryDay(o.delivery_date)}</dd>
      <dt>City</dt><dd>${escapeHtml(o.city || 'Not given')}</dd>
      <dt>Address</dt><dd>${escapeHtml(o.address)}</dd>
      <dt>WhatsApp</dt><dd>${escapeHtml(o.whatsapp_number)}</dd>
    </dl>
    <h3>Gifts and price</h3>
    <dl class="facts">${orderRows(o).map(([a, b, main]) => `<dt>${escapeHtml(a)}</dt><dd>${main ? `<strong>${escapeHtml(b)}</strong>` : escapeHtml(b)}</dd>`).join('')}</dl>
    ${orderDesignPart(o)}
    <div class="choices">
      <a class="btn btn-ghost" id="order-wa" target="_blank" rel="noopener"><i class="ph ph-whatsapp-logo" aria-hidden="true"></i> Message customer</a>
      <button type="button" class="btn btn-ghost" data-do="printSlip" data-id="${id}"><i class="ph ph-printer" aria-hidden="true"></i> Print slip</button>
    </div>
    <h3>Update this order</h3>
    <div class="form-row keep">
      <div class="form-group"><label for="f-status">Status</label><select id="f-status">${options(Object.entries(ORDER_STATUS), o.status)}</select></div>
      <div class="form-group"><label for="f-total">Total with delivery (Rs.)</label><input type="number" id="f-total" min="0" max="10000000" step="1" inputmode="numeric" value="${o.total ?? ''}" placeholder="Not agreed yet"></div>
    </div>
    <div class="form-group"><label for="f-courier">Courier tracking number (the customer sees it)</label><input id="f-courier" maxlength="80" value="${escapeHtml(o.courier_tracking)}"></div>
    <div class="form-group"><label for="f-note">Private note (only admins see it)</label><textarea id="f-note" maxlength="1000">${escapeHtml(o.private_note)}</textarea></div>
    <button type="button" class="link text-danger" data-do="deleteOrder" data-id="${id}">Delete this order</button>`,
  '<button type="submit" class="btn btn-primary">Save order</button>');

  // The message follows the status and total in the form
  const wa = () => { byId('order-wa').href = whatsappLink(o, byId('f-status').value, Number(byId('f-total').value), byId('f-courier').value.trim()); };
  form.addEventListener('input', wa);
  wa();
  showOrderDesign(o);
  onSave(form, () => save(db.from('orders').update({
    status: byId('f-status').value,
    total: byId('f-total').value === '' ? null : Number(byId('f-total').value),
    courier_tracking: byId('f-courier').value.trim(),
    private_note: byId('f-note').value.trim(),
  }).eq('id', id).select('id'), 'Order saved'));
}

async function deleteOrder(id) {
  const o = data.orders.find(x => x.id === id);
  if (!await ask('Delete this order?', `${o.customer_name}, ${id}. This cannot be undone. To keep a record, set the status to Cancelled instead.`, 'Delete order', true)) return;
  if (!await save(db.from('orders').delete().eq('id', id).select('id'), 'Order deleted')) return;
  if (o.customer_photos?.length) await db.storage.from('customer-photos').remove(o.customer_photos);
  closeAll();
  refresh();
}

function printSlip(id) {
  const o = data.orders.find(x => x.id === id);
  const rows = [
    ['Order', id], ['Name', o.customer_name], ['WhatsApp', o.whatsapp_number], ['City', o.city], ['Address', o.address],
    ['Gifts', orderDesign(o)], ['Notes', o.instructions || 'None'], ['Delivery date', deliveryDay(o.delivery_date)],
    ['Offer', orderOffers(o)], ['Discount', Number(o.discount) ? orderDiscount(o) : ''],
    ['Total with delivery', o.total === null ? 'Not agreed yet' : rupees(o.total)], ['Advance', Number(o.advance) ? rupees(o.advance) : ''], ['Courier number', o.courier_tracking],
  ].filter(r => r[1]);
  const { contact } = completeWebsite(data.settings.website);
  byId('slip').innerHTML = `<h1>Dreamy Gift Studio</h1><p>${escapeHtml(localNumber(contact.whatsapp))}${contact.instagram ? `, @${escapeHtml(contact.instagram)}` : ''}</p><table>${rows.map(([a, b]) => `<tr><th>${a}</th><td>${escapeHtml(b)}</td></tr>`).join('')}</table>`;
  window.print();
}

function downloadOrders() {
  const list = chosenOrders();
  if (!list.length) return toast('There are no orders to download.', true);
  // A cell that starts with = + - @ could run as a formula in a spreadsheet
  const cell = (v) => { const t = String(v ?? ''); return `"${(typeof v === 'string' && /^[=+\-@\t\r]/.test(t) ? `'${t}` : t).replace(/"/g, '""')}"`; };
  const head = ['Order ID', 'Placed', 'Status', 'Customer', 'WhatsApp', 'City', 'Address', 'Items', 'Details of the gifts', 'Notes', 'Delivery date', 'Offer', 'Discount', 'Delivery charge', 'Total', 'Advance', 'Courier number', 'Private note'];
  const rows = list.map(o => [o.id, new Date(o.created_at).toLocaleString('sv-SE', { timeZone: 'Asia/Karachi' }), ORDER_STATUS[o.status], o.customer_name,
    localPhone(o.whatsapp_number).replace(/^(\d{4})/, '$1-'), o.city, o.address, o.items.map(itemText).join(', '), orderDesign(o), o.instructions, o.delivery_date, orderOffers(o), o.discount, o.delivery_charge, o.total, o.advance, o.courier_tracking, o.private_note]);
  const a = document.createElement('a');
  a.href = URL.createObjectURL(new Blob([`\uFEFF${[head, ...rows].map(r => r.map(cell).join(',')).join('\r\n')}`], { type: 'text/csv' }));
  a.download = `orders-${day(Date.now())}.csv`;
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 1000);
  toast(`${list.length} ${list.length === 1 ? 'order' : 'orders'} downloaded`);
}

// =========================================================================
// PRODUCTS
// =========================================================================

function productsPage() {
  view.innerHTML = `<div class="view-head"><h1>Products</h1><button type="button" class="btn btn-primary" data-do="newProduct"><i class="ph ph-plus" aria-hidden="true"></i> Add product</button></div>
    <div class="filters">
      <input class="field" type="search" id="product-search" placeholder="Search products" aria-label="Search products" value="${escapeHtml(find.products.q)}">
      <select class="field" id="product-cat" aria-label="Category">${options([['', 'All categories'], ...data.categories.map(c => [c.id, c.name])], find.products.cat)}</select>
    </div>
    <p class="hint" id="sort-hint" style="margin-bottom:12px"></p>
    <div id="list-box"></div>`;
  byId('product-search').oninput = (e) => { find.products.q = e.target.value; listProducts(); };
  byId('product-cat').onchange = (e) => { find.products.cat = e.target.value; listProducts(); };
  listProducts();
}

function listProducts() {
  const { q, cat } = find.products;
  const list = data.products.filter(p => (!cat || p.category_id === cat) && p.name.toLowerCase().includes(q.trim().toLowerCase()));
  const all = !q && !cat;
  byId('sort-hint').textContent = all ? 'Drag the dots to change the order on the website.' : 'Clear the search and category to change the order.';
  byId('list-box').innerHTML = list.length ? `<div class="rows" id="list">${list.map(p => {
    const { price: now, old } = giftPrice(p, shopOffers());
    const marks = [p.hidden && 'Hidden', p.stock === 0 && 'Sold out', p.popular && 'Popular', p.is_new && 'New', p.custom && 'Customer designs it'].filter(Boolean).join(', ');
    return `<div class="row${p.hidden ? ' off' : ''}" data-id="${p.id}">
      ${all ? handleFor(p.name) : ''}${thumb(p.photos[0])}
      <button type="button" class="row-open" data-do="editProduct" data-id="${p.id}"><strong>${escapeHtml(p.name)}</strong><span>${now === null ? 'Price on WhatsApp' : old ? `${rupees(now)}, normally ${rupees(old)}` : rupees(now)}</span>${marks ? `<span class="marks">${marks}</span>` : ''}</button>
      <button type="button" class="icon" data-do="hideProduct" data-id="${p.id}" aria-label="${p.hidden ? 'Show' : 'Hide'} ${escapeHtml(p.name)}"><i class="ph ph-${p.hidden ? 'eye-slash' : 'eye'}" aria-hidden="true"></i></button>
    </div>`;
  }).join('')}</div>` : empty('gift', data.products.length ? 'No product matches this search.' : 'No products yet.');
  if (all && list.length) sortable(byId('list'), 'products');
}

let draft = { photos: [], options: [] };

function editProduct(id) {
  const p = data.products.find(x => x.id === id);
  if (!p && !data.categories.length) return toast('Add a category first.', true);
  productForm(p || {
    name: '', category_id: find.products.cat || data.categories[0].id, occasions: [], description: '', inside: [], price: null, sale_price: null, stock: null,
    prep_days: null, note: '', option_label: '', options: [], photos: [], popular: false, is_new: true, offer: false, hidden: false,
  });
}
function copyProduct(id) {
  const p = data.products.find(x => x.id === id);
  productForm({ ...structuredClone(p), id: undefined, name: `${p.name} copy`.slice(0, 80), hidden: true });
  dirty = true;
}

function productForm(p) {
  draft = { photos: [...p.photos], options: structuredClone(p.options) };
  const number = (id, label, value, max, hint) => `<div class="form-group"><label for="${id}">${label}</label><input type="number" id="${id}" min="${id === 'f-stock' ? 0 : 1}" max="${max}" step="1" inputmode="numeric" value="${value ?? ''}" placeholder="${hint}"></div>`;
  const check = (id, label, on) => `<label class="check"><input type="checkbox" class="switch" role="switch" id="${id}"${on ? ' checked' : ''}> ${escapeHtml(label)}</label>`;
  const form = openPanel(p.id ? 'Edit product' : 'Add product', `
    <h3>Photos</h3>
    <div class="photos" id="f-photos"></div>
    <div class="choices">
      <button type="button" class="btn btn-primary" data-do="uploadPhotos"><i class="ph ph-upload-simple" aria-hidden="true"></i> Add photos</button>
      <button type="button" class="btn btn-ghost" data-do="libraryPhotos">Choose from pictures</button>
    </div>
    <h3>Details</h3>
    <div class="form-group"><label for="f-name">Name</label><input id="f-name" required maxlength="80" value="${escapeHtml(p.name)}"></div>
    <div class="form-group"><label for="f-cat">Category</label><select id="f-cat">${options(data.categories.map(c => [c.id, c.name]), p.category_id)}</select></div>
    <div class="form-row keep">
      ${number('f-price', 'Price (Rs.)', p.price, 1000000, 'On WhatsApp')}
      ${number('f-sale', 'Sale price (Rs.)', p.sale_price, 1000000, 'No sale')}
    </div>
    <div class="form-row keep">
      ${number('f-stock', 'How many you have', p.stock, 100000, 'Not counted')}
      ${number('f-days', 'Days to make', p.prep_days, 60, 'Agreed later')}
    </div>
    <p class="hint" style="margin-bottom:16px">Leave the price empty to show "Price on WhatsApp".</p>
    <div class="form-group"><label for="f-text">Description</label><textarea id="f-text" maxlength="600">${escapeHtml(p.description)}</textarea></div>
    <div class="form-group"><label for="f-inside">What is included, one thing on each line</label><textarea id="f-inside">${escapeHtml(p.inside.join('\n'))}</textarea></div>
    <p class="label" style="margin-bottom:8px">Occasions</p>
    <div class="checks">${OCCASIONS.map(o => `<label class="check"><input type="checkbox" name="occ" value="${o.id}"${p.occasions.includes(o.id) ? ' checked' : ''}> ${o.name}</label>`).join('')}</div>
    <p class="label" style="margin-bottom:8px">On the website</p>
    <div class="checks">
      ${check('f-show', 'Show on website', !p.hidden)}${check('f-popular', 'Popular', p.popular)}${check('f-new', 'New', p.is_new)}
      ${data.offersReady || !data.settings.offer ? '' : check('f-offer', `In the offer "${data.settings.offer.label}"`, p.offer)}
    </div>
    ${customReady() ? customForm(p.custom) : ''}
    <div id="option-part"><h3>Designs or options</h3>
    <p class="hint" style="margin-bottom:12px">Only if the customer must pick one, for example a flower or a color.</p>
    <div class="form-group"><label for="f-optlabel">Question for the customer</label><input id="f-optlabel" maxlength="60" value="${escapeHtml(p.option_label)}" placeholder="Pick a design"></div>
    <div id="f-options"></div>
    <button type="button" class="link" data-do="addOption"><i class="ph ph-plus" aria-hidden="true"></i> Add an option</button></div>
    <div class="form-group" style="margin-top:14px"><label for="f-note">Hint in the order form</label><input id="f-note" maxlength="200" value="${escapeHtml(p.note)}" placeholder="Names, colors, chocolate preferences"></div>
    ${p.id ? `<div class="choices"><button type="button" class="link" data-do="copyProduct" data-id="${p.id}">Copy this product</button><button type="button" class="link text-danger" data-do="deleteProduct" data-id="${p.id}">Delete this product</button></div>` : ''}`,
  '<button type="button" class="btn btn-ghost" data-do="closePanel">Cancel</button><button type="submit" class="btn btn-primary">Save product</button>');
  drawPhotos();
  drawOptions();
  if (customReady()) drawCustom(); else own = null;
  const checkSale = () => {
    const price = Number(byId('f-price').value), sale = Number(byId('f-sale').value);
    byId('f-sale').setCustomValidity(sale && !price ? 'Write the normal price too.' : sale && sale >= price ? 'The sale price must be lower than the normal price.' : '');
  };
  form.addEventListener('input', checkSale);

  onSave(form, () => {
    checkSale();
    if (!byId('f-sale').checkValidity()) { byId('f-sale').reportValidity(); return false; }
    const custom = customToSave();
    if (custom === undefined) return false;
    const num = (id) => byId(id).value === '' ? null : Number(byId(id).value);
    const row = {
      name: byId('f-name').value.trim(), category_id: byId('f-cat').value, description: byId('f-text').value.trim(),
      occasions: [...form.querySelectorAll('[name="occ"]:checked')].map(x => x.value),
      inside: byId('f-inside').value.split('\n').map(x => x.trim()).filter(Boolean),
      price: num('f-price'), sale_price: num('f-sale'), stock: num('f-stock'), prep_days: num('f-days'),
      note: byId('f-note').value.trim(), option_label: byId('f-optlabel').value.trim(),
      options: custom ? [] : draft.options.map(o => ({ ...o, label: o.label.trim() })).filter(o => o.label), photos: draft.photos,
      hidden: !byId('f-show').checked, popular: byId('f-popular').checked, is_new: byId('f-new').checked,
      ...(customReady() && { custom }),
      ...(byId('f-offer') && { offer: byId('f-offer').checked }),
    };
    if (!row.name) { toast('Write a name for the product.', true); return false; }
    if (p.id) return save(db.from('products').update(row).eq('id', p.id).select('id'), 'Product saved');
    // A new product goes first in the list
    return save(db.from('products').insert({ ...row, id: newId(row.name, data.products), sort: Math.min(0, ...data.products.map(x => x.sort)) - 1 }).select('id'), 'Product added');
  });
}

function drawPhotos() {
  byId('f-photos').innerHTML = draft.photos.map((id, i) => `<div class="photo">${thumb(id, '')}
    <div class="under">${i ? `<button type="button" class="main" data-do="mainPhoto" data-id="${id}">Set main</button>` : '<span class="main">Main</span>'}
    <button type="button" class="icon" data-do="removePhoto" data-id="${id}" aria-label="Remove photo ${i + 1}"><i class="ph ph-x" aria-hidden="true"></i></button></div></div>`).join('')
    || '<p class="hint">No photos yet.</p>';
}
function mainPhoto(id) { draft.photos = [id, ...draft.photos.filter(x => x !== id)]; dirty = true; drawPhotos(); }
function removePhoto(id) { draft.photos = draft.photos.filter(x => x !== id); dirty = true; drawPhotos(); }
async function uploadPhotos() { await uploadPhotosFrom(await chooseFiles(true)); }
async function uploadPhotosFrom(files) {
  for (const [i, file] of files.entries()) {
    const id = await createPicture(file, 'product', byId('f-name').value.trim() || 'Product photo', files.length > 1 ? `Photo ${i + 1} of ${files.length}` : 'Crop photo');
    if (id && byId('f-photos')) { draft.photos.push(id); dirty = true; drawPhotos(); }
  }
}
async function libraryPhotos() {
  const picked = await pickPictures('product', draft.photos);
  if (picked) { draft.photos = [...draft.photos.filter(x => picked.includes(x)), ...picked.filter(x => !draft.photos.includes(x))]; dirty = true; drawPhotos(); }
}

function drawOptions() {
  byId('f-options').innerHTML = draft.options.map((o, i) => `<div class="opt">
    <button type="button" class="opt-pic" data-do="optionPicture" data-id="${i}" aria-label="Picture for option ${i + 1}">${thumb(o.picture, '')}</button>
    <input value="${escapeHtml(o.label)}" data-option="${i}" maxlength="60" aria-label="Option ${i + 1}" placeholder="For example Sunflower">
    <button type="button" class="icon" data-do="removeOption" data-id="${i}" aria-label="Remove option ${i + 1}"><i class="ph ph-x" aria-hidden="true"></i></button></div>`).join('');
}
panel.addEventListener('input', (e) => { if (e.target.dataset.option) draft.options[e.target.dataset.option].label = e.target.value; });
function addOption() { draft.options.push({ label: '' }); dirty = true; drawOptions(); byId('f-options').lastElementChild.querySelector('input').focus(); }
function removeOption(i) { draft.options.splice(i, 1); dirty = true; drawOptions(); }
async function optionPicture(i) {
  const picked = await pickPictures('gallery', draft.options[i].picture ? [draft.options[i].picture] : [], true);
  if (!picked) return;
  if (picked[0]) draft.options[i].picture = picked[0]; else delete draft.options[i].picture;
  dirty = true;
  drawOptions();
}

async function hideProduct(id) {
  const p = data.products.find(x => x.id === id);
  if (await save(db.from('products').update({ hidden: !p.hidden }).eq('id', id).select('id'), p.hidden ? `${p.name} is on the website again` : `${p.name} is hidden`)) refresh();
}
async function deleteProduct(id) {
  const p = data.products.find(x => x.id === id);
  if (!await ask(`Delete ${p.name}?`, 'This cannot be undone. Its photos stay in Pictures, and old orders stay as they are. You can also hide it instead.', 'Delete product', true)) return;
  if (!await save(db.from('products').delete().eq('id', id).select('id'), 'Product deleted')) return;
  closeAll();
  refresh();
}

// =========================================================================
// CATEGORIES
// =========================================================================

const productsIn = (id) => data.products.filter(p => p.category_id === id).length;

function categoriesPage() {
  view.innerHTML = `<div class="view-head"><h1>Categories</h1><button type="button" class="btn btn-primary" data-do="newCategory"><i class="ph ph-plus" aria-hidden="true"></i> Add category</button></div>
    <p class="hint" style="margin-bottom:12px">Drag the dots to change the order on the website. A hidden category hides its products too.</p>
    ${data.categories.length ? `<div class="rows" id="list">${data.categories.map(c => {
      const n = productsIn(c.id);
      return `<div class="row${c.hidden ? ' off' : ''}" data-id="${c.id}">${handleFor(c.name)}${thumb(c.picture_id, 'thumb square')}
        <button type="button" class="row-open" data-do="editCategory" data-id="${c.id}"><strong>${escapeHtml(c.name)}</strong><span>${n === 1 ? '1 product' : `${n} products`}${c.hidden ? ', hidden' : ''}</span></button>
        <button type="button" class="icon" data-do="hideCategory" data-id="${c.id}" aria-label="${c.hidden ? 'Show' : 'Hide'} ${escapeHtml(c.name)}"><i class="ph ph-${c.hidden ? 'eye-slash' : 'eye'}" aria-hidden="true"></i></button></div>`;
    }).join('')}</div>` : empty('squares-four', 'No categories yet.')}`;
  if (data.categories.length) sortable(byId('list'), 'categories');
}

function editCategory(id) {
  const c = data.categories.find(x => x.id === id) || { name: '', picture_id: null, hidden: false };
  draft = { photos: c.picture_id ? [c.picture_id] : [], options: [] };
  const form = openPanel(id ? 'Edit category' : 'Add category', `
    <div class="form-group"><label for="f-name">Name</label><input id="f-name" required maxlength="40" value="${escapeHtml(c.name)}"></div>
    <p class="label" style="margin-bottom:8px">Picture</p>
    <div id="f-picture" class="photos">${thumb(c.picture_id)}</div>
    <div class="choices">
      <button type="button" class="btn btn-ghost" data-do="categoryPicture"><i class="ph ph-upload-simple" aria-hidden="true"></i> Upload</button>
      <button type="button" class="btn btn-ghost" data-do="categoryLibrary">Choose from pictures</button>
    </div>
    <p class="hint" style="margin-bottom:16px">A picture without a background looks best.</p>
    <div class="checks"><label class="check"><input type="checkbox" class="switch" role="switch" id="f-show"${c.hidden ? '' : ' checked'}> Show on website</label></div>
    ${id ? `<button type="button" class="link text-danger" data-do="deleteCategory" data-id="${id}">Delete this category</button>` : ''}`,
  '<button type="button" class="btn btn-ghost" data-do="closePanel">Cancel</button><button type="submit" class="btn btn-primary">Save category</button>');
  onSave(form, () => {
    const row = { name: byId('f-name').value.trim(), picture_id: draft.photos[0] || null, hidden: !byId('f-show').checked };
    if (!row.name) { toast('Write a name for the category.', true); return false; }
    return id ? save(db.from('categories').update(row).eq('id', id).select('id'), 'Category saved')
      : save(db.from('categories').insert({ ...row, id: newId(row.name, data.categories), sort: Math.max(0, ...data.categories.map(x => x.sort)) + 1 }).select('id'), 'Category added');
  });
}
function setCategoryPicture(id) { draft.photos = id ? [id] : []; dirty = true; byId('f-picture').innerHTML = thumb(id); }
async function categoryPicture() {
  const [file] = await chooseFiles(false);
  const id = file && await createPicture(file, 'category', byId('f-name').value.trim() || 'Category', 'Crop picture');
  if (id) setCategoryPicture(id);
}
async function categoryLibrary() {
  const picked = await pickPictures('category', draft.photos, true);
  if (picked) setCategoryPicture(picked[0]);
}
async function hideCategory(id) {
  const c = data.categories.find(x => x.id === id);
  if (await save(db.from('categories').update({ hidden: !c.hidden }).eq('id', id).select('id'), c.hidden ? `${c.name} is on the website again` : `${c.name} is hidden`)) refresh();
}
async function deleteCategory(id) {
  const c = data.categories.find(x => x.id === id);
  const n = productsIn(id);
  if (n) return toast(`${c.name} still has ${n === 1 ? '1 product' : `${n} products`}. Move or delete them first, or hide the category.`, true);
  if (!await ask(`Delete ${c.name}?`, 'This cannot be undone.', 'Delete category', true)) return;
  if (!await save(db.from('categories').delete().eq('id', id).select('id'), 'Category deleted')) return;
  closeAll();
  refresh();
}

// =========================================================================
// PICTURES
// =========================================================================

function usedIn(id) {
  return [
    ...Object.entries(data.site).filter(([, p]) => p === id).map(([slot]) => `Website: ${SLOTS[slot]}`),
    ...data.products.filter(p => p.photos.includes(id) || p.options.some(o => o.picture === id)).map(p => `Product: ${p.name}`),
    ...data.categories.filter(c => c.picture_id === id).map(c => `Category: ${c.name}`),
  ];
}
function pictureTile(p, extra) {
  return `<button type="button" class="pic" ${extra}><img src="${escapeHtml(pictureAt(p, 300))}"${KINDS[p.kind].whole ? ' class="whole"' : ''} alt="" loading="lazy"><span>${escapeHtml(p.name)}</span></button>`;
}

function picturesPage() {
  const kinds = Object.entries(KINDS).filter(([k]) => data.pictures.some(p => p.kind === k)).map(([k, v]) => [k, v.name]);
  view.innerHTML = `<div class="view-head"><h1>Pictures</h1><button type="button" class="btn btn-primary" data-do="addPicture"><i class="ph ph-upload-simple" aria-hidden="true"></i> Upload picture</button></div>
    <div class="filters"><select class="field" id="pic-kind" aria-label="Show">${options([['', `All pictures (${data.pictures.length})`], ...kinds], find.pictures.kind)}</select></div>
    <p class="hint" style="margin-bottom:12px">Tap a picture to replace it, rename it or see where it is used. On a computer you can also drop files here.</p>
    <div class="pics">${data.pictures.filter(p => !find.pictures.kind || p.kind === find.pictures.kind).map(p => pictureTile(p, `data-do="openPicture" data-id="${p.id}"`)).join('')}</div>`;
  byId('pic-kind').onchange = (e) => { find.pictures.kind = e.target.value; picturesPage(); };
}

async function addPicture() { uploadToLibrary(await chooseFiles(true)); }
async function uploadToLibrary(files) {
  let added = 0;
  for (const file of files) {
    if (await createPicture(file, find.pictures.kind || 'product', file.name.replace(/\.\w+$/, '').slice(0, 80) || 'Picture', files.length > 1 ? `Picture ${added + 1} of ${files.length}` : 'Crop picture', true)) added++;
  }
  if (added) picturesPage();
}
// Drop files: into the open product window, or on the Pictures page
['dragover', 'drop'].forEach(type => document.addEventListener(type, (e) => {
  if (!e.dataTransfer?.types.includes('Files')) return;
  e.preventDefault();
  if (type !== 'drop' || byId('app').hidden || byId('cropper').open) return;
  const files = imagesOnly([...e.dataTransfer.files]);
  if (panel.open && byId('f-photos')) uploadPhotosFrom(files);
  else if (!panel.open && page === 'pictures') uploadToLibrary(files);
}));
function openPicture(id) {
  const p = pictureOf(id);
  const used = usedIn(id);
  const biggest = pictureSizes(p).at(-1)?.[0] || 0;
  const form = openPanel('Picture', `<div class="pic-view">
    <img src="${escapeHtml(pictureAt(p, 800))}" alt="">
    <div>
      <div class="choices"><button type="button" class="btn btn-primary" data-do="replacePicture" data-id="${id}"><i class="ph ph-upload-simple" aria-hidden="true"></i> Replace picture</button></div>
      <p class="hint" style="margin-bottom:14px">The new picture appears everywhere this one is used.</p>
      ${biggest < KINDS[p.kind].sharp ? `<p class="message warn">This picture is only ${biggest} pixels wide. It may look blurry. ${KINDS[p.kind].sharp} or more is better.</p>` : ''}
      <div class="form-group"><label for="f-name">Name</label><input id="f-name" required maxlength="80" value="${escapeHtml(p.name)}"></div>
      <div class="form-group"><label for="f-alt">What the picture shows (for blind visitors and Google)</label><input id="f-alt" maxlength="200" value="${escapeHtml(p.alt)}"></div>
      <h3>Used in</h3>
      ${used.length ? `<ul>${used.map(u => `<li>${escapeHtml(u)}</li>`).join('')}</ul>` : '<p class="hint">Not used on the website.</p>'}
      <div class="choices" style="margin-top:14px">
        <button type="button" class="link text-danger" data-do="deletePicture" data-id="${id}">Delete picture</button>
      </div>
    </div></div>`,
  '<button type="submit" class="btn btn-primary">Save name</button>');
  onSave(form, () => save(db.from('pictures').update({ name: byId('f-name').value.trim(), alt: byId('f-alt').value.trim() }).eq('id', id).select('id'), 'Picture saved'));
}

async function replacePicture(id) {
  const p = pictureOf(id);
  const [file] = await chooseFiles(false);
  if (!file) return;
  const crop = await cropPicture(file, p.kind, 'Crop the new picture');
  if (!crop) return;
  const srcs = await uploadCrop(id, crop);
  if (!srcs) return;
  if (!await save(db.from('pictures').update({ srcs, cutout: crop.cutout }).eq('id', id).select('id'), 'Picture replaced everywhere')) return removeFiles(srcs);
  await removeFiles(p.srcs);
  closeAll();
  refresh();
}

async function deletePicture(id) {
  const p = pictureOf(id);
  const slot = Object.entries(data.site).find(([, x]) => x === id)?.[0];
  if (slot) return toast(`This picture is the ${SLOTS[slot].toLowerCase()} of the website. Replace it, or choose another one under Website first.`, true);
  const used = usedIn(id);
  if (!await ask('Delete this picture?', `${used.length ? `It is used in:\n${used.join('\n')}\n\nIt will be removed there too. ` : ''}This cannot be undone.`, 'Delete picture', true)) return;
  if (!await save(db.rpc('delete_picture', { picture: id }), 'Picture deleted')) return;
  await removeFiles(p.srcs);
  closeAll();
  refresh();
}

// ---------- Choosing files ----------
const TYPES = ['image/jpeg', 'image/png', 'image/webp'];
function imagesOnly(files) {
  const good = files.filter(f => TYPES.includes(f.type) && f.size <= 30 * 1024 * 1024);
  if (good.length < files.length) toast('Use JPG, PNG or WebP pictures up to 30 MB.', true);
  return good;
}
function chooseFiles(multiple) {
  return new Promise(resolve => {
    const input = document.createElement('input');
    input.type = 'file';
    input.accept = TYPES.join(',');
    input.multiple = multiple;
    input.onchange = () => resolve(imagesOnly([...input.files]));
    input.oncancel = () => resolve([]);
    input.click();
  });
}

// ---------- Choosing from the library ----------
function pickPictures(kind, chosen, single = false) {
  const box = byId('picker');
  let picked = [...chosen];
  const list = data.pictures.filter(p => p.kind === kind || chosen.includes(p.id));
  box.innerHTML = `<div class="sheet"><header><h2 id="picker-title">${single ? 'Choose a picture' : 'Choose pictures'}</h2><button type="button" class="icon" data-pick="cancel" aria-label="Cancel"><i class="ph ph-x" aria-hidden="true"></i></button></header>
    <div class="body"><div class="choices" style="margin-bottom:16px"><button type="button" class="btn btn-ghost" data-pick="upload"><i class="ph ph-upload-simple" aria-hidden="true"></i> Upload a new one</button></div>
    <div class="pics" id="picker-list"></div></div>
    <footer><button type="button" class="btn btn-primary" data-pick="done">Done</button></footer></div>`;
  const draw = () => { byId('picker-list').innerHTML = list.map(p => pictureTile(p, `data-pick="toggle" data-id="${p.id}" aria-pressed="${picked.includes(p.id)}"`)).join(''); };
  draw();
  box.showModal();
  return new Promise(resolve => {
    const finish = (value) => { box.onclick = box.oncancel = null; box.close(); resolve(value); };
    box.oncancel = (e) => { e.preventDefault(); finish(null); };
    box.onclick = async (e) => {
      const el = e.target.closest('[data-pick]');
      if (!el) return;
      const { pick, id } = el.dataset;
      if (pick === 'cancel') finish(null);
      if (pick === 'done') finish(picked);
      if (pick === 'toggle') {
        const on = picked.includes(id);
        picked = single ? (on ? [] : [id]) : on ? picked.filter(x => x !== id) : [...picked, id];
        box.querySelectorAll('[data-pick="toggle"]').forEach(b => b.setAttribute('aria-pressed', String(picked.includes(b.dataset.id))));
      }
      if (pick === 'upload') {
        const [file] = await chooseFiles(false);
        const added = file && await createPicture(file, kind, 'Picture', 'Crop picture');
        if (added) { list.unshift(pictureOf(added)); picked = single ? [added] : [...picked, added]; draw(); }
      }
    };
  });
}

// ---------- Upload ----------
// Crops, uploads and adds one picture to the library. Returns its id, or null.
async function createPicture(file, kind, name, title, chooseKind = false) {
  const crop = await cropPicture(file, kind, title, chooseKind);
  if (!crop) return null;
  const id = `${newId(name, data.pictures).slice(0, 60)}-${crypto.randomUUID().slice(0, 6)}`;
  const srcs = await uploadCrop(id, crop);
  if (!srcs) return null;
  const row = { id, name, kind: crop.kind, alt: name, srcs, cutout: crop.cutout };
  if (!await save(db.from('pictures').insert(row).select('id'), 'Picture uploaded')) { await removeFiles(srcs); return null; }
  data.pictures.unshift(row);
  return id;
}

async function uploadCrop(id, crop) {
  // A new file name each time, because browsers keep pictures for a year
  const stamp = crypto.randomUUID().slice(0, 8);
  const store = db.storage.from('site-pictures');
  const done = await Promise.all(crop.files.map(async ([width, blob]) => {
    const path = `${id}-${stamp}-${width}.${{ 'image/webp': 'webp', 'image/png': 'png', 'image/jpeg': 'jpg' }[blob.type]}`;
    const { error } = await store.upload(path, blob, { contentType: blob.type, cacheControl: '31536000' });
    return { width, error, url: store.getPublicUrl(path).data.publicUrl };
  }));
  const srcs = Object.fromEntries(done.filter(d => !d.error).map(d => [d.width, d.url]));
  const failed = done.find(d => d.error);
  if (!failed) return srcs;
  toast(`The picture was not uploaded. ${errorText(failed.error)}`, true);
  await removeFiles(srcs);
  return null;
}
async function removeFiles(srcs) {
  const paths = Object.values(srcs).map(u => u.split('/site-pictures/')[1]).filter(Boolean);
  if (paths.length) await db.storage.from('site-pictures').remove(paths);
}

// ---------- Crop window ----------
async function cropPicture(file, kind, title, chooseKind = false) {
  let image;
  try { image = await createImageBitmap(file); } catch { toast(`${file.name} could not be opened. Try a JPG or PNG picture.`, true); return null; }
  const box = byId('cropper');
  const canvas = byId('crop-canvas');
  const preview = byId('crop-preview');
  const zoom = byId('crop-zoom');
  byId('crop-title').textContent = title;
  box.querySelector('.kind-choice')?.remove();
  if (chooseKind) {
    box.querySelector('.crop').insertAdjacentHTML('beforebegin', `<div class="form-group kind-choice" style="margin:16px 24px 0"><label for="crop-kind">Where will you use it?</label><select id="crop-kind">${options(Object.entries(KINDS).filter(([k]) => k !== 'offer').map(([k, v]) => [k, v.name]), kind)}</select></div>`);
  }
  box.showModal();

  let shape, W, H, cx, cy;
  // Pixels of the original that fit across the frame
  const across = () => {
    const cover = Math.min(image.width, image.height * shape.ratio);
    const whole = Math.max(image.width, image.height * shape.ratio);
    return (shape.whole ? whole : cover) / zoom.value;
  };
  const paint = (target, w) => {
    const h = Math.round(w / shape.ratio);
    target.width = w;
    target.height = h;
    const ctx = target.getContext('2d');
    ctx.imageSmoothingQuality = 'high';
    const scale = w / across();
    ctx.drawImage(image, w / 2 - cx * scale, h / 2 - cy * scale, image.width * scale, image.height * scale);
    return ctx;
  };
  const draw = () => {
    const aw = across(), ah = aw / shape.ratio;
    cx = aw >= image.width ? image.width / 2 : Math.min(image.width - aw / 2, Math.max(aw / 2, cx));
    cy = ah >= image.height ? image.height / 2 : Math.min(image.height - ah / 2, Math.max(ah / 2, cy));
    const dpr = Math.min(2, devicePixelRatio || 1);
    paint(canvas, Math.round(W * dpr));
    paint(preview, 300);
    const small = Math.round(aw) < shape.sharp;
    byId('crop-warning').hidden = !small;
    if (small) byId('crop-warning').textContent = `This part is only ${Math.round(aw)} pixels wide. It may look blurry. Zoom out, or use a photo that gives ${shape.sharp} or more.`;
  };
  const setup = () => {
    shape = KINDS[kind];
    const room = canvas.parentElement.clientWidth;
    W = Math.floor(Math.min(room, Math.max(200, innerHeight * 0.48) * shape.ratio));
    H = W / shape.ratio;
    canvas.style.width = `${W}px`;
    canvas.style.height = `${H}px`;
    zoom.value = 1;
    cx = image.width / 2;
    cy = image.height / 2;
    draw();
  };
  setup();
  if (chooseKind) byId('crop-kind').onchange = (e) => { kind = e.target.value; setup(); };

  // Drag with one finger or the mouse, pinch with two
  const points = new Map();
  const gap = () => { const [a, b] = [...points.values()]; return Math.hypot(a.x - b.x, a.y - b.y); };
  const setZoom = (z) => { zoom.value = z; draw(); };
  zoom.oninput = draw;
  canvas.onpointerdown = (e) => { canvas.setPointerCapture(e.pointerId); points.set(e.pointerId, { x: e.clientX, y: e.clientY }); };
  canvas.onpointermove = (e) => {
    const last = points.get(e.pointerId);
    if (!last) return;
    const before = points.size === 2 ? gap() : 0;
    const unit = across() / W / points.size;
    cx -= (e.clientX - last.x) * unit;
    cy -= (e.clientY - last.y) * unit;
    points.set(e.pointerId, { x: e.clientX, y: e.clientY });
    if (before) zoom.value = zoom.value * gap() / before;
    draw();
  };
  canvas.onpointerup = canvas.onpointercancel = (e) => points.delete(e.pointerId);
  canvas.onwheel = (e) => { e.preventDefault(); setZoom(zoom.value * (e.deltaY < 0 ? 1.08 : 0.92)); };
  canvas.onkeydown = (e) => {
    const move = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] }[e.key];
    if (!move) return;
    e.preventDefault();
    cx += move[0] * across() * 0.03;
    cy += move[1] * across() * 0.03;
    draw();
  };

  const use = await new Promise(resolve => {
    box.oncancel = (e) => { e.preventDefault(); resolve(false); };
    box.onclick = (e) => { const el = e.target.closest('[data-crop]'); if (el) resolve(el.dataset.crop === 'use'); };
  });
  box.onclick = box.oncancel = null;
  if (!use) { box.close(); image.close(); return null; }

  byId('crop-use').disabled = true;
  try {
    // Every size the website needs, but never larger than the photo really is
    const real = Math.round(across());
    const top = shape.sizes.at(-1);
    const widths = [...new Set([...shape.sizes.filter(s => s < real), Math.min(real, top)])];
    const out = document.createElement('canvas');
    const pixels = paint(out, 64).getImageData(0, 0, 64, out.height).data;
    const cutout = pixels.some((v, i) => i % 4 === 3 && v < 250);
    const files = [];
    for (const w of widths) {
      paint(out, w);
      const make = (type, q) => new Promise(r => out.toBlob(r, type, q));
      let blob = await make(shape.jpeg ? 'image/jpeg' : 'image/webp', 0.86);
      // Some iPhones cannot write WebP
      if (!shape.jpeg && blob?.type !== 'image/webp') blob = await make(cutout ? 'image/png' : 'image/jpeg', 0.88);
      if (!blob) throw new Error('This picture is too large for this phone. Try a smaller one.');
      files.push([w, blob]);
    }
    return { files, cutout, kind };
  } catch (error) {
    toast(errorText(error), true);
    return null;
  } finally {
    byId('crop-use').disabled = false;
    box.close();
    image.close();
  }
}

// =========================================================================
// REVIEWS
// =========================================================================

function reviewsPage() {
  const list = data.reviews.filter(r => !find.reviews.status || r.status === find.reviews.status);
  const names = { pending: 'Waiting for you', approved: 'On the website', rejected: 'Rejected' };
  view.innerHTML = `<div class="view-head"><h1>Reviews</h1></div>
    <div class="filters"><select class="field" id="review-status" aria-label="Show">${options([...Object.entries(names), ['', 'All reviews']], find.reviews.status)}</select></div>
    <div class="rows">${list.map(r => {
      const photo = pictureUrl(r.photo_url || '');
      return `<article class="row review">
        ${photo ? `<a href="${escapeHtml(photo)}" target="_blank" rel="noopener"><img src="${escapeHtml(photo)}" alt="Photo from ${escapeHtml(r.name)}" loading="lazy"></a>` : ''}
        <div class="grow"><strong>${escapeHtml(r.name)}</strong> <span class="stars-text" role="img" aria-label="${r.rating} out of 5 stars">${'★'.repeat(r.rating)}${'☆'.repeat(5 - r.rating)}</span>
          <blockquote>${escapeHtml(r.text)}</blockquote><p>${niceDate(r.created_at)}, ${names[r.status].toLowerCase()}</p></div>
        <div class="acts">
          ${r.status !== 'approved' ? `<button type="button" class="btn btn-sm btn-primary" data-do="reviewStatus" data-id="${r.id}" data-status="approved">Approve</button>` : ''}
          ${r.status !== 'rejected' ? `<button type="button" class="btn btn-sm btn-ghost" data-do="reviewStatus" data-id="${r.id}" data-status="rejected">${r.status === 'approved' ? 'Take off website' : 'Reject'}</button>` : ''}
          <button type="button" class="icon text-danger" data-do="deleteReview" data-id="${r.id}" aria-label="Delete the review from ${escapeHtml(r.name)}"><i class="ph ph-trash" aria-hidden="true"></i></button>
        </div></article>`;
    }).join('') || empty('star', find.reviews.status === 'pending' ? 'No reviews are waiting.' : 'No reviews here.')}</div>`;
  byId('review-status').onchange = (e) => { find.reviews.status = e.target.value; reviewsPage(); };
}
async function reviewStatus(id, el) {
  const status = el.dataset.status;
  if (await save(db.from('reviews').update({ status }).eq('id', id).select('id'), status === 'approved' ? 'Review is on the website' : 'Review is not on the website')) refresh();
}
async function deleteReview(id) {
  const r = data.reviews.find(x => x.id === id);
  if (!await ask('Delete this review?', `From ${r.name}. This cannot be undone.`, 'Delete review', true)) return;
  if (!await save(db.from('reviews').delete().eq('id', id).select('id'), 'Review deleted')) return;
  const file = r.photo_url?.split('/review-photos/')[1];
  if (file) await db.storage.from('review-photos').remove([file]);
  refresh();
}

start();
