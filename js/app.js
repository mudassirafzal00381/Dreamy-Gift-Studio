// =========================================================================
// DATABASE & SUPABASE CONFIGURATION
// =========================================================================

// REPLACE these placeholders with your actual Supabase credentials.
// Once set, the app will automatically transition from local fallback mode to your live database.
const SUPABASE_URL = "https://your-supabase-project-id.supabase.co";
const SUPABASE_ANON_KEY = "your-anon-key";

let supabaseClient = null;
let useFallback = true;

// The Supabase library is only downloaded once real credentials are set,
// so visitors don't pay for it while the site runs on local storage.
const dbReady = (async () => {
  if (!SUPABASE_URL || SUPABASE_URL.includes("your-supabase")) return;
  try {
    await new Promise((resolve, reject) => {
      const script = document.createElement('script');
      // Pinned version plus integrity hash: the browser refuses the file if it was changed
      script.src = 'https://cdn.jsdelivr.net/npm/@supabase/supabase-js@2.121.0/dist/umd/supabase.js';
      script.integrity = 'sha384-8iyj9fdzaHyaEbnrpV+/XO7DfQDpyCLUCXjvf8ZUSCdo2V6Tl2aFEkgp+PKsaN+p';
      script.crossOrigin = 'anonymous';
      script.onload = resolve;
      script.onerror = reject;
      document.head.appendChild(script);
    });
    supabaseClient = supabase.createClient(SUPABASE_URL, SUPABASE_ANON_KEY);
    useFallback = false;
    console.log("Supabase connected successfully.");
  } catch (e) {
    console.error("Failed to connect to Supabase. Falling back to local storage.", e);
  }
})();

// Admin login for local-storage mode. Only a SHA-256 hash of the password is kept here.
const ADMIN_USERNAME = 'ayesha';
const ADMIN_PASSWORD_SHA256 = '0a460bd2dc842f31d1fa0e8d11a75f3021642ed48dadfa892724c35eca8e05e1';

async function sha256Hex(text) {
  const buf = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(text));
  return [...new Uint8Array(buf)].map(b => b.toString(16).padStart(2, '0')).join('');
}

const defaultReviews = [
  { id: 'rev-default-1', name: 'Fatima A.', rating: 5, text: "The gift hamper was absolutely stunning! My wife was in tears of joy. Dreamy Gift Studio truly lives up to their name. Will order again!", status: 'approved', created_at: new Date().toISOString() },
  { id: 'rev-default-2', name: 'Ahmed K.', rating: 5, text: "Ordered a custom nikah frame and it came out so beautifully. The calligraphy was perfect. Everyone at the event loved it!", status: 'approved', created_at: new Date().toISOString() },
  { id: 'rev-default-3', name: 'Sara M.', rating: 5, text: "The chocolate bouquet was amazing! Such a unique and thoughtful gift. Fast response on WhatsApp and delivered on time. Highly recommend!", status: 'approved', created_at: new Date().toISOString() }
];

if (!localStorage.getItem('dg_reviews')) {
  localStorage.setItem('dg_reviews', JSON.stringify(defaultReviews));
}
if (!localStorage.getItem('dg_orders')) {
  localStorage.setItem('dg_orders', JSON.stringify([]));
}

