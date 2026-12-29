// Admin panel: gifts that customers design themselves, their settings, and the design of an order.

// =========================================================================
// SETTINGS OF A CUSTOM GIFT (part of the product window)
// =========================================================================

const customReady = () => data.products.some(p => 'custom' in p);
const NEW_CUSTOM = {
  pen: { print: [60, 7], box: [120, 28], name_max: 18, message_max: 80, photo: false },
  mug: { print: [75, 85], name_max: 18, message_max: 80, photo: true },
  round: { print: [40, 40], name_max: 14, message_max: 40, photo: true },
  frame: { print: [150, 100], name_max: 24, message_max: 80, photo: true },
};
const newCustom = () => ({
  shape: 'round', ...structuredClone(NEW_CUSTOM.round), any_color: false, photo_charge: null, colors: [{ name: 'White', hex: '#ffffff' }],
  fonts: [{ name: 'Handwriting', font: 'Dancing Script' }, { name: 'Clean', font: 'Outfit' }], designs: [], extras: [],
});
let own = null; // the settings being edited

function customForm(custom) {
  own = custom ? structuredClone(custom) : null;
  if (own?.shape === 'pen') own.box ||= [...PEN_BOX];
  return `<h3>Customer designs it</h3>
    <div class="checks"><label class="check"><input type="checkbox" class="switch" role="switch" id="f-custom"${own ? ' checked' : ''}> The customer adds a name or photo and sees a preview</label></div>
    <div id="custom-box"></div>`;
}
const money = (path, label, value, hint) => `<input type="number" class="charge" data-own="${path}" min="0" max="1000000" step="1" inputmode="numeric" value="${value ?? ''}" placeholder="${hint}" aria-label="${escapeHtml(label)}">`;
const words = (path, label, value, max, hint = '') => `<input data-own="${path}" maxlength="${max}" value="${escapeHtml(value ?? '')}" aria-label="${escapeHtml(label)}" placeholder="${hint}">`;
const drop = (list, i, label) => `<button type="button" class="icon" data-do="removeOwn" data-id="${list}.${i}" aria-label="Remove ${escapeHtml(label)}"><i class="ph ph-x" aria-hidden="true"></i></button>`;
const adder = (list, label) => `<button type="button" class="link" data-do="addOwn" data-id="${list}"><i class="ph ph-plus" aria-hidden="true"></i> ${label}</button>`;

