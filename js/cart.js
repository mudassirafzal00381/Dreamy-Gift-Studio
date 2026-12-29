// The order window: several gifts in one order, the short form, the total, and the message for WhatsApp.
// The database works out the final price itself (public.place_order).

// The coupon the customer typed, checked by the database. It stays while the page is open.
let coupon = null;

// The gifts in the order: { key, id, name, option, qty, message, work, lostPhoto }
// id: gift in the shop, or null for something else such as a card. work: the design of the customer (js/design.js).
let cart = [];
let cartKey = 0;
// The same ID is used when the customer presses the button again, so one order is never saved twice
let orderId = '';

const PHONE = /^[+]?[0-9 ]{10,18}$/;
const NO_PRICE = 'Price to be confirmed on WhatsApp';

// ---------- Kept in this browser, so a reload does not empty the order ----------
function loadCart() {
  if (PREVIEW) return;
  try {
    cart = JSON.parse(localStorage.getItem('dg_cart') || '[]').map(({ pick, photo, ...item }) => {
      const gift = findGift(item.id);
      const design = pick && gift?.custom ? { gift, pick, photo: null, step: 2, side: 'front' } : null;
      // The photo itself is not kept here: it is private
      return { ...item, key: ++cartKey, qty: Math.min(100, Math.max(1, Number(item.qty) || 1)), message: String(item.message || ''), work: design, lostPhoto: Boolean(design && photo) };
    }).filter(i => i.name);
  } catch { cart = []; }
  countCart();
}
function saveCart() {
  orderId = '';
  countCart();
  if (PREVIEW) return;
  const keep = cart.map(({ id, name, option, qty, message, work: design, lostPhoto }) => ({ id, name, option, qty, message, ...(design && { pick: design.pick, photo: Boolean(design.photo) || lostPhoto }) }));
  try { localStorage.setItem('dg_cart', JSON.stringify(keep)); } catch { /* private window: the order stays while the page is open */ }
}
let countLater = false; // the number waits until the gift has flown to the cart
function countCart() {
  if (countLater) return;
  const n = cart.reduce((sum, i) => sum + i.qty, 0);
  document.querySelectorAll('[data-cart-count]').forEach(el => { el.textContent = n; el.hidden = !n; });
  document.querySelectorAll('[data-action="openCart"]').forEach(el => el.setAttribute('aria-label', n ? `Cart, ${n} ${n === 1 ? 'gift' : 'gifts'}` : 'Cart, empty'));
}

const giftOf = (item) => item.id === null ? undefined : findGift(item.id);
const madeOf = (item) => item.work && giftOf(item)?.custom ? finishDesign(giftOf(item).custom, { ...item.work.pick, photo: Boolean(item.work.photo) }) : null;
const optionOf = (item) => madeOf(item)?.color.name ?? item.option;

// What must be corrected before this gift can be ordered
function cartProblem(item) {
  const gift = giftOf(item);
  if (item.id !== null && (!gift || (gift.custom && !item.work))) return 'This gift is not available any more. Please remove it.';
  if (!gift) return '';
  if (soldOut(gift)) return 'This gift is sold out. Please remove it.';
  const wanted = cart.filter(i => i.id === item.id).reduce((sum, i) => sum + i.qty, 0);
  if (gift.stock !== null && gift.stock !== undefined && wanted > gift.stock) return `We have only ${gift.stock} of this gift.`;
  if (gift.options.length && !gift.options.some(o => o.label === item.option)) return 'This design is not available any more. Please remove it and pick another one.';
  if (item.lostPhoto) return 'Please add your photo again: press Edit design.';
  return '';
}

