// Used by both the website (app.js) and the admin panel (admin.js)

const DB_CONFIGURED = Boolean(SUPABASE_URL && SUPABASE_KEY);
const SUPABASE_LIB = {
  // Pinned version plus integrity hash: the browser refuses the file if it was changed
  src: 'https://cdn.jsdelivr.net/npm/@supabase/supabase-js@2.121.0/dist/umd/supabase.js',
  integrity: 'sha384-8iyj9fdzaHyaEbnrpV+/XO7DfQDpyCLUCXjvf8ZUSCdo2V6Tl2aFEkgp+PKsaN+p',
};

// Resolves to the database client, or to null when it is not set up or cannot be loaded
const dbReady = !DB_CONFIGURED ? Promise.resolve(null) : new Promise((resolve) => {
  const script = document.createElement('script');
  script.src = SUPABASE_LIB.src;
  script.integrity = SUPABASE_LIB.integrity;
  script.crossOrigin = 'anonymous';
  script.onload = () => resolve(supabase.createClient(SUPABASE_URL, SUPABASE_KEY));
  script.onerror = () => resolve(null);
  document.head.appendChild(script);
});

const OCCASIONS = [
  { id: 'birthday', name: 'Birthday' },
  { id: 'wedding', name: 'Wedding' },
  { id: 'graduation', name: 'Graduation' },
  { id: 'eid', name: 'Eid' },
  { id: 'just-because', name: 'Just because' },
];

const ORDER_STATUS = {
  pending: 'Pending', confirmed: 'Confirmed', making: 'Being made', sent: 'Sent', delivered: 'Delivered', cancelled: 'Cancelled',
};

const byId = (id) => document.getElementById(id);

// Escape text before it goes into innerHTML
function escapeHtml(value) {
  return String(value ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
}

// Only real web images. Blocks links such as "javascript:..."
function safePhotoUrl(value) {
  const url = String(value ?? '');
  return /^https:\/\//i.test(url) || /^data:image\/(jpeg|png|webp);base64,/i.test(url) ? url : '';
}

const rupees = (n) => `Rs. ${Number(n).toLocaleString('en-US')}`;

// ---------- Pictures: { srcs: { "480": address, "800": address }, alt, cutout } ----------
function pictureUrl(address) {
  if (/^src\/[\w/.-]+$/.test(address)) return `/${address}`;
  return /^https?:\/\//.test(address) && (address.startsWith('https:') || address.startsWith(`${SUPABASE_URL}/`)) ? address : '';
}
function pictureSizes(picture) {
  return Object.entries(picture?.srcs || {}).map(([w, a]) => [Number(w), pictureUrl(a)]).filter(x => x[1]).sort((a, b) => a[0] - b[0]);
}
// The smallest file that is at least this wide
function pictureAt(picture, width) {
  const sizes = pictureSizes(picture);
  return (sizes.find(s => s[0] >= width) || sizes.at(-1) || [0, ''])[1];
}
const pictureSet = (picture) => pictureSizes(picture).map(([w, a]) => `${a} ${w}w`).join(', ');

// Older orders kept their items as plain text
const itemText = (i) => typeof i === 'string' ? i : `${i.name}${i.option ? `: ${i.option}` : ''} x ${i.qty}`;
