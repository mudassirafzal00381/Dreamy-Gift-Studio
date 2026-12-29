// =========================================================================
// ADMIN PANEL: the "Offers" page. Offers, events and coupon codes. Loaded before admin.js.
// The rules for prices and dates are in database/offers.sql.
// =========================================================================

const OFFER_KINDS = {
  percent: ['Percent off', 'Percent off', 100], amount: ['Rupees off', 'Rupees off (Rs.)', 1000000], price: ['Special price', 'Price of each gift (Rs.)', 1000000],
  delivery: ['Free delivery'], bundle: ['Buy a bundle', 'Price of the bundle (Rs.)', 1000000],
};
const OFFER_STATES = { running: 'Running now', later: 'Starts later', paused: 'Paused', ended: 'Ended' };

const offerState = (o) => Date.now() >= Date.parse(o.ends_at) ? 'ended' : o.paused ? 'paused' : Date.now() < Date.parse(o.starts_at) ? 'later' : 'running';
// Dates are written and shown in Pakistan time, whatever the clock of this computer
const toField = (date) => date ? new Date(date).toLocaleString('sv-SE', { timeZone: 'Asia/Karachi' }).slice(0, 16).replace(' ', 'T') : '';
const fromField = (text) => text ? `${text.slice(0, 16)}:00+05:00` : '';
// Running offers without a code: what a product list in the panel uses for its prices
const shopOffers = () => data.offers.filter(o => !o.code && offerState(o) === 'running' && !(o.usage_limit && (data.uses[o.id] || 0) >= o.usage_limit));

function offersPage() {
  if (!data.offersReady) {
    view.innerHTML = `<div class="view-head"><h1>Offers</h1></div>${empty('database', 'One step is missing. Run the file database/offers.sql in the Supabase SQL Editor, then open this page again.')}`;
    return;
  }
  const groups = Object.entries(OFFER_STATES).map(([state, name]) => [name, data.offers.filter(o => offerState(o) === state)
    .sort((a, b) => Date.parse(state === 'later' ? a.starts_at : b.ends_at) - Date.parse(state === 'later' ? b.starts_at : a.ends_at))]).filter(g => g[1].length);
  view.innerHTML = `<div class="view-head"><h1>Offers</h1><button type="button" class="btn btn-primary" data-do="newOffer"><i class="ph ph-plus" aria-hidden="true"></i> New offer</button></div>
    <p class="hint gap-below">Offers start and stop by themselves at the time you choose. If two offers fit one order, the customer gets only the better one, unless both allow combining.</p>
    ${groups.map(([name, list]) => `<h2 class="group">${name}</h2><div class="rows">${list.map(offerRow).join('')}</div>`).join('') || empty('tag', 'No offers yet. Press "New offer" to make a sale, a coupon code or an event.')}`;
}

function offerRow(o) {
  const state = offerState(o);
  const uses = data.uses[o.id] || 0;
  const when = state === 'later' ? `Starts ${pakistanTime(o.starts_at)}` : state === 'ended' ? `Ended ${pakistanTime(o.ends_at)}` : `Ends ${pakistanTime(o.ends_at)}`;
  return `<div class="row${state === 'ended' || state === 'paused' ? ' off' : ''}">
    <span class="thumb square"${o.main_color ? ` style="background:${escapeHtml(o.main_color)};color:#fff"` : ''}><i class="ph ph-${o.code ? 'ticket' : eventIcon(o)}" aria-hidden="true"></i></span>
    <button type="button" class="row-open" data-do="editOffer" data-id="${o.id}"><strong>${escapeHtml(offerLabel(o))}</strong><span>${when}</span><span class="marks">Used in ${uses}${o.usage_limit ? ` of ${o.usage_limit}` : ''} ${uses === 1 && !o.usage_limit ? 'order' : 'orders'}</span></button>
    ${state === 'ended' ? '' : `<button type="button" class="icon" data-do="pauseOffer" data-id="${o.id}" aria-label="${o.paused ? 'Start again' : 'Pause'} ${escapeHtml(o.name)}"><i class="ph ph-${o.paused ? 'play' : 'pause'}" aria-hidden="true"></i></button>`}
  </div>`;
}

// First step of a new offer: what is it for
function newOffer() {
  const choice = (id, icon, name, text, color) => `<button type="button" class="kind" data-do="startOffer" data-id="${id}"><span class="thumb square"${color ? ` style="background:${color};color:#fff"` : ''}><i class="ph ph-${icon}" aria-hidden="true"></i></span><span><strong>${escapeHtml(name)}</strong>${text ? `<small>${text}</small>` : ''}</span></button>`;
  openPanel('New offer', `<div class="kinds">
      ${choice('sale', 'tag', 'Sale', 'A lower price for some gifts or all gifts')}
      ${choice('coupon', 'ticket', 'Coupon code', 'Works only for people who type the code')}
    </div>
    <h3>Events with a ready design</h3>
    <div class="kinds">${Object.entries(EVENTS).map(([id, e]) => choice(id, e.icon, e.name, '', e.main)).join('')}${choice('own', 'sparkle', 'My own event', '', '')}</div>`, '');
}