// ---------- Adding gifts ----------
// "Order" anywhere on the page adds the gift and opens the order window
function openCheckout(giftId, value, design) {
  const gift = findGift(giftId);
  if (gift?.custom && !design) return openDesigner(gift.id);
  if (design) {
    const old = cart.find(i => i.key === design.item);
    if (old) Object.assign(old, { work: design, lostPhoto: false });
    else cart.push({ key: ++cartKey, id: gift.id, name: gift.name, option: '', qty: 1, message: '', work: design, lostPhoto: false });
    design.item = old ? old.key : cartKey;
    forgetDesign(gift.id);
  } else return openCart(addToCart(giftId, value));
  saveCart();
  openCart();
}
// Puts a gift without a design in the cart. Gives back the problem, if there is one.
function addToCart(giftId, value) {
  const gift = findGift(giftId);
  const name = gift ? gift.name : value;
  const option = gift?.options.length ? value || '' : '';
  if (!name) return 'This gift is not available any more.';
  if (cart.some(i => i.id === (gift?.id ?? null) && i.name === name && i.option === option)) return '';
  if (cart.length >= 20) return 'One order can have 20 different gifts. Send this order first, then start another one.';
  cart.push({ key: ++cartKey, id: gift?.id ?? null, name, option, qty: 1, message: '', work: null, lostPhoto: false });
  saveCart();
  return '';
}

function openCart(problem) {
  openModal('checkout-modal', true);
  byId('coupon-box').hidden = !content.offers || !DB_CONFIGURED;
  byId('coupon-message').textContent = '';
  byId('coupon-form').open = false;
  Object.keys(FIELD_CHECKS).forEach(id => fieldError(id, ''));
  drawCart();
  if (typeof problem === 'string' && problem) showCheckoutError(problem);
}
function moreGifts() {
  closeModal('checkout-modal');
  if (byId('shop-view').hidden) location.hash = '#shop';
}

function itemPicture(item) {
  if (item.work) return '<canvas role="img" aria-label="Your design"></canvas>';
  const gift = giftOf(item);
  const src = pictureAt(picture(gift?.options.find(o => o.label === item.option)?.picture || gift?.photos[0]), 200);
  return src ? `<img src="${escapeHtml(src)}" alt="" width="84" height="84">` : `<span class="cart-icon"><i class="ph ph-${/card/i.test(item.name) ? 'envelope-simple' : 'gift'}" aria-hidden="true"></i></span>`;
}

function drawCart() {
  const empty = !cart.length;
  byId('checkout-title').textContent = 'Your order';
  byId('cart-part').hidden = false;
  byId('cart-empty').hidden = !empty;
  byId('cart-filled').hidden = empty;
  byId('checkout-form').hidden = empty;
  byId('cart-items').innerHTML = cart.map(item => {
    const gift = giftOf(item);
    const made = madeOf(item);
    const k = item.key;
    const name = escapeHtml(item.name);
    const option = optionOf(item);
    return `<li data-key="${k}">
      <div class="cart-pic">${itemPicture(item)}</div>
      <div class="cart-info"><h4>${name}</h4>
        ${option ? `<p>${escapeHtml(option)}</p>` : ''}
        ${made ? designLines(made).filter(([a]) => a !== 'Color').map(([a, b]) => `<p dir="auto">${escapeHtml(a)}: ${escapeHtml(b)}</p>`).join('') : ''}
        <p class="cart-price"></p>
        <p class="d-error" id="cart-problem-${k}" role="alert"></p>
      </div>
      <div class="cart-row">
        <div class="stepper" role="group" aria-label="Quantity of ${name}">
          <button type="button" data-action="stepQty" data-arg="${k}" data-value="-1" aria-label="One less"><i class="ph ph-minus" aria-hidden="true"></i></button>
          <input type="number" id="cart-qty-${k}" data-input="setQty" data-key="${k}" min="1" max="${gift?.stock ?? 100}" step="1" inputmode="numeric" value="${item.qty}" aria-label="Quantity" aria-describedby="cart-problem-${k}">
          <button type="button" data-action="stepQty" data-arg="${k}" data-value="1" aria-label="One more"><i class="ph ph-plus" aria-hidden="true"></i></button>
        </div>
        ${item.work && gift?.custom ? `<button type="button" class="link" data-action="changeDesign" data-arg="${k}">Edit design</button>` : ''}
        <button type="button" class="link" data-action="removeItem" data-arg="${k}" aria-label="Remove ${name}">Remove</button>
      </div>
      <div class="form-group"><label for="cart-message-${k}">${made ? 'Gift message (optional)' : 'Gift message, names or colors (optional)'}</label>
        <textarea id="cart-message-${k}" data-input="setMessage" data-key="${k}" dir="auto" maxlength="300" rows="1" placeholder="${escapeHtml(!made && gift?.note || (/card/i.test(item.name) ? 'The words for the card' : 'For example Happy birthday, Hira'))}">${escapeHtml(item.message)}</textarea></div>
    </li>`;
  }).join('');
  setDates();
  showBill();
  cart.forEach(async (item) => {
    const made = madeOf(item);
    if (!made) return;
    const canvas = byId('cart-items').querySelector(`[data-key="${item.key}"] canvas`);
    const assets = await designAssets(made, item.work.photo?.small, artOf(made));
    if (canvas?.isConnected) drawGift(canvas, made, assets);
  });
}

