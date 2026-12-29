// The top of the page, the header, "Try a name", the studio photos and the other small moments of the website.
// The movements themselves are in js/motion.js, their look is in css/site.css.

// ---------- Top of the page ----------
const hero = byId('hero');
let titleShown = DEFAULT_WEBSITE.texts.hero_title;
let wordTimer;
function drawHero() {
  const text = fillText(website.texts.hero_title, website);
  if (text !== titleShown) { byId('hero-title').innerHTML = heroTitle(text); titleShown = text; }
  byId('hero-title').hidden = !text;
  const flowers = [findGift('blue-tulips'), ...content.products.filter(p => p.category_id === 'flowers')].find(p => p?.photos.length);
  byId('hero-one').hidden = !flowers;
  if (flowers) { byId('hero-one').href = `/gift/${flowers.id}`; setPicture(byId('hero-one').querySelector('img'), flowers.photos[0], 480); }
  const mug = findGift('name-mug') || content.products.find(p => p.custom);
  byId('hero-two').href = mug ? `/gift/${mug.id}` : '#customize';
  setPicture(byId('hero-two').querySelector('img'), content.site.mug, 480);
  fitRibbon();
}
// The ribbon is as long as the word above it
function fitRibbon() {
  const word = hero.querySelector('.words .on');
  if (word?.offsetWidth) hero.querySelector('.ribbon-line').style.setProperty('--long', (word.offsetWidth / word.parentElement.offsetWidth).toFixed(3));
}
document.fonts?.ready.then(fitRibbon);
new ResizeObserver(fitRibbon).observe(byId('hero-title'));

// The words go round once and end on the first one
function turnWords(step = 1) {
  clearTimeout(wordTimer);
  if (calm.matches || step > HERO_WORDS.length) return;
  wordTimer = setTimeout(() => {
    if (document.hidden || hero.classList.contains('asleep') || !hero.offsetWidth) return turnWords(step);
    const words = [...hero.querySelectorAll('.words > span')];
    if (!words.length) return;
    words.forEach((w, i) => { w.classList.toggle('gone', w.classList.contains('on')); w.classList.toggle('on', i === step % words.length); });
    fitRibbon();
    turnWords(step + 1);
  }, step === 1 ? 3000 : 2300);
}
turnWords();

// The pieces come in once. Coming back from the shop does not play it again.
setTimeout(() => hero.classList.add('arrived'), 2200);
// Nothing floats while the top of the page is not on the screen
onScreen(hero, (on) => hero.classList.toggle('asleep', !on), { again: true, margin: '0px' });

// The pictures follow the mouse a little, each at its own distance
if (finePointer) {
  const layers = [...hero.querySelectorAll('[data-depth]')];
  const move = (el, s) => { el.style.translate = s ? `${s.x.toFixed(2)}px ${s.y.toFixed(2)}px` : ''; };
  hero.addEventListener('pointermove', (e) => {
    if (calm.matches || e.pointerType !== 'mouse') return;
    const at = hero.getBoundingClientRect();
    const x = (e.clientX - at.x) / at.width * 2 - 1;
    const y = (e.clientY - at.y) / at.height * 2 - 1;
    layers.forEach(el => springTo(el, x * el.dataset.depth, y * el.dataset.depth * 0.7, move));
  }, { passive: true });
  hero.addEventListener('pointerleave', () => layers.forEach(el => springTo(el, 0, 0, move)));
}

// ---------- Header: smaller after scrolling, and it shows which part of the page you are in ----------
onScreen(byId('page-top'), (on) => document.querySelector('.site-head').classList.toggle('stuck', !on), { again: true, margin: '0px' });
const partLinks = ['customize', 'how'].map(id => [byId(id), document.querySelector(`.nav-links a[href="#${id}"]`)]);
const partWatch = new IntersectionObserver((list) => list.forEach(({ target, isIntersecting }) => {
  partLinks.find(([part]) => part === target)[1].toggleAttribute('aria-current', isIntersecting);
}), { rootMargin: '-45% 0px -54% 0px' });
partLinks.forEach(([part]) => partWatch.observe(part));

// ---------- Search: words to start with, only those that find something ----------
function drawSearchWords() {
  const words = ['Chocolate', 'Name mug', 'Bouquet', 'Keyring', 'Gift box', 'Money', 'Teddy', 'Birthday', 'Basket'].filter(w => content.products.some(p => giftMatches(p, w))).slice(0, 7);
  byId('search-words').innerHTML = words.map((w, i) => `<button type="button" class="chip" style="--i:${i}" data-action="searchWord" data-arg="${w}">${w}</button>`).join('');
}
function searchWord(word) { byId('site-search-text').value = word; siteSearch(); }

