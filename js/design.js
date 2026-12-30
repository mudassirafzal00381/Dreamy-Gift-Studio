// The window where a customer designs a pen, a mug, a keyring or a frame. The drawing itself is in js/custom.js.

const DESIGN_STEPS = ['Choose', 'Personalize', 'Review'];
const PHOTO_TYPES = { 'image/jpeg': 'jpg', 'image/png': 'png', 'image/webp': 'webp' };
// English and Urdu letters, numbers and simple signs
const CAN_PRINT = /^[\p{Script=Latin}\p{Script=Arabic}\p{M}\p{N}\s.,'’"&+\-!?()/:;،؛؟۔\u200c\u200d]*$/u;

// Unfinished designs stay while the page is open, so closing the window by mistake loses nothing
const drafts = new Map();
let work = null; // { gift, pick, step, side, photo: { file, small, width, height }, sending, item: key in the cart }

const freshPlace = () => ({ x: 0, y: 0, zoom: 1, turn: 0 });
const forgetDesign = (id) => drafts.delete(id);

function openDesigner(id) {
  const gift = findGift(id);
  if (!gift?.custom) return;
  if (soldOut(gift)) return openGift(id);
  const c = gift.custom;
  work = drafts.get(id) || { step: 0, side: 'front', photo: null,
    pick: { color: c.colors[0]?.name || '#ffffff', font: c.fonts[0].name, design: c.designs[0]?.name || '', name: '', message: '', extras: {}, place: freshPlace(), checked: false } };
  work.gift = gift;
  drafts.set(id, work);
  showDesigner(id);
}
// Changes a design that is already in the cart. It works on a copy, so closing the window changes nothing.
function changeDesign(key) {
  const item = itemByKey(key);
  const gift = findGift(item?.id);
  if (!item?.work || !gift?.custom) return;
  work = { ...item.work, gift, item: item.key, step: 1, side: 'front', pick: { ...structuredClone(item.work.pick), checked: false } };
  showDesigner(gift.id);
}
function showDesigner(id) {
  if (pageHash() !== `#design/${id}`) history.pushState(null, '', `${linkBase()}#design/${id}`);
  ['d-steps', 'd-sides'].forEach(forgetPill);
  drawStep();
  openModal('design-modal', true);
  paint();
}

const finished = () => finishDesign(work.gift.custom, { ...work.pick, photo: Boolean(work.photo) });

// ---------- Price, shown at every step ----------
function designPrice(made) {
  const offers = offersNow().filter(o => o.kind !== 'delivery' && !o.per_order);
  const extra = chargesOf(made);
  const bill = priceOrder(work.gift, 1, offers, () => 0, extra);
  const added = made.charges.map(c => c.name).join(', ');
  const known = made.charges.reduce((sum, c) => sum + Number(c.price || 0), 0);
  if (bill.total !== null) return [rupees(bill.total), added ? `With ${added}` : 'Without delivery'];
  if (bill.unit_price !== null) return [`${rupees(priceOrder(work.gift, 1, offers, () => 0, known).total)} + extras`, `We confirm the price of ${made.charges.filter(c => c.price === null).map(c => c.name.toLowerCase()).join(' and ')}`];
  return ['Price on WhatsApp', added ? `With ${added}` : 'We confirm it before we start'];
}

// ---------- Steps ----------
const radio = (key, value, on, inside, cls = '') => `<label class="option ${cls}"><input type="radio" name="d-${key}" value="${escapeHtml(value)}" data-input="pickDesign" data-key="${key}"${on ? ' checked' : ''}>${inside}</label>`;
const plus = (charge) => charge > 0 ? ` <small>+ ${rupees(charge)}</small>` : '';

function chooseStep(c, pick) {
  const own = isColor(pick.color) && !c.colors.some(x => x.name === pick.color);
  return `<fieldset><legend>Color</legend><div class="d-colors">
      ${c.colors.map(x => radio('color', x.name, x.name === pick.color, `<i style="background:${escapeHtml(isColor(x.hex) ? x.hex : '#ffffff')}"></i><span>${escapeHtml(x.name)}${plus(x.charge)}</span>`, 'd-color')).join('')}
      ${c.any_color ? `<label class="option d-color own${own ? ' on' : ''}"><input type="color" data-input="pickDesign" data-key="color" value="${own ? pick.color : '#8fb7e8'}"><i${own ? ` style="background:${pick.color}"` : ''}><b class="ph ph-eyedropper" aria-hidden="true"></b></i><span>Any other color</span></label>` : ''}
    </div></fieldset>
    ${c.designs.length ? `<fieldset><legend>Design</legend><div class="options">${c.designs.map(x => radio('design', x.name, x.name === pick.design, `<span>${DESIGN_ICONS.includes(x.icon) ? `<i class="ph-fill ph-${x.icon}" aria-hidden="true"></i>` : ''}${escapeHtml(x.name)}${plus(x.charge)}</span>`)).join('')}</div></fieldset>` : ''}`;
}

const nameMax = (c) => c.name_max || 18;
const field = (key, label, value, max, hint, needed) => `<div class="form-group">
    <label for="d-${key}">${label}</label>
    <input id="d-${key}" value="${escapeHtml(value)}" maxlength="${max}" dir="auto" autocomplete="off" data-input="pickDesign" data-key="${key}" placeholder="${hint}" aria-describedby="d-${key}-count d-${key}-error"${needed ? ' required' : ''}>
    <p class="d-under"><span class="d-error" id="d-${key}-error" role="alert"></span><span id="d-${key}-count">${letters(value)} of ${max} letters</span></p>
  </div>`;

function personalizeStep(c, pick) {
  return `${field('name', 'Name, in English or Urdu', pick.name, nameMax(c), 'For example Ayesha', c.shape === 'pen')}
    ${c.fonts.length > 1 ? `<fieldset><legend>Lettering</legend><div class="options d-fonts">${c.fonts.map(x => radio('font', x.name, x.name === pick.font, `<span style="font-family:'${LETTERINGS[x.font] ? x.font : 'Outfit'}'">${escapeHtml(x.name)}${plus(x.charge)}</span>`)).join('')}</div></fieldset>` : ''}
    ${c.photo ? `<fieldset><legend>Photo or your own design (optional)</legend><div id="d-photo">${photoPart()}</div></fieldset>` : ''}
    ${c.message_max ? field('message', c.shape === 'pen' ? 'Name or words on the box (optional)' : `Short message ${c.shape === 'frame' ? '' : 'on the back '}(optional)`, pick.message, c.message_max, 'For example You did it!') : ''}
    ${c.extras.length ? `<fieldset><legend>Add to the gift (optional)</legend>${c.extras.map((e, i) => {
      const on = pick.extras[e.name] !== undefined;
      return `<div class="d-extra"><label><input type="checkbox" class="switch" role="switch" data-input="pickExtra" data-key="${i}"${on ? ' checked' : ''}> <span>${escapeHtml(e.name)}</span><small>${e.price === null || e.price === undefined ? 'Price on WhatsApp' : e.price > 0 ? `+ ${rupees(e.price)}` : 'Free'}</small></label>
        ${e.words ? `<div class="form-group" id="d-extra-${i}"${on ? '' : ' hidden'}><label for="d-words-${i}">What should we write on it?</label><textarea id="d-words-${i}" dir="auto" maxlength="200" data-input="pickExtra" data-key="${i}">${escapeHtml(pick.extras[e.name] || '')}</textarea></div>` : ''}</div>`;
    }).join('')}</fieldset>` : ''}`;
}

function photoPart(error = '') {
  const { photo, pick } = work;
  const pickFile = (label, cls) => `<label class="btn ${cls}"><i class="ph ph-image" aria-hidden="true"></i> ${label}<input type="file" class="sr-only" accept="image/jpeg,image/png,image/webp" data-input="addDesignPhoto"></label>`;
  const problem = `<p class="d-error" id="d-photo-error" role="alert">${escapeHtml(error)}</p>`;
  const secret = `<p class="d-private"><i class="ph ph-lock-simple" aria-hidden="true"></i> Only our studio can see your photo. We delete it 60 days after delivery.</p>`;
  if (!photo) return `${pickFile('Add a photo', 'btn-ghost')}${problem}<p class="hint-line">JPG, PNG or WebP, up to 10 MB.</p>${secret}`;
  return `<p class="hint-line">Drag the photo in the preview to move it. Use two fingers to zoom and turn.</p>
    <label class="d-range"><span>Zoom</span><input type="range" min="0.5" max="4" step="0.01" value="${pick.place.zoom}" data-input="movePhoto" data-key="zoom"></label>
    <label class="d-range"><span>Turn</span><input type="range" min="-180" max="180" step="1" value="${pick.place.turn}" data-input="movePhoto" data-key="turn"></label>
    <p class="d-warn" id="d-quality" role="status" hidden></p>
    <div class="d-acts"><button type="button" class="link" data-action="turnPhoto"><i class="ph ph-arrow-clockwise" aria-hidden="true"></i> Quarter turn</button><button type="button" class="link" data-action="resetPhoto">Start again</button><button type="button" class="link" data-action="removeDesignPhoto">Remove</button></div>
    ${pickFile('Change photo', 'btn-ghost btn-sm')}${problem}${secret}`;
}

function reviewStep(c, pick) {
  const made = finished();
  const [price] = designPrice(made);
  return `<dl class="d-lines">${designLines(made).map(([a, b]) => `<div><dt>${escapeHtml(a)}</dt><dd dir="auto">${escapeHtml(b)}</dd></div>`).join('')}</dl>
    <dl class="bill">${[...giftRow(made), ...made.charges.map(c => [c.name, chargePrice(c)]), ['Price for one, without delivery', price]].map(([a, b]) => `<div><dt>${escapeHtml(a)}</dt><dd>${escapeHtml(b)}</dd></div>`).join('')}</dl>
    <p class="d-warn" id="d-quality" role="status" hidden></p>
    <label class="d-check"><input type="checkbox" id="d-checked" data-input="pickDesign" data-key="checked"${pick.checked ? ' checked' : ''} aria-describedby="d-checked-error"> <span>I checked the spelling${made.photo ? ' and the picture' : ''}</span></label>
    <p class="d-error" id="d-checked-error" role="alert"></p>
    <p class="hint-line">This is a drawing. The real ${escapeHtml({ pen: 'pen', mug: 'mug', round: 'keyring', frame: 'gift' }[c.shape])} can look a little different.</p>`;
}
function giftRow(made) {
  if (!made.charges.length || !work.gift.price) return [];
  return [[work.gift.name, rupees(giftPrice(work.gift, offersNow()).price)]];
}

const sideName = (c, side) => c.shape === 'pen' ? (side === 'front' ? 'Pen' : 'Box') : side === 'front' ? 'Front' : 'Back';
function drawStep() {
  const { gift, pick, step } = work;
  const c = gift.custom;
  const twoSides = c.shape !== 'frame' && c.message_max > 0;
  const both = step === 2 && hasBack(finished());
  if (step === 2) pick.checked = false;
  byId('design-form').innerHTML = `
    <div class="d-stage${both ? ' both' : ''}">
      <canvas id="d-front" tabindex="-1" role="img"></canvas>${both ? '<canvas id="d-back" role="img"></canvas>' : ''}
      ${twoSides && step < 2 ? `<div class="d-sides" role="group" aria-label="${c.shape === 'pen' ? 'Pen or box' : `Side of the ${c.shape === 'mug' ? 'mug' : 'keyring'}`}">${['front', 'back'].map(s => `<button type="button" data-action="designSide" data-arg="${s}" aria-pressed="${work.side === s}">${sideName(c, s)}</button>`).join('')}</div>` : ''}
      <p class="d-empty" id="d-empty" hidden>${c.shape === 'pen' ? 'The box comes with the pen. Write something for it if you like.' : 'Nothing is printed on the back yet.'}</p>
    </div>
    <div class="d-side">
      <h3 class="modal-title" id="design-title">${escapeHtml(gift.name)}</h3>
      <ol class="d-steps">${DESIGN_STEPS.map((name, i) => `<li><button type="button" data-action="designStep" data-arg="${i}"${i === step ? ' aria-current="step"' : ''}${i < step ? ' class="done"' : ''}>${name}</button></li>`).join('')}</ol>
      <div class="d-body" id="d-body">${[chooseStep, personalizeStep, reviewStep][step](c, pick)}</div>
    </div>
    <div class="d-foot"><p id="d-price" aria-live="polite"></p>
      <button type="submit" class="btn btn-primary">${step === 2 ? 'Continue to order' : step === 1 ? 'Review' : 'Next'}</button></div>`;
  ['.d-steps', '.d-sides'].forEach(tabs => glidePill(byId('design-form').querySelector(tabs)));
  if (step === 1) c.fonts.forEach(f => fontSheet(f.font));
  byId('d-front').addEventListener('pointerdown', grabPhoto);
  byId('d-front').addEventListener('keydown', nudgePhoto);
}

function designStep(to) {
  to = Number(to);
  if (to > work.step && work.step < 2 && to === 2 && !readyToReview()) return;
  work.step = to;
  if (to === 2) work.side = 'front';
  drawStep();
  paint();
  byId('d-body').scrollTop = 0;
  byId('design-form').querySelector('[aria-current="step"]').focus({ preventScroll: true });
}
function readyToReview() {
  const { gift, pick, photo } = work;
  const problems = {};
  for (const key of ['name', 'message']) if (!CAN_PRINT.test(pick[key])) problems[key] = 'Use English or Urdu letters, numbers and simple signs. No emojis.';
  if (!problems.name && !cleanLine(pick.name) && !cleanLine(pick.message) && !photo) problems.name = gift.custom.photo ? 'Write a name, or add a photo.' : 'Write the name first.';
  if (!Object.keys(problems).length) return true;
  if (work.step !== 1) { work.step = 1; drawStep(); paint(); }
  for (const [key, text] of Object.entries(problems)) { byId(`d-${key}-error`).textContent = text; byId(`d-${key}`).setAttribute('aria-invalid', 'true'); }
  const first = byId(`d-${Object.keys(problems)[0]}`);
  first.scrollIntoView({ block: 'center' });
  first.focus({ preventScroll: true });
  return false;
}
function designNext() {
  if (work.step < 2) return designStep(work.step + 1);
  if (!work.pick.checked) {
    byId('d-checked-error').textContent = 'Please check your design, then tick this box.';
    byId('d-checked').focus();
    return;
  }
  // The photo starts to travel now, while the customer fills in the address
  if (work.photo && !PREVIEW) dbReady.then(db => db && sendPhoto(work, db));
  openCheckout(work.gift.id, '', work);
}

// ---------- Choices ----------
function pickDesign(el) {
  const { key } = el.dataset;
  const { pick } = work;
  if (key === 'checked') { pick.checked = el.checked; byId('d-checked-error').textContent = ''; return; }
  pick[key] = el.value;
  if (key === 'color') {
    const own = el.type === 'color';
    const label = byId('d-body').querySelector('.own');
    if (own) {
      byId('d-body').querySelectorAll('[name="d-color"]').forEach(x => { x.checked = false; });
      label.querySelector('i').style.background = el.value;
    }
    label?.classList.toggle('on', own);
  }
  if (key === 'name' || key === 'message') {
    byId(`d-${key}-count`).textContent = `${letters(el.value)} of ${key === 'name' ? nameMax(work.gift.custom) : work.gift.custom.message_max} letters`;
    byId(`d-${key}-error`).textContent = '';
    el.removeAttribute('aria-invalid');
    // Show the side that is being written on
    if (work.gift.custom.shape !== 'frame') designSide(key === 'message' ? 'back' : 'front', true);
  }
  paintHow ||= 'soft';
  paint();
}
function pickExtra(el) {
  const e = work.gift.custom.extras[el.dataset.key];
  const words = byId(`d-words-${el.dataset.key}`);
  if (el.type === 'checkbox') {
    if (el.checked) work.pick.extras[e.name] = words?.value || ''; else delete work.pick.extras[e.name];
    if (words) byId(`d-extra-${el.dataset.key}`).hidden = !el.checked;
  } else work.pick.extras[e.name] = el.value;
  paint();
}
function designSide(side, quiet) {
  if (work.side === side) return;
  work.side = side;
  paintHow = 'turn';
  byId('design-form').querySelectorAll('.d-sides button').forEach(b => b.setAttribute('aria-pressed', String(b.dataset.arg === side)));
  glidePill(byId('design-form').querySelector('.d-sides'));
  if (quiet !== true) paint();
}

// ---------- Drawing ----------
let turn = 0;
let paintHow = ''; // soft: the new letters or color fade in. turn: the gift shows its other side.
async function paint() {
  const now = ++turn;
  const made = finished();
  const [price, note] = designPrice(made);
  byId('d-price').innerHTML = `<strong>${escapeHtml(price)}</strong><span>${escapeHtml(note)}</span>`;
  // Before the customer writes a name, a sample shows where it goes
  const shown = made.name || work.photo || work.step === 2 ? made : { ...made, name: 'Your Name' };
  const assets = await designAssets(shown, work.photo?.small, artOf(shown));
  if (now !== turn || !byId('d-front')) return;
  const side = work.step === 2 ? 'front' : work.side;
  const how = paintHow;
  paintHow = '';
  if (how === 'soft') softCanvas(byId('d-front'));
  drawGift(byId('d-front'), shown, assets, side);
  byId('d-front').dataset.drawn = '1';
  if (how === 'turn') turnCanvas(byId('d-front'), side === 'back' ? 1 : -1);
  if (byId('d-back')) drawGift(byId('d-back'), shown, assets, 'back');
  const say = (id, which) => byId(id)?.setAttribute('aria-label', `Preview of the ${which}: ${designLines(shown).map(([a, b]) => `${a} ${b}`).join(', ')}`);
  const c = work.gift.custom;
  say('d-front', sideName(c, side).toLowerCase()); say('d-back', sideName(c, 'back').toLowerCase());
  byId('d-empty').hidden = !(side === 'back' && !made.message);
  const moving = work.step === 1 && work.photo && side === 'front';
  byId('d-front').classList.toggle('moving', Boolean(moving));
  byId('d-front').tabIndex = moving ? 0 : -1;
  if (byId('d-quality')) {
    const low = work.photo && printQuality(made, work.photo) < 150;
    byId('d-quality').hidden = !low;
    byId('d-quality').textContent = low ? 'This photo is small and may look blurry when printed. Zoom out, or use a larger photo. The original photo is better than one saved from WhatsApp.' : '';
  }
}
const artOf = (made) => made.design?.picture ? pictureAt(picture(made.design.picture), 800) : '';

// Gifts without a photo are shown as a drawing with a sample name
const drawnGift = (p) => `<canvas class="drawn-gift" data-draw="${p.id}" role="img" aria-label="Drawing of the ${escapeHtml(p.name)}"></canvas>`;
function drawSamples() {
  document.querySelectorAll('canvas[data-draw]').forEach(async (canvas) => {
    const custom = findGift(canvas.dataset.draw)?.custom;
    if (!custom || canvas.dataset.done) return;
    canvas.dataset.done = '1';
    const made = finishDesign(custom, { name: 'Your Name', extras: {} });
    const assets = await designAssets(made, null, artOf(made));
    if (canvas.isConnected) drawGift(canvas, made, assets);
  });
}

// ---------- The photo ----------
async function addDesignPhoto(el) {
  const file = el.files[0];
  if (!file) return;
  const fail = (text) => { byId('d-photo').innerHTML = photoPart(text); if (work.photo) paint(); };
  if (!PHOTO_TYPES[file.type]) return fail('Please choose a JPG, PNG or WebP photo.');
  if (file.size > 10 * 1024 * 1024) return fail('This photo is larger than 10 MB. Please choose a smaller one.');
  const mine = work;
  const url = URL.createObjectURL(file);
  try {
    // The browser turns phone photos the right way up. A smaller copy keeps the preview quick.
    const img = new Image();
    img.src = url;
    await img.decode();
    const share = Math.min(1, 1500 / Math.max(img.naturalWidth, img.naturalHeight));
    const small = Object.assign(document.createElement('canvas'), { width: Math.max(1, Math.round(img.naturalWidth * share)), height: Math.max(1, Math.round(img.naturalHeight * share)) });
    const ctx = small.getContext('2d');
    ctx.imageSmoothingQuality = 'high';
    ctx.drawImage(img, 0, 0, small.width, small.height);
    mine.photo = { file, small, width: img.naturalWidth, height: img.naturalHeight };
  } catch {
    return fail('This photo could not be opened. Please try another one.');
  } finally { URL.revokeObjectURL(url); }
  mine.sending = null;
  mine.pick.place = freshPlace();
  if (mine !== work || work.step !== 1 || !byId('d-photo')) return;
  designSide('front', true);
  byId('d-photo').innerHTML = photoPart();
  if (byId('d-name').value === '') { byId('d-name-error').textContent = ''; byId('d-name').removeAttribute('aria-invalid'); }
  paint();
}
function removeDesignPhoto() {
  work.photo = null;
  work.sending = null;
  byId('d-photo').innerHTML = photoPart();
  paint();
  byId('d-photo').querySelector('input').focus({ preventScroll: true });
}
function setPlace(place) {
  const hold = (n, limit) => Math.max(-limit, Math.min(limit, n));
  Object.assign(work.pick.place, place);
  const p = work.pick.place;
  p.zoom = Math.max(0.5, Math.min(4, p.zoom));
  p.turn = Math.round(((p.turn + 180) % 360 + 360) % 360 - 180) || 0;
  // Some of the photo always stays inside the print area
  p.x = hold(p.x, 0.5 * Math.max(1, p.zoom)); p.y = hold(p.y, 0.5 * Math.max(1, p.zoom));
  for (const key of ['zoom', 'turn']) { const range = byId('d-photo')?.querySelector(`[data-key="${key}"]`); if (range && document.activeElement !== range) range.value = p[key]; }
  paint();
}
const movePhoto = (el) => { work.pick.place[el.dataset.key] = Number(el.value); designSide('front', true); paint(); };
function turnPhoto() { setPlace({ turn: work.pick.place.turn + 90 }); }
function resetPhoto() { setPlace(freshPlace()); }

// One finger or the mouse moves the photo, two fingers zoom and turn it
const fingers = new Map();
function grabPhoto(e) {
  const canvas = e.currentTarget;
  if (!canvas.classList.contains('moving')) return;
  e.preventDefault();
  canvas.focus({ preventScroll: true });
  canvas.setPointerCapture(e.pointerId);
  fingers.set(e.pointerId, [e.clientX, e.clientY]);
  if (fingers.size > 1) return;
  const [vw, vh] = VIEW[work.gift.custom.shape];
  const box = canvas.getBoundingClientRect();
  const made = finished();
  const [, , pw, ph] = photoWindow(made);
  const mm = millimeters(made) / Math.min(box.width / vw, box.height / vh);
  const look = () => {
    const [a, b] = [...fingers.values()];
    return b ? { x: (a[0] + b[0]) / 2, y: (a[1] + b[1]) / 2, far: Math.hypot(b[0] - a[0], b[1] - a[1]), angle: Math.atan2(b[1] - a[1], b[0] - a[0]), two: true } : { x: a[0], y: a[1] };
  };
  let last = look();
  const move = (ev) => {
    if (!fingers.has(ev.pointerId)) return;
    fingers.set(ev.pointerId, [ev.clientX, ev.clientY]);
    const now = look();
    // When a finger is added or lifted, start measuring again from there
    if (Boolean(now.two) === Boolean(last.two)) {
      const p = work.pick.place;
      setPlace({ x: p.x + (now.x - last.x) * mm / pw, y: p.y + (now.y - last.y) * mm / ph,
        ...(now.two && last.far && { zoom: p.zoom * now.far / last.far, turn: p.turn + (now.angle - last.angle) * 180 / Math.PI }) });
    }
    last = now;
  };
  const drop = (ev) => {
    fingers.delete(ev.pointerId);
    if (fingers.size) { last = look(); return; }
    canvas.removeEventListener('pointermove', move);
    canvas.removeEventListener('pointerup', drop);
    canvas.removeEventListener('pointercancel', drop);
  };
  canvas.addEventListener('pointermove', move);
  canvas.addEventListener('pointerup', drop);
  canvas.addEventListener('pointercancel', drop);
}
function nudgePhoto(e) {
  if (!e.currentTarget.classList.contains('moving')) return;
  const p = work.pick.place;
  const change = { ArrowLeft: { x: p.x - 0.02 }, ArrowRight: { x: p.x + 0.02 }, ArrowUp: { y: p.y - 0.02 }, ArrowDown: { y: p.y + 0.02 }, '+': { zoom: p.zoom + 0.05 }, '=': { zoom: p.zoom + 0.05 }, '-': { zoom: p.zoom - 0.05 } }[e.key];
  if (!change) return;
  e.preventDefault();
  setPlace(change);
}

// Sends the original photo once. Gives back its name in the private storage, or null.
function sendPhoto(design, db) {
  design.sending ||= (async () => {
    const { file } = design.photo;
    const name = `${crypto.randomUUID()}.${PHOTO_TYPES[file.type]}`;
    let error;
    try { ({ error } = await db.storage.from('customer-photos').upload(name, file, { contentType: file.type })); } catch (e) { error = e; }
    if (error) { design.sending = null; return null; }
    return name;
  })();
  return design.sending;
}
// What the database needs to check the design
function designRequest({ pick, gift }, photo) {
  return {
    color: pick.color, font: pick.font, design: pick.design, name: pick.name, message: gift.custom.message_max ? pick.message : '', photo, place: pick.place, checked: true,
    extras: Object.entries(pick.extras).map(([name, words]) => ({ name, words })),
  };
}

// While the keyboard of a phone is open, the window uses only the part of the screen that is left, so the preview stays visible
const screenPart = window.visualViewport;
const fitDesigner = () => {
  const box = byId('design-modal');
  const typing = box.classList.contains('active') && screenPart.scale < 1.05 && window.innerHeight - screenPart.height > 120;
  box.classList.toggle('typing', typing);
  box.style.top = typing ? `${screenPart.offsetTop}px` : '';
  box.style.height = typing ? `${screenPart.height}px` : '';
  box.style.bottom = typing ? 'auto' : '';
};
screenPart?.addEventListener('resize', fitDesigner);
screenPart?.addEventListener('scroll', fitDesigner);