const itemByKey = (key) => cart.find(i => i.key === Number(key));
function setQty(el) {
  const item = itemByKey(el.dataset.key);
  item.qty = Math.min(100, Math.max(1, Math.floor(Number(el.value)) || 1));
  saveCart();
  showBill();
}
function stepQty(key, by) {
  const input = byId(`cart-qty-${key}`);
  input.value = Math.min(100, Math.max(1, itemByKey(key).qty + Number(by)));
  setQty(input);
}
function setMessage(el) { itemByKey(el.dataset.key).message = el.value; saveCart(); }
function removeItem(key) {
  cart = cart.filter(i => i.key !== Number(key));
  saveCart();
  byId('checkout-error').style.display = 'none';
  drawCart();
  byId('checkout-title').focus({ preventScroll: true });
}

// ---------- Delivery date: today plus the time the slowest gift needs ----------
const dayIn = (days) => new Date(timeNow() + days * 864e5).toLocaleDateString('en-CA', { timeZone: 'Asia/Karachi' });
const niceDay = (iso) => new Date(`${iso}T00:00:00Z`).toLocaleDateString('en-GB', { day: 'numeric', month: 'long', year: 'numeric', timeZone: 'UTC' });
const slowestGift = () => cart.map(giftOf).filter(g => g?.prep_days > 0).sort((a, b) => b.prep_days - a.prep_days)[0];
const firstDay = () => dayIn(slowestGift()?.prep_days || 0);
function setDates() {
  const slow = slowestGift();
  byId('order-date').min = firstDay();
  byId('order-date-hint').textContent = slow ? `The ${slow.name} takes ${slow.prep_days === 1 ? '1 day' : `${slow.prep_days} days`} to make. The first possible date is ${niceDay(firstDay())}.` : '';
}

// ---------- What the customer pays, updated while they type ----------
const offersForOrder = () => [...offersNow(), ...(coupon && isRunning(coupon) ? [coupon] : [])];
// The same shape as an order in the database, so the website, WhatsApp and the admin panel show the same lines
function currentOrder() {
  const { units, ...bill } = priceCart(cart.map(i => ({ gift: giftOf(i), qty: i.qty, extra: chargesOf(madeOf(i)) })), offersForOrder(), (subtotal) => deliveryFor(website.delivery, byId('order-city').value, subtotal));
  const { advance } = website.payment;
  return {
    ...bill, city: byId('order-city').value.trim(), advance: advance && bill.total !== null ? Math.round(bill.total * advance / 100) : null,
    items: cart.map((i, n) => ({ name: i.name, option: optionOf(i), qty: i.qty, unit_price: units[n], ...(i.message.trim() && { message: i.message.trim() }), ...(i.work && { custom: madeOf(i) }) })),
  };
}
const billMarkup = (order) => orderRows(order).map(([a, b, main]) => `<div${main ? ' class="total"' : ''}><dt>${escapeHtml(a)}</dt><dd>${escapeHtml(b)}</dd></div>`).join('');

// The payment rules from the settings. Nothing is shown for a rule that is empty.
function paymentLines() {
  const { advance, methods, cancel } = website.payment;
  return [advance && `Advance payment: ${advance}% of the total before we start.`, methods && `You can pay with: ${methods}.`.replace(/\.\.$/, '.'), cancel].filter(Boolean);
}