function drawCustom() {
  // Designs or options belong to normal gifts
  byId('option-part').hidden = Boolean(own);
  if (!own) { byId('custom-box').innerHTML = ''; return; }
  const n = (path, label, min, max) => `<div class="form-group"><label for="own-${path}">${label}</label><input type="number" id="own-${path}" data-own="${path}" min="${min}" max="${max}" step="1" required inputmode="numeric" value="${path.split('.').reduce((o, k) => o?.[k], own) ?? ''}"></div>`;
  byId('custom-box').innerHTML = `
    <div class="own-preview"><canvas id="own-canvas" role="img" aria-label="Preview with a sample name"></canvas></div>
    <div class="form-group"><label for="own-shape">What is it?</label><select id="own-shape">${options(Object.entries(CUSTOM_SHAPES), own.shape)}</select></div>
    <p class="label">Colors</p><p class="hint">Extra charge in Rs. Leave it empty when there is none.</p>
    ${own.colors.map((c, i) => `<div class="opt"><input type="color" class="own-color" data-own="colors.${i}.hex" value="${isColor(c.hex) ? c.hex : '#ffffff'}" aria-label="Color ${i + 1}">${words(`colors.${i}.name`, `Name of color ${i + 1}`, c.name, 30, 'For example Red')}${money(`colors.${i}.charge`, `Extra charge for color ${i + 1}`, c.charge, 'No extra')}${drop('colors', i, c.name)}</div>`).join('')}
    ${adder('colors', 'Add a color')}
    <div class="checks"><label class="check"><input type="checkbox" class="switch" role="switch" data-own="any_color"${own.any_color ? ' checked' : ''}> Customers can pick any other color</label></div>
    <p class="label">Lettering</p><p class="hint">Every style also has a matching Urdu style.</p>
    ${own.fonts.map((f, i) => `<div class="opt own-font">${words(`fonts.${i}.name`, `Name of lettering ${i + 1}`, f.name, 30, 'For example Classic')}<select data-own="fonts.${i}.font" aria-label="Font ${i + 1}">${options(Object.keys(LETTERINGS).map(x => [x, x]), f.font)}</select>${money(`fonts.${i}.charge`, `Extra charge for lettering ${i + 1}`, f.charge, 'No extra')}${drop('fonts', i, f.name)}</div>`).join('')}
    ${adder('fonts', 'Add lettering')}
    ${own.shape === 'pen' ? '' : `<p class="label">Designs</p><p class="hint">For example Birthday. The picture and the words are printed with the name.</p>
    ${own.designs.map((d, i) => `<div class="opt own-design"><button type="button" class="opt-pic" data-do="ownPicture" data-id="${i}" aria-label="Your own picture for design ${i + 1}">${thumb(d.picture, '')}</button>${words(`designs.${i}.name`, `Name of design ${i + 1}`, d.name, 30, 'For example Wedding')}
      <select data-own="designs.${i}.icon" aria-label="Symbol of design ${i + 1}">${options([['', 'No symbol'], ...DESIGN_ICONS.map(x => [x, x.replace(/-/g, ' ')])], d.icon || '')}</select>${words(`designs.${i}.words`, `Printed words of design ${i + 1}`, d.words, 40, 'Printed words')}${money(`designs.${i}.charge`, `Extra charge for design ${i + 1}`, d.charge, 'No extra')}${drop('designs', i, d.name)}</div>`).join('')}
    ${adder('designs', 'Add a design')}`}
    <div class="form-row keep">${n('name_max', 'Letters in the name', 1, 40)}${n('message_max', own.shape === 'pen' ? 'Letters on the box (0 = nothing on it)' : 'Letters in the message (0 = no message)', 0, 200)}</div>
    <div class="form-row keep">${n('print.0', 'Print width (mm)', 5, 500)}${n('print.1', 'Print height (mm)', 5, 500)}</div>
    ${own.shape === 'pen' ? `<div class="form-row keep">${n('box.0', 'Box width (mm)', 5, 500)}${n('box.1', 'Box height (mm)', 5, 500)}</div>` : ''}
    ${own.shape === 'pen' ? '' : `<div class="checks"><label class="check"><input type="checkbox" class="switch" role="switch" data-own="photo"${own.photo ? ' checked' : ''}> The customer can add a photo</label></div>
    <div class="form-group" id="own-photo-charge"${own.photo ? '' : ' hidden'}><label for="own-photo-price">Extra charge for a photo (Rs.)</label><input type="number" id="own-photo-price" data-own="photo_charge" min="0" max="1000000" step="1" inputmode="numeric" value="${own.photo_charge ?? ''}" placeholder="No extra"></div>`}
    <p class="label">Extras</p><p class="hint">For example a gift box. An empty price shows "Price on WhatsApp". Write 0 for free.</p>
    ${own.extras.map((e, i) => `<div class="opt own-extra">${words(`extras.${i}.name`, `Name of extra ${i + 1}`, e.name, 40, 'For example Gift box')}${money(`extras.${i}.price`, `Price of extra ${i + 1}`, e.price, 'On WhatsApp')}${drop('extras', i, e.name)}<label class="own-words"><input type="checkbox" data-own="extras.${i}.words"${e.words ? ' checked' : ''}> Ask what to write on it</label></div>`).join('')}
    ${adder('extras', 'Add an extra')}`;
  previewCustom();
}

let previewRun = 0;
async function previewCustom() {
  const canvas = byId('own-canvas');
  if (!own || !canvas) return;
  const run = ++previewRun;
  const usable = { ...own, print: own.print.map(x => Math.max(5, Number(x) || 5)), colors: own.colors.length ? own.colors : [{ name: 'White', hex: '#ffffff' }], fonts: own.fonts.length ? own.fonts : [{ name: '', font: 'Outfit' }] };
  const made = finishDesign(usable, { name: 'Ayesha', extras: {} });
  const assets = await designAssets(made, null, pictureAt(pictureOf(made.design?.picture), 800));
  if (run === previewRun && canvas.isConnected) drawGift(canvas, made, assets);
}