function startOffer(id) {
  const event = EVENTS[id];
  const blank = {
    id: '', name: '', text: '', event: '', kind: 'percent', value: null, per_order: false, buy: null, scope: 'all', categories: [], products: [], min_order: null,
    usage_limit: null, code: null, once_each: false, combine: false, starts_at: '', ends_at: '', paused: false, picture: null, main_color: null, ribbon_color: null, whole_site: false,
  };
  if (event) Object.assign(blank, { event: id, name: event.name, text: event.text, main_color: event.main, ribbon_color: event.ribbon });
  if (id === 'own') Object.assign(blank, { main_color: '#2456e6', ribbon_color: '#7cbcff' });
  offerForm(blank, id === 'coupon');
}
const editOffer = (id) => { const o = data.offers.find(x => x.id === id); offerForm(o, Boolean(o.code)); };
function copyOffer(id) {
  const o = data.offers.find(x => x.id === id);
  offerForm({ ...structuredClone(o), id: '', code: null, starts_at: '', ends_at: '', paused: false }, Boolean(o.code));
  toast('This is a copy. Choose new dates and save it.');
}

let offerPicture = null;
function offerForm(o, coupon) {
  offerPicture = o.picture;
  const check = (id, name, on) => `<label class="check"><input type="checkbox" class="switch" role="switch" id="${id}"${on ? ' checked' : ''}> ${name}</label>`;
  const number = (id, label, value, max, hint = '') => `<div class="form-group"><label for="${id}">${label}</label><input type="number" id="${id}" min="1" max="${max}" step="1" inputmode="numeric" value="${value ?? ''}"${hint ? ` placeholder="${hint}"` : ''}></div>`;
  const form = openPanel(o.id ? 'Edit offer' : coupon ? 'New coupon code' : 'New offer', `
    <div class="form-group"><label for="o-name">Name of the offer</label><input id="o-name" required maxlength="40" value="${escapeHtml(o.name)}" placeholder="${coupon ? 'Instagram coupon' : 'Winter sale'}"></div>
    <div class="form-group"><label for="o-text">Short text (optional)</label><input id="o-text" maxlength="140" value="${escapeHtml(o.text)}"></div>
    ${coupon ? `<div class="form-group"><label for="o-code">Coupon code</label><input id="o-code" required maxlength="20" pattern="[A-Za-z0-9]{3,20}" title="3 to 20 letters and numbers, no spaces" autocomplete="off" spellcheck="false" style="text-transform:uppercase" value="${escapeHtml(o.code || '')}" placeholder="GIFT10">
      <p class="hint">The website never shows this code. Send it to customers yourself.</p></div>` : ''}
    <h3>What the customer gets</h3>
    <div class="form-row">
      <div class="form-group"><label for="o-kind">Type</label><select id="o-kind">${options(Object.entries(OFFER_KINDS).map(([k, v]) => [k, v[0]]), o.kind)}</select></div>
      <div class="form-group" id="o-value-box"><label for="o-value" id="o-value-label"></label><input type="number" id="o-value" min="1" step="1" inputmode="numeric" value="${o.value ?? ''}"></div>
    </div>
    <div class="form-group" id="o-per-box"><label for="o-per">Taken off</label><select id="o-per">${options([['gift', 'Each gift'], ['order', 'The whole order, once']], o.per_order ? 'order' : 'gift')}</select></div>
    <div class="form-group" id="o-buy-box"><label for="o-buy">Number of gifts in the bundle</label><input type="number" id="o-buy" min="2" max="100" step="1" inputmode="numeric" value="${o.buy ?? ''}" placeholder="3"><p class="hint">For now all gifts of a bundle are the same gift, because one order has one kind of gift.</p></div>
    <h3>Which gifts</h3>
    <div class="form-group"><select id="o-scope" aria-label="Which gifts">${options([['all', 'All gifts'], ['categories', 'Some categories'], ['products', 'Some gifts']], o.scope)}</select></div>
    <div class="checks" id="o-categories">${data.categories.map(c => `<label class="check"><input type="checkbox" value="${c.id}"${o.categories.includes(c.id) ? ' checked' : ''}> ${escapeHtml(c.name)}</label>`).join('')}</div>
    <div class="gift-checks" id="o-products">${data.products.map(p => `<label class="gift-check"><input type="checkbox" value="${p.id}"${o.products.includes(p.id) ? ' checked' : ''}>${thumb(p.photos[0])}<span>${escapeHtml(p.name)}<small>${p.price ? rupees(p.sale_price || p.price) : 'No price'}${p.hidden ? ', hidden' : ''}</small></span></label>`).join('')}</div>
    <p class="message warn" id="o-warning" role="status" hidden></p>
    <h3>When (Pakistan time)</h3>
    ${EVENTS[o.event] ? `<p class="hint gap-below">${EVENTS[o.event].hint}</p>` : ''}
    <div class="form-row">
      <div class="form-group"><label for="o-start">Starts</label><input type="datetime-local" id="o-start" required value="${toField(o.starts_at)}"></div>
      <div class="form-group"><label for="o-end">Ends</label><input type="datetime-local" id="o-end" required value="${toField(o.ends_at)}"></div>
    </div>
    <h3>Limits</h3>
    <div class="form-row">
      ${number('o-min', 'Smallest order (Rs.)', o.min_order, 10000000, 'No limit')}
      ${number('o-limit', 'How many orders can use it', o.usage_limit, 1000000, 'No limit')}
    </div>
    <div class="checks">${coupon ? check('o-once', 'Once for each WhatsApp number', o.once_each) : ''}${check('o-combine', 'Can be combined with other offers', o.combine)}</div>
    ${coupon ? '' : `<h3>How it looks</h3>
    <div class="checks">${check('o-colors', 'Own colors', Boolean(o.main_color))}<span id="o-site-box">${check('o-site', 'Use these colors on the whole website', o.whole_site)}</span></div>
    <div class="colors" id="o-color-box">
      <div class="color"><input type="color" id="o-main" value="${o.main_color || '#2456e6'}"><label for="o-main">Main color</label></div>
      <div class="color"><input type="color" id="o-ribbon" value="${o.ribbon_color || '#7cbcff'}"><label for="o-ribbon">Ribbon color</label></div>
    </div>
    <div class="choices"><button type="button" class="btn btn-ghost" data-do="offerPictureChoose"><i class="ph ph-image" aria-hidden="true"></i> Choose a banner picture</button></div>
    <p class="hint gap-below">Without a picture, the banner shows photos of the gifts in this offer.</p>
    <p class="label">Preview</p>
    <div id="o-preview" class="offer-preview" inert></div>`}
    ${o.id ? `<div class="choices"><button type="button" class="link" data-do="copyOffer" data-id="${o.id}">Copy this offer</button><button type="button" class="link text-danger" data-do="deleteOffer" data-id="${o.id}">Delete this offer</button></div>` : ''}`,
  '<button type="button" class="btn btn-ghost" data-do="closePanel">Cancel</button><button type="submit" class="btn btn-primary">Save offer</button>');

  const read = () => {
    const num = (id) => byId(id).value === '' ? null : Number(byId(id).value);
    const kind = byId('o-kind').value;
    const scope = byId('o-scope').value;
    const chosen = (box) => [...byId(box).querySelectorAll(':checked')].map(x => x.value);
    const colors = byId('o-colors')?.checked;
    return {
      name: byId('o-name').value.trim(), text: byId('o-text').value.trim(), event: o.event, kind,
      value: kind === 'delivery' ? null : num('o-value'), per_order: kind === 'amount' && byId('o-per').value === 'order', buy: kind === 'bundle' ? num('o-buy') : null,
      scope, categories: scope === 'categories' ? chosen('o-categories') : [], products: scope === 'products' ? chosen('o-products') : [],
      min_order: num('o-min'), usage_limit: num('o-limit'), code: coupon ? byId('o-code').value.trim().toUpperCase() : null,
      once_each: coupon && byId('o-once').checked, combine: byId('o-combine').checked,
      starts_at: fromField(byId('o-start').value), ends_at: fromField(byId('o-end').value), picture: offerPicture,
      main_color: colors ? byId('o-main').value : null, ribbon_color: colors ? byId('o-ribbon').value : null, whole_site: Boolean(colors && byId('o-site').checked),
    };
  };
  const draw = () => {
    const now = read();
    const [, label, max] = OFFER_KINDS[now.kind];
    byId('o-value-box').hidden = now.kind === 'delivery';
    byId('o-value').required = now.kind !== 'delivery';
    byId('o-value').disabled = now.kind === 'delivery';
    byId('o-value-label').textContent = label || '';
    byId('o-value').max = max || '';
    byId('o-per-box').hidden = now.kind !== 'amount';
    byId('o-buy-box').hidden = now.kind !== 'bundle';
    byId('o-buy').required = now.kind === 'bundle';
    byId('o-buy').disabled = now.kind !== 'bundle';
    byId('o-categories').hidden = now.scope !== 'categories';
    byId('o-products').hidden = now.scope !== 'products';
    byId('o-end').setCustomValidity(now.starts_at && now.ends_at && now.ends_at <= now.starts_at ? 'The end must be after the start.' : '');
    byId('o-warning').textContent = offerWarning(now);
    byId('o-warning').hidden = !byId('o-warning').textContent;
    if (coupon) return;
    byId('o-color-box').hidden = byId('o-site-box').hidden = !now.main_color;
    const gifts = data.products.filter(p => !p.hidden && p.stock !== 0 && offerCovers(now, p));
    byId('o-preview').innerHTML = eventBanner({ ...now, name: now.name || 'Name of the offer', value: now.value ?? 0, buy: now.buy ?? 0, ends_at: now.ends_at || new Date(Date.now() + 864e5) }, {
      theme: eventTheme(now, completeWebsite(data.settings.website).theme), src: pictureAt(pictureOf(now.picture), 1200), alt: '',
      photos: gifts.map(p => pictureAt(pictureOf(p.photos[0]), 480)).filter(Boolean).slice(0, 3), tag: 'p', now: Date.now(),
    });
    if (!now.ends_at) byId('o-preview').querySelector('.event-end').innerHTML = '<p>Choose the end date to see the countdown.</p>';
  };
  form.addEventListener('input', draw);
  form.addEventListener('offer-picture', draw);
  draw();

  onSave(form, async () => {
    const row = read();
    if (!row.name) { toast('Write a name for the offer.', true); return false; }
    if (row.scope !== 'all' && !row[row.scope].length) { toast(`Choose at least one ${row.scope === 'products' ? 'gift' : 'category'}.`, true); return false; }
    if (Date.parse(row.ends_at) <= Date.now() && !await ask('This end date is in the past', 'The offer will not be shown on the website.', 'Save anyway')) return false;
    if (row.code && data.offers.some(x => x.id !== o.id && x.code === row.code)) { toast('Another coupon already has this code. Write a different one.', true); return false; }
    if (o.id) return save(db.from('offers').update(row).eq('id', o.id).select('id'), 'Offer saved');
    // The end of the ID is random: an old deleted offer with the same name must not count as this one
    const id = `${newId(row.name, []).slice(0, 40)}-${crypto.randomUUID().slice(0, 4)}`;
    return save(db.from('offers').insert({ ...row, id }).select('id'), 'Offer saved');
  });
}

