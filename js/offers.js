// Offers, events and coupons. Used by the website (app.js) and the admin panel (admin-offers.js).

// Ready designs: name, words, colors and icon. Dates are never filled in: the owner enters them.
const EVENTS = {
  'eid-ul-fitr': { name: 'Eid ul Fitr', text: 'Eid gifts for family and friends.', main: '#0f6b4a', ribbon: '#c9982f', icon: 'star-and-crescent', hint: 'Eid depends on the moon. Write the dates yourself.' },
  'eid-ul-adha': { name: 'Eid ul Adha', text: 'Eid gifts for the people you visit.', main: '#7a3b16', ribbon: '#d9a441', icon: 'mosque', hint: 'Eid depends on the moon. Write the dates yourself.' },
  ramadan: { name: 'Ramadan', text: 'Gifts to share in Ramadan.', main: '#27346f', ribbon: '#e0b04f', icon: 'moon-stars', hint: 'Ramadan depends on the moon. Write the dates yourself.' },
  valentine: { name: 'Valentine', text: 'Gifts for the one you love.', main: '#b3204a', ribbon: '#f3a6b8', icon: 'heart', hint: 'Valentine is on 14 February.' },
  'mothers-day': { name: "Mother's Day", text: 'Say thank you to your mother.', main: '#8d3b78', ribbon: '#e9b4d3', icon: 'flower-tulip', hint: "Mother's Day is in May. Check the day in your calendar." },
  'independence-day': { name: 'Independence Day', text: 'Gifts for 14 August.', main: '#01602f', ribbon: '#e8f3ec', icon: 'flag', hint: 'Independence Day is on 14 August.' },
  wedding: { name: 'Wedding season', text: 'Gifts for the bride, the groom and their families.', main: '#8c2f3f', ribbon: '#d8b06a', icon: 'flower-lotus', hint: 'Choose the weeks you want.' },
  graduation: { name: 'Graduation', text: 'Gifts for a proud day.', main: '#1c3f6e', ribbon: '#e3b84e', icon: 'graduation-cap', hint: 'Choose the weeks you want.' },
  'new-year': { name: 'New Year', text: 'Start the year with a gift.', main: '#2b2d6e', ribbon: '#c7cbe6', icon: 'confetti', hint: 'New Year is on 1 January.' },
};
const eventIcon = (o) => EVENTS[o.event]?.icon || 'tag';

// ---------- Words ----------
// "20% off", "Rs. 200 off", "3 for Rs. 1,000", "Free delivery"
function dealText(o) {
  const deal = {
    percent: `${o.value}% off`,
    amount: `${rupees(o.value)} off${o.per_order ? ' your order' : ''}`,
    price: `Only ${rupees(o.value)}`,
    delivery: 'Free delivery',
    bundle: `${o.buy} for ${rupees(o.value)}`,
  }[o.kind];
  return o.min_order ? `${deal} on orders of ${rupees(o.min_order)} or more` : deal;
}
const offerLabel = (o) => `${o.name}: ${dealText(o)}${o.code ? ` (code ${o.code})` : ''}`;
const pakistanTime = (date) => new Date(date).toLocaleString('en-GB', { timeZone: 'Asia/Karachi', weekday: 'short', day: 'numeric', month: 'short', year: 'numeric', hour: 'numeric', minute: '2-digit', hour12: true });

// ---------- Which offers count ----------
// Content from before database/offers.sql has one offer in its settings
function offersIn(content) {
  if (content.offers) return content.offers;
  const old = content.settings.offer;
  return old ? [{
    id: 'new-year', name: old.label.replace(/:?\s*\d+% off$/, '') || 'Sale', text: old.text, event: 'new-year', kind: 'percent', value: old.percent, scope: 'products',
    products: content.products.filter(p => p.offer).map(p => p.id), categories: [], ends_at: old.until,
  }] : [];
}
const offerCovers = (o, gift) => o.scope === 'all' || (o.scope === 'categories' ? o.categories.includes(gift?.category_id) : o.products.includes(gift?.id));

