// Small movements, used by the website and the admin panel. The look of each one is in css/site.css under MOTION.
// People who asked their device for less movement get the same result without the movement.

const calm = window.matchMedia('(prefers-reduced-motion: reduce)');
const finePointer = window.matchMedia('(hover: hover) and (pointer: fine)').matches;
const pause = (ms) => new Promise(done => setTimeout(done, ms));

// ---------- Springs: one loop for all of them, and it stops when nothing moves ----------
const springs = new Map();
let springFrame = 0;
let springTime = 0;
function springTo(el, x, y, write, fade = 1) {
  const s = springs.get(el) || { x: 0, y: 0, vx: 0, vy: 0 };
  Object.assign(s, { tx: x, ty: y, write, fade, rest: false });
  springs.set(el, s);
  if (!springFrame) { springTime = performance.now(); springFrame = requestAnimationFrame(springStep); }
}
function springStep(now) {
  // Small equal steps, so a slow screen gets the same movement as a fast one
  const steps = Math.max(1, Math.min(8, Math.round((now - springTime) / 4)));
  springTime = now;
  let moving = false;
  springs.forEach((s, el) => {
    if (s.rest) return;
    for (let i = 0; i < steps; i++) {
      s.vx += ((s.tx - s.x) * 190 - s.vx * 19) * 0.004;
      s.vy += ((s.ty - s.y) * 190 - s.vy * 19) * 0.004;
      s.x += s.vx * 0.004;
      s.y += s.vy * 0.004;
      s.tx *= s.fade;
      s.ty *= s.fade;
    }
    const still = Math.abs(s.x - s.tx) + Math.abs(s.y - s.ty) < 0.02 && Math.abs(s.vx) + Math.abs(s.vy) < 0.2;
    const home = still && Math.abs(s.tx) + Math.abs(s.ty) < 0.02;
    s.write(el, home ? null : s);
    if (home || !el.isConnected) springs.delete(el);
    else if (still) s.rest = true; // stays where it is until it gets a new place
    else moving = true;
  });
  springFrame = moving ? requestAnimationFrame(springStep) : 0;
}

// ---------- Magnetic button and velocity tilt: only with a mouse ----------
const MAGNETIC = '.box-ctas .btn-primary, .more .btn-primary, .c-mug .btn-primary, .g-actions .btn-primary, .event-btn';
const limit = (n, most) => Math.max(-most, Math.min(most, n));
const pull = (el, s) => { el.style.translate = s ? `${s.x.toFixed(2)}px ${s.y.toFixed(2)}px` : ''; };
const tilt = (el, s) => { el.style.transform = s ? `perspective(900px) rotateX(${s.y.toFixed(2)}deg) rotateY(${s.x.toFixed(2)}deg)` : ''; };

if (finePointer) {
  let magnet = null;
  let last = null;
  document.addEventListener('pointermove', (e) => {
    if (calm.matches || e.pointerType !== 'mouse') return;
    const button = e.target.closest?.(MAGNETIC);
    if (magnet && magnet !== button) springTo(magnet, 0, 0, pull);
    magnet = button && !button.disabled ? button : null;
    if (magnet) {
      const at = magnet.getBoundingClientRect();
      const s = springs.get(magnet) || { x: 0, y: 0 };
      springTo(magnet, limit((e.clientX - at.x + s.x - at.width / 2) * 0.16, 9), limit((e.clientY - at.y + s.y - at.height / 2) * 0.22, 6), pull);
    }
    // The faster the mouse crosses a photo, the more the photo leans. Then it comes back by itself.
    const photo = e.target.closest?.('.gift-link')?.querySelector('.gift-photo');
    if (photo && last?.photo === photo) {
      const time = Math.max(4, e.timeStamp - last.time);
      springTo(photo, limit((e.clientX - last.x) / time * 7, 7), limit((last.y - e.clientY) / time * 7, 7), tilt, 0.975);
    }
    last = { photo, x: e.clientX, y: e.clientY, time: e.timeStamp };
  }, { passive: true });
  document.documentElement.addEventListener('pointerleave', () => { if (magnet) springTo(magnet, 0, 0, pull); magnet = null; });
}

