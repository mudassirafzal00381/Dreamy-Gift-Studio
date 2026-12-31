if (!localStorage.getItem('dg_orders')) {
  localStorage.setItem('dg_orders', JSON.stringify([]));
}

// Unguessable ID, without letters that look alike (0/O, 1/I)
function newTrackingId() {
  const alphabet = '23456789ABCDEFGHJKLMNPQRSTUVWXYZ';
  const bytes = crypto.getRandomValues(new Uint8Array(10));
  return 'DGS-MZG-' + [...bytes].map(b => alphabet[b % 32]).join('');
}

// =========================================================================
// PAGE EVENTS (no inline handlers, so the security policy can block injected scripts)
// =========================================================================

const ACTIONS = {
  openModal, closeModal, openCheckout: orderNow, openCart: () => openCart(), moreGifts, stepQty, removeItem, changeDesign, copyId,
  openDesigner, designStep, designSide, turnPhoto, resetPhoto, removeDesignPhoto,
  openPolicy, openGift, orderGift: (id, value, el) => orderGift(id, el), tryGift, trySide, searchWord, showSaved, showPhoto, pickCategory, pickOffer, clearFilters: () => clearFilters(), useCoupon, removeCoupon,
  toggleMenu: () => toggleMenu(),
  toggleSearch: () => toggleSearch(true), closeSearch: () => toggleSearch(false), clearSearch, saveGift, pickSaved,
  openTrackFromMenu: () => { toggleMenu(false); openModal('track-modal'); },
};
const FORMS = { designNext, handleCheckoutSubmit, handleReviewSubmit, handleTrackSubmit, sendToWhatsApp, siteSearch, tryNext };
const INPUTS = {
  searchGifts: (el) => { filters.q = el.value; renderShop(); },
  tryName,
  pickOccasion: (el) => {
    filters.occ = el.value;
    renderShop();
    const at = el.getBoundingClientRect();
    celebrate(el.value, at.x + 40, at.y + at.height / 2);
  },
  sortGifts: (el) => { filters.sort = el.value; renderShop(); },
  updateBill: () => showBill(),
  setQty, setMessage,
  pickOption: (el) => showPhoto(el.dataset.photo),
  pickDesign, pickExtra, addDesignPhoto, movePhoto,
};

document.addEventListener('click', (e) => {
  const el = e.target.closest('[data-action]');
  if (!el || !Object.hasOwn(ACTIONS, el.dataset.action)) return;
  if (el.tagName === 'A') e.preventDefault();
  ACTIONS[el.dataset.action](el.dataset.arg, el.dataset.value, el);
});
// Gifts and categories have real addresses for Google, for sharing and for a new tab. A normal tap opens them inside the page.
document.addEventListener('click', (e) => {
  const link = e.target.closest('a[href^="/gift/"], a[href^="/shop"]');
  if (!link || e.defaultPrevented || e.ctrlKey || e.metaKey || e.shiftKey || e.altKey) return;
  e.preventDefault();
  location.hash = link.getAttribute('href').slice(1);
});
document.querySelectorAll('link[data-late-css]').forEach(l => { l.media = 'all'; });
document.addEventListener('click', (e) => {
  const tag = e.target.closest('.tag');
  const at = tag?.querySelector('i').getBoundingClientRect();
  if (at) celebrate(tag.getAttribute('href').slice(10), at.x + at.width / 2, at.y + at.height / 2);
});
document.addEventListener('submit', (e) => {
  const name = e.target.dataset.submit;
  if (!name || !Object.hasOwn(FORMS, name)) return;
  e.preventDefault();
  FORMS[name](e);
});
['input', 'change'].forEach(type => document.addEventListener(type, (e) => {
  const name = e.target.dataset?.input;
  // Selects fire both events; react once
  if (!name || !Object.hasOwn(INPUTS, name) || (e.target.tagName === 'SELECT') !== (type === 'change')) return;
  INPUTS[name](e.target);
}));


// =========================================================================
// MOTION & INTERACTION LAYER
// =========================================================================

document.getElementById('year').textContent = new Date().getFullYear();

// Delivery date can't be in the past
(() => {
  const d = new Date();
  const today = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
  document.getElementById('contact-date').min = today;
})();

// Sparkle burst when an order/send button is pressed
function sparkleBurst(x, y) {
  if (calm.matches) return;
  for (let i = 0; i < 12; i++) {
    const s = document.createElement('span');
    s.className = 'burst' + (i % 2 ? ' alt' : '');
    const angle = (Math.PI * 2 * i) / 12 + Math.random() * 0.4;
    const dist = 40 + Math.random() * 40;
    s.style.left = x + 'px';
    s.style.top = y + 'px';
    s.style.setProperty('--dx', `${Math.cos(angle) * dist}px`);
    s.style.setProperty('--dy', `${Math.sin(angle) * dist}px`);
    document.body.appendChild(s);
    setTimeout(() => s.remove(), 800);
  }
}
document.addEventListener('click', (e) => {
  const btn = e.target.closest('.sparkle-btn');
  if (btn) sparkleBurst(e.clientX, e.clientY);
});

// WhatsApp form send (generic contact form)
async function sendToWhatsApp() {
  const idea = document.getElementById('contact-message');
  if (!idea.value.trim()) {
    byId('contact-message-error').textContent = 'Please tell us your idea first.';
    idea.setAttribute('aria-invalid', 'true');
    shake(idea);
    idea.focus();
    return;
  }
  const button = document.querySelector('#contact-form [type="submit"]');
  if (button.disabled) return;
  const name = document.getElementById('contact-name').value || 'Customer';
  const phone = document.getElementById('contact-phone').value || '';
  const occasion = document.getElementById('contact-occasion').value || 'Not specified';
  const dateVal = document.getElementById('contact-date').value;
  const deliveryDate = dateVal
    ? new Date(dateVal + 'T00:00:00').toLocaleDateString('en-GB', { weekday: 'short', day: 'numeric', month: 'short', year: 'numeric' })
    : 'Not specified';
  const msg = document.getElementById('contact-message').value || '';
  const text = `Hi Dreamy Gift Studio! 🎁\n\nName: ${name}\nPhone: ${phone}\nOccasion: ${occasion}\nDelivery Date: ${deliveryDate}\n\nMessage: ${msg}`;
  const progress = progressButton(button, 'Preparing your WhatsApp message');
  await pause(550); // short, so the browser still lets the new window open
  window.open(whatsapp(text), '_blank', 'noopener');
  await progress.done('Message ready');
  progress.end();
  const sent = byId('contact-sent');
  sent.innerHTML = `<i class="ph-fill ph-check-circle" aria-hidden="true"></i><span>Your message is ready in WhatsApp. Press send there. <a href="${escapeHtml(whatsapp(text))}" target="_blank" rel="noopener">Open WhatsApp again</a></span>`;
  sent.hidden = false;
}
byId('contact-message').addEventListener('input', (e) => { byId('contact-message-error').textContent = ''; e.target.removeAttribute('aria-invalid'); });
// A tick for the fields that are filled in right
byId('contact-form').addEventListener('change', (e) => markGood(e.target, e.target.id === 'contact-phone' ? PHONE.test(e.target.value.trim()) : Boolean(e.target.value.trim())));