function showBill() {
  if (!cart.length) return;
  const order = currentOrder();
  byId('coupon-form').hidden = Boolean(coupon);
  byId('coupon-on').hidden = !coupon;
  if (coupon) {
    byId('coupon-name').textContent = `${coupon.code}: ${dealText(coupon)}`;
    byId('coupon-note').textContent = couponNote(order);
  }
  byId('order-bill').innerHTML = billMarkup(order);
  cart.forEach((item, n) => {
    const row = byId('cart-items').querySelector(`[data-key="${item.key}"]`);
    if (!row) return;
    row.querySelector('.cart-price').textContent = order.items[n].unit_price === null ? NO_PRICE : unitText(order.items[n]);
    byId(`cart-problem-${item.key}`).textContent = cartProblem(item);
    row.querySelector('[data-value="-1"]').disabled = item.qty <= 1;
  });
  const rules = paymentLines();
  byId('pay-rules').hidden = !rules.length;
  byId('pay-rules').innerHTML = rules.length ? `<h4>Payment</h4>${rules.map(t => `<p>${escapeHtml(t)}</p>`).join('')}` : '';
}

// ---------- Coupon ----------
async function useCoupon() {
  const input = byId('order-coupon');
  const code = input.value.trim().toUpperCase();
  const say = (text) => { byId('coupon-message').textContent = text; };
  if (!code) { say('Write your coupon code first.'); input.focus(); return; }
  if (PREVIEW) return say('This is a preview. Coupons work on the real website.');
  const db = await dbReady;
  const { data, error } = db ? await db.rpc('check_coupon', { code }) : { error: {} };
  if (error) return say(error.code === 'P0001' ? error.message : 'We could not check the coupon just now. Please try again.');
  coupon = data;
  orderId = '';
  input.value = '';
  say('');
  showBill();
}
// Enter in the coupon field uses the code. It does not send the order.
byId('order-coupon').addEventListener('keydown', (e) => { if (e.key === 'Enter') { e.preventDefault(); useCoupon(); } });
function removeCoupon() { coupon = null; orderId = ''; byId('coupon-message').textContent = ''; showBill(); byId('order-coupon').focus(); }

// Why a good coupon does not change this order
function couponNote(order) {
  if (!isRunning(coupon)) return 'This coupon has ended.';
  if (order.offers.some(o => o.id === coupon.id)) return '';
  const covered = cart.filter(i => offerCovers(coupon, giftOf(i)));
  if (!covered.length) return cart.length > 1 ? 'This coupon is not for these gifts.' : 'This coupon is not for this gift.';
  if (coupon.kind === 'bundle' && covered.reduce((sum, i) => sum + i.qty, 0) < coupon.buy) return `Order ${coupon.buy} or more to use this coupon.`;
  const known = cart.reduce((sum, i) => sum + (Number(giftOf(i)?.sale_price || giftOf(i)?.price || 0) + (chargesOf(madeOf(i)) || 0)) * i.qty, 0);
  if (coupon.min_order && known < coupon.min_order) return `This coupon is for orders of ${rupees(coupon.min_order)} or more.`;
  return 'You already have a better price, so the coupon is not used.';
}

// ---------- Sending the order ----------
const FIELD_CHECKS = {
  'order-name': (v) => v ? '' : 'Please write your name.',
  'order-phone': (v) => !v ? 'Please write your WhatsApp number.' : PHONE.test(v.replace(/[()-]/g, '')) && v.replace(/\D/g, '').length >= 10 ? '' : 'This number is not complete. For example 0300 1234567.',
  'order-city': (v) => v ? '' : 'Please write your city.',
  'order-address': (v) => v ? '' : 'Please write your house, street and area.',
  'order-date': (v) => !v ? 'Please choose a delivery date.' : v < firstDay() ? `Please choose ${niceDay(firstDay())} or later.` : '',
};
function fieldError(id, text) {
  byId(`${id}-error`).textContent = text;
  if (text) byId(id).setAttribute('aria-invalid', 'true'); else byId(id).removeAttribute('aria-invalid');
}
byId('checkout-form').addEventListener('change', (e) => { if (Object.hasOwn(FIELD_CHECKS, e.target.id)) markGood(e.target, !FIELD_CHECKS[e.target.id](e.target.value.trim())); });
byId('checkout-form').addEventListener('input', (e) => { if (Object.hasOwn(FIELD_CHECKS, e.target.id)) fieldError(e.target.id, ''); orderId = ''; });

