// Custom gifts: the settings, the live preview and the file for printing. Used by the website and the admin panel.
//
// product.custom = {
//   shape: 'pen' | 'mug' | 'round' | 'frame',   print: [width, height] of the print area in millimeters,   box: the same for the box of a pen
//   colors: [{ name, hex, charge }], any_color,  fonts: [{ name, font, charge }],  designs: [{ name, icon, words, picture, charge }]
//   name_max, message_max (0 = no message; on a pen it is printed on the box),      photo: true | false, photo_charge
//   extras: [{ name, price, words }]             price null = agreed on WhatsApp, words = ask what to write on it
// }
// A finished design ("made") has the chosen values instead of the lists: { shape, print, box, color, font, design, name, message, photo, place, notes, charges }

const CUSTOM_SHAPES = { pen: 'Pen', mug: 'Mug', round: 'Round keyring', frame: 'Frame or card' };
// Lettering, each with an Urdu font of the same character. [weight, Urdu font, Urdu weight, slanted]
const LETTERINGS = {
  'EB Garamond': [700, 'Noto Naskh Arabic', 600, true],
  'Dancing Script': [700, 'Noto Nastaliq Urdu', 600], Outfit: [500, 'Noto Sans Arabic', 500], 'Playfair Display': [600, 'Noto Naskh Arabic', 600], Gabarito: [700, 'Noto Kufi Arabic', 700],
  Pacifico: [400, 'Noto Nastaliq Urdu', 600], Caveat: [700, 'Noto Nastaliq Urdu', 600], Quicksand: [700, 'Noto Sans Arabic', 600], Cinzel: [600, 'Noto Naskh Arabic', 600],
};
const DESIGN_ICONS = ['cake', 'confetti', 'balloon', 'gift', 'graduation-cap', 'heart', 'hand-heart', 'users', 'star', 'sparkle', 'crown', 'flower', 'flower-lotus', 'butterfly', 'baby',
  'moon-stars', 'mosque', 'sun', 'smiley', 'coffee', 'music-notes', 'soccer-ball', 'paw-print', 'airplane', 'camera'];

const PEN_BOX = [120, 28];
const isUrdu = (text) => /[\u0600-\u06ff\u0750-\u077f\ufb50-\ufdff\ufe70-\ufeff]/.test(text);
const letters = (text) => [...text].length;
// The same cleaning as public.clean_line() in the database
const cleanLine = (text) => String(text ?? '').replace(/[\s\u0000-\u001f\u007f]+/g, ' ').trim();

// ---------- From the customer's choices to a finished design ----------
// public.check_design() in the database does the same and has the final word on the prices
function finishDesign(custom, pick) {
  const color = custom.colors.find(c => c.name === pick.color) || (custom.any_color && isColor(pick.color) ? { name: `Own color ${pick.color}`, hex: pick.color } : custom.colors[0] || { name: 'Own color #ffffff', hex: '#ffffff' });
  const font = custom.fonts.find(f => f.name === pick.font) || custom.fonts[0];
  const design = custom.designs.find(d => d.name === pick.design) || custom.designs[0] || null;
  const chosen = custom.extras.filter(e => pick.extras[e.name] !== undefined);
  const photo = Boolean(custom.photo && pick.photo);
  return {
    shape: custom.shape, print: custom.print, ...(custom.shape === 'pen' && { box: custom.box || PEN_BOX }), color, font, design, name: cleanLine(pick.name), message: custom.message_max ? cleanLine(pick.message) : '', photo, place: pick.place,
    notes: chosen.filter(e => e.words && cleanLine(pick.extras[e.name])).map(e => ({ name: e.name, words: cleanLine(pick.extras[e.name]) })),
    charges: [
      color.charge > 0 && { name: `Color ${color.name}`, price: Number(color.charge) },
      font.charge > 0 && { name: `${font.name} lettering`, price: Number(font.charge) },
      design?.charge > 0 && { name: `${design.name} design`, price: Number(design.charge) },
      photo && custom.photo_charge > 0 && { name: 'Photo', price: Number(custom.photo_charge) },
      ...chosen.map(e => ({ name: e.name, price: e.price ?? null })),
    ].filter(Boolean),
  };
}
// All additions to one gift together. Null when one of them has no price yet.
const chargesOf = (made) => (made?.charges || []).reduce((sum, c) => sum === null || c.price === null ? null : sum + Number(c.price), 0);