// ---------- Tab pill glide ----------
// The pill goes from the last chosen tab to the new one, also when the tabs were drawn again in between
const pillPlaces = new Map();
const pillWatch = new ResizeObserver(list => list.forEach(({ target }) => glidePill(target, false)));
// The letters arrive after the first paint and change the width of the buttons
const placePills = () => document.querySelectorAll('.has-pill').forEach(box => glidePill(box, false));
document.fonts?.ready.then(placePills);
document.fonts?.addEventListener('loadingdone', placePills);

function glidePill(box, move = true) {
  const tab = box?.querySelector('[aria-pressed="true"], [aria-current]');
  if (!box || !box.offsetWidth) { if (box) pillWatch.observe(box); return; }
  let pill = box.querySelector(':scope > .pill');
  if (!tab) { pill?.remove(); box.classList.remove('has-pill'); return; }
  if (!pill) {
    pill = document.createElement(box.tagName === 'OL' ? 'li' : 'span');
    pill.className = 'pill';
    pill.setAttribute('aria-hidden', 'true');
    box.append(pill);
  }
  box.classList.add('has-pill');
  pillWatch.observe(box);
  const key = box.id || box.className.split(' ')[0];
  const from = pillPlaces.get(key);
  const to = { transform: `translate(${tab.offsetLeft}px, ${tab.offsetTop}px)`, width: `${tab.offsetWidth}px`, height: `${tab.offsetHeight}px` };
  pillPlaces.set(key, to);
  if (from && pill.style.width && JSON.stringify(from) === JSON.stringify(to)) return;
  Object.assign(pill.style, to, { borderRadius: getComputedStyle(tab).borderRadius });
  if (move && from && !calm.matches && JSON.stringify(from) !== JSON.stringify(to)) {
    pill.animate([from, to], { duration: 460, easing: 'cubic-bezier(0.3, 1.25, 0.4, 1)' });
  }
}
const forgetPill = (key) => pillPlaces.delete(key);

// ---------- Origin-aware windows and menus: they grow out of the thing that was pressed ----------
let pressed = null;
document.addEventListener('click', (e) => {
  const at = e.target.closest?.('button, a, summary')?.getBoundingClientRect();
  // A key press has no place on the screen: use the middle of the button
  pressed = at && { x: e.clientX || at.x + at.width / 2, y: e.clientY || at.y + at.height / 2, time: e.timeStamp };
}, true);
function growFromPress(el) {
  const at = el.getBoundingClientRect();
  const fresh = pressed && performance.now() - pressed.time < 1500;
  el.style.transformOrigin = fresh ? `${limit(pressed.x - at.x - at.width / 2, at.width) + at.width / 2}px ${limit(pressed.y - at.y - at.height / 2, at.height) + at.height / 2}px` : '';
}

// ---------- Button to progress: the button keeps its size, only what is inside changes ----------
function progressButton(button, label) {
  const inside = document.createElement('span');
  inside.className = 'btn-was';
  inside.append(...button.childNodes);
  const now = document.createElement('span');
  now.className = 'btn-now';
  now.setAttribute('role', 'status');
  const small = button.offsetWidth < (label.length < 12 ? 120 : 230);
  now.innerHTML = '<span class="ring" aria-hidden="true"><i class="ph ph-check"></i></span><span></span>';
  const text = now.lastChild;
  text.className = small ? 'sr-only' : '';
  text.textContent = label;
  button.append(inside, now);
  button.disabled = true;
  button.classList.add('busy');
  let open = true;
  return {
    // Only call this after the work really succeeded
    async done(message) {
      if (!open) return;
      button.classList.add('done');
      text.textContent = message;
      await pause(calm.matches ? 350 : 750);
    },
    end() {
      if (!open) return;
      open = false;
      button.classList.remove('busy', 'done');
      now.remove();
      inside.replaceWith(...inside.childNodes);
      button.disabled = false;
    },
  };
}