function orderIsComplete() {
  const blocked = cart.find(cartProblem);
  if (blocked) {
    showBill();
    byId('cart-items').querySelector(`[data-key="${blocked.key}"]`).scrollIntoView({ block: 'center' });
    byId(`cart-qty-${blocked.key}`).focus({ preventScroll: true });
    return false;
  }
  let first = null;
  for (const [id, check] of Object.entries(FIELD_CHECKS)) {
    const text = check(byId(id).value.trim());
    fieldError(id, text);
    markGood(byId(id), !text);
    if (text) { first ||= byId(id); shake(byId(id)); }
  }
  first?.scrollIntoView({ block: 'center' });
  first?.focus({ preventScroll: true });
  return !first;
}

async function handleCheckoutSubmit() {
  const button = byId('checkout-form').querySelector('[type="submit"]');
  if (button.disabled || !orderIsComplete()) return;
  const progress = progressButton(button, cart.some(i => i.work?.photo) ? 'Sending your photo and order' : 'Sending your order');
  // The gifts cannot change while the order is on its way
  byId('cart-part').inert = true;
  byId('checkout-error').style.display = 'none';
  try { await sendOrder(progress); } finally { progress.end(); byId('cart-part').inert = false; }
}

let photoTried = false;
async function sendOrder(progress) {
  if (PREVIEW) return showCheckoutError('This is a preview. Orders work on the real website.');
  // A code that was typed but not used yet: add it first, so the customer sees the new total before ordering
  if (!coupon && byId('order-coupon').value.trim()) {
    await useCoupon();
    if (coupon) byId('coupon-note').textContent ||= 'Coupon added. Check the new total, then confirm your order.';
    byId('coupon-box').scrollIntoView({ block: 'center' });
    return;
  }
  const value = (id) => byId(id).value.trim();
  const customer = { name: value('order-name'), phone: value('order-phone').replace(/[()-]/g, ''), city: value('order-city'), address: value('order-address'), date: value('order-date'), notes: value('order-instructions') };
  orderId ||= newTrackingId();
  const id = orderId;
  const shown = currentOrder();
  let order = shown;
  let saved = true;

  const db = await dbReady;
  // The photos went on their way when the designs were finished
  const photos = db ? await Promise.all(cart.map(i => i.work?.photo ? sendPhoto(i.work, db) : null)) : [];
  const photoMissing = db && cart.some((i, n) => i.work?.photo && !photos[n]);
  if (photoMissing && !photoTried) {
    photoTried = true;
    return showCheckoutError('Your photo did not reach us. Check your internet, then press the button again.');
  }
  if (photoMissing) saved = false;
  else if (db) {
    // The website sends gifts and quantities. The database works out the prices and returns the order.
    const { data, error } = await db.rpc('place_order', {
      order_id: id, customer_name: customer.name, whatsapp_number: customer.phone, city: customer.city, address: customer.address, delivery_date: customer.date, instructions: customer.notes,
      gifts: cart.map((i, n) => ({ product_id: i.id, name: i.name, option: i.option, qty: i.qty, message: i.message, ...(i.work && { design: designRequest({ pick: i.work.pick, gift: giftOf(i) }, photos[n]) }) })),
      ...(coupon && { coupon: coupon.code }),
    });
    if (error?.code === 'P0001') {
      if (/photo/.test(error.message)) cart.forEach(i => { if (i.work) i.work.sending = null; });
      return showCheckoutError(error.message);
    }
    if (error) saved = false;
    else order = { ...data, city: customer.city };
  } else {
    const local = JSON.parse(localStorage.getItem('dg_orders') || '[]');
    local.push({ id, created_at: new Date().toISOString(), customer_name: customer.name, status: 'pending', total: order.total, items: order.items.map(({ name, option, qty }) => ({ name, option, qty })) });
    localStorage.setItem('dg_orders', JSON.stringify(local));
  }

  const link = whatsapp(orderMessage(saved && id, order, customer, saved && photos.some(Boolean)));
  // The order could not be saved: the customer can still send it on WhatsApp
  if (!saved) return showCheckoutError('We could not save your order just now. You can still send it to us on WhatsApp.', link);
  await progress.done(DB_CONFIGURED ? 'Order saved' : 'Order ready');
  showSuccess(id, order, link, order.total !== shown.total);
}