// The design in words, the same on the website, in WhatsApp and in the admin panel
function designLines(made) {
  if (!made) return [];
  return [
    ['Color', made.color.name],
    ['Name on the gift', made.name || 'No name'],
    made.name && ['Lettering', made.font.name],
    made.design && ['Design', made.design.name],
    made.message && [made.shape === 'pen' ? 'Words on the box' : 'Message', made.message],
    made.photo && ['Photo', 'Yes'],
    ...made.charges.filter(c => !/^(Color |Photo$)|( lettering| design)$/.test(c.name)).map(c => [c.name, made.notes?.find(n => n.name === c.name)?.words || 'Yes']),
  ].filter(Boolean);
}

// ---------- Fonts and pictures ----------
const fontFor = (font, px, urdu) => {
  const [weight, urduFont, urduWeight, slanted] = LETTERINGS[font] || LETTERINGS.Outfit;
  const latin = LETTERINGS[font] ? font : 'Outfit';
  return urdu ? `${urduWeight} ${px}px "${urduFont}", sans-serif` : `${slanted ? 'italic ' : ''}${weight} ${px}px "${latin}", sans-serif`;
};
const askedFonts = new Map();
function fontSheet(font) {
  const [weight, urduFont, urduWeight, slanted] = LETTERINGS[font] || LETTERINGS.Outfit;
  const name = LETTERINGS[font] ? font : 'Outfit';
  const href = `https://fonts.googleapis.com/css2?family=${name.replace(/ /g, '+')}:${slanted ? 'ital,wght@1,' : 'wght@'}${weight}&family=${urduFont.replace(/ /g, '+')}:wght@${urduWeight}&display=swap`;
  if (!askedFonts.has(href)) {
    askedFonts.set(href, new Promise((resolve) => {
      const link = Object.assign(document.createElement('link'), { rel: 'stylesheet', href, onload: resolve, onerror: resolve });
      document.head.append(link);
    }));
  }
  return askedFonts.get(href);
}
async function loadLettering(font, text) {
  await fontSheet(font);
  try { await document.fonts.load(fontFor(font, 40, isUrdu(text)), text || 'A'); } catch { /* the fallback font is used */ }
}