// Things worth knowing before saving
function offerWarning(o) {
  if (!o.value && o.kind !== 'delivery') return '';
  const gifts = data.products.filter(p => !p.hidden && offerCovers(o, p));
  const priced = gifts.filter(p => p.price);
  const names = (list) => `${list.slice(0, 3).map(p => p.name).join(', ')}${list.length > 3 ? ` and ${list.length - 3} more` : ''}`;
  const notes = [];
  if (gifts.length > priced.length && o.kind !== 'price' && !(o.kind === 'delivery' && !o.min_order)) {
    const n = gifts.length - priced.length;
    notes.push(`${n} of these gifts ${n === 1 ? 'has' : 'have'} no price yet. The offer is written on the order, and you take it off when you agree the price.`);
  }
  if (o.kind === 'delivery') return notes.join(' ');
  const alone = { ...o, id: 'x', combine: false };
  const at = (p) => priceOrder(p, o.buy || 1, [{ ...alone, min_order: null }], () => 0);
  const free = priced.filter(p => at(p).total === 0);
  const same = priced.filter(p => !at(p).offers.length);
  if (free.length) notes.push(`These gifts become free: ${names(free)}.`);
  if (same.length) notes.push(`No lower price for: ${names(same)}. The price now is already as good.`);
  return notes.join(' ');
}

async function offerPictureChoose() {
  const picked = await pickPictures('offer', offerPicture ? [offerPicture] : [], true);
  if (!picked) return;
  offerPicture = picked[0] || null;
  dirty = true;
  panel.querySelector('form').dispatchEvent(new Event('offer-picture'));
}

async function pauseOffer(id) {
  const o = data.offers.find(x => x.id === id);
  if (await save(db.from('offers').update({ paused: !o.paused }).eq('id', id).select('id'), o.paused ? `${o.name} is on again` : `${o.name} is paused`)) refresh();
}
async function deleteOffer(id) {
  const o = data.offers.find(x => x.id === id);
  if (!await ask('Delete this offer?', `${offerLabel(o)}. This cannot be undone. Old orders keep their discount.`, 'Delete offer', true)) return;
  if (!await save(db.from('offers').delete().eq('id', id).select('id'), 'Offer deleted')) return;
  closeAll();
  refresh();
}

// What an order got, for the order window, the slip and the download
const orderOffers = (o) => (o.offers || []).map(offerLabel).join(', ');
const orderDiscount = (o) => o.discount === null || o.discount === undefined ? 'Take it off when you agree the price' : Number(o.discount) ? `- ${rupees(o.discount)}` : '';