// ---------- Prices: the same rules as public.price_cart() in the database, which has the final word ----------
// These offers count for the whole order. The others change the price of one gift.
const forWholeOrder = (o) => o.kind === 'bundle' || o.kind === 'delivery' || (o.kind === 'amount' && Boolean(o.per_order));
const byOffer = (a, b) => (a.id < b.id ? -1 : a.id > b.id ? 1 : 0);
const goodsOf = (lines, price = 'each') => lines.reduce((sum, l) => sum + l[price] * l.qty, 0);

// One gift with some price offers. Offers that may be combined start from the sale price, a single offer from the normal price.
function priceLine(line, chosen, together) {
  const steps = ['price', 'percent', 'amount'];
  let unit = together ? line.sale : line.price;
  let each = unit;
  let used = [];
  for (const o of chosen.filter(x => !forWholeOrder(x) && offerCovers(x, line.gift)).sort((a, b) => steps.indexOf(a.kind) - steps.indexOf(b.kind) || byOffer(a, b))) {
    const before = each;
    each = o.kind === 'price' ? Math.min(each, o.value) : o.kind === 'percent' ? Math.round(each * (100 - o.value) / 100) : Math.max(0, each - o.value);
    if (each < before) used.push({ ...o, saved: (before - each) * line.qty });
  }
  // The sale price of the gift is already as good as this offer
  if (!together && each >= line.sale) { unit = line.sale; each = line.sale; used = []; }
  return { ...line, unit, each, used };
}

// What a "3 for Rs. 1,000" offer saves. The most expensive gifts go into the bundles first.
function bundleSaves(lines, o) {
  const prices = lines.filter(l => offerCovers(o, l.gift)).flatMap(l => Array(l.qty).fill(l.each)).sort((a, b) => b - a);
  let saves = 0;
  for (let i = 0; i + o.buy <= prices.length; i += o.buy) saves += Math.max(0, prices.slice(i, i + o.buy).reduce((a, b) => a + b, 0) - o.value);
  return saves;
}

// The whole order with one choice of offers. Gifts that no order offer covers keep their own best price.
function priceChoice(lines, chosen, together, delivery) {
  const whole = chosen.filter(forWholeOrder).sort(byOffer);
  const single = !together && whole[0];
  let priced = lines.map(l => !whole.some(o => offerCovers(o, l.gift)) ? l : single ? { ...l, unit: l.price, each: l.price, used: [] } : priceLine(l, chosen, together));
  let goods = goodsOf(priced);
  let used = [];
  // Of several bundles only the best one counts
  const [bundle] = whole.filter(o => o.kind === 'bundle').map(o => ({ ...o, saved: bundleSaves(priced, o) })).filter(o => o.saved > 0).sort((a, b) => b.saved - a.saved || byOffer(a, b));
  if (bundle) { used.push(bundle); goods -= bundle.saved; }
  for (const o of whole.filter(x => x.kind === 'amount')) {
    const saved = Math.min(o.value, goodsOf(priced.filter(l => offerCovers(o, l.gift))), goods);
    if (saved > 0) { used.push({ ...o, saved }); goods -= saved; }
  }
  if (single) {
    // The sale prices are already as good as this offer
    const onSale = priced.map(l => offerCovers(single, l.gift) ? { ...l, unit: l.sale, each: l.sale } : l);
    if (goods >= goodsOf(onSale)) { priced = onSale; goods = goodsOf(onSale); used = []; }
  }
  for (const o of whole) if (o.kind === 'delivery' && delivery > 0) { used.push({ ...o, saved: delivery }); delivery = 0; }
  return { lines: priced, used: [...priced.flatMap(l => l.used), ...used], goods, delivery };
}

// The same offer on two gifts is written once
function joinOffers(used) {
  const all = new Map();
  for (const o of used) {
    const before = all.get(o.id);
    if (!before) all.set(o.id, { ...o }); else if (o.saved !== undefined) before.saved = (before.saved || 0) + o.saved;
  }
  return [...all.values()];
}