// ---------- Try a name: the real drawing of the gift, before the customer opens the designer ----------
const TRY_CARD = { shape: 'frame', print: [148, 105], any_color: false, name_max: 18, message_max: 0, photo: false, colors: [{ name: 'Pink', hex: '#f2bccd' }], fonts: [{ name: 'Handwriting', font: 'Dancing Script' }], designs: [{ name: 'Card', icon: 'heart', words: 'For you' }], extras: [] };
const trying = { on: '', side: 'front', ready: false, turn: 0 };
const tryGifts = () => [
  ...['name-mug', 'metallic-pen'].map(findGift).filter(p => p?.custom && !soldOut(p)).map(p => ({ id: p.id, name: { mug: 'Mug', pen: 'Pen' }[p.custom.shape] || p.name, custom: p.custom })),
  { id: 'card', name: 'Card', custom: TRY_CARD },
];
function drawTry() {
  const gifts = tryGifts();
  byId('try').hidden = false;
  if (!gifts.some(g => g.id === trying.on)) { trying.on = gifts[0].id; trying.side = 'front'; }
  byId('try-tabs').innerHTML = gifts.map(g => `<button type="button" class="chip" data-action="tryGift" data-arg="${g.id}" aria-pressed="${g.id === trying.on}">${escapeHtml(g.name)}</button>`).join('');
  glidePill(byId('try-tabs'));
  const { custom } = gifts.find(g => g.id === trying.on);
  const sides = custom.shape !== 'frame' && custom.message_max > 0;
  byId('try-sides').hidden = !sides;
  byId('try-sides').innerHTML = sides ? ['front', 'back'].map(s => `<button type="button" data-action="trySide" data-arg="${s}" aria-pressed="${trying.side === s}">${sideName(custom, s)}</button>`).join('') : '';
  if (sides) glidePill(byId('try-sides'));
  paintTry('');
}
async function paintTry(how) {
  if (!trying.ready) return;
  const now = ++trying.turn;
  const { custom, name: gift } = tryGifts().find(g => g.id === trying.on);
  const typed = cleanLine(byId('try-name').value);
  const name = CAN_PRINT.test(typed) ? typed : '';
  const made = finishDesign(custom, { name: name || 'Your Name', message: 'Your own words', extras: {}, ...(custom.shape === 'mug' && { design: 'Graduation' }) });
  const canvas = byId('try-canvas');
  const loading = designAssets(made, null, artOf(made));
  // Slow internet: show the gift right away, the right letters and the icon follow
  if (!await Promise.race([loading, pause(300)]) && now === trying.turn) {
    drawGift(canvas, { ...made, design: made.design && { ...made.design, icon: '' } }, { photo: null, art: null }, trying.side);
    canvas.dataset.drawn = '1';
    how = 'soft';
  }
  const assets = await loading;
  if (now !== trying.turn) return;
  if (how === 'soft') softCanvas(canvas);
  drawGift(canvas, made, assets, trying.side);
  canvas.dataset.drawn = '1';
  if (how === 'turn') turnCanvas(canvas, trying.side === 'back' ? 1 : -1);
  canvas.setAttribute('aria-label', `Preview: ${gift} with the name ${name || 'Your Name'}`);
}
function tryGift(id) { trying.on = id; trying.side = 'front'; drawTry(); byId('try-tabs').querySelector('[aria-pressed="true"]').focus({ preventScroll: true }); paintTry('soft'); }
function trySide(side) {
  if (trying.side === side) return;
  trying.side = side;
  byId('try-sides').querySelectorAll('button').forEach(b => b.setAttribute('aria-pressed', String(b.dataset.arg === side)));
  glidePill(byId('try-sides'));
  paintTry('turn');
}
function tryName(el) {
  byId('try-error').textContent = CAN_PRINT.test(el.value) ? '' : 'Use English or Urdu letters, numbers and simple signs. No emojis.';
  if (trying.side === 'back') return trySide('front');
  paintTry('soft');
}
function tryNext() {
  const input = byId('try-name');
  const name = cleanLine(input.value);
  if (!name || !CAN_PRINT.test(name)) {
    byId('try-error').textContent = name ? 'Use English or Urdu letters, numbers and simple signs. No emojis.' : 'Write the name first.';
    shake(input);
    input.focus();
    return;
  }
  if (trying.on !== 'card') {
    openDesigner(trying.on);
    work.pick.name = name;
    if (work.step) drawStep();
    paint();
    return;
  }
  addToCart(null, 'Printing Cards');
  const card = cart.find(i => i.id === null && i.name === 'Printing Cards');
  if (card && !card.message) { card.message = `Name on the card: ${name}`; saveCart(); }
  openCart();
}
// The drawing and its letters load when the customer comes near
onScreen(byId('try'), () => { trying.ready = true; paintTry(''); }, { margin: '300px 0px' });