// The whole order as a WhatsApp message
function orderMessage(id, order, customer, photoSent) {
  const text = (details) => [
    'Hi Dreamy Gift Studio! \u{1F381} I placed an order on your website.', '',
    id && `*Order ID:* ${id}`, id && '',
    ...order.items.flatMap((i, n) => [`*${order.items.length > 1 ? `${n + 1}. ` : ''}${itemText(i)}*`,
      ...(details ? itemDetails(i).map(([a, b]) => `- ${a}: ${a === 'Photo' ? (photoSent ? 'Sent on the website' : 'I will send it in this chat') : b}`) : [])]), '',
    ...orderRows(order).map(([a, b, main]) => main ? `*${a}: ${b}*` : `${a}: ${b}`), '',
    `*Name:* ${customer.name}`, `*WhatsApp:* ${customer.phone}`, `*City:* ${customer.city}`, `*Address:* ${customer.address}`, `*Delivery date:* ${niceDay(customer.date)}`,
    customer.notes && `*Notes:* ${customer.notes}`, '', 'Please confirm my order. Thank you!',
  ].filter(line => line !== false && line !== undefined).filter((line, n, all) => line !== '' || all[n - 1] !== '').join('\n');
  const full = text(true);
  // A very long link does not open on every phone. The details are saved with the order.
  return id && encodeURIComponent(full).length > 7000 ? text(false) : full;
}

function showSuccess(id, order, link, changed) {
  byId('cart-part').hidden = true;
  byId('checkout-title').textContent = DB_CONFIGURED ? 'Your order is saved' : 'Your order is ready to send';
  byId('success-tracking-id').textContent = id;
  byId('copy-id').querySelector('span').textContent = 'Copy ID';
  byId('success-bill').innerHTML = billMarkup(order);
  // An offer can end, or be used up, between opening the form and sending it
  byId('success-changed').hidden = !changed;
  const { methods, cancel } = website.payment;
  byId('success-steps').innerHTML = [
    'Press the button below and send us the order on WhatsApp.',
    order.total === null ? 'We confirm the price and the delivery date with you.' : 'We check the details and confirm the delivery date with you.',
    order.advance > 0 ? `You pay the advance of ${rupees(order.advance)}${methods ? ` with ${methods}` : ''}.` : methods && `You can pay with ${methods}.`,
    'We make your order and send it. Press Track order and write your tracking ID to see where it is.',
  ].filter(Boolean).map(t => `<li>${escapeHtml(t)}</li>`).join('');
  byId('success-cancel').textContent = cancel;
  byId('success-cancel').hidden = !cancel;
  byId('whatsapp-confirm-btn').href = link;
  byId('checkout-success').style.display = 'block';
  byId('checkout-form').reset();
  cart = [];
  coupon = null;
  photoTried = false;
  saveCart();
  byId('checkout-modal').querySelector('.modal-card').scrollTop = 0;
  byId('checkout-title').focus({ preventScroll: true });
}

async function copyId() {
  const id = byId('success-tracking-id').textContent;
  const label = byId('copy-id').querySelector('span');
  try {
    await navigator.clipboard.writeText(id);
    label.textContent = 'Copied';
  } catch {
    // The browser did not allow it: select the ID, so the customer can copy it by hand
    getSelection().selectAllChildren(byId('success-tracking-id'));
    label.textContent = 'Selected. Now copy it';
  }
}

function showCheckoutError(message, link) {
  const box = byId('checkout-error');
  box.innerHTML = `${escapeHtml(message)}${link ? `<br><a href="${escapeHtml(link)}" target="_blank" rel="noopener">Send on WhatsApp</a>` : ''}`;
  box.style.display = 'block';
  box.scrollIntoView({ block: 'nearest' });
}
