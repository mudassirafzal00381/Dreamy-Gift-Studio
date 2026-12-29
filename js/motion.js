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
  Object.assign(s, { tx: x, ty: y, write, fade });
  springs.set(el, s);
  if (!springFrame) { springTime = performance.now(); springFrame = requestAnimationFrame(springStep); }
}
function springStep(now) {
  // Small equal steps, so a slow screen gets the same movement as a fast one
  const steps = Math.max(1, Math.min(8, Math.round((now - springTime) / 4)));
  springTime = now;
  springs.forEach((s, el) => {
    for (let i = 0; i < steps; i++) {
      s.vx += ((s.tx - s.x) * 190 - s.vx * 19) * 0.004;
      s.vy += ((s.ty - s.y) * 190 - s.vy * 19) * 0.004;
      s.x += s.vx * 0.004;
      s.y += s.vy * 0.004;
      s.tx *= s.fade;
      s.ty *= s.fade;
    }
    const still = Math.abs(s.tx) + Math.abs(s.ty) < 0.02 && Math.abs(s.x) + Math.abs(s.y) < 0.02 && Math.abs(s.vx) + Math.abs(s.vy) < 0.2;
    s.write(el, still ? null : s);
    if (still || !el.isConnected) springs.delete(el);
  });
  springFrame = springs.size ? requestAnimationFrame(springStep) : 0;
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
document.fonts?.ready.then(() => document.querySelectorAll('.has-pill').forEach(box => glidePill(box, false)));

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
  const small = button.offsetWidth < 230;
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