// ---------- From our studio: real gifts seen from near, until there are reviews ----------
const STUDIO = [['ribbon-roses', 'Satin ribbon roses'], ['white-gift-box', 'Boxed and tied with a ribbon'], ['blue-tulips', 'Pipe cleaner flowers'], ['chocolate-bouquet', 'A wrapped chocolate bouquet']];
function drawStudio() {
  const found = STUDIO.map(([id, words]) => [findGift(id), words]).filter(([p]) => p && picture(p.photos.at(-1)));
  byId('studio-grid').innerHTML = found.map(([p, words]) => {
    const pic = picture(p.photos.at(-1));
    return `<figure><a href="/gift/${p.id}" class="soft"><img src="${escapeHtml(pictureAt(pic, 800))}" alt="${escapeHtml(pic.alt)}" width="800" height="1000" loading="lazy" decoding="async"></a><figcaption>${words}</figcaption></figure>`;
  }).join('');
  softPhotos(byId('studio-grid'));
  byId('studio').hidden = !found.length || !document.querySelector('.testimonials-slider').hidden;
}

// ---------- After the page is drawn ----------
function homeMoments() {
  drawHero(); drawSearchWords(); drawTry(); drawStudio();
  document.querySelectorAll('#home .head').forEach(reveal);
  ['cats', 'popular-list', 'designs', 'studio-grid', 'faq-list'].forEach(id => reveal(byId(id)));
  ['.tags', '.custom-grid', '.methods'].forEach(q => reveal(document.querySelector(`#home ${q}`)));
  // An offer gets one soft beat the first time it is seen
  document.querySelectorAll('.event-deal').forEach(beatOnce);
}
const beaten = new Set();
function beatOnce(el) {
  if (beaten.has(el.textContent)) return;
  onScreen(el, () => {
    if (beaten.has(el.textContent) || calm.matches) return;
    beaten.add(el.textContent);
    el.animate([{ scale: 1 }, { scale: 1.045, offset: 0.4 }, { scale: 1 }], { duration: 650, delay: 350, easing: 'ease-in-out' });
  });
}
onScreen(byId('how-steps'), () => byId('how-steps').classList.add('go'), { margin: '0px 0px -25% 0px' });
onScreen(byId('route'), () => byId('route').classList.add('go'), { margin: '0px 0px -15% 0px' });

// ---------- Gift cards: the second photo, only when a mouse asks for it ----------
if (finePointer) document.addEventListener('pointerover', (e) => {
  const link = e.target.closest?.('.gift-link[data-second]');
  const box = link?.querySelector('.gift-photo');
  if (!box || box.querySelector('.second')) return;
  const img = Object.assign(new Image(), { className: 'second', alt: '', decoding: 'async' });
  img.onload = () => img.classList.add('in');
  img.src = link.dataset.second;
  box.append(img);
}, { passive: true });

// ---------- A short message at the bottom ----------
let noteTimer;
function note(text, button = '') {
  const box = byId('toast');
  clearTimeout(noteTimer);
  box.innerHTML = `<i class="ph-fill ph-heart" aria-hidden="true"></i><span>${escapeHtml(text)}</span>${button}`;
  box.hidden = false;
  if (!calm.matches) box.animate([{ opacity: 0, translate: '0 14px' }, { opacity: 1, translate: '0 0' }], { duration: 280, easing: SOFT });
  noteTimer = setTimeout(() => { box.hidden = true; }, 4000);
}

// ---------- WhatsApp: a soft ring now and then, at most three times, and never again after a tap ----------
let rings = 0;
const ringer = setInterval(() => {
  if (document.hidden || calm.matches || document.querySelector('.modal-overlay.active')) return;
  document.querySelectorAll('.nav-links .btn, .phone-bar .wa').forEach(b => { b.classList.remove('calling'); void b.offsetWidth; b.classList.add('calling'); });
  if (++rings === 3) clearInterval(ringer);
}, 25000);
document.addEventListener('click', (e) => { if (e.target.closest('[data-whatsapp], a[href*="wa.me"]')) clearInterval(ringer); });