// ---------- Hold to confirm: for things that cannot be undone ----------
// Works with a finger, the mouse, and by holding Enter or Space. A screen reader's own "press" confirms at once.
const HOLD_TIME = 900;
function holdToConfirm(button) {
  let from = 0;
  let share = 0;
  let holding = false;
  let touched = 0;
  let ready = false;
  let frame = 0;
  const active = () => 'hold' in button.dataset;
  const draw = () => button.style.setProperty('--held', share.toFixed(3));
  const step = (now) => {
    share = Math.max(0, Math.min(1, share + (now - from) / (holding ? HOLD_TIME : -260)));
    from = now;
    draw();
    if (holding && share === 1) { holding = false; ready = true; frame = 0; button.click(); share = 0; return; }
    frame = holding || share ? requestAnimationFrame(step) : 0;
  };
  const start = () => {
    touched = performance.now();
    holding = true;
    if (!frame) { from = performance.now(); frame = requestAnimationFrame(step); }
  };
  const stop = () => { if (holding) { holding = false; touched = performance.now(); } };
  button.addEventListener('pointerdown', (e) => { if (active() && e.button === 0) start(); });
  ['pointerup', 'pointerleave', 'pointercancel', 'blur'].forEach(type => button.addEventListener(type, stop));
  button.addEventListener('keydown', (e) => {
    if (!active() || !['Enter', ' '].includes(e.key)) return;
    e.preventDefault();
    if (!e.repeat) start();
  });
  button.addEventListener('keyup', (e) => { if (active()) { e.preventDefault(); stop(); } });
  button.addEventListener('contextmenu', (e) => { if (active()) e.preventDefault(); });
  button.addEventListener('click', (e) => {
    if (!active()) return;
    if (ready) { ready = false; return; }
    if (e.detail || performance.now() - touched < 500) e.preventDefault();
  });
  return () => { holding = false; ready = false; share = 0; draw(); };
}

// ---------- Skeleton handoff: a photo fades in over its placeholder. A photo seen before shows at once. ----------
const seenPhotos = new Set();
function softPhotos(root = document) {
  root.querySelectorAll('.soft > img').forEach(img => {
    if (seenPhotos.has(img.src) || (img.complete && img.naturalWidth)) { seenPhotos.add(img.src); return; }
    img.parentElement.classList.add('loading');
  });
}
['load', 'error'].forEach(type => document.addEventListener(type, (e) => {
  if (e.target.tagName !== 'IMG' || !e.target.parentElement?.classList.contains('soft')) return;
  if (type === 'load') seenPhotos.add(e.target.src);
  e.target.parentElement.classList.remove('loading');
}, true));

// ---------- Toggle squash: only after a tap, not when the page draws the switch ----------
document.addEventListener('change', (e) => {
  if (e.target.matches?.('input.switch')) e.target.classList.add('moved');
});

// ================================================================
// Used by the website only
// ================================================================
const SOFT = 'cubic-bezier(0.16, 1, 0.3, 1)';

// ---------- On screen: runs once, or every time with again ----------
function onScreen(el, run, { again = false, margin = '0px 0px -12% 0px' } = {}) {
  const watch = new IntersectionObserver((list) => {
    const on = list.at(-1).isIntersecting;
    if (again) return run(on);
    if (on) { watch.disconnect(); run(); }
  }, { rootMargin: margin });
  watch.observe(el);
}