// Escape user-supplied text before it goes into innerHTML
function escapeHtml(value) {
  return String(value ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
}

// Only allow real web images. Blocks links such as "javascript:..." saved by an attacker.
function safePhotoUrl(value) {
  const url = String(value ?? '');
  return /^https:\/\//i.test(url) || /^data:image\/(jpeg|png|webp);base64,/i.test(url) ? url : '';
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
  openModal, closeModal, openCheckoutModal, switchAdminTab, handleAdminLogout,
  updateReviewStatus, deleteReview,
  toggleMenu: () => toggleMenu(),
  openTrackFromMenu: () => { toggleMenu(false); openModal('track-modal'); },
  setRating: (n) => setRating(Number(n)),
};
const FORMS = { handleAdminLogin, handleCheckoutSubmit, handleReviewSubmit, handleTrackSubmit, sendToWhatsApp };
const INPUTS = {
  filterAdminOrders, filterAdminReviews,
  updateOrderStatus: (el) => updateOrderStatus(el.dataset.arg, el.value),
};

document.addEventListener('click', (e) => {
  const el = e.target.closest('[data-action]');
  if (!el || !Object.hasOwn(ACTIONS, el.dataset.action)) return;
  if (el.tagName === 'A') e.preventDefault();
  ACTIONS[el.dataset.action](el.dataset.arg, el.dataset.value);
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

document.querySelectorAll('link[data-late-css]').forEach(l => { l.media = 'all'; });

// Seasonal offer shows only until its end date
const offer = document.getElementById('offer');
if (offer) offer.hidden = Date.now() > Date.parse(offer.dataset.until);

// =========================================================================
// MOTION & INTERACTION LAYER
// =========================================================================

const reduceMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
const finePointer = window.matchMedia('(hover: hover) and (pointer: fine)').matches;

document.getElementById('year').textContent = new Date().getFullYear();

// Delivery date can't be in the past
(() => {
  const d = new Date();
  const today = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
  document.getElementById('contact-date').min = today;
  document.getElementById('order-date').min = today;
})();

// Reveal on scroll
const revealObserver = new IntersectionObserver((entries) => {
  entries.forEach(e => {
    if (e.isIntersecting) { e.target.classList.add('is-in'); revealObserver.unobserve(e.target); }
  });
}, { threshold: 0.15, rootMargin: '0px 0px -40px 0px' });
document.querySelectorAll('.reveal, .reveal-scale').forEach(el => revealObserver.observe(el));

// Pause hero and ticker loops while they are off screen (saves CPU/battery, smoother scrolling)
const loopObserver = new IntersectionObserver((entries) => {
  entries.forEach(e => e.target.classList.toggle('is-offscreen', !e.isIntersecting));
});
document.querySelectorAll('#hero, .ticker').forEach(el => loopObserver.observe(el));

// Nav elevation once the page leaves the top
const navWrap = document.getElementById('nav-wrap');
new IntersectionObserver(([e]) => navWrap.classList.toggle('is-scrolled', !e.isIntersecting))
  .observe(document.getElementById('top-sentinel'));

// Count-up numbers
const counterObserver = new IntersectionObserver((entries) => {
  entries.forEach(e => {
    if (!e.isIntersecting) return;
    counterObserver.unobserve(e.target);
    const el = e.target;
    const target = parseInt(el.dataset.count, 10);
    if (reduceMotion) { el.textContent = target.toLocaleString('en-US'); return; }
    const duration = 1600;
    const start = performance.now();
    const tick = (now) => {
      const t = Math.min((now - start) / duration, 1);
      const eased = 1 - Math.pow(1 - t, 4);
      el.textContent = Math.round(target * eased).toLocaleString('en-US');
      if (t < 1) requestAnimationFrame(tick);
    };
    requestAnimationFrame(tick);
  });
}, { threshold: 0.6 });
document.querySelectorAll('[data-count]').forEach(el => counterObserver.observe(el));

// Hero depth parallax following the pointer
const hero = document.getElementById('hero');
const layers = document.querySelectorAll('#hero-visual .layer');
if (!reduceMotion && finePointer) {
  hero.addEventListener('pointermove', (e) => {
    const r = hero.getBoundingClientRect();
    const x = (e.clientX - r.left) / r.width - 0.5;
    const y = (e.clientY - r.top) / r.height - 0.5;
    layers.forEach(l => {
      const d = parseFloat(l.dataset.depth);
      l.style.transform = `translate3d(${-x * d}px, ${-y * d}px, 0)`;
    });
  });
  hero.addEventListener('pointerleave', () => layers.forEach(l => l.style.transform = ''));
}

// Tilt + spotlight on product cards
if (!reduceMotion && finePointer) {
  document.querySelectorAll('.tilt').forEach(card => {
    card.addEventListener('pointermove', (e) => {
      const r = card.getBoundingClientRect();
      const px = (e.clientX - r.left) / r.width;
      const py = (e.clientY - r.top) / r.height;
      card.style.setProperty('--ry', `${(px - 0.5) * 8}deg`);
      card.style.setProperty('--rx', `${(0.5 - py) * 8}deg`);
      card.style.setProperty('--sx', `${px * 100}%`);
      card.style.setProperty('--sy', `${py * 100}%`);
    });
    card.addEventListener('pointerleave', () => {
      card.style.setProperty('--rx', '0deg');
      card.style.setProperty('--ry', '0deg');
    });
  });

  // Magnetic primary CTA
  document.querySelectorAll('.magnetic').forEach(btn => {
    btn.addEventListener('pointermove', (e) => {
      const r = btn.getBoundingClientRect();
      btn.style.setProperty('--mx', `${(e.clientX - r.left - r.width / 2) * 0.25}px`);
      btn.style.setProperty('--my', `${(e.clientY - r.top - r.height / 2) * 0.35}px`);
    });
    btn.addEventListener('pointerleave', () => {
      btn.style.setProperty('--mx', '0px');
      btn.style.setProperty('--my', '0px');
    });
  });
}

// Sparkle burst when an order/send button is pressed
function sparkleBurst(x, y) {
  if (reduceMotion) return;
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

// Process steps: activate the step crossing the middle of the viewport
const steps = [...document.querySelectorAll('#steps .step')];
const ring = document.getElementById('ring');
const ringIcons = ring ? [...ring.querySelectorAll('i')] : [];
const stepsFill = document.getElementById('steps-fill');
function setStep(index) {
  steps.forEach((s, i) => {
    s.classList.toggle('is-active', i === index);
    s.classList.toggle('is-done', i < index);
  });
  ringIcons.forEach((ic, i) => ic.classList.toggle('is-active', i === index));
  if (ring) ring.style.setProperty('--p', (index + 1) / steps.length);
  stepsFill.style.setProperty('--p', steps.length > 1 ? index / (steps.length - 1) : 1);
}
const stepObserver = new IntersectionObserver((entries) => {
  entries.forEach(e => { if (e.isIntersecting) setStep(steps.indexOf(e.target)); });
}, { rootMargin: '-45% 0px -45% 0px' });
steps.forEach(s => stepObserver.observe(s));

// Gallery: begin loading ~1.5 screens before the section arrives
const galleryImgs = document.querySelectorAll('#accordion img[data-src]');
const markLoaded = (img) => img.classList.add('is-loaded');
const loadGallery = () => galleryImgs.forEach(img => {
  if (img.src) return;
  img.addEventListener('load', () => markLoaded(img), { once: true });
  img.srcset = img.dataset.srcset;
  img.src = img.dataset.src;
  if (img.complete && img.naturalWidth) markLoaded(img);
});
const galleryObserver = new IntersectionObserver((entries) => {
  if (entries.some(e => e.isIntersecting)) { loadGallery(); galleryObserver.disconnect(); }
}, { rootMargin: '1200px 0px' });
galleryObserver.observe(document.getElementById('gallery'));

// Gallery accordion
const accItems = document.querySelectorAll('#accordion .acc-item');
accItems.forEach(item => {
  const open = () => accItems.forEach(i => i.classList.toggle('is-open', i === item));
  item.addEventListener('mouseenter', open);
  item.addEventListener('focus', open);
  item.addEventListener('click', open);
});

// WhatsApp form send (generic contact form)
function sendToWhatsApp(e) {
  if (e) e.preventDefault();
  const name = document.getElementById('contact-name').value || 'Customer';
  const phone = document.getElementById('contact-phone').value || '';
  const occasion = document.getElementById('contact-occasion').value || 'Not specified';
  const dateVal = document.getElementById('contact-date').value;
  const deliveryDate = dateVal
    ? new Date(dateVal + 'T00:00:00').toLocaleDateString('en-GB', { weekday: 'short', day: 'numeric', month: 'short', year: 'numeric' })
    : 'Not specified';
  const msg = document.getElementById('contact-message').value || '';
  const text = `Hi Dreamy Gift Studio! 🎁\n\nName: ${name}\nPhone: ${phone}\nOccasion: ${occasion}\nDelivery Date: ${deliveryDate}\n\nMessage: ${msg}`;
  window.open('https://wa.me/923336861680?text=' + encodeURIComponent(text), '_blank');
}

// Mobile menu
function toggleMenu(force) {
  const open = typeof force === 'boolean' ? force : !document.body.classList.contains('menu-open');
  document.body.classList.toggle('menu-open', open);
  document.querySelector('.hamburger').setAttribute('aria-expanded', String(open));
  document.body.style.overflow = open ? 'hidden' : '';
}
document.querySelectorAll('#mobile-menu a').forEach(a => a.addEventListener('click', () => toggleMenu(false)));

// =========================================================================
// MODAL MANAGEMENT
// =========================================================================

function openModal(id) {
  const modal = document.getElementById(id);
  if (modal) {
    modal.classList.add('active');
    document.body.style.overflow = 'hidden';
    const form = modal.querySelector('form');
    if (form) form.reset();

    const successBlock = modal.querySelector('[id$="-success"]');
    if (successBlock) successBlock.style.display = 'none';
    if (form) form.style.display = 'block';

    const errorBlock = modal.querySelector('[id$="-error"]');
    if (errorBlock) errorBlock.style.display = 'none';

    const resultBlock = modal.querySelector('[id$="-result"]');
    if (resultBlock) resultBlock.style.display = 'none';

    if (id === 'review-modal') {
      setRating(5);
    }

    const firstInput = modal.querySelector('input:not([type="hidden"]), textarea');
    if (firstInput && finePointer) setTimeout(() => firstInput.focus(), 80);
  }
}

function closeModal(id) {
  const modal = document.getElementById(id);
  if (modal) {
    modal.classList.remove('active');
    document.body.style.overflow = '';
    if (id === 'admin-modal') {
      history.replaceState(null, '', window.location.pathname + window.location.search);
    }
  }
}

// Close on backdrop click or Escape
document.querySelectorAll('.modal-overlay').forEach(overlay => {
  overlay.addEventListener('mousedown', (e) => { if (e.target === overlay) closeModal(overlay.id); });
});
document.addEventListener('keydown', (e) => {
  if (e.key !== 'Escape') return;
  const open = document.querySelector('.modal-overlay.active');
  if (open) closeModal(open.id);
  else if (document.body.classList.contains('menu-open')) toggleMenu(false);
});

function setRating(rating) {
  const container = document.getElementById('stars-select-container');
  if (container) {
    container.querySelectorAll('span').forEach(s => {
      s.classList.toggle('selected', parseInt(s.getAttribute('data-star')) <= rating);
    });
    document.getElementById('review-rating-val').value = rating;
  }
}

const starsContainer = document.getElementById('stars-select-container');
if (starsContainer) {
  const stars = starsContainer.querySelectorAll('span');
  stars.forEach(s => {
    s.addEventListener('mouseenter', () => {
      const hoverVal = parseInt(s.getAttribute('data-star'));
      stars.forEach(st => st.classList.toggle('hovered', parseInt(st.getAttribute('data-star')) <= hoverVal));
    });
    s.addEventListener('mouseleave', () => stars.forEach(st => st.classList.remove('hovered')));
  });
}

// =========================================================================
// CLIENT-SIDE ORDER FLOW
// =========================================================================

function openCheckoutModal(productName) {
  openModal('checkout-modal');
  document.getElementById('checkout-product-name').innerText = productName;
  document.getElementById('checkout-product-val').value = productName;
  document.getElementById('order-instructions').placeholder = /keyring|pipe cleaner/i.test(productName)
    ? 'Flower color, center color, ribbon color, etc.'
    : 'Names to add, chocolate preferences, colors, etc.';
}

async function handleCheckoutSubmit(e) {
  await dbReady;
  const productName = document.getElementById('checkout-product-val').value;
  const name = document.getElementById('order-name').value;
  const phone = document.getElementById('order-phone').value;
  const address = document.getElementById('order-address').value;
  const quantity = Math.min(100, Math.max(1, parseInt(document.getElementById('order-qty').value, 10) || 1));
  const deliveryDate = document.getElementById('order-date').value;
  const note = document.getElementById('order-instructions').value.trim();
  const itemLine = `${productName} x ${quantity}`;
  const instructions = `Delivery date: ${deliveryDate}` + (note ? `\n${note}` : '');

  const trackingId = newTrackingId();

  const orderData = {
    id: trackingId,
    customer_name: name,
    whatsapp_number: phone,
    address: address,
    items: [itemLine],
    custom_instructions: instructions,
    total_price: 0,
    status: 'pending'
  };

  let success = false;

  if (useFallback) {
    const localOrders = JSON.parse(localStorage.getItem('dg_orders') || '[]');
    localOrders.push({ ...orderData, created_at: new Date().toISOString() });
    localStorage.setItem('dg_orders', JSON.stringify(localOrders));
    success = true;
  } else {
    const { error } = await supabaseClient.from('orders').insert([orderData]);
    if (!error) {
      success = true;
    } else {
      console.error("Supabase Order Insert Error: ", error);
      alert("Failed to submit order. Please try again.");
    }
  }

  if (success) {
    const wsMessage = `Hi Dreamy Gift Studio! 🎁\n\nI just placed an order on your website!\n\n*Order Details*:\n- *Order ID:* ${trackingId}\n- *Product:* ${itemLine}\n- *Name:* ${name}\n- *WhatsApp:* ${phone}\n- *Address:* ${address}\n- *Instructions:* ${note || 'None'}\n- *Delivery date:* ${deliveryDate}\n- *Delivery charges:* Rs. 300\n\nPlease confirm my order. Thank you!`;
    const wsUrl = `https://wa.me/923336861680?text=${encodeURIComponent(wsMessage)}`;

    document.getElementById('checkout-form').style.display = 'none';
    document.getElementById('checkout-success').style.display = 'block';
    document.getElementById('success-tracking-id').innerText = trackingId;
    document.getElementById('whatsapp-confirm-btn').href = wsUrl;
  }
}

// =========================================================================
// ORDER TRACKING
// =========================================================================

async function handleTrackSubmit(e) {
  await dbReady;
  const trackIdInput = document.getElementById('track-id').value.trim().toUpperCase();
  const resultBlock = document.getElementById('track-result');
  const errorBlock = document.getElementById('track-error');

  resultBlock.style.display = 'none';
  errorBlock.style.display = 'none';

  let order = null;

  if (useFallback) {
    const localOrders = JSON.parse(localStorage.getItem('dg_orders') || '[]');
    order = localOrders.find(o => o.id.toUpperCase() === trackIdInput);
  } else {
    // The database returns only this one order, without phone number or address
    const { data, error } = await supabaseClient.rpc('track_order', { order_id: trackIdInput });
    if (!error && data && data.length) order = data[0];
  }

  if (order) {
    document.getElementById('track-result-id').innerText = order.id;

    const statusBadge = document.getElementById('track-result-status');
    statusBadge.innerText = order.status;
    statusBadge.className = `status-badge status-${order.status}`;

    document.getElementById('track-result-name').innerText = order.customer_name;
    document.getElementById('track-result-items').innerText = order.items.join(', ');
    document.getElementById('track-result-total').innerText = order.total_price > 0 ? `Rs. ${order.total_price}` : "Custom / price varies";

    const orderDate = new Date(order.created_at);
    document.getElementById('track-result-date').innerText = orderDate.toLocaleDateString() + ' ' + orderDate.toLocaleTimeString([], {hour: '2-digit', minute:'2-digit'});

    resultBlock.style.display = 'block';
  } else {
    errorBlock.style.display = 'block';
  }
}

// =========================================================================
// CLIENT REVIEWS SUBMISSION
// =========================================================================

async function handleReviewSubmit(e) {
  await dbReady;

  const chosen = document.getElementById('review-photo').files[0];
  if (chosen && (!['image/jpeg', 'image/png', 'image/webp'].includes(chosen.type) || chosen.size > 3 * 1024 * 1024)) {
    alert('Please choose a JPG, PNG or WebP photo smaller than 3 MB.');
    return;
  }

  const submitBtn = document.getElementById('review-submit-btn');
  submitBtn.innerText = "Submitting...";
  submitBtn.disabled = true;

  const author = document.getElementById('review-author').value;
  const rating = parseInt(document.getElementById('review-rating-val').value);
  const reviewText = document.getElementById('review-text').value;
  const photoFile = chosen;

  let photoUrl = null;

  if (photoFile) {
    if (useFallback) {
      photoUrl = await new Promise((resolve) => {
        const reader = new FileReader();
        reader.onloadend = () => resolve(reader.result);
        reader.readAsDataURL(photoFile);
      });
    } else {
      const fileExt = { 'image/jpeg': 'jpg', 'image/png': 'png', 'image/webp': 'webp' }[photoFile.type];
      const fileName = `${crypto.randomUUID()}.${fileExt}`;
      const { error: uploadError } = await supabaseClient.storage
        .from('review-photos')
        .upload(fileName, photoFile);

      if (!uploadError) {
        const { data } = supabaseClient.storage.from('review-photos').getPublicUrl(fileName);
        photoUrl = data.publicUrl;
      } else {
        console.error("Photo upload failed: ", uploadError);
      }
    }
  }

  const reviewData = {
    name: author,
    rating: rating,
    text: reviewText,
    photo_url: photoUrl,
    status: 'pending'
  };

  let success = false;

  if (useFallback) {
    const localReviews = JSON.parse(localStorage.getItem('dg_reviews') || '[]');
    localReviews.push({ id: `rev-${Date.now()}`, created_at: new Date().toISOString(), ...reviewData });
    localStorage.setItem('dg_reviews', JSON.stringify(localReviews));
    success = true;
  } else {
    const { error } = await supabaseClient.from('reviews').insert([reviewData]);
    if (!error) success = true;
  }

  submitBtn.innerText = "Submit Review";
  submitBtn.disabled = false;

  if (success) {
    document.getElementById('review-form').style.display = 'none';
    document.getElementById('review-success').style.display = 'block';
  } else {
    alert("Failed to submit review. Please try again.");
  }
}

// =========================================================================
// TESTIMONIALS SLIDER LOADER
// =========================================================================

let sliderInterval = null;

function starsMarkup(rating) {
  let html = '';
  for (let i = 1; i <= 5; i++) html += `<i class="ph-fill ph-star${i > rating ? ' off' : ''}"></i>`;
  return html;
}

async function loadApprovedTestimonials() {
  await dbReady;
  const sliderContainer = document.querySelector('.testimonials-slider');
  if (!sliderContainer) return;

  let reviews = [];

  if (useFallback) {
    const localReviews = JSON.parse(localStorage.getItem('dg_reviews') || '[]');
    reviews = localReviews.filter(r => r.status === 'approved');
  } else {
    const { data, error } = await supabaseClient.from('reviews').select('*').eq('status', 'approved').order('created_at', { ascending: false });
    if (!error) reviews = data;
  }

  sliderContainer.innerHTML = '';

  if (reviews.length === 0) {
    reviews = defaultReviews;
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

  initSlider();
}

function initSlider() {
  const slider = document.querySelector('.testimonials-slider');
  const prevBtn = document.querySelector('.prev-btn');
  const nextBtn = document.querySelector('.next-btn');

  if (sliderInterval) clearInterval(sliderInterval);

  if (slider && prevBtn && nextBtn) {
    const newPrev = prevBtn.cloneNode(true);
    const newNext = nextBtn.cloneNode(true);
    prevBtn.parentNode.replaceChild(newPrev, prevBtn);
    nextBtn.parentNode.replaceChild(newNext, nextBtn);

    const step = () => {
      const card = slider.querySelector('.testimonial');
      return card ? card.offsetWidth + 20 : 320;
    };

    newPrev.addEventListener('click', () => slider.scrollBy({ left: -step(), behavior: 'smooth' }));
    newNext.addEventListener('click', () => slider.scrollBy({ left: step(), behavior: 'smooth' }));

    if (reduceMotion) return;

    const startAutoplay = () => {
      clearInterval(sliderInterval);
      sliderInterval = setInterval(() => {
        if (slider.scrollLeft + slider.clientWidth >= slider.scrollWidth - 10) {
          slider.scrollTo({ left: 0, behavior: 'smooth' });
        } else {
          slider.scrollBy({ left: step(), behavior: 'smooth' });
        }
      }, 4500);
    };

    startAutoplay();

    slider.onmouseenter = () => clearInterval(sliderInterval);
    slider.onmouseleave = startAutoplay;
    slider.ontouchstart = () => clearInterval(sliderInterval);
  }
}

// =========================================================================
// ADMIN MANAGEMENT PANEL
// =========================================================================

let adminSession = null;
let allReviews = [];
let allOrders = [];

function switchAdminTab(tabName) {
  document.querySelectorAll('.admin-tab-content').forEach(el => el.style.display = 'none');
  document.querySelectorAll('.admin-tab').forEach(el => el.classList.remove('active'));

  if (tabName === 'reviews-tab') {
    document.getElementById('admin-reviews-tab').style.display = 'flex';
    document.getElementById('reviews-tab-btn').classList.add('active');
  } else {
    document.getElementById('admin-orders-tab').style.display = 'flex';
    document.getElementById('orders-tab-btn').classList.add('active');
  }
}

async function handleAdminLogin(e) {
  await dbReady;
  const username = document.getElementById('admin-username').value.trim();
  const password = document.getElementById('admin-password').value;
  const errorBlock = document.getElementById('admin-login-error');

  errorBlock.style.display = 'none';
  let loggedIn = false;

  if (useFallback) {
    if (username.toLowerCase() === ADMIN_USERNAME && await sha256Hex(password) === ADMIN_PASSWORD_SHA256) {
      adminSession = { email: username };
      loggedIn = true;
    }
  } else {
    // Supabase accounts sign in with the email address typed into the username field
    const { data, error } = await supabaseClient.auth.signInWithPassword({ email: username, password });
    if (!error) {
      const { data: isAdmin } = await supabaseClient.rpc('is_admin');
      if (isAdmin === true) {
        adminSession = data.session.user;
        loggedIn = true;
      } else {
        await supabaseClient.auth.signOut();
      }
    }
  }

  if (loggedIn) {
    document.getElementById('admin-login-screen').style.display = 'none';
    document.getElementById('admin-dashboard-screen').style.display = 'flex';
    document.getElementById('admin-logged-in-user').innerText = `Logged in as ${adminSession.email}`;
    await loadAdminData();
  } else {
    errorBlock.style.display = 'block';
  }
}

async function loadAdminData() {
  await dbReady;
  if (useFallback) {
    allReviews = JSON.parse(localStorage.getItem('dg_reviews') || '[]');
    allOrders = JSON.parse(localStorage.getItem('dg_orders') || '[]');
  } else {
    const { data: revData, error: revErr } = await supabaseClient.from('reviews').select('*').order('created_at', { ascending: false });
    if (!revErr) allReviews = revData;

    const { data: ordData, error: ordErr } = await supabaseClient.from('orders').select('*').order('created_at', { ascending: false });
    if (!ordErr) allOrders = ordData;
  }

  document.getElementById('count-reviews').innerText = allReviews.filter(r => r.status === 'pending').length;
  document.getElementById('count-orders').innerText = allOrders.filter(o => o.status === 'pending').length;

  renderAdminReviews();
  renderAdminOrders();
}

function renderAdminReviews() {
  const container = document.getElementById('admin-reviews-list');
  const searchVal = document.getElementById('admin-review-search').value.toLowerCase();
  const statusVal = document.getElementById('admin-review-status-filter').value;

  container.innerHTML = '';

  const filtered = allReviews.filter(r => {
    const matchesSearch = r.name.toLowerCase().includes(searchVal) || r.text.toLowerCase().includes(searchVal);
    const matchesStatus = (statusVal === 'all') || (r.status === statusVal);
    return matchesSearch && matchesStatus;
  });

  if (filtered.length === 0) {
    container.innerHTML = `<div class="empty-state"><i class="ph ph-chat-centered-text"></i>No reviews here yet. New submissions will show up as pending.</div>`;
    return;
  }

  filtered.forEach(rev => {
    const card = document.createElement('div');
    card.className = 'admin-item-card';
    const id = escapeHtml(rev.id);

    let photoPreview = '';
    const photo = safePhotoUrl(rev.photo_url);
    if (photo) {
      const url = escapeHtml(photo);
      photoPreview = `<a href="${url}" target="_blank" rel="noopener"><img src="${url}" class="review-photo-preview" alt="Customer review attachment"></a>`;
    }

    let actions = '';
    if (rev.status === 'pending') {
      actions = `
        <button class="btn-approve" data-action="updateReviewStatus" data-arg="${id}" data-value="approved">Approve</button>
        <button class="btn-reject" data-action="updateReviewStatus" data-arg="${id}" data-value="rejected">Reject</button>
      `;
    } else if (rev.status === 'approved') {
      actions = `<button class="btn-reject" data-action="updateReviewStatus" data-arg="${id}" data-value="rejected">Reject</button>`;
    } else {
      actions = `<button class="btn-approve" data-action="updateReviewStatus" data-arg="${id}" data-value="approved">Approve</button>`;
    }
    actions += `<button class="btn-delete" data-action="deleteReview" data-arg="${id}">Delete</button>`;

    const rating = Math.max(1, Math.min(5, parseInt(rev.rating) || 1));
    const stars = '★'.repeat(rating) + '☆'.repeat(5 - rating);
    const dateStr = new Date(rev.created_at).toLocaleDateString();
    const badge = rev.status === 'approved' ? 'delivered' : (rev.status === 'pending' ? 'pending' : 'cancelled');

    card.innerHTML = `
      <div class="admin-item-details">
        <div>
          <strong>${escapeHtml(rev.name)}</strong> <span class="muted">(${dateStr})</span>
          <div style="color:var(--accent); margin:4px 0;">${stars}</div>
        </div>
        <p>“${escapeHtml(rev.text)}”</p>
        ${photoPreview}
        <div style="margin-top:6px;"><span class="status-badge status-${badge}">${escapeHtml(rev.status)}</span></div>
      </div>
      <div class="admin-item-actions">${actions}</div>
    `;
    container.appendChild(card);
  });
}

function renderAdminOrders() {
  const container = document.getElementById('admin-orders-list');
  const searchVal = document.getElementById('admin-order-search').value.toLowerCase();
  const statusVal = document.getElementById('admin-order-status-filter').value;

  container.innerHTML = '';

  const filtered = allOrders.filter(o => {
    const matchesSearch = o.id.toLowerCase().includes(searchVal) || o.customer_name.toLowerCase().includes(searchVal);
    const matchesStatus = (statusVal === 'all') || (o.status === statusVal);
    return matchesSearch && matchesStatus;
  });

  if (filtered.length === 0) {
    container.innerHTML = `<div class="empty-state"><i class="ph ph-package"></i>No orders match this filter yet.</div>`;
    return;
  }

  filtered.forEach(ord => {
    const card = document.createElement('div');
    card.className = 'admin-item-card';
    const id = escapeHtml(ord.id);
    const dateStr = new Date(ord.created_at).toLocaleDateString();

    const options = ['pending', 'confirmed', 'delivered', 'cancelled'].map(s =>
      `<option value="${s}" ${ord.status === s ? 'selected' : ''}>${s.charAt(0).toUpperCase() + s.slice(1)}</option>`
    ).join('');

    card.innerHTML = `
      <div class="admin-item-details">
        <div><strong style="color:var(--accent); font-size:1.05rem;">${id}</strong> <span class="muted">(${dateStr})</span></div>
        <div style="display:grid; gap:4px; margin-top:6px;">
          <p><strong>Customer:</strong> ${escapeHtml(ord.customer_name)} (${escapeHtml(ord.whatsapp_number)})</p>
          <p><strong>Address:</strong> ${escapeHtml(ord.address)}</p>
          <p><strong>Products:</strong> ${escapeHtml((ord.items || []).join(', '))}</p>
          <p><strong>Instructions:</strong> ${escapeHtml(ord.custom_instructions || 'None')}</p>
        </div>
      </div>
      <div class="admin-status">
        <label>Update status</label>
        <select data-input="updateOrderStatus" data-arg="${id}">${options}</select>
      </div>
    `;
    container.appendChild(card);
  });
}

async function updateReviewStatus(id, newStatus) {
  await dbReady;
  let success = false;
  if (useFallback) {
    const localReviews = JSON.parse(localStorage.getItem('dg_reviews') || '[]');
    const rev = localReviews.find(r => r.id === id);
    if (rev) {
      rev.status = newStatus;
      localStorage.setItem('dg_reviews', JSON.stringify(localReviews));
      success = true;
    }
  } else {
    const { error } = await supabaseClient.from('reviews').update({ status: newStatus }).eq('id', id);
    if (!error) success = true;
  }

  if (success) {
    await loadAdminData();
    await loadApprovedTestimonials();
  }
}

async function deleteReview(id) {
  await dbReady;
  if (!confirm("Are you sure you want to permanently delete this review?")) return;

  let success = false;
  if (useFallback) {
    const localReviews = JSON.parse(localStorage.getItem('dg_reviews') || '[]');
    const index = localReviews.findIndex(r => r.id === id);
    if (index > -1) {
      localReviews.splice(index, 1);
      localStorage.setItem('dg_reviews', JSON.stringify(localReviews));
      success = true;
    }
  } else {
    const { error } = await supabaseClient.from('reviews').delete().eq('id', id);
    if (!error) success = true;
  }

  if (success) {
    await loadAdminData();
    await loadApprovedTestimonials();
  }
}

async function updateOrderStatus(id, newStatus) {
  await dbReady;
  let success = false;
  if (useFallback) {
    const localOrders = JSON.parse(localStorage.getItem('dg_orders') || '[]');
    const ord = localOrders.find(o => o.id === id);
    if (ord) {
      ord.status = newStatus;
      localStorage.setItem('dg_orders', JSON.stringify(localOrders));
      success = true;
    }
  } else {
    const { error } = await supabaseClient.from('orders').update({ status: newStatus }).eq('id', id);
    if (!error) success = true;
  }

  if (success) {
    await loadAdminData();
  }
}

async function handleAdminLogout() {
  await dbReady;
  if (!useFallback) {
    await supabaseClient.auth.signOut();
  }
  adminSession = null;
  allReviews = [];
  allOrders = [];
  document.getElementById('admin-reviews-list').innerHTML = '';
  document.getElementById('admin-orders-list').innerHTML = '';
  document.getElementById('admin-dashboard-screen').style.display = 'none';
  document.getElementById('admin-login-screen').style.display = 'block';
}

function filterAdminReviews() { renderAdminReviews(); }
function filterAdminOrders() { renderAdminOrders(); }

// =========================================================================
// ON PAGE LOAD
// =========================================================================

window.addEventListener('DOMContentLoaded', async () => {
  await loadApprovedTestimonials();
  if (window.location.hash === '#admin') {
    openModal('admin-modal');
  }
});

window.addEventListener('hashchange', () => {
  if (window.location.hash === '#admin') {
    openModal('admin-modal');
  }
});