// Mobile menu
function toggleMenu(force) {
  growFromPress(byId('mobile-menu'));
  const open = typeof force === 'boolean' ? force : !document.body.classList.contains('menu-open');
  document.body.classList.toggle('menu-open', open);
  const button = document.querySelector('.hamburger');
  button.setAttribute('aria-expanded', String(open));
  button.firstElementChild.className = open ? 'ph ph-x' : 'ph ph-list';
  document.body.style.overflow = open ? 'hidden' : '';
}
document.querySelectorAll('#mobile-menu a').forEach(a => a.addEventListener('click', () => toggleMenu(false)));

// Search in the header: the icon opens into a field over the menu
function toggleSearch(open, keepFocus) {
  const form = byId('site-search');
  if (form.inert !== open) return;
  if (open) toggleMenu(false);
  form.inert = byId('search-more').inert = !open;
  document.querySelector('.site-head').classList.toggle('searching', open);
  const button = document.querySelector('.search-open');
  button.setAttribute('aria-expanded', String(open));
  if (open) byId('site-search-text').focus({ preventScroll: true });
  else {
    byId('site-search-text').value = '';
    if (!keepFocus) button.focus({ preventScroll: true });
  }
}
const inSearch = (el) => Boolean(el.closest('#site-search, #search-more'));
['site-search', 'search-more'].forEach(id => byId(id).addEventListener('focusout', (e) => {
  if (e.relatedTarget && !inSearch(e.relatedTarget) && !byId('site-search-text').value) toggleSearch(false, true);
}));
document.addEventListener('pointerdown', (e) => { if (!byId('site-search').inert && !inSearch(e.target)) toggleSearch(false, true); });
function siteSearch() {
  const q = byId('site-search-text').value.trim();
  if (!q) return byId('site-search-text').focus();
  toggleSearch(false, true);
  history.pushState(null, '', `${linkBase()}#shop`);
  baseHash = '';
  route();
  filters.q = byId('shop-search').value = q;
  renderShop();
  byId('shop-title').focus({ preventScroll: true });
}
function clearSearch() {
  filters.q = byId('shop-search').value = '';
  renderShop();
  byId('shop-search').focus({ preventScroll: true });
}

// =========================================================================
// MODAL MANAGEMENT
// =========================================================================

let lastFocus = null;

// keep: leave what was typed in the form
function openModal(id, keep) {
  const modal = document.getElementById(id);
  if (!modal) return;
  const already = document.querySelector('.modal-overlay.active');
  if (!already) lastFocus = document.activeElement;
  document.querySelectorAll('.modal-overlay.active').forEach(m => m.classList.remove('active'));
  modal.classList.add('active');
  growFromPress(modal.querySelector('.modal-card'));
  document.body.style.overflow = 'hidden';
  document.getElementById('page').inert = true;

  const form = modal.querySelector('form');
  if (form) { if (!keep) form.reset(); form.style.display = ''; }
  modal.querySelectorAll('[id$="-success"], [id$="-error"]:not(.d-error), [id$="-result"]').forEach(b => { b.style.display = 'none'; });

  // The order window starts with the gifts, not with the first field
  const firstInput = id === 'checkout-modal' ? null : modal.querySelector('form input:not([type="hidden"]), form textarea');
  setTimeout(() => (firstInput?.offsetParent && finePointer ? firstInput : modal.querySelector('.modal-close')).focus({ preventScroll: true }), 80);
}

function hideModal(modal) {
  modal.classList.remove('active');
  document.body.style.overflow = '';
  document.getElementById('page').inert = false;
  if (lastFocus?.isConnected) lastFocus.focus({ preventScroll: true });
}