const glyphs = {};
function iconGlyph(icon) {
  if (!DESIGN_ICONS.includes(icon)) return '';
  if (!glyphs[icon]) {
    const i = Object.assign(document.createElement('i'), { className: `ph-fill ph-${icon}` });
    i.style.cssText = 'position:absolute;visibility:hidden';
    document.body.append(i);
    glyphs[icon] = getComputedStyle(i, '::before').content.replace(/["']/g, '').replace(/^(none|normal)$/, '');
    i.remove();
  }
  return glyphs[icon];
}

const artPictures = new Map();
function loadArt(src) {
  if (!artPictures.has(src)) {
    artPictures.set(src, new Promise((resolve) => {
      const img = new Image();
      if (/^https?:/.test(src)) img.crossOrigin = 'anonymous';
      img.onload = () => resolve(img);
      img.onerror = () => { artPictures.delete(src); resolve(null); };
      img.src = src;
    }));
  }
  return artPictures.get(src);
}

// Everything a drawing needs, loaded before it starts. artSrc: address of the picture of the design, if it has one.
async function designAssets(made, photo, artSrc) {
  const icon = made.design?.icon;
  const [art] = await Promise.all([
    artSrc ? loadArt(artSrc) : null,
    ...[made.name, made.message, made.design?.words].filter(Boolean).map(text => loadLettering(made.font.font, text)),
    icon && document.fonts.load('40px "Phosphor-Fill"', '\ue000').catch(() => {}),
  ]);
  return { photo, art };
}

// ---------- The print itself: what goes on the gift, without the gift. Units are millimeters. ----------
const DARK_INK = '#1c2340';
// White on dark gifts, dark on light ones. The paper in a frame is always white.
const inkOf = (made) => made.shape !== 'frame' && contrast('#ffffff', made.color.hex) > 3 ? '#ffffff' : DARK_INK;
// A frame has only a front, so its message goes there
const topWords = (made) => (made.shape === 'frame' && made.message) || made.design?.words || '';

// Text as large as possible inside a box, centered. Returns nothing.
function textIn(ctx, text, font, cx, cy, w, h, lines = 1) {
  const urdu = isUrdu(text);
  ctx.save();
  ctx.direction = urdu ? 'rtl' : 'ltr';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'alphabetic';
  ctx.font = fontFor(font, 100, urdu);
  const leading = urdu ? 1.9 : 1.22;
  const wrap = (width) => {
    const rows = [''];
    for (const word of text.split(' ')) {
      const next = rows.at(-1) ? `${rows.at(-1)} ${word}` : word;
      if (rows.at(-1) && ctx.measureText(next).width > width) rows.push(word); else rows[rows.length - 1] = next;
    }
    return rows;
  };
  // Try more lines until the letters stop getting bigger
  let best = null;
  for (let n = 1; n <= lines; n++) {
    const full = ctx.measureText(text).width;
    let rows = n === 1 ? [text] : wrap(full / n * 1.12);
    if (rows.length > lines) continue;
    const widest = Math.max(...rows.map(r => ctx.measureText(r).width), 1);
    const boxes = rows.map(r => ctx.measureText(r));
    const up = boxes[0].actualBoundingBoxAscent, down = boxes.at(-1).actualBoundingBoxDescent;
    const tall = up + down + (rows.length - 1) * 100 * leading;
    const size = Math.min(w / widest, h / tall);
    if (!best || size > best.size) best = { size, rows, up, tall };
  }
  ctx.translate(cx, cy);
  ctx.scale(best.size, best.size);
  best.rows.forEach((row, i) => ctx.fillText(row, 0, -best.tall / 2 + best.up + i * 100 * leading));
  ctx.restore();
}
function iconIn(ctx, icon, cx, cy, size) {
  const glyph = iconGlyph(icon);
  if (!glyph) return;
  ctx.save();
  ctx.translate(cx, cy);
  ctx.scale(size / 100, size / 100);
  ctx.font = '100px "Phosphor-Fill"';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(glyph, 0, 0);
  ctx.restore();
}

// Where the photo sits: [x, y, width, height] in millimeters
function photoWindow(made) {
  const [W, H] = made.print;
  if (made.shape === 'round') return [0, 0, W, H];
  const text = (made.name ? 0.17 : 0) + (topWords(made) || made.design?.icon ? 0.1 : 0);
  return [0, 0, W, H * (1 - text)];
}
const coverScale = (photo, [, , w, h], turn) => {
  // A photo on its side covers the window with its other edge
  const side = Math.abs(Math.sin(turn * Math.PI / 180)) > 0.7;
  return Math.max(w / (side ? photo.height : photo.width), h / (side ? photo.width : photo.height));
};
// Dots per inch of the photo on the finished gift. size: the width and height of the original photo.
function printQuality(made, size) {
  const scale = coverScale(size, photoWindow(made), made.place.turn) * made.place.zoom;
  return 25.4 / scale;
}

function drawPhoto(ctx, made, photo) {
  const box = photoWindow(made);
  const [x, y, w, h] = box;
  const { place } = made;
  ctx.save();
  ctx.beginPath();
  if (made.shape === 'round') ctx.arc(w / 2, h / 2, Math.min(w, h) / 2, 0, Math.PI * 2); else ctx.roundRect(x, y, w, h, made.shape === 'frame' ? 0 : w * 0.05);
  ctx.clip();
  ctx.translate(x + w / 2 + place.x * w, y + h / 2 + place.y * h);
  ctx.rotate(place.turn * Math.PI / 180);
  const scale = coverScale(photo, box, place.turn) * place.zoom;
  ctx.scale(scale, scale);
  ctx.imageSmoothingQuality = 'high';
  ctx.drawImage(photo, -photo.width / 2, -photo.height / 2);
  ctx.restore();
}

function drawFront(ctx, made, { photo, art }) {
  const [W, H] = made.print;
  const { design, name } = made;
  const font = made.font.font;
  const words = topWords(made);
  const icon = design?.icon || '';
  const picture = (x, y, w, h) => { const s = Math.min(w / art.width, h / art.height); ctx.drawImage(art, x + (w - art.width * s) / 2, y + (h - art.height * s) / 2, art.width * s, art.height * s); };
  ctx.fillStyle = inkOf(made);
  if (made.shape === 'pen') return textIn(ctx, name, font, W / 2, H / 2, W * 0.94, H * 0.8);

  if (made.photo && photo) {
    drawPhoto(ctx, made, photo);
    if (made.shape === 'round') {
      if (!name) return;
      // A band in the color of the keyring keeps the name readable on any photo
      ctx.save();
      ctx.beginPath(); ctx.arc(W / 2, H / 2, Math.min(W, H) / 2, 0, Math.PI * 2); ctx.clip();
      const ink = ctx.fillStyle;
      ctx.fillStyle = made.color.hex; ctx.fillRect(0, H * 0.68, W, H * 0.32);
      ctx.fillStyle = ink; textIn(ctx, name, font, W / 2, H * 0.79, W * 0.66, H * 0.15);
      ctx.restore();
      return;
    }
    const [, , , ph] = photoWindow(made);
    let y = ph;
    if (words || icon) {
      const size = H * 0.055;
      if (words) {
        textIn(ctx, words, font, W / 2, y + H * 0.055, W * 0.66, size);
        if (icon) [0.08, 0.92].forEach(x => iconIn(ctx, icon, W * x, y + H * 0.055, size * 1.2));
      } else iconIn(ctx, icon, W / 2, y + H * 0.055, size * 1.35);
      y += H * 0.1;
    }
    if (name) textIn(ctx, name, font, W / 2, y + H * 0.095, W * 0.94, H * 0.14);
    return;
  }
  // No photo: the design is large and the name is the main thing
  const inner = made.shape === 'round' ? 0.7 : 0.94;
  const top = art || icon;
  const parts = [top && 0.36, words && 0.12, name && 0.3].filter(Boolean);
  let y = H * (1 - parts.reduce((a, b) => a + b, 0) * (made.shape === 'round' ? 0.86 : 1)) / 2;
  const row = (share) => { const h = H * share * (made.shape === 'round' ? 0.86 : 1); y += h; return [y - h / 2, h]; };
  if (top) { const [cy, h] = row(0.36); if (art) picture(W * 0.1, cy - h * 0.46, W * 0.8, h * 0.92); else iconIn(ctx, icon, W / 2, cy, h * 0.88); }
  if (words) { const [cy, h] = row(0.12); textIn(ctx, words, font, W / 2, cy, W * inner * 0.8, h * 0.66); }
  if (name) { const [cy, h] = row(0.3); textIn(ctx, name, font, W / 2, cy, W * inner, h * 0.72); }
}
// The back of the gift. A pen has its box instead: always black, with white words.
const backSize = (made) => made.shape === 'pen' ? made.box || PEN_BOX : made.print;
function drawBack(ctx, made) {
  const [W, H] = backSize(made);
  if (!made.message) return;
  if (made.shape === 'pen') {
    ctx.fillStyle = '#ffffff';
    return textIn(ctx, made.message, made.font.font, W / 2, H / 2, W * 0.76, H * (letters(made.message) > 24 ? 0.66 : 0.36), 3);
  }
  ctx.fillStyle = inkOf(made);
  const icon = made.design?.icon;
  if (icon) iconIn(ctx, icon, W / 2, H * 0.2, H * 0.15);
  textIn(ctx, made.message, made.font.font, W / 2, H * (icon ? 0.56 : 0.5), W * (made.shape === 'round' ? 0.66 : 0.86), H * 0.42, 5);
}
const hasBack = (made) => Boolean(made.message) && made.shape !== 'frame';

// Only the print, with a see-through background. 300 dots per inch.
function printFile(made, assets, side = 'front', dpi = 300) {
  const [W, H] = side === 'back' ? backSize(made) : made.print;
  const k = dpi / 25.4;
  const canvas = Object.assign(document.createElement('canvas'), { width: Math.round(W * k), height: Math.round(H * k) });
  const ctx = canvas.getContext('2d');
  ctx.scale(k, k);
  (side === 'back' ? drawBack : drawFront)(ctx, made, assets);
  return canvas;
}

// ---------- The gift ----------
const VIEW = { pen: [1000, 640], mug: [1000, 900], round: [1000, 910], frame: [1000, 860] };
const shade = (hex, share) => mix(hex, share < 0 ? '#000000' : '#ffffff', Math.abs(share));
function sweep(ctx, x0, y0, x1, y1, stops) {
  const g = ctx.createLinearGradient(x0, y0, x1, y1);
  stops.forEach(([at, color]) => g.addColorStop(at, color));
  return g;
}
const CHROME = [[0, '#8d95a5'], [0.18, '#f4f6fa'], [0.36, '#b7becb'], [0.55, '#ffffff'], [0.8, '#8a92a3'], [1, '#6c7485']];

// The pen lies with its tip on the left: metal tip, two thin rings, the name, a slanted ring with the clip, a soft end
function penBody(ctx, hex, x, y, length, r) {
  const at = (share) => x + share * length;
  const across = (stops) => sweep(ctx, 0, y - r, 0, y + r, stops);
  const barrel = across([[0, shade(hex, -0.12)], [0.16, shade(hex, 0.13)], [0.34, shade(hex, 0.2)], [0.55, hex], [0.82, shade(hex, -0.22)], [1, shade(hex, -0.42)]]);
  const chrome = across(CHROME);
  const part = (fill, draw) => { ctx.fillStyle = fill; ctx.beginPath(); draw(); ctx.closePath(); ctx.fill(); };
  part(chrome, () => { ctx.moveTo(at(0), y - r * 0.12); ctx.quadraticCurveTo(at(0.06), y - r * 0.62, at(0.125), y - r * 0.86); ctx.lineTo(at(0.125), y + r * 0.86); ctx.quadraticCurveTo(at(0.06), y + r * 0.62, at(0), y + r * 0.12); });
  part(barrel, () => { ctx.moveTo(at(0.12), y - r * 0.88); ctx.quadraticCurveTo(at(0.2), y - r, at(0.3), y - r); ctx.lineTo(at(0.83), y - r); ctx.lineTo(at(0.79), y + r); ctx.lineTo(at(0.3), y + r); ctx.quadraticCurveTo(at(0.2), y + r, at(0.12), y + r * 0.88); });
  for (const ring of [0.268, 0.298]) part(chrome, () => ctx.rect(at(ring), y - r, length * 0.009, r * 2));
  part(across([[0, '#5d6678'], [0.2, '#eef1f6'], [0.42, '#9aa3b4'], [0.6, '#f7f9fc'], [1, '#59627a']]), () => { ctx.moveTo(at(0.822), y - r); ctx.lineTo(at(0.885), y - r); ctx.lineTo(at(0.868), y + r); ctx.lineTo(at(0.782), y + r); });
  part(barrel, () => { ctx.moveTo(at(0.885), y - r); ctx.quadraticCurveTo(at(0.95), y - r * 0.98, at(0.975), y - r * 0.8); ctx.lineTo(at(0.975), y + r * 0.8); ctx.quadraticCurveTo(at(0.95), y + r * 0.98, at(0.868), y + r); });
  part('#23262e', () => ctx.roundRect(at(0.973), y - r * 0.68, length * 0.027, r * 1.36, [0, r * 0.6, r * 0.6, 0]));
  // Clip
  part(sweep(ctx, 0, y - r * 1.7, 0, y - r * 0.9, CHROME), () => { ctx.moveTo(at(0.6), y - r * 1.02); ctx.lineTo(at(0.83), y - r * 1.62); ctx.quadraticCurveTo(at(0.862), y - r * 1.66, at(0.866), y - r); ctx.lineTo(at(0.835), y - r); ctx.lineTo(at(0.61), y - r * 0.86); });
}
function penName(ctx, made, cx, cy, w, h) {
  if (!made.name) return;
  ctx.fillStyle = inkOf(made);
  textIn(ctx, made.name, made.font.font, cx, cy, w, h);
}
// The soft shadow under a gift. Safari has no canvas filter, so the shape is drawn far outside and only its shadow falls on the canvas.
function softShadow(ctx, blur, strength, shape) {
  const far = 5000;
  const at = ctx.getTransform();
  ctx.save();
  ctx.setTransform(at.a, at.b, at.c, at.d, at.e - far, at.f);
  ctx.shadowColor = `rgba(15, 26, 61, ${strength})`;
  ctx.shadowBlur = blur * 2;
  ctx.shadowOffsetX = far;
  ctx.fillStyle = '#000000';
  ctx.beginPath(); shape(); ctx.fill();
  ctx.restore();
}

function drawPen(ctx, made, assets, side) {
  if (side === 'back') return drawPenBox(ctx, made);
  const hex = made.color.hex;
  // The whole pen
  ctx.save();
  ctx.translate(500, 160);
  ctx.rotate(-0.09);
  softShadow(ctx, 14, 0.26, () => ctx.rect(-400, 30, 830, 24));
  penBody(ctx, hex, -465, 0, 930, 31);
  penName(ctx, made, 30, 1, 350, 32);
  ctx.restore();
  // The name from close by
  const y = 445, r = 112;
  ctx.save();
  ctx.beginPath(); ctx.roundRect(30, y - r, 940, r * 2, 26); ctx.clip();
  ctx.fillStyle = sweep(ctx, 0, y - r, 0, y + r, [[0, shade(hex, -0.1)], [0.2, shade(hex, 0.12)], [0.36, shade(hex, 0.18)], [0.6, hex], [1, shade(hex, -0.32)]]);
  ctx.fillRect(30, y - r, 940, r * 2);
  penName(ctx, made, 500, y, 840, 116);
  ctx.restore();
}
function drawPenBox(ctx, made) {
  const [W, H] = backSize(made);
  const k = Math.min(900 / W, 400 / H);
  const w = W * k, h = H * k;
  ctx.save();
  ctx.translate(500, 320);
  ctx.rotate(-0.05);
  softShadow(ctx, 18, 0.36, () => ctx.rect(-w / 2 + 10, -h / 2 + 26, w - 20, h));
  ctx.fillStyle = sweep(ctx, -w / 2, -h / 2, w / 2, h / 2, [[0, '#33353b'], [0.45, '#26282d'], [1, '#1b1c21']]);
  ctx.beginPath(); ctx.roundRect(-w / 2, -h / 2, w, h, 5); ctx.fill();
  // The edge of the lid
  ctx.fillStyle = 'rgba(255, 255, 255, 0.1)'; ctx.fillRect(-w / 2, -h / 2, w, 3);
  ctx.fillStyle = 'rgba(8, 9, 14, 0.5)'; ctx.fillRect(-w / 2, h / 2 - 9, w, 9);
  ctx.translate(-w / 2, -h / 2); ctx.scale(k, k);
  drawBack(ctx, made);
  ctx.restore();
}

function drawMug(ctx, made, assets, side) {
  const hex = made.color.hex;
  const back = side === 'back';
  const cx = back ? 545 : 455, R = 285, top = 130, bottom = 742, tilt = 40;
  // The mug is 82 mm wide: this turns millimeters on its side into pixels
  const mm = R / 41;
  softShadow(ctx, 18, 0.26, () => ctx.ellipse(cx, bottom + 34, R * 1.02, 34, 0, 0, Math.PI * 2));

  // Handle
  const d = back ? -1 : 1;
  const hx = cx + d * (R - 14);
  const handle = (width, color) => {
    ctx.strokeStyle = color; ctx.lineWidth = width; ctx.lineCap = 'round';
    ctx.beginPath(); ctx.moveTo(hx, 268); ctx.bezierCurveTo(hx + d * 212, 236, hx + d * 204, 590, hx - d * 4, 604); ctx.stroke();
  };
  handle(66, shade(hex, -0.3)); handle(56, shade(hex, -0.1)); handle(26, shade(hex, 0.16));

  const body = () => { ctx.beginPath(); ctx.moveTo(cx - R, top); ctx.lineTo(cx - R, bottom - 24); ctx.bezierCurveTo(cx - R, bottom + tilt * 0.9, cx + R, bottom + tilt * 0.9, cx + R, bottom - 24); ctx.lineTo(cx + R, top); ctx.ellipse(cx, top, R, tilt, 0, 0, Math.PI); ctx.closePath(); };
  ctx.fillStyle = hex; body(); ctx.fill();

  // The print follows the round side of the mug, one thin strip at a time
  const [W, H] = made.print;
  const flat = printFile(made, assets, side, 25.4 * mm * 1.25);
  const kx = flat.width / W;
  const from = Math.max(-R + 2, Math.floor(R * Math.sin(-Math.min(W / 2 / 41, 1.5)))), to = -from;
  const midY = (top + tilt + bottom) / 2 - H * mm / 2 + 2;
  ctx.save(); body(); ctx.clip();
  for (let x = from; x < to; x++) {
    const u0 = (Math.asin(x / R) * 41 + W / 2) * kx, u1 = (Math.asin(Math.min(1, (x + 1) / R)) * 41 + W / 2) * kx;
    const drop = tilt * (Math.sqrt(1 - (x / R) ** 2) - 1) * 0.8;
    if (u1 > 0 && u0 < flat.width) ctx.drawImage(flat, Math.max(0, u0), 0, Math.max(0.5, u1 - Math.max(0, u0)), flat.height, cx + x, midY + drop, 1.6, H * mm);
  }
  ctx.restore();

  // Light and shadow over the mug and the print
  const dark = brightness(hex) < 0.15;
  ctx.fillStyle = sweep(ctx, cx - R, 0, cx + R, 0, [[0, 'rgba(12, 18, 45, 0.34)'], [0.12, 'rgba(12, 18, 45, 0.1)'], [0.2, `rgba(255, 255, 255, ${dark ? 0.2 : 0.42})`], [0.29, 'rgba(255, 255, 255, 0.04)'], [0.6, 'rgba(12, 18, 45, 0)'], [0.86, 'rgba(12, 18, 45, 0.14)'], [1, 'rgba(12, 18, 45, 0.4)']]);
  body(); ctx.fill();

  // Rim and inside
  ctx.fillStyle = shade(hex, dark ? 0.22 : -0.06); ctx.beginPath(); ctx.ellipse(cx, top, R, tilt, 0, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = sweep(ctx, cx - R, 0, cx + R, 0, [[0, shade(hex, -0.42)], [0.5, shade(hex, -0.24)], [1, shade(hex, -0.12)]]);
  ctx.beginPath(); ctx.ellipse(cx, top + 3, R - 13, tilt - 8, 0, 0, Math.PI * 2); ctx.fill();
}

function drawRound(ctx, made, assets, side) {
  const hex = made.color.hex;
  const cx = 500, cy = 500, R = 318;
  softShadow(ctx, 20, 0.28, () => ctx.ellipse(cx, cy + 26, R, R, 0, 0, Math.PI * 2));
  // Split ring and loop
  ctx.lineWidth = 20; ctx.strokeStyle = sweep(ctx, 420, 0, 580, 130, CHROME); ctx.beginPath(); ctx.arc(cx, 92, 74, 0, Math.PI * 2); ctx.stroke();
  ctx.lineWidth = 16; ctx.strokeStyle = sweep(ctx, 470, 140, 530, 200, CHROME); ctx.beginPath(); ctx.ellipse(cx, 178, 20, 34, 0, 0, Math.PI * 2); ctx.stroke();
  ctx.fillStyle = sweep(ctx, cx - R, cy - R, cx + R, cy + R, CHROME); ctx.beginPath(); ctx.arc(cx, cy, R, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = hex; ctx.beginPath(); ctx.arc(cx, cy, R - 22, 0, Math.PI * 2); ctx.fill();
  const r = R - 34;
  const [W, H] = made.print;
  const k = 2 * r / Math.max(W, H);
  ctx.save(); ctx.translate(cx - W * k / 2, cy - H * k / 2); ctx.scale(k, k); (side === 'back' ? drawBack : drawFront)(ctx, made, assets); ctx.restore();
  ctx.fillStyle = sweep(ctx, cx - R, cy - R, cx + R, cy + R, [[0, 'rgba(255, 255, 255, 0.26)'], [0.4, 'rgba(255, 255, 255, 0)'], [1, 'rgba(12, 18, 45, 0.12)']]);
  ctx.beginPath(); ctx.arc(cx, cy, R - 22, 0, Math.PI * 2); ctx.fill();
}

function drawFrame(ctx, made, assets) {
  const hex = made.color.hex;
  const [W, H] = made.print;
  const k = Math.min(820 / W, 690 / H);
  const w = W * k, h = H * k, x = 500 - w / 2, y = 425 - h / 2, b = 34;
  softShadow(ctx, 20, 0.3, () => ctx.rect(x - b + 8, y - b + 26, w + b * 2 - 16, h + b * 2));
  ctx.fillStyle = sweep(ctx, x - b, y - b, x + w + b, y + h + b, [[0, shade(hex, 0.18)], [0.5, hex], [1, shade(hex, -0.28)]]);
  ctx.beginPath(); ctx.roundRect(x - b, y - b, w + b * 2, h + b * 2, 8); ctx.fill();
  // The paper inside is white, whatever the color of the frame
  ctx.fillStyle = '#ffffff'; ctx.fillRect(x, y, w, h);
  ctx.save(); ctx.translate(x, y); ctx.scale(k, k); drawFront(ctx, made, assets); ctx.restore();
}

// Draws the gift on a canvas. Returns the drawing scale and the photo window, for moving the photo with a finger.
function drawGift(canvas, made, assets, side = 'front') {
  const [w, h] = VIEW[made.shape];
  const wide = Math.min(1400, Math.max(320, Math.round((canvas.clientWidth || 500) * Math.min(2, window.devicePixelRatio || 1))));
  canvas.width = wide;
  canvas.height = Math.round(wide * h / w);
  const ctx = canvas.getContext('2d');
  ctx.scale(wide / w, wide / w);
  ({ pen: drawPen, mug: drawMug, round: drawRound, frame: drawFrame })[made.shape](ctx, made, assets, side);
}
// How many millimeters on the gift one pixel of the drawing is
function millimeters(made) {
  const [W, H] = made.print;
  if (made.shape === 'mug') return 41 / 285;
  if (made.shape === 'round') return Math.max(W, H) / 568;
  return 1 / Math.min(820 / W, 690 / H);
}
const drawingWidth = (made) => VIEW[made.shape][0];