// cart: [{ gift, qty, extra }]. deliveryCharge(subtotal) gives the normal delivery charge.
// Each gift gets its own best offer. After that one order offer, or all offers that may be combined, if that is cheaper.
// extra: what the customer added to one gift (a photo, a card). Offers never make it cheaper. Null means it is agreed on WhatsApp.
function priceCart(cart, offers, deliveryCharge) {
  const list = offers.filter(o => cart.some(l => offerCovers(o, l.gift))).sort((a, b) => Boolean(a.code) - Boolean(b.code) || byOffer(a, b));
  let lines = cart.map(({ gift, qty, extra = 0 }) => {
    const line = { gift, qty, extra, price: null, sale: null, unit: null, each: null, used: [] };
    if (gift?.price) return { ...line, price: Number(gift.price), sale: Number(gift.sale_price || gift.price) };
    // A gift without a price can get one from a special price offer. That is its final price.
    const special = list.filter(o => o.kind === 'price' && !o.min_order && offerCovers(o, gift)).sort((a, b) => a.value - b.value || byOffer(a, b))[0];
    return special ? { ...line, price: special.value, sale: special.value, unit: special.value, each: special.value, used: [{ ...special, saved: 0 }], special: true } : line;
  });
  const known = lines.filter(l => l.price !== null);
  const added = lines.reduce((sum, l) => sum + (l.extra ?? 0) * l.qty, 0);
  const subtotal = goodsOf(known, 'sale') + added;
  let delivery = deliveryCharge(subtotal || null);
  const fits = list.filter(o => !o.min_order || subtotal >= o.min_order);
  const cheaper = (a, b) => b.each < a.each ? b : a;

  // The best price of each gift: no offer, one offer, or all offers that may be combined
  lines = lines.map(l => l.price === null || l.special ? l : cheaper(
    fits.filter(o => !o.combine && !forWholeOrder(o)).map(o => priceLine(l, [o], false)).reduce(cheaper, priceLine(l, [], true)),
    priceLine(l, fits.filter(o => o.combine), true)));

  if (known.length < lines.length) {
    // Offers that can still count are written on the order and taken off when the price is agreed
    const count = (o) => lines.filter(l => offerCovers(o, l.gift)).reduce((sum, l) => sum + l.qty, 0);
    const later = list.filter(o => (!o.min_order || o.code) && (o.kind !== 'bundle' || count(o) >= o.buy) && (forWholeOrder(o) || lines.some(l => l.price === null && offerCovers(o, l.gift))));
    const noted = joinOffers([...lines.flatMap(l => l.used), ...later]);
    if (noted.length === 1 && noted[0].kind === 'delivery' && !noted[0].min_order) delivery = 0;
    return { units: lines.map(l => l.unit), discount: null, offers: noted, delivery_charge: delivery, total: null };
  }

  const total = (x) => x.goods + x.delivery;
  const choices = [priceChoice(lines, [], true, delivery)];
  // A special price of a gift without a normal price stays as it is
  if (!lines.some(l => l.special)) choices.push(...fits.filter(o => forWholeOrder(o) && !o.combine).map(o => priceChoice(lines, [o], false, delivery)), priceChoice(lines, fits.filter(o => o.combine), true, delivery));
  const best = choices.reduce((a, x) => total(x) < total(a) ? x : a);
  return {
    units: best.lines.map(l => l.unit), discount: goodsOf(best.lines, 'unit') - best.goods, offers: joinOffers(best.used), delivery_charge: best.delivery,
    total: lines.some(l => l.extra === null) ? null : total(best) + added,
  };
}
// An order with only one gift
function priceOrder(gift, qty, offers, deliveryCharge, extra = 0) {
  const { units, ...bill } = priceCart([{ gift, qty, extra }], offers, deliveryCharge);
  return { unit_price: units[0], ...bill };
}

// One gift without delivery, as shown on the cards. price is null when it is agreed on WhatsApp.
function giftPrice(gift, offers) {
  const bill = priceOrder(gift, 1, offers.filter(o => o.kind !== 'delivery' && !o.per_order), () => 0);
  return { price: bill.total, old: Number(gift.price) > bill.total && bill.total !== null ? Number(gift.price) : null, offers: bill.offers };
}