panel.addEventListener('input', (e) => {
  const path = e.target.dataset.own;
  if (!path || !own) return;
  const keys = path.split('.');
  const last = keys.pop();
  const box = keys.reduce((o, k) => o[k], own);
  box[last] = e.target.type === 'checkbox' ? e.target.checked : e.target.type === 'number' ? (e.target.value === '' ? null : Number(e.target.value)) : e.target.value;
  if (path === 'photo') byId('own-photo-charge').hidden = !own.photo;
  previewCustom();
});
panel.addEventListener('change', (e) => {
  if (e.target.id === 'f-custom') { own = e.target.checked ? own || newCustom() : null; drawCustom(); }
  if (e.target.id === 'own-shape') { delete own.box; own = { ...own, shape: e.target.value, ...structuredClone(NEW_CUSTOM[e.target.value]) }; drawCustom(); }
});
function addOwn(list) {
  own[list].push({ colors: { name: '', hex: '#8fb7e8' }, fonts: { name: '', font: 'Playfair Display' }, designs: { name: '', icon: 'heart', words: '' }, extras: { name: '', price: null, words: false } }[list]);
  dirty = true;
  drawCustom();
  panel.querySelector(`[data-own="${list}.${own[list].length - 1}.name"]`).focus();
}
function removeOwn(id) {
  const [list, i] = id.split('.');
  own[list].splice(i, 1);
  dirty = true;
  drawCustom();
}
async function ownPicture(i) {
  const design = own.designs[i];
  const picked = await pickPictures('gallery', design.picture ? [design.picture] : [], true);
  if (!picked) return;
  if (picked[0]) design.picture = picked[0]; else delete design.picture;
  dirty = true;
  drawCustom();
}

// The settings to save, null for a normal gift, or undefined when something is wrong (the message is shown)
function customToSave() {
  if (!own) return null;
  const c = structuredClone(own);
  const clean = (list, empty) => list.map(x => ({ ...x, name: x.name.trim() })).filter(x => x.name || !empty(x));
  c.colors = clean(c.colors, () => false); c.fonts = clean(c.fonts, () => false); c.extras = clean(c.extras, x => x.price === null); c.designs = c.shape === 'pen' ? [] : clean(c.designs, x => !x.words && !x.picture);
  if (c.shape === 'pen') c.photo = false;
  for (const [list, one] of [['colors', 'color'], ['fonts', 'lettering'], ['designs', 'design'], ['extras', 'extra']]) {
    const names = c[list].map(x => x.name.toLowerCase());
    if (names.includes('')) { toast(`Write a name for every ${one}.`, true); return undefined; }
    if (new Set(names).size < names.length) { toast(`Two ${one === 'lettering' ? 'lettering styles' : `${one}s`} have the same name.`, true); return undefined; }
    c[list].forEach(x => { if ('charge' in x && !x.charge) delete x.charge; });
  }
  if (!c.colors.length && !c.any_color) { toast('Add at least one color.', true); return undefined; }
  if (!c.fonts.length) { toast('Add at least one lettering style.', true); return undefined; }
  return c;
}

// =========================================================================
// THE DESIGN OF AN ORDER
// =========================================================================

const photoOf = (o, i) => o.customer_photos?.includes(i.photo) ? i.photo : null;
const sideNames = (made) => made.shape === 'pen' ? ['pen', 'box'] : ['front', 'back'];
// All gifts with everything the customer chose, for the order window, the slip and the spreadsheet
const itemLines = (i) => typeof i === 'string' ? i : [itemText(i), ...itemDetails(i).map(([a, b]) => `- ${a}: ${b}`)].join('\n');
const orderDesign = (o) => o.items.map(itemLines).join('\n');

function orderDesignPart(o) {
  return o.items.map((i, n) => {
    const made = i.custom;
    const details = typeof i === 'string' ? [] : itemDetails(i);
    if (!made && !details.length) return '';
    const text = `<h3>${escapeHtml(itemText(i))}</h3><p class="made-words" dir="auto">${escapeHtml(details.map(([a, b]) => `${a}: ${b}`).join('\n'))}</p>`;
    if (!made) return text;
    const back = hasBack(made);
    const [one, two] = sideNames(made);
    const photo = photoOf(o, i);
    return `${text}
    <div class="made"><canvas id="made-front-${n}" role="img" aria-label="Drawing of the ${one}"></canvas>${back ? `<canvas id="made-back-${n}" role="img" aria-label="Drawing of the ${two}"></canvas>` : ''}</div>
    ${made.photo ? `<p class="hint" id="made-photo-${n}">${photo ? 'Loading the photo' : 'The photo was deleted. We keep photos for 60 days after delivery.'}</p>` : ''}
    <div class="choices" id="made-files-${n}">
      <button type="button" class="btn btn-primary" data-do="savePrint" data-id="${n}.front" disabled><i class="ph ph-download-simple" aria-hidden="true"></i> Print file${back ? `, ${one}` : ''}</button>
      ${back ? `<button type="button" class="btn btn-primary" data-do="savePrint" data-id="${n}.back" disabled><i class="ph ph-download-simple" aria-hidden="true"></i> Print file, ${two}</button>` : ''}
      ${photo ? `<button type="button" class="btn btn-ghost" data-do="savePhoto" data-id="${n}" disabled><i class="ph ph-image" aria-hidden="true"></i> Original photo</button>` : ''}
      <button type="button" class="btn btn-ghost" data-do="savePreview" data-id="${n}" disabled><i class="ph ph-eye" aria-hidden="true"></i> Preview picture</button>
    </div>
    <p class="hint">Print files have a see-through background and the real size: ${made.print.join(' x ')} mm${made.shape === 'pen' && back ? ` for the pen and ${backSize(made).join(' x ')} mm for the box` : ''}, 300 dots per inch.</p>`;
  }).join('');
}