// ---------- Scroll reveal: the parts of a list rise in one after the other, once ----------
// A list that is drawn again keeps what was already shown
const shownUpTo = new Map();
const revealWatch = new IntersectionObserver((list) => {
  list.filter(x => x.isIntersecting).map(x => x.target).sort((a, b) => a.compareDocumentPosition(b) & 4 ? -1 : 1).forEach((el, i) => {
    revealWatch.unobserve(el);
    el.classList.remove('unseen');
    const box = el.parentElement;
    shownUpTo.set(box, Math.max(shownUpTo.get(box) ?? -1, [...box.children].indexOf(el)));
    el.animate([{ opacity: 0, translate: '0 20px' }, { opacity: 1, translate: '0 0' }], { duration: 520, delay: Math.min(i, 7) * 60, easing: SOFT, fill: 'backwards' });
  });
}, { rootMargin: '0px 0px -7% 0px' });
function reveal(box) {
  if (!box || calm.matches) return;
  const upTo = shownUpTo.get(box) ?? -1;
  [...box.children].forEach((el, i) => {
    if (i <= upTo || el.classList.contains('unseen') || el.classList.contains('pill')) return;
    // What is on the screen now stays as it is
    const at = el.getBoundingClientRect();
    if (at.height && at.top < innerHeight * 0.93) { shownUpTo.set(box, i); return; }
    el.classList.add('unseen');
    revealWatch.observe(el);
  });
}

// ---------- Small pieces that fly out of a point ----------
const PIECES = {
  birthday: [['confetti', '#e2557f'], ['balloon', '#2456e6'], ['star', '#d9a227'], ['heart', '#e2557f']],
  wedding: [['heart', '#e2557f'], ['heart', '#f2a7bf'], ['flower', '#b79be8']],
  graduation: [['star', '#d9a227'], ['graduation-cap', '#0f1a3d'], ['star', '#2456e6']],
  eid: [['moon', '#d9a227'], ['star-four', '#d9a227'], ['star-four', '#2456e6']],
  'just-because': [['sparkle', '#9a78dd'], ['heart', '#f2a7bf'], ['gift', '#2456e6']],
};
function celebrate(kind, x, y) {
  if (calm.matches || !PIECES[kind]) return;
  for (let i = 0; i < 8; i++) {
    const [icon, color] = PIECES[kind][i % PIECES[kind].length];
    const piece = Object.assign(document.createElement('i'), { className: `ph-fill ph-${icon} piece` });
    piece.setAttribute('aria-hidden', 'true');
    piece.style.cssText = `left:${x}px;top:${y}px;color:${color}`;
    document.body.append(piece);
    const angle = Math.PI * 2 * i / 8 + Math.random() * 0.5;
    const far = 38 + Math.random() * 30;
    piece.animate([
      { transform: 'translate(-50%, -50%) scale(0.3)', opacity: 1 },
      { transform: `translate(calc(-50% + ${Math.cos(angle) * far}px), calc(-50% + ${Math.sin(angle) * far - 12}px)) scale(1) rotate(${(i % 2 ? 1 : -1) * 40}deg)`, opacity: 1, offset: 0.6 },
      { transform: `translate(calc(-50% + ${Math.cos(angle) * far * 1.15}px), calc(-50% + ${Math.sin(angle) * far + 8}px)) scale(0.7) rotate(${(i % 2 ? 1 : -1) * 70}deg)`, opacity: 0 },
    ], { duration: 580, easing: 'ease-out', fill: 'forwards' }).finished.then(() => piece.remove(), () => piece.remove());
  }
}