// ---------- Event colors: two chosen colors become a full, readable theme ----------
function eventTheme(o, base) {
  if (!isColor(o.main_color) || !isColor(o.ribbon_color)) return null;
  const bg = mix('#ffffff', o.main_color, 0.05);
  const main = readableColor(o.main_color, [bg, '#ffffff']);
  return { ...base, main, accent: o.ribbon_color, bg, text: mix(main, '#000000', 0.7), button: main, button_text: '#ffffff', button_hover: mix(main, '#000000', 0.22) };
}
const styleText = (theme) => theme ? Object.entries(themeStyle(theme)).map(([k, v]) => `${k}:${v}`).join(';') : '';

// ---------- Countdown to the real end time ----------
function countdownParts(ms) {
  const s = Math.max(0, Math.ceil(ms / 1000));
  const parts = [['days', Math.floor(s / 86400)], ['hours', Math.floor(s / 3600) % 24], ['min', Math.floor(s / 60) % 60], ['sec', s % 60]];
  return parts[0][1] ? parts : parts.slice(1);
}
const countdownHtml = (ms) => countdownParts(ms).map(([name, n]) => `<span><b>${String(n).padStart(2, '0')}</b>${name === 'days' && n === 1 ? 'day' : name}</span>`).join('');

// The big event banner. photos: addresses of gift pictures, used when the offer has no picture of its own.
function eventBanner(o, { theme, src, alt, photos, tag, now, button, small }) {
  const art = src ? `<img class="event-pic" src="${escapeHtml(src)}" alt="${escapeHtml(alt || '')}" decoding="async">`
    : photos.length ? `<div class="event-gifts n${photos.length}">${photos.map(x => `<img src="${escapeHtml(x)}" alt="" decoding="async">`).join('')}</div>` : '';
  return `<div class="event${small ? ' small' : art ? '' : ' plain'}" style="${escapeHtml(styleText(theme))}">
    <div class="event-copy">
      <${tag}><i class="ph ph-${eventIcon(o)}" aria-hidden="true"></i> ${escapeHtml(o.name)}</${tag}>
      <p class="event-deal">${escapeHtml(dealText(o))}</p>
      ${o.text ? `<p class="event-text">${escapeHtml(o.text)}</p>` : ''}
      <div class="event-end"><div class="countdown" data-ends="${escapeHtml(o.ends_at)}" aria-hidden="true">${countdownHtml(Date.parse(o.ends_at) - now)}</div>
        <p>Ends ${escapeHtml(pakistanTime(o.ends_at))}, Pakistan time</p></div>
      ${button || ''}
    </div>${art}
  </div>`;
}

// ---------- The lines of an order. The website, the WhatsApp message and the admin panel all use these. ----------
// order: { items, offers, discount, delivery_charge, total, advance, city }, as in the database
const unitText = (i) => `${rupees(i.unit_price * i.qty)}${i.qty > 1 ? ` (${rupees(i.unit_price)} each)` : ''}`;
const chargePrice = (c, qty = 1) => c.price === null ? 'Price on WhatsApp' : Number(c.price) ? `+ ${rupees(c.price * qty)}` : 'Free';
// What the customer chose and wrote for one gift. The color is already in the name of the gift.
const itemDetails = (i) => [...designLines(i.custom).filter(([a]) => a !== 'Color'), ...(i.message ? [['Gift message', i.message]] : [])];
// [label, value, important]
function orderRows(o) {
  const open = 'Price to be confirmed on WhatsApp';
  const many = o.items.length > 1;
  return [
    ...o.items.flatMap(i => [
      [itemText(i), i.unit_price === null || i.unit_price === undefined ? open : rupees(i.unit_price * i.qty)],
      ...(i.custom?.charges || []).map(c => [many ? `${c.name} for the ${i.name}` : c.name, chargePrice(c, i.qty)]),
    ]),
    ...(o.offers || []).map(x => [offerLabel(x), x.kind === 'delivery' && !Number(o.delivery_charge) ? 'Delivery is free' : Number(x.saved) ? `- ${rupees(x.saved)}` : o.total === null ? 'Taken off when we confirm the price' : 'Included']),
    [o.city ? `Delivery to ${o.city}` : 'Delivery', chargeText(o.delivery_charge)],
    ['Total', o.total === null ? open : rupees(o.total), true],
    ...(Number(o.advance) ? [['Advance to pay first', rupees(o.advance)]] : []),
  ];
}