function closeModal(id) {
  const modal = document.getElementById(id);
  if (!modal) return;
  hideModal(modal);
  // The gift window has its own link: put the page link back
  if (/^#(gift|design)/.test(pageHash())) history.replaceState(null, '', `${linkBase()}${baseHash || '#home'}`);
  document.title = pageTitle();
  byId('gift-data')?.remove();
}

// Close on backdrop click or Escape
document.querySelectorAll('.modal-overlay').forEach(overlay => {
  overlay.addEventListener('mousedown', (e) => { if (e.target === overlay) closeModal(overlay.id); });
});
document.addEventListener('keydown', (e) => {
  if (e.key !== 'Escape') return;
  const open = document.querySelector('.modal-overlay.active');
  if (open) closeModal(open.id);
  else if (!byId('site-search').inert) toggleSearch(false);
  else if (document.body.classList.contains('menu-open')) toggleMenu(false);
});

// =========================================================================
// ORDER TRACKING
// =========================================================================

async function handleTrackSubmit() {
  const button = byId('track-form').querySelector('[type="submit"]');
  if (button.disabled) return;
  const progress = progressButton(button, 'Checking your order');
  try { await trackOrder(); } finally { progress.end(); }
}
async function trackOrder() {
  const id = byId('track-id').value.trim().toUpperCase();
  const show = (box) => ['track-result', 'track-error'].forEach(b => { byId(b).style.display = b === box ? 'block' : 'none'; });
  show('');

  // The database returns only this one order, without phone number or address
  const db = await dbReady;
  let order = null;
  let reached = !DB_CONFIGURED;
  if (db) {
    const { data, error } = await db.rpc('track_order', { order_id: id });
    order = data;
    reached = !error;
  }
  order ||= JSON.parse(localStorage.getItem('dg_orders') || '[]').find(o => o.id.toUpperCase() === id);
  byId('track-error').textContent = reached ? 'No order found with this tracking ID. Please check the ID and try again.'
    : 'We could not check your order just now. Check your internet and try again.';
  if (!order) return show('track-error');

  byId('track-result-id').textContent = order.id;
  byId('track-result-status').textContent = ORDER_STATUS[order.status];
  byId('track-result-status').className = `status-badge status-${order.status}`;
  byId('track-result-name').textContent = order.customer_name;
  byId('track-result-items').textContent = order.items.map(itemText).join(', ');
  const total = order.total ?? order.total_price;
  byId('track-result-total').textContent = total > 0 ? rupees(total) : 'We confirm it on WhatsApp';
  byId('track-result-courier').textContent = order.courier_tracking || '';
  byId('track-courier-row').hidden = !order.courier_tracking;
  byId('track-result-date').textContent = new Date(order.created_at).toLocaleString([], { dateStyle: 'medium', timeStyle: 'short' });
  show('track-result');
}

// =========================================================================
// CLIENT REVIEWS SUBMISSION
// =========================================================================

// A smaller copy, without the hidden details a phone writes into a photo (such as the place where it was taken)
async function reviewPhoto(file) {
  const url = URL.createObjectURL(file);
  try {
    const img = new Image();
    img.src = url;
    await img.decode();
    const share = Math.min(1, 1200 / Math.max(img.naturalWidth, img.naturalHeight));
    const canvas = Object.assign(document.createElement('canvas'), { width: Math.max(1, Math.round(img.naturalWidth * share)), height: Math.max(1, Math.round(img.naturalHeight * share)) });
    const ctx = canvas.getContext('2d');
    ctx.fillStyle = '#ffffff'; // see-through pictures would turn black
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
    return await new Promise(done => canvas.toBlob(done, 'image/jpeg', 0.85));
  } catch { return null; } finally { URL.revokeObjectURL(url); }
}

async function handleReviewSubmit() {
  const button = byId('review-submit-btn');
  if (button.disabled) return;
  const fail = (text) => { byId('review-error').textContent = text; byId('review-error').style.display = 'block'; };
  byId('review-error').style.display = 'none';
  const progress = progressButton(button, 'Sending your review');
  try {
    const db = await dbReady;
    if (!db) return fail('We could not send your review just now. Check your internet and try again.');
    const file = byId('review-photo').files[0];
    let photoUrl = null;
    if (file) {
      const small = await reviewPhoto(file);
      if (!small) return fail('This photo could not be opened. Please choose another one, or send the review without it.');
      const name = `${crypto.randomUUID()}.jpg`;
      const photos = db.storage.from('review-photos');
      const { error } = await photos.upload(name, small, { contentType: 'image/jpeg' });
      if (error) return fail('Your photo did not reach us. Try again, or send the review without it.');
      photoUrl = photos.getPublicUrl(name).data.publicUrl;
    }
    const { error } = await db.from('reviews').insert([{
      name: byId('review-author').value.trim(), rating: Number(document.querySelector('input[name="rating"]:checked').value), text: byId('review-text').value.trim(), photo_url: photoUrl,
    }]);
    if (error) return fail('We could not save your review just now. Please try again later.');
    await progress.done('Review sent');
    byId('review-form').style.display = 'none';
    byId('review-success').style.display = 'block';
  } finally { progress.end(); }
}

// =========================================================================
// TESTIMONIALS SLIDER LOADER
// =========================================================================

function starsMarkup(rating) {
  let html = '';
  for (let i = 1; i <= 5; i++) html += `<i class="ph-fill ph-star${i > rating ? ' off' : ''}"></i>`;
  return html;
}

async function loadApprovedTestimonials() {
  const db = await dbReady;
  const sliderContainer = document.querySelector('.testimonials-slider');
  if (!sliderContainer) return;

  let reviews = [];

  if (db) {
    const { data, error } = await db.from('reviews').select('*').eq('status', 'approved').order('created_at', { ascending: false });
    if (!error) reviews = data;
  }

  sliderContainer.innerHTML = '';

  sliderContainer.hidden = reviews.length === 0;
  byId('studio').hidden = reviews.length > 0 || !byId('studio-grid').children.length;
  if (reviews.length) {
    ['title', 'text'].forEach(part => {
      byId(`reviews-${part}`).dataset.text = `reviews_${part}_full`;
      byId(`reviews-${part}`).textContent = fillText(website.texts[`reviews_${part}_full`], website);
    });
  }

  reviews.forEach(review => {
    const rating = Math.max(1, Math.min(5, parseInt(review.rating) || 5));
    const name = escapeHtml(review.name);
    const photo = safePhotoUrl(review.photo_url);
    const avatarHtml = photo
      ? `<img src="${escapeHtml(photo)}" class="testimonial-img" alt="${name}">`
      : `<span class="avatar">${escapeHtml(String(review.name || '?').charAt(0))}</span>`;

    const card = document.createElement('article');
    card.className = 'testimonial';
    card.innerHTML = `
      <div class="stars" aria-label="${rating} out of 5 stars">${starsMarkup(rating)}</div>
      <p class="quote">“${escapeHtml(review.text)}”</p>
      <div class="reviewer">
        ${avatarHtml}
        <div><strong>${name}</strong><span>Dreamy Gift customer</span></div>
      </div>
    `;
    sliderContainer.appendChild(card);
  });

}

// =========================================================================
// SHOP: gift cards, filters, gift window and page links
// =========================================================================

// Inside the admin panel this page is a preview: it shows the unpublished settings and takes no orders
const PREVIEW = window.parent !== window;
const whatsapp = (text) => `https://wa.me/${website.contact.whatsapp}?text=${encodeURIComponent(text)}`;

// The last content read from the database is kept in the browser, so the page shows it at once
// and keeps working if the database cannot be reached. Without it, the content in catalog.js is used.
let content = BUILT_IN_CONTENT;
if (DB_CONFIGURED) {
  try { content = JSON.parse(localStorage.getItem('dg_site_content')) || content; } catch { /* use the built-in content */ }
}

let website = completeWebsite(content.settings.website);

const findGift = (id) => content.products.find(p => p.id === id);
const picture = (id) => content.pictures[id];
const soldOut = (p) => p.stock === 0;
// The clock of the database, so a wrong clock on a phone does not start or stop an offer
let clockAhead = 0;
const timeNow = () => Date.now() + clockAhead;
const isRunning = (o) => timeNow() < Date.parse(o.ends_at);
const offersNow = () => offersIn(content).filter(isRunning);
const offerGifts = (o) => content.products.filter(p => offerCovers(o, p));

function priceMarkup(p) {
  if (soldOut(p)) return 'Sold out';
  const { price, old } = giftPrice(p, offersNow());
  if (price === null) return 'Price on WhatsApp';
  // Colors, a photo or additions can raise the price of a gift you design yourself
  const from = p.custom && [...p.custom.colors, ...p.custom.fonts, ...p.custom.designs].some(x => x.charge > 0) || p.custom?.photo_charge > 0 || p.custom?.extras.some(x => x.price !== 0) ? 'From ' : '';
  return old ? `<s><span class="sr-only">Old price </span>${rupees(old)}</s> <strong><span class="sr-only">New price </span>${from}${rupees(price)}</strong>` : from + rupees(price);
}
function giftLabel(p) {
  if (!soldOut(p)) {
    const { offers, old } = giftPrice(p, offersNow());
    // The offer in the price, or else one that needs more gifts, a bigger order or free delivery
    const offer = offers[0] || offersNow().find(o => offerCovers(o, p) && (o.kind === 'delivery' || o.kind === 'bundle' || o.min_order || o.per_order));
    if (offer) return `<span class="sale-tag">${escapeHtml(offerLabel(offer))}</span>`;
    if (old) return '<span class="sale-tag">Sale</span>';
  }
  return p.is_new ? '<span class="on-offer">New</span>' : '';
}

// One badge on the photo, the most useful true thing about the gift
function giftBadge(p) {
  if (soldOut(p)) return '';
  const label = giftLabel(p);
  if (label) return `<span class="badge deal">${label.replace(/<[^>]+>/g, '').replace(/^[^:]+: /, '<span class="event-name">$&</span>')}</span>`;
  if (p.custom) return '<span class="badge own">Ready to personalize</span>';
  if (p.options.length > 1) return `<span class="badge own">${p.options.length} designs</span>`;
  if (p.category_id === 'flowers') return '<span class="badge colors">Custom colors</span>';
  return '';
}
function giftFacts(p) {
  const charge = Number(website.delivery.charge);
  return `${p.custom ? 'Your name on it' : 'Made to order'}, ${charge ? `${rupees(charge).replace(' ', '\u00a0')} delivery` : 'free delivery'}`;
}

function pictureTag(id, sizes, extra = '') {
  const pic = picture(id);
  const src = pictureAt(pic, 800);
  if (!src) return '<span class="no-photo"><i class="ph ph-gift" aria-hidden="true"></i></span>';
  return `<img src="${escapeHtml(src)}" srcset="${escapeHtml(pictureSet(pic))}" sizes="${sizes}" alt="${escapeHtml(pic.alt)}" decoding="async" ${extra}>`;
}

// ---------- Saved gifts: kept only on this device ----------
let savedGifts = [];
try { savedGifts = JSON.parse(localStorage.getItem('dg_saved')) || []; } catch { /* nothing saved yet */ }
function heartButton(p) {
  return `<button type="button" class="heart" data-action="saveGift" data-arg="${p.id}" aria-pressed="${savedGifts.includes(p.id)}" aria-label="Save ${escapeHtml(p.name)}"><span aria-hidden="true"><i class="ph ph-heart"></i><i class="ph-fill ph-heart"></i></span></button>`;
}
function saveGift(id, value, el) {
  const on = !savedGifts.includes(id);
  savedGifts = on ? [...savedGifts, id] : savedGifts.filter(x => x !== id);
  try { localStorage.setItem('dg_saved', JSON.stringify(savedGifts)); } catch { /* private window: saved until the page closes */ }
  document.querySelectorAll(`.heart[data-arg="${id}"]`).forEach(b => {
    b.setAttribute('aria-pressed', String(on));
    b.classList.remove('pour', 'drain');
    void b.offsetWidth; // starts the movement again when tapped twice quickly
    b.classList.add(on ? 'pour' : 'drain');
  });
  if (on) {
    const saved = byId('shop-cats').querySelector('[data-action="pickSaved"]');
    if (el) flyTo(el, saved);
    note('Saved', filters.saved ? '' : '<button type="button" class="link" data-action="showSaved">See saved gifts</button>');
  } else byId('toast').hidden = true;
  // In the list of saved gifts, the gift leaves after its heart is empty
  if (filters.saved) setTimeout(() => { if (filters.saved) renderShop(); }, calm.matches ? 0 : 520);
}
function showSaved() {
  byId('toast').hidden = true;
  document.querySelectorAll('.modal-overlay.active').forEach(m => hideModal(m));
  if (byId('shop-view').hidden) { history.pushState(null, '', `${linkBase()}#shop`); baseHash = ''; route(); }
  pickSaved();
  window.scrollTo({ top: 0, behavior: 'instant' });
}
function pickSaved() {
  Object.assign(filters, { cat: '', offer: '', saved: true });
  renderShop();
  byId('shop-cats').querySelector('[aria-pressed="true"]').focus({ preventScroll: true });
}

function giftCard(p) {
  const name = escapeHtml(p.name);
  const pick = p.options.length > 0;
  // A gift with designs opens its window first, so the customer can pick one
  const button = soldOut(p) ? '<button type="button" class="btn btn-sm btn-ghost" disabled>Sold out</button>'
    : p.custom ? `<button type="button" class="btn btn-sm btn-ghost" data-action="openDesigner" data-arg="${p.id}" aria-label="Design ${name}">Design it</button>`
    : `<button type="button" class="btn btn-sm btn-ghost" data-action="${pick ? 'openGift' : 'openCheckout'}" data-arg="${p.id}" aria-label="Order ${name}">${pick ? 'Pick a design' : 'Order'}</button>`;
  return `<article class="gift">
    <a class="gift-link" href="/gift/${p.id}"${p.photos[1] ? ` data-second="${escapeHtml(pictureAt(picture(p.photos[1]), 480))}"` : ''}>
      <span class="gift-photo soft">${!p.photos.length && p.custom ? drawnGift(p) : pictureTag(p.photos[0], '(max-width: 760px) 46vw, (max-width: 1020px) 31vw, 300px', 'width="800" height="1000" loading="lazy"')}<span class="see" aria-hidden="true">See details</span></span>
      ${giftBadge(p)}
      <h3>${name}</h3>
    </a>
    ${heartButton(p)}
    <div class="gift-text"><p class="price">${priceMarkup(p)}</p><p class="facts">${giftFacts(p)}</p></div>
    ${button}
  </article>`;
}

// The last row of popular gifts is not always full. This card takes the places left over, for 4, 3 and 2 gifts in a row.
function moreGiftsCard(popular) {
  const left = (count, row) => (row - count % row) % row;
  const few = Math.min(popular.length, 6); // smaller screens show six
  const places = { 4: left(popular.length, 4), 3: left(few, 3), 2: left(few, 2) };
  const section = byId('popular');
  for (const row in places) {
    section.classList.toggle(`fills-${row}`, places[row] > 0);
    section.style.setProperty(`--left-${row}`, places[row] || 1);
  }
  const photos = content.products.filter(p => !p.popular && !p.custom && p.photos.length && !soldOut(p)).slice(0, 3);
  return `<a class="more-card" href="#shop">
    <span class="more-head"><strong>${escapeHtml(website.texts.popular_button)}</strong><small>${content.products.length} gifts</small><i class="ph ph-arrow-right" aria-hidden="true"></i></span>
    <span class="more-photos">${photos.map(p => pictureTag(p.photos[0], '300px', 'width="800" height="1000" loading="lazy"')).join('')}</span>
  </a>`;
}

// ---------- Everything on the page that comes from the content ----------
function setPicture(img, id, width) {
  const pic = picture(id);
  const src = pictureAt(pic, width);
  if (!src || img.getAttribute('src') === src || `/${img.getAttribute('src')}` === src) return;
  if (img.hasAttribute('srcset')) img.srcset = pictureSet(pic);
  img.src = src;
  if (img.alt) img.alt = pic.alt;
}

// Colors, texts, sections, delivery and contact chosen in /admin under Website
function renderWebsite() {
  const root = document.documentElement;
  // An event can dress the whole website in its colors while it runs. The admin preview keeps the colors being edited.
  const event = !PREVIEW && offersNow().find(o => o.whole_site && eventTheme(o, website.theme));
  const style = themeStyle(event ? eventTheme(event, website.theme) : website.theme);
  [...root.style].filter(name => name.startsWith('--') && !(name in style)).forEach(name => root.style.removeProperty(name));
  Object.entries(style).forEach(([name, value]) => root.style.setProperty(name, value));
  root.classList.toggle('own-colors', '--accent' in style);
  const font = FONTS[website.theme.font];
  if (font && !byId(`font-${font}`)) {
    const link = Object.assign(document.createElement('link'), { id: `font-${font}`, rel: 'stylesheet', href: `https://fonts.googleapis.com/css2?family=${font}&display=swap` });
    document.head.append(link);
  }

  const { texts, contact, delivery, policies } = website;
  const write = (el, text) => { if (el.textContent !== text) el.textContent = text; };
  document.querySelectorAll('[data-text]').forEach(el => {
    const text = fillText(texts[el.dataset.text], website);
    write(el, text);
    if (!el.closest('button')) (el.closest('.box-ctas a') || el).hidden = !text;
  });
  document.querySelectorAll('[data-rich]').forEach(el => {
    const text = fillText(texts[el.dataset.rich], website);
    if (el.dataset.was !== text) { el.innerHTML = richText(text); el.dataset.was = text; }
    el.hidden = !text;
  });
  document.querySelectorAll('[data-fill]').forEach(el => write(el, fillText(el.dataset.fill, website)));
  byId('delivery-more').textContent = deliveryMore();
  byId('delivery-more').hidden = !deliveryMore();
  byId('order-cities').innerHTML = delivery.cities.map(c => `<option value="${escapeHtml(c.name)}"></option>`).join('');

  document.querySelectorAll('[data-whatsapp]').forEach(a => { a.href = `https://wa.me/${contact.whatsapp}`; });
  document.querySelectorAll('[data-instagram]').forEach(a => {
    a.href = `https://www.instagram.com/${contact.instagram}/`;
    (a.closest('li') || a).hidden = !contact.instagram;
  });
  write(byId('contact-instagram'), `@${contact.instagram}`);
  [['contact-address', contact.address], ['contact-hours', contact.hours]].forEach(([id, text]) => {
    byId(id).hidden = !text;
    write(byId(id).querySelector('span span'), text);
  });
  const store = JSON.parse(byId('store-data').textContent);
  store.telephone = `+${contact.whatsapp}`;
  store.sameAs = [contact.instagram && `https://www.instagram.com/${contact.instagram}/`, ...store.sameAs.filter(a => !a.includes('instagram.com'))].filter(Boolean);
  byId('store-data').textContent = JSON.stringify(store);

  byId('faq-list').innerHTML = website.faq.map(({ q, a }) => `<details><summary>${escapeHtml(fillText(q, website))}<i class="ph ph-plus" aria-hidden="true"></i></summary><p>${escapeHtml(fillText(a, website))}</p></details>`).join('');
  document.querySelectorAll('[data-action="openPolicy"]').forEach(b => { b.closest('li').hidden = !policies[b.dataset.arg]; });

  // Sections: order, shown or hidden. Menu links to a hidden section go away too.
  const home = byId('home');
  const wanted = website.sections.map(s => byId(s.id));
  if (wanted.some((el, i) => home.children[i + 1] !== el)) home.append(...wanted);
  website.sections.forEach(s => {
    const hide = !s.show || (s.id === 'faq' && !website.faq.length);
    byId(s.id).hidden = hide;
    document.querySelectorAll(`.nav-links a[href="#${s.id}"], .mobile-menu a[href="#${s.id}"], .box a[href="#${s.id}"], footer a[href="#${s.id}"]`).forEach(a => { (a.closest('li') || a).hidden = hide || !a.textContent.trim(); });
  });
}

// Extra delivery facts, only those the owner has filled in
function deliveryMore() {
  const { free_above: free, cities, days } = website.delivery;
  return [
    free && ` Free delivery for orders of ${rupees(free)} or more.`,
    days && ` Delivery time: ${days}.`,
    cities.length && ` Other charges: ${cities.map(c => `${c.name} ${chargeText(c.charge)}`).join(', ')}.`,
  ].filter(Boolean).join('');
}

function openPolicy(name) {
  byId('policy-title').textContent = { privacy: 'Privacy', returns: 'Returns' }[name];
  byId('policy-text').innerHTML = website.policies[name].split(/\n+/).filter(Boolean).map(p => `<p>${escapeHtml(fillText(p, website))}</p>`).join('');
  openModal('policy-modal');
}

function renderPage() {
  renderWebsite();
  renderOffers();

  setPicture(byId('banner-photo'), content.site.banner, 600);
  setPicture(byId('mug-photo'), content.site.mug, 800);
  document.querySelectorAll('.brand img').forEach(img => setPicture(img, content.site.logo, 96));
  const icon = document.querySelector('link[rel="icon"]');
  const logo = pictureAt(picture(content.site.icon || content.site.logo), 96);
  if (logo && icon.getAttribute('href') !== logo) { icon.removeAttribute('type'); icon.href = logo; }

  byId('cats').innerHTML = content.categories.map(c => {
    const src = pictureAt(picture(c.picture), 480);
    const cover = src && !picture(c.picture).cutout ? ' class="cover"' : '';
    return `<a class="cat" href="/shop/${c.id}">${src ? `<img src="${escapeHtml(src)}"${cover} alt="" loading="lazy" decoding="async">` : ''}<span>${escapeHtml(c.name)} <i class="ph ph-arrow-right" aria-hidden="true"></i></span></a>`;
  }).join('');
  byId('foot-cats').innerHTML = content.categories.map(c => `<li><a href="/shop/${c.id}">${escapeHtml(c.name)}</a></li>`).join('');

  const popular = content.products.filter(p => p.popular);
  if (!popular.length) byId('popular').hidden = true;
  byId('popular-list').innerHTML = popular.map(giftCard).join('') + moreGiftsCard(popular);
  softPhotos(byId('popular-list'));

  // The first photo of the pen. Without one, a drawing.
  const pen = findGift('metallic-pen');
  const penPhoto = pictureAt(picture(pen?.photos[0]), 800);
  const penBox = byId('pen-sample');
  if (penPhoto) { if (!penBox.querySelector('img')) penBox.innerHTML = '<img alt="" width="800" height="1000" loading="lazy" decoding="async">'; penBox.firstChild.src = penPhoto; }
  else penBox.innerHTML = pen?.custom ? drawnGift(pen) : '<span class="sample">Your Name</span>';
  drawSamples();

  const keyrings = findGift('keyrings');
  byId('designs').innerHTML = (keyrings && !soldOut(keyrings) ? keyrings.options : []).map(({ label, picture: id }) => {
    const src = pictureAt(picture(id), 400);
    return `<button type="button" class="design" data-action="openCheckout" data-arg="keyrings" data-value="${escapeHtml(label)}" aria-label="Order the ${escapeHtml(label)} keyring">${src ? `<img src="${escapeHtml(src)}" width="400" height="400" alt="" loading="lazy" decoding="async">` : '<span class="own"><i class="ph ph-gift" aria-hidden="true"></i></span>'}${escapeHtml(label)}</button>`;
  }).join('')
    + `<a class="design" href="${escapeHtml(whatsapp('Hi Dreamy Gift Studio! I want a custom pipe cleaner design. I am sending the picture here.'))}" target="_blank" rel="noopener"><span class="own"><i class="ph ph-whatsapp-logo" aria-hidden="true"></i></span>${escapeHtml(website.texts.pipe_button)}</a>`;

  // Sorting by price only makes sense once some gifts have a price
  byId('sort-box').hidden = content.products.filter(p => p.price).length < 2;
  homeMoments();
}

let firstLoad = true;
// Asked for directly, without waiting for the database library, so new content shows sooner
async function loadContent() {
  if (!DB_CONFIGURED) return;
  let data;
  try {
    const answer = await fetch(`${SUPABASE_URL}/rest/v1/rpc/site_content`, { method: 'POST', headers: { apikey: SUPABASE_KEY, 'Content-Type': 'application/json' }, body: '{}' });
    if (answer.ok) data = await answer.json();
  } catch { /* no connection: keep what is on the page */ }
  if (!data?.products) return;
  if (data.now) clockAhead = Date.parse(data.now) - Date.now();
  delete data.now;
  planOffers(data.next_change);
  const text = JSON.stringify(data);
  if (text === JSON.stringify(content)) return;
  content = data;
  if (previewed) applyPreview();
  else {
    website = completeWebsite(content.settings.website);
    try { localStorage.setItem('dg_site_content', text); } catch { /* private window: nothing to keep */ }
  }
  refreshOffers();
  // The link may point to a gift that this browser did not know yet
  if (firstLoad && /^#(offer\/|shop\/offer$)/.test(pageHash()) && !document.querySelector('.modal-overlay.active')) { baseHash = ''; route(); }
  firstLoad = false;
  // An open window stays: the customer may be filling in the order form
  if (/^#(gift|design)\//.test(pageHash()) && !document.querySelector('.modal-overlay.active')) route();
}

// ---------- Offers on the page ----------
// The first offer is the big banner with pictures, the others are short bands
function bannerOf(o, tag, button, small) {
  const photos = small ? [] : offerGifts(o).filter(p => !soldOut(p)).map(p => pictureAt(picture(p.photos[0]), 480)).filter(Boolean).slice(0, 3);
  const pic = small ? null : picture(o.picture);
  return eventBanner(o, { theme: eventTheme(o, website.theme), src: pictureAt(pic, 1200), alt: pic?.alt, photos, tag, now: timeNow(), button, small });
}

function renderOffers() {
  const [first, ...more] = offersNow();
  const bar = byId('offer');
  bar.hidden = !first;
  document.querySelectorAll('[data-offer-only]').forEach(el => { el.hidden = !first; });
  byId('home-offers').innerHTML = [first, ...more].filter(Boolean).slice(0, 3).map((o, i) => bannerOf(o, 'h2', `<a class="btn event-btn" href="#offer/${o.id}">See the gifts</a>`, i > 0)).join('');
  byId('home-offers').hidden = !first;
  if (!first) return;
  const theme = eventTheme(first, website.theme);
  bar.style.cssText = styleText(theme);
  bar.classList.toggle('event-bar', Boolean(theme));
  byId('offer-label').textContent = offerLabel(first);
  byId('offer-text').textContent = first.text;
  byId('offer-link').href = more.length ? '#shop/offer' : `#offer/${first.id}`;
  byId('offer-link').textContent = more.length ? 'See all offers' : 'See offer gifts';
}

// Starts and stops offers while the page stays open, at the exact time
let offerTimer;
function planOffers(nextChange) {
  clearTimeout(offerTimer);
  const times = [nextChange, ...offersNow().map(o => o.ends_at)].map(t => Date.parse(t) - timeNow()).filter(ms => ms > 0);
  if (!times.length) return;
  offerTimer = setTimeout(async () => {
    refreshOffers();
    planOffers();
    await loadContent();
  }, Math.min(Math.min(...times) + 300, 6 * 36e5));
}
function refreshOffers() {
  renderPage();
  renderShop();
  if (byId('checkout-modal').classList.contains('active') && !byId('cart-part').hidden) { setDates(); showBill(); }
  const open = byId('gift-modal').classList.contains('active') && pageHash().match(/^#gift\/([\w-]+)$/);
  if (open && findGift(open[1])) byId('gift-price').innerHTML = priceMarkup(findGift(open[1])) + giftLabel(findGift(open[1]));
}
setInterval(() => {
  if (document.hidden) return;
  document.querySelectorAll('[data-ends]').forEach(el => {
    const html = countdownHtml(Date.parse(el.dataset.ends) - timeNow());
    if (el.innerHTML !== html) tickTo(el, html);
  });
}, 1000);
// A phone that was asleep checks again at once
document.addEventListener('visibilitychange', () => {
  if (!document.hidden && offersIn(content).some(o => !isRunning(o))) refreshOffers();
  if (!document.hidden && !PREVIEW) loadContent();
});

// ---------- Preview inside /admin: the panel sends settings that are not published yet ----------
let previewed = null;
function applyPreview() {
  website = completeWebsite(previewed.website);
  content = { ...content, site: previewed.website.pictures, pictures: { ...content.pictures, ...previewed.pictures } };
}
if (PREVIEW) {
  window.addEventListener('message', (e) => {
    if (e.source !== window.parent || e.origin !== location.origin || !e.data?.website) return;
    previewed = e.data;
    applyPreview();
    renderPage();
    if (e.data.show) (byId(e.data.show) || document.querySelector('.hero')).scrollIntoView({ block: 'start', behavior: 'instant' });
  });
}

// ---------- Filters ----------
// offer: '' for none, 'all', or the id of one offer
const filters = { cat: '', occ: '', offer: '', q: '', sort: '', saved: false };
byId('shop-occasion').insertAdjacentHTML('beforeend', OCCASIONS.map(o => `<option value="${o.id}">${o.name}</option>`).join(''));

// Does the gift fit all the words?
function giftMatches(p, q) {
  const words = q.toLowerCase().split(/\s+/).filter(Boolean);
  const cat = content.categories.find(c => c.id === p.category_id)?.name;
  const occ = OCCASIONS.filter(o => p.occasions.includes(o.id)).map(o => o.name);
  const text = [p.name, p.description, cat, ...occ, ...p.inside, ...p.options.map(o => o.label)].join(' ').toLowerCase();
  // "mugs" should also find "mug"
  return words.every(w => text.includes(w) || (w.length > 3 && w.endsWith('s') && text.includes(w.slice(0, -1))));
}

function renderShop() {
  const running = offersNow();
  if (filters.offer && filters.offer !== 'all' && !running.some(o => o.id === filters.offer)) filters.offer = running.length ? 'all' : '';
  const shown = running.filter(o => filters.offer === 'all' || o.id === filters.offer);
  const list = content.products.filter(p => {
    if (filters.saved && !savedGifts.includes(p.id)) return false;
    if (filters.cat && p.category_id !== filters.cat) return false;
    if (filters.occ && !p.occasions.includes(filters.occ)) return false;
    if (filters.offer && !shown.some(o => offerCovers(o, p))) return false;
    return giftMatches(p, filters.q);
  });
  if (filters.sort) {
    // Gifts without a price go last
    const price = new Map(list.map(p => [p, giftPrice(p, running).price]));
    list.sort((a, b) => !price.get(a) - !price.get(b) || (price.get(a) - price.get(b)) * (filters.sort === 'low' ? 1 : -1));
  }
  byId('shop-event').innerHTML = shown.map((o, i) => bannerOf(o, shown.length > 1 ? 'h2' : 'p', shown.length > 1 ? `<a class="btn event-btn" href="#offer/${o.id}">See the gifts</a>` : '', i > 0)).join('');
  byId('shop-event').hidden = !shown.length;
  byId('shop-list').innerHTML = list.map(giftCard).join('');
  softPhotos(byId('shop-list'));
  drawSamples();
  byId('shop-none').hidden = list.length > 0;
  const noneSaved = filters.saved && !content.products.some(p => savedGifts.includes(p.id));
  byId('shop-none-title').textContent = noneSaved ? 'No saved gifts yet' : 'No gift matches that';
  byId('shop-none-text').textContent = noneSaved ? 'Tap the heart on a gift to keep it here. The list stays on this device.' : 'We make custom gifts too. Tell us what you are looking for.';
  byId('shop-search-clear').hidden = !filters.q;
  byId('shop-count').textContent = list.length === 1 ? '1 gift' : `${list.length} gifts`;
  byId('shop-clear').hidden = !list.length || !(filters.cat || filters.occ || filters.offer || filters.q || filters.saved);
  const chip = (c) => `<button type="button" class="chip" data-action="pickCategory" data-arg="${c.id}" aria-pressed="${c.id === filters.cat && !filters.offer && !filters.saved}">${escapeHtml(c.name)}</button>`;
  byId('shop-cats').innerHTML = chip({ id: '', name: 'All gifts' })
    + `<button type="button" class="chip" data-action="pickSaved" aria-pressed="${filters.saved}"><i class="ph ph-heart" aria-hidden="true"></i> Saved</button>`
    + content.categories.map(chip).join('')
    + (running.length > 1 ? [{ id: 'all', name: 'All offers' }, ...running] : running).map(o => `<button type="button" class="chip" data-action="pickOffer" data-arg="${o.id}" aria-pressed="${filters.offer === o.id}">${escapeHtml(o.name)}</button>`).join('');
  glidePill(byId('shop-cats'));
  byId('shop-occasion').value = filters.occ;
  const occasion = OCCASIONS.find(o => o.id === filters.occ);
  const category = content.categories.find(c => c.id === filters.cat);
  byId('shop-title').textContent = shown.length === 1 ? `${shown[0].name} gifts` : shown.length ? 'Offers' : filters.saved ? 'Saved gifts'
    : category ? category.name : occasion ? (occasion.id === 'just-because' ? 'Just because gifts' : `${occasion.name} gifts`) : 'Shop gifts';
  if (atLanding()) byId('shop-title').textContent = landing.name;
  byId('shop-intro').hidden = !atLanding();
  byId('shop-about').hidden = !atLanding() || !byId('shop-about').childElementCount;
}

function pickCategory(id) {
  const box = byId('shop-cats');
  const x = box.scrollLeft;
  filters.cat = id || ''; filters.offer = ''; filters.saved = false;
  renderShop();
  box.scrollLeft = x;
  box.querySelector('[aria-pressed="true"]')?.focus({ preventScroll: true });
}
function pickOffer(id) {
  filters.offer = filters.offer === id ? '' : id;
  filters.cat = ''; filters.saved = false;
  renderShop();
  byId('shop-cats').querySelector(`[data-arg="${id}"][data-action="pickOffer"]`)?.focus({ preventScroll: true });
}
function clearFilters() {
  Object.assign(filters, { cat: '', occ: '', offer: '', q: '', saved: false });
  byId('shop-search').value = '';
  renderShop();
}

// ---------- Gift window ----------
// The gift in the form Google reads. Only with a price, and always the price on the page.
function describeGift(p) {
  byId('gift-data')?.remove();
  const { price } = giftPrice(p, offersNow());
  if (price === null) return;
  const { origin } = new URL(document.querySelector('link[rel="canonical"]').href); // the address of the live website
  const address = `${origin}/gift/${p.id}`;
  const photos = p.photos.map(id => pictureAt(picture(id), 1200)).filter(Boolean).map(src => new URL(src, origin).href);
  document.head.append(Object.assign(document.createElement('script'), { id: 'gift-data', type: 'application/ld+json', textContent: JSON.stringify({
    '@context': 'https://schema.org', '@type': 'Product', name: p.name, description: p.description, image: photos, url: address, brand: { '@type': 'Brand', name: 'Dreamy Gift Studio' },
    offers: { '@type': 'Offer', url: address, priceCurrency: 'PKR', price, availability: `https://schema.org/${soldOut(p) ? 'SoldOut' : 'InStock'}`,
      shippingDetails: { '@type': 'OfferShippingDetails', shippingRate: { '@type': 'MonetaryAmount', value: Number(website.delivery.charge) || 0, currency: 'PKR' }, shippingDestination: { '@type': 'DefinedRegion', addressCountry: 'PK' } } },
  }) }));
}
// Up to four gifts of the same kind, then of the same occasion. The same rule is in server/pages.js
function moreLike(p) {
  const others = content.products.filter(x => x.id !== p.id && x.photos.length);
  const same = others.filter(x => x.category_id === p.category_id);
  const near = others.filter(x => x.category_id !== p.category_id && x.occasions.some(o => p.occasions.includes(o)));
  const list = [...same, ...near].slice(0, 4);
  return list.length ? `<nav class="g-more" aria-label="More gifts"><h3>You may also like</h3><ul>${list.map(x => `<li><a href="/gift/${x.id}"><img src="${escapeHtml(pictureAt(picture(x.photos[0]), 480))}" alt="" width="480" height="600" loading="lazy"><span>${escapeHtml(x.name)}</span></a></li>`).join('')}</ul></nav>` : '';
}
function openGift(id) {
  const p = findGift(id);
  if (!p) return;
  const name = escapeHtml(p.name);
  const thumbs = p.photos.length > 1
    ? `<div class="thumbs">${p.photos.map((photo, i) => `<button type="button" data-action="showPhoto" data-arg="${photo}" aria-pressed="${!i}" aria-label="Photo ${i + 1}"><img src="${escapeHtml(pictureAt(picture(photo), 200))}" alt=""></button>`).join('')}</div>` : '';
  const options = p.options.length
    ? `<h3 id="opt-label">${escapeHtml(p.option_label || 'Pick one')}</h3><div class="options" role="radiogroup" aria-labelledby="opt-label">${p.options.map((o, i) =>
        `<label class="option"><input type="radio" name="gift-option" value="${escapeHtml(o.label)}" data-photo="${o.picture || ''}" data-input="pickOption"${i ? '' : ' checked'}><span>${escapeHtml(o.label)}</span></label>`).join('')}</div>` : '';
  const ask = whatsapp(p.price ? `Hi Dreamy Gift Studio! I have a question about the ${p.name}.` : `Hi Dreamy Gift Studio! What is the price of the ${p.name}?`);
  byId('gift-body').innerHTML = `<div class="gift-view">
    <div><div class="g-pic soft">${!p.photos.length && p.custom ? `<div class="g-main drawn">${drawnGift(p)}</div>` : pictureTag(p.photos[0], '(max-width: 760px) 92vw, 440px', 'class="g-main" id="gift-photo" width="800" height="1000"')}${heartButton(p)}</div>${thumbs}</div>
    <div class="g-info">
      ${linkBase() ? `<h1 id="gift-name">${name}</h1>` : `<h2 id="gift-name">${name}</h2>`}
      <p class="g-price" id="gift-price">${priceMarkup(p)}${giftLabel(p)}</p>
      <p class="g-text">${escapeHtml(p.description)}</p>
      ${options}
      ${p.inside.length ? `<h3>${p.options.length || p.custom ? 'What you get' : 'In this photo'}</h3>
      <ul class="g-inside">${p.inside.map(x => `<li><i class="ph ph-check" aria-hidden="true"></i>${escapeHtml(x)}</li>`).join('')}</ul>` : ''}
      <div class="g-facts">
        <p><strong>Ready by:</strong> ${p.prep_days ? `about ${p.prep_days} ${p.prep_days === 1 ? 'day' : 'days'} to make. We confirm the date with you.` : 'we confirm the date with you on WhatsApp.'}</p>
        <p><strong>Delivery:</strong> ${chargeText(website.delivery.charge)}, all over Pakistan.${escapeHtml(deliveryMore())}</p>
        <p>Background decoration is not included.</p>
      </div>
      <div class="g-actions">
        <button type="button" class="btn btn-primary sparkle-btn" data-action="orderGift" data-arg="${p.id}"${soldOut(p) ? ' disabled' : ''}>${soldOut(p) ? 'Sold out' : p.custom ? 'Design it' : 'Order this gift'}</button>
        <a class="btn btn-ghost" href="${escapeHtml(ask)}" target="_blank" rel="noopener"><i class="ph ph-whatsapp-logo" aria-hidden="true"></i> ${p.price ? 'Ask us' : 'Ask price'}</a>
      </div>
    </div>
  </div>${moreLike(p)}`;
  drawSamples();
  softPhotos(byId('gift-body'));
  byId('gift-modal').querySelector('.modal-card').scrollTop = 0;
  if (pageHash() !== `#gift/${id}`) history.pushState(null, '', `${linkBase()}#gift/${id}`);
  document.title = `${p.name} | Dreamy Gift Studio`;
  describeGift(p);
  openModal('gift-modal');
}

function showPhoto(id) {
  const img = byId('gift-photo');
  const src = pictureAt(picture(id), 800);
  if (!img || !src) return;
  img.removeAttribute('srcset');
  img.src = src;
  img.alt = picture(id).alt;
  softPhotos(byId('gift-body'));
  byId('gift-body').querySelectorAll('.thumbs button').forEach(b => b.setAttribute('aria-pressed', String(b.dataset.arg === id)));
}

function orderGift(id, el) {
  orderNow(id, document.querySelector('input[name="gift-option"]:checked')?.value, el);
}
// The gift goes into the cart, the button says so, a small copy flies to the cart, and then the order opens
async function orderNow(id, value, el) {
  const gift = findGift(id);
  if (gift?.custom) return openDesigner(gift.id);
  if (el?.disabled || el?.classList.contains('picked')) return;
  if (!el || calm.matches || PREVIEW) return openCheckout(id, value);
  countLater = true;
  const problem = addToCart(id, value);
  if (problem) { countLater = false; return openCart(problem); }
  const isButton = el.classList.contains('btn');
  const progress = isButton && progressButton(el, 'Added');
  progress && progress.done('Added');
  el.classList.add('picked');
  const cartButton = [...document.querySelectorAll('.nav-links [data-action="openCart"], .phone-bar [data-action="openCart"]')].find(b => b.offsetWidth);
  const photo = el.closest('.gift')?.querySelector('.gift-photo') || el.querySelector('img');
  const inWindow = document.querySelector('.modal-overlay.active');
  try {
    await Promise.all([pause(620), !inWindow && flyTo(photo || el, cartButton, photo?.querySelector?.('img')?.currentSrc || photo?.currentSrc)]);
  } finally {
    countLater = false;
    countCart();
    progress && progress.end();
    el.classList.remove('picked');
  }
  el.focus({ preventScroll: true });
  // The customer may have opened something else in the meantime
  if (document.querySelector('.modal-overlay.active') === inWindow) openCart();
}

// ---------- Opened with a real address (/gift/red-basket, /shop/baskets), see server/pages.js ----------
// The address stays as it is, so Google and the visitor see the same one. Moving on inside the page uses the "#" links again.
const pageHash = () => location.hash || (/^\/(gift|shop)(\/|$)/.test(location.pathname) ? `#${location.pathname.slice(1).replace(/\/$/, '')}` : '');
const linkBase = () => /^\/(gift|shop)(\/|$)/.test(location.pathname) ? '/' : '';
const landing = byId('shop-intro').hidden ? null : { hash: pageHash(), title: document.title, name: byId('shop-title').textContent };
function atLanding() {
  if (!landing || byId('shop-view').hidden || filters.offer || filters.saved || filters.q || (filters.cat && filters.occ)) return false;
  const pick = filters.cat || (filters.occ && `for-${filters.occ}`);
  return landing.hash === `#shop${pick ? `/${pick}` : ''}`;
}

// ---------- Page links: #shop, #shop/baskets, #shop/for-birthday, #shop/offer, #offer/new-year, #gift/red-basket ----------
let baseHash = '';
const pageTitle = () => atLanding() ? landing.title : byId('shop-view').hidden ? 'Gift Shop in Muzaffargarh, Pakistan | Dreamy Gift Studio' : `${byId('shop-title').textContent} | Dreamy Gift Studio`;
function showView(shop) {
  const changed = byId('shop-view').hidden === shop;
  byId('home').hidden = shop;
  byId('shop-view').hidden = !shop;
  document.querySelector('.nav-links a[href="#shop"]').toggleAttribute('aria-current', shop);
  return changed;
}

function route() {
  if (location.hash && linkBase()) history.replaceState(null, '', `/${location.hash}`);
  let hash = pageHash();
  try { hash = decodeURIComponent(hash); } catch { /* a broken link opens the home page */ }
  if (hash === '#admin') { location.replace('/admin/'); return; }
  const gift = hash.match(/^#gift\/([\w-]+)$/);
  if (gift && findGift(gift[1])) {
    if (!baseHash) { baseHash = '#shop'; showView(true); renderShop(); }
    openGift(gift[1]);
    return;
  }
  const design = hash.match(/^#design\/([\w-]+)$/);
  if (design && findGift(design[1])?.custom) {
    if (!baseHash) { baseHash = '#home'; showView(false); }
    openDesigner(design[1]);
    return;
  }
  document.querySelectorAll('.modal-overlay.active').forEach(m => hideModal(m));
  const shop = hash.match(/^#(shop|gift|offer)(?:\/([\w-]+))?/);
  if (shop) {
    const pick = shop[2] || '';
    const running = offersNow();
    const sameList = baseHash === hash;
    baseHash = hash;
    const changed = showView(true);
    if (!sameList || changed) {
      Object.assign(filters, {
        cat: shop[1] === 'shop' && content.categories.some(c => c.id === pick) ? pick : '',
        occ: OCCASIONS.some(o => `for-${o.id}` === pick) ? pick.slice(4) : '',
        offer: shop[1] === 'offer' && running.some(o => o.id === pick) ? pick
          : (shop[1] === 'offer' || pick === 'offer') && running.length ? (running.length > 1 ? 'all' : running[0].id) : '',
        q: '', saved: false,
      });
      byId('shop-search').value = '';
      renderShop();
      window.scrollTo({ top: 0, behavior: 'instant' });
    }
    document.title = pageTitle();
    return;
  }
  const changed = showView(false);
  baseHash = hash || '#home';
  document.title = pageTitle();
  // Links saved from the old page still land in the right place
  const old = { '#products': 'popular', '#pipe-cleaner': 'customize', '#process': 'how', '#testimonials': 'reviews', '#gallery': 'popular', '#about': 'home' };
  const target = byId(old[hash] || hash.slice(1));
  if (target?.id === 'home') window.scrollTo({ top: 0, behavior: 'instant' });
  else if (target && (changed || old[hash])) target.scrollIntoView({ behavior: 'instant' });
}
window.addEventListener('popstate', route);

loadCart();
renderPage();
document.documentElement.classList.add('ready');
route();
planOffers();
loadContent();
loadApprovedTestimonials();
if (PREVIEW) window.parent.postMessage('preview-ready', location.origin);