// ---------- A copy of the gift flies in an arc to its new place ----------
const popUp = (el) => { if (el && !calm.matches) el.animate([{ scale: 1 }, { scale: 1.35, offset: 0.4 }, { scale: 1 }], { duration: 340, easing: 'ease-out' }); };
async function flyTo(from, target, src) {
  const a = from?.getBoundingClientRect();
  const b = target?.getBoundingClientRect();
  const onView = (r) => r && r.width && r.bottom > 0 && r.top < innerHeight && r.right > 0 && r.left < innerWidth;
  if (calm.matches || !onView(a) || !onView(b)) return false;
  const size = src ? 58 : 16;
  const outer = Object.assign(document.createElement('span'), { className: 'flyer' });
  const inner = document.createElement('span');
  if (src) inner.style.backgroundImage = `url("${encodeURI(src)}")`;
  outer.style.cssText = `width:${size}px;height:${size}px;left:${a.x + a.width / 2 - size / 2}px;top:${a.y + Math.min(a.height / 2, innerHeight / 2) - size / 2}px`;
  outer.append(inner);
  document.body.append(outer);
  const x = b.x + b.width / 2 - (a.x + a.width / 2);
  const y = b.y + b.height / 2 - (a.y + Math.min(a.height / 2, innerHeight / 2));
  const time = { duration: 560, fill: 'forwards' };
  // Sideways and up at different speeds: together they make the arc
  outer.animate([{ transform: 'none' }, { transform: `translateX(${x}px)` }], { ...time, easing: 'cubic-bezier(0.4, 0, 0.7, 1)' });
  await inner.animate([{ transform: 'scale(0.6)', opacity: 0.4 }, { transform: `translateY(${y < 0 ? y * 0.45 - 30 : -46}px) scale(1)`, opacity: 1, offset: 0.4 }, { transform: `translateY(${y}px) scale(0.3)`, opacity: 0.85 }], { ...time, easing: 'ease-in-out' }).finished.catch(() => {});
  outer.remove();
  popUp(target);
  return true;
}

// ---------- A drawing that changes softly: the last one fades out over the new one ----------
function softCanvas(canvas) {
  const box = canvas.parentElement;
  box.querySelectorAll('.canvas-was').forEach(x => x.remove());
  if (calm.matches || !canvas.dataset.drawn || !canvas.width || !canvas.offsetWidth) return;
  const was = Object.assign(document.createElement('canvas'), { width: canvas.width, height: canvas.height, className: 'canvas-was' });
  was.getContext('2d').drawImage(canvas, 0, 0);
  was.setAttribute('aria-hidden', 'true');
  was.style.cssText = `left:${canvas.offsetLeft}px;top:${canvas.offsetTop}px;width:${canvas.offsetWidth}px;height:${canvas.offsetHeight}px`;
  box.append(was);
  was.animate([{ opacity: 1 }, { opacity: 0 }], { duration: 320, easing: 'ease-out', fill: 'forwards' }).finished.then(() => was.remove(), () => was.remove());
}
// The gift turns a little when the other side is shown
function turnCanvas(canvas, to = 1) {
  if (calm.matches) return;
  canvas.parentElement.querySelectorAll('.canvas-was').forEach(x => x.remove());
  canvas.animate([{ transform: `perspective(900px) rotateY(${to * 38}deg) scale(0.96)`, opacity: 0.4 }, { transform: 'perspective(900px) rotateY(0deg)', opacity: 1 }], { duration: 420, easing: SOFT });
}

// ---------- Forms ----------
function shake(el) {
  if (!calm.matches) el?.animate([0, -6, 5, -3, 2, 0].map(x => ({ translate: `${x}px 0` })), { duration: 320, easing: 'ease-out' });
}
// A tick next to the name of a field that is filled in right
function markGood(input, good) {
  const label = input.closest('.form-group')?.querySelector('label');
  if (!label) return;
  const tick = label.querySelector('.good');
  if (!good) return tick?.remove();
  if (!tick) label.insertAdjacentHTML('beforeend', '<i class="ph-fill ph-check-circle good" aria-hidden="true"></i>');
}
// ---------- Countdown: only the numbers that changed slide in ----------
function tickTo(box, html) {
  const next = document.createElement('div');
  next.innerHTML = html;
  const now = [...box.querySelectorAll('b')];
  const then = [...next.querySelectorAll('b')];
  if (now.length !== then.length) { box.innerHTML = html; return; }
  then.forEach((b, i) => {
    if (now[i].textContent === b.textContent) return;
    now[i].textContent = b.textContent;
    now[i].nextSibling.textContent = b.nextSibling.textContent;
    if (!calm.matches) now[i].animate([{ transform: 'translateY(-55%)', opacity: 0 }, { transform: 'none', opacity: 1 }], { duration: 240, easing: SOFT });
  });
}