let opened = []; // for each gift of the open order: { id, made, assets, blob, type }
async function showOrderDesign(o) {
  const mine = opened = [];
  await Promise.all(o.items.map(async (i, n) => {
    const made = i.custom;
    if (!made) return;
    const name = photoOf(o, i);
    let blob = null, photo = null;
    if (made.photo && name) {
      const { data: file } = await db.storage.from('customer-photos').download(name);
      blob = file;
      try { photo = file && await createImageBitmap(file, { imageOrientation: 'from-image' }); } catch { /* shown as not loaded */ }
      if (mine === opened && byId(`made-photo-${n}`)) byId(`made-photo-${n}`).textContent = photo ? `Photo: ${photo.width} x ${photo.height} pixels${printQuality(made, photo) < 150 ? '. It is small and may look blurry in print.' : '.'}` : 'The photo could not be loaded. Close this order and open it again.';
    }
    const assets = await designAssets(made, photo, pictureAt(pictureOf(made.design?.picture), 1200));
    // Another order was opened in the meantime
    if (mine !== opened || !byId(`made-front-${n}`)) return;
    drawGift(byId(`made-front-${n}`), made, assets);
    if (byId(`made-back-${n}`)) drawGift(byId(`made-back-${n}`), made, assets, 'back');
    mine[n] = { id: o.items.length > 1 ? `${o.id}-gift-${n + 1}` : o.id, made, assets, blob, type: name?.split('.').pop() };
    // Without its photo a print file would be wrong
    byId(`made-files-${n}`).querySelectorAll('button').forEach(b => { b.disabled = (made.photo && !photo && b.dataset.do === 'savePrint') || (b.dataset.do === 'savePhoto' && !blob); });
  }));
}

function saveFile(blob, name) {
  const a = Object.assign(document.createElement('a'), { href: URL.createObjectURL(blob), download: name });
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 10000);
}
const png = (canvas) => new Promise(done => canvas.toBlob(done, 'image/png'));
async function savePrint(which) {
  const [n, side] = which.split('.');
  const { made, assets, id } = opened[n];
  saveFile(await png(printFile(made, assets, side)), `${id}-print-${sideNames(made)[side === 'back' ? 1 : 0]}.png`);
}
function savePhoto(n) { saveFile(opened[n].blob, `${opened[n].id}-photo.${opened[n].type}`); }
async function savePreview(n) {
  const { made, assets, id } = opened[n];
  const sides = hasBack(made) ? ['front', 'back'] : ['front'];
  const [w, h] = VIEW[made.shape];
  const sheet = Object.assign(document.createElement('canvas'), { width: w * sides.length, height: h });
  const ctx = sheet.getContext('2d');
  ctx.fillStyle = '#ffffff';
  ctx.fillRect(0, 0, sheet.width, h);
  sides.forEach((side, i) => { const one = document.createElement('canvas'); drawGift(one, made, assets, side); ctx.drawImage(one, i * w, 0, w, h); });
  saveFile(await png(sheet), `${id}-preview.png`);
}

// Photos are deleted 60 days after delivery. The database says which ones.
async function cleanPhotos() {
  if (!customReady()) return;
  // Photos that were sent without a review
  const { data: unused } = await db.rpc('review_photos_to_delete');
  if (unused?.length) await db.storage.from('review-photos').remove(unused);
  const { data: names, error } = await db.rpc('photos_to_delete');
  if (error || !names?.length) return;
  const { error: failed } = await db.storage.from('customer-photos').remove(names);
  if (failed) return;
  await db.rpc('forget_photos', { names });
  data.orders.forEach(o => { o.customer_photos = (o.customer_photos || []).filter(x => !names.includes(x)); });
}
