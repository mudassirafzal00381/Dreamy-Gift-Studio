// =========================================================================
// ADMIN PANEL: the "Website" page. Colors, delivery, contact, texts, sections, questions, policies and history.
// Changes stay in "site" until they are saved as a draft or published. Loaded before admin.js.
// =========================================================================

let site = null;          // what is being edited, with the chosen pictures in site.pictures
let siteSaved = '';       // the last saved state, to know whether something changed
let siteTab = 'look';
let previewWide = false;

const SITE_TABS = { look: 'Colors and logo', delivery: 'Delivery and payment', contact: 'Contact', home: 'Home page', questions: 'Questions', policies: 'Policies', history: 'History' };
const SECTION_NAMES = {
  categories: 'Categories', occasions: 'Occasions', popular: 'Popular gifts', customize: 'Mug, pen, card and designs', how: 'How to order',
  delivery: 'Delivery', reviews: 'Reviews', faq: 'Questions and answers', contact: 'Contact',
};
// Home page texts: [part, name, [[text, label, long]], picture]
const TEXT_PARTS = [
  ['hero', 'Top of the page', [['hero_title', 'Heading'], ['hero_text', 'Text', 1], ['hero_button', 'First button'], ['hero_button2', 'Second button']], ['banner', 'banner']],
  ['categories', 'Categories', [['categories_title', 'Heading']]],
  ['occasions', 'Occasions', [['occasions_title', 'Heading'], ['occasions_text', 'Text', 1]]],
  ['popular', 'Popular gifts', [['popular_title', 'Heading'], ['popular_text', 'Text', 1], ['popular_button', 'Button']]],
  ['customize', 'Mug, pen, card and designs', [['customize_title', 'Heading'], ['customize_text', 'Text', 1], ['try_title', 'Try a name heading'], ['try_text', 'Try a name text', 1],
    ['mug_title', 'Mug heading'], ['mug_text', 'Mug text', 1], ['mug_button', 'Mug button'], ['pen_title', 'Pen heading'], ['pen_text', 'Pen text', 1], ['pen_button', 'Pen button'],
    ['card_title', 'Card heading'], ['card_text', 'Card text', 1], ['card_button', 'Card button'], ['pipe_title', 'Designs heading'], ['pipe_text', 'Designs text', 1], ['pipe_button', 'Designs button']], ['mug', 'product']],
  ['how', 'How to order', [['how_title', 'Heading'], ['step1_title', 'First step'], ['step1_text', 'First step text', 1], ['step2_title', 'Second step'], ['step2_text', 'Second step text', 1], ['step3_title', 'Third step'], ['step3_text', 'Third step text', 1]]],
  ['delivery', 'Delivery', [['delivery_title', 'Heading'], ['delivery_text', 'Text', 1]]],
  ['reviews', 'Reviews', [['studio_title', 'Photos heading, before the first review'], ['studio_text', 'Photos text, before the first review', 1], ['reviews_title', 'Heading before the first review'], ['reviews_text', 'Text before the first review', 1], ['reviews_title_full', 'Heading above reviews'], ['reviews_text_full', 'Text above reviews', 1], ['reviews_button', 'Button']]],
  ['faq', 'Questions and answers', [['faq_title', 'Heading']]],
  ['contact', 'Contact', [['contact_title', 'Heading'], ['form_title', 'Form heading'], ['form_button', 'Form button']]],
  ['footer', 'Bottom of the page', [['footer_text', 'Text', 1]]],
];

// The same text for the same content, whatever the order of its keys
const sameText = (x) => JSON.stringify(x, (k, v) => v && typeof v === 'object' && !Array.isArray(v) ? Object.fromEntries(Object.entries(v).sort(([a], [b]) => a < b ? -1 : 1)) : v);
const publishedSite = () => ({ ...completeWebsite(data.settings.website), pictures: { ...data.site } });
const siteChanged = () => Boolean(site) && sameText(site) !== siteSaved;

function loadSite() {
  const now = publishedSite();
  const saved = data.draft?.content;
  site = saved ? { ...completeWebsite(saved), pictures: { ...now.pictures, ...saved.pictures } } : now;
  siteSaved = sameText(site);
}

function websitePage() {
  if (!data.siteReady) {
    view.innerHTML = `<div class="view-head"><h1>Website</h1></div>${empty('database', 'One step is missing. Run the file database/website.sql in the Supabase SQL Editor, then open this page again.')}`;
    return;
  }
  if (!siteChanged()) loadSite();
  view.innerHTML = `<div class="view-head"><h1>Website</h1></div>
    <div class="site-edit">
      <div class="site-form">
        <div class="chips" id="site-tabs" role="group" aria-label="Part of the website">${Object.entries(SITE_TABS).map(([id, name]) => `<button type="button" class="chip" data-do="openSiteTab" data-id="${id}" aria-pressed="${id === siteTab}">${name}</button>`).join('')}</div>
        <div id="site-body"></div>
      </div>
      <aside class="site-preview" id="site-preview" aria-label="Preview">
        <div class="preview-head"><strong>Preview</strong>
          <button type="button" class="chip" data-do="previewSize" data-id="phone" aria-pressed="${!previewWide}">Phone</button>
          <button type="button" class="chip" data-do="previewSize" data-id="computer" aria-pressed="${previewWide}">Computer</button>
          <button type="button" class="icon preview-close" data-do="closePreview" aria-label="Close preview"><i class="ph ph-x" aria-hidden="true"></i></button></div>
        <div class="preview-frame" id="preview-frame"><iframe id="preview" src="/" title="Preview of the website"></iframe></div>
      </aside>
    </div>
    <div class="site-bar"><p id="site-state" role="status"></p>
      <button type="button" class="link" id="site-undo" data-do="discardDraft">Undo all</button>
      <button type="button" class="btn btn-ghost preview-open" data-do="openPreview"><i class="ph ph-eye" aria-hidden="true"></i> Preview</button>
      <button type="button" class="btn btn-ghost" id="site-draft" data-do="saveDraft">Save draft</button>
      <button type="button" class="btn btn-primary" data-do="publishSite">Publish</button></div>`;
  new ResizeObserver(fitPreview).observe(byId('preview-frame'));
  siteBody();
  siteState();
  glidePill(byId('site-tabs'), false);
  glidePill(document.querySelector('.preview-head'), false);
}

function siteBody() {
  byId('site-body').innerHTML = { look: lookTab, delivery: deliveryTab, contact: contactTab, home: homeTab, questions: questionsTab, policies: policiesTab, history: historyTab }[siteTab]();
  if (siteTab === 'home') {
    sortable(byId('site-sections'), (ids) => { site.sections = ids.map(id => site.sections.find(s => s.id === id)); siteTouched(); });
  }
}
function openSiteTab(id) {
  siteTab = id;
  document.querySelectorAll('#site-tabs .chip').forEach(b => b.setAttribute('aria-pressed', String(b.dataset.id === id)));
  glidePill(byId('site-tabs'));
  document.querySelector('#site-tabs [aria-pressed="true"]').scrollIntoView({ block: 'nearest', inline: 'nearest' });
  siteBody();
  sendPreview({ look: 'hero', delivery: 'delivery', contact: 'contact', home: 'hero', questions: 'faq' }[id]);
}

// ---------- Fields: data-path names the setting ----------
const atPath = (path) => path.split('.').reduce((x, k) => x[k], site);
function setPath(path, value) {
  const keys = path.split('.');
  const last = keys.pop();
  keys.reduce((x, k) => x[k], site)[last] = value;
}
function siteField(path, label, { long, number, max = 120, hint = '', part = '', value = atPath(path) } = {}) {
  const id = `s-${path.replaceAll('.', '-')}`;
  const common = `id="${id}" data-path="${path}" data-part="${part}" placeholder="${escapeHtml(hint)}"`;
  return `<div class="form-group"><label for="${id}">${escapeHtml(label)}</label>${long ? `<textarea ${common} maxlength="${max}">${escapeHtml(value)}</textarea>`
    : number ? `<input type="number" ${common} min="0" max="${number}" step="1" inputmode="numeric" value="${value ?? ''}">`
    : `<input ${common} maxlength="${max}" value="${escapeHtml(value)}">`}</div>`;
}
const WORDS_HINT = '<p class="hint gap">These words fill themselves in: {delivery charge}, {whatsapp}, {not delivered}. In the first heading, {occasion} is the word that changes. In the heading above the mug, a word between two stars, like *name*, is shown in handwriting.</p>';

function pictureChoice(slot, kind, name, note = '') {
  return `<div class="site-pic">${thumb(site.pictures[slot], kind === 'logo' ? 'thumb square' : 'thumb')}<div><strong>${name}</strong>${note ? `<p class="hint">${note}</p>` : ''}</div>
    <button type="button" class="btn btn-ghost" data-do="sitePicture" data-id="${slot}" data-kind="${kind}" aria-label="Change ${name.toLowerCase()}">Change</button></div>`;
}

// ---------- The parts ----------
const sameColors = (a, b) => Object.keys(THEME_COLORS).every(k => a[k].toLowerCase() === b[k].toLowerCase());
function lookTab() {
  const t = site.theme;
  return `<h2>Ready themes</h2>
    <div class="themes">${THEMES.map((theme, i) => `<button type="button" class="theme" data-do="useTheme" data-id="${i}" aria-pressed="${sameColors(t, theme.colors)}">
      <span class="swatches" aria-hidden="true">${['main', 'accent', 'bg', 'text'].map(k => `<i style="background:${theme.colors[k]}"></i>`).join('')}</span>${theme.name}</button>`).join('')}</div>
    <h2>Your colors</h2>
    <div class="colors">${Object.entries(THEME_COLORS).map(([key, name]) => `<div class="color"><input type="color" id="c-${key}" data-color="${key}" value="${t[key]}" aria-label="${name}">
      <label for="h-${key}">${name}</label><input id="h-${key}" data-color="${key}" value="${t[key]}" maxlength="7" spellcheck="false" autocomplete="off"></div>`).join('')}</div>
    <div id="color-problems" role="status">${problemsMarkup()}</div>
    <h2>Buttons and headings</h2>
    <div class="form-row keep">
      <div class="form-group"><label for="s-shape">Button shape</label><select id="s-shape" data-path="theme.shape">${options(Object.entries(SHAPES).map(([k, v]) => [k, v[0]]), t.shape)}</select></div>
      <div class="form-group"><label for="s-font">Heading font</label><select id="s-font" data-path="theme.font">${options(Object.keys(FONTS).map(f => [f, f]), t.font)}</select></div>
    </div>
    <button type="button" class="link" data-do="defaultTheme">Back to default theme</button>
    <h2>Logo and pictures</h2>
    ${pictureChoice('logo', 'logo', 'Logo')}${pictureChoice('icon', 'logo', 'Browser icon', 'The small picture on the browser tab.')}
    ${pictureChoice('share', 'share', 'Sharing picture', 'Shown when someone sends your website link on WhatsApp or Facebook.')}`;
}
function problemsMarkup() {
  if (Object.keys(THEME_COLORS).some(k => !isColor(site.theme[k]))) return '<p class="message">Write each color as # and 6 letters or numbers, for example #2456e6.</p>';
  return colorProblems(site.theme).map(([key, message, better]) => `<p class="message warn">${message}${better ? ` <button type="button" class="link" data-do="fixColor" data-id="${key}" data-color-value="${better}"><i class="dot" style="background:${better}"></i>Use ${better}</button>` : ' Make the two colors more different.'}</p>`).join('');
}
function setTheme(colors) { Object.assign(site.theme, colors); siteBody(); siteTouched(); }
const useTheme = (i) => setTheme(Object.fromEntries(Object.keys(THEME_COLORS).map(k => [k, THEMES[i].colors[k]])));
const defaultTheme = () => { setTheme(DEFAULT_WEBSITE.theme); toast('Default theme chosen. Press Publish to use it.'); };
const fixColor = (key, el) => setTheme({ [key]: el.dataset.colorValue });

function deliveryTab() {
  const d = site.delivery;
  return `<h2>Delivery charge</h2>
    <p class="hint gap">Change it here once. The delivery box, questions, order form, total and WhatsApp message all follow.</p>
    <div class="form-row keep">${siteField('delivery.charge', 'Delivery charge (Rs.)', { number: 99999 })}${siteField('delivery.free_above', 'Free delivery from (Rs.)', { number: 9999999, hint: 'No free delivery' })}</div>
    <h2>Different charge for a city</h2>
    ${d.cities.length ? d.cities.map((c, i) => `<div class="opt"><input data-path="delivery.cities.${i}.name" value="${escapeHtml(c.name)}" maxlength="60" aria-label="City ${i + 1}" placeholder="City">
      <input type="number" class="city-charge" data-path="delivery.cities.${i}.charge" value="${c.charge ?? ''}" min="0" max="99999" step="1" inputmode="numeric" aria-label="Charge for city ${i + 1}" placeholder="Rs.">
      <button type="button" class="icon" data-do="removeCity" data-id="${i}" aria-label="Remove ${escapeHtml(c.name || 'city')}"><i class="ph ph-x" aria-hidden="true"></i></button></div>`).join('') : '<p class="hint">Every city has the same charge now.</p>'}
    <button type="button" class="link" data-do="addCity"><i class="ph ph-plus" aria-hidden="true"></i> Add a city</button>
    <h2>Other details</h2>
    ${siteField('delivery.days', 'Delivery time (leave empty to hide it)', { hint: 'For example 3 to 5 days' })}
    ${siteField('delivery.note', 'What you do not deliver', { max: 200 })}
    <h2>Payment rules</h2>
    <p class="hint gap">Customers see these on the order form and after ordering. An empty rule is not shown. The website never takes card details.</p>
    ${siteField('payment.advance', 'Advance before you start (% of the total)', { number: 100, hint: 'No advance' })}
    ${siteField('payment.methods', 'How customers can pay', { hint: 'For example Easypaisa, JazzCash or bank transfer' })}
    ${siteField('payment.cancel', 'If the customer cancels', { max: 300, long: 1, hint: 'For example what happens to the advance' })}`;
}
function addCity() { site.delivery.cities.push({ name: '', charge: site.delivery.charge }); siteBody(); siteTouched(); [...document.querySelectorAll('#site-body .opt')].at(-1).querySelector('input').focus(); }
function removeCity(i) { site.delivery.cities.splice(i, 1); siteBody(); siteTouched(); }

function contactTab() {
  return `<h2>Contact</h2>
    ${siteField('contact.whatsapp', 'WhatsApp number', { max: 20, value: localNumber(site.contact.whatsapp), hint: '0333-1234567' })}
    ${siteField('contact.instagram', 'Instagram name or link', { max: 120, hint: 'dreamygift_studio' })}
    ${siteField('contact.address', 'Address')}
    ${siteField('contact.hours', 'Opening hours (leave empty to hide them)', { hint: 'For example 10 am to 8 pm, closed on Friday' })}`;
}

function homeTab() {
  return `<h2>Sections</h2><p class="hint gap">Drag the dots to change the order. The top of the page always stays first.</p>
    <div class="rows" id="site-sections">${site.sections.map(s => `<div class="row${s.show ? '' : ' off'}" data-id="${s.id}">${handleFor(SECTION_NAMES[s.id])}<strong class="grow">${SECTION_NAMES[s.id]}</strong>
      <button type="button" class="icon" data-do="toggleSection" data-id="${s.id}" aria-label="${s.show ? 'Hide' : 'Show'} ${SECTION_NAMES[s.id]}"><i class="ph ph-${s.show ? 'eye' : 'eye-slash'}" aria-hidden="true"></i></button></div>`).join('')}</div>
    <h2>Words and pictures</h2>${WORDS_HINT}
    ${TEXT_PARTS.map(([part, name, fields, pic]) => `<details class="words" data-part="${part}"><summary>${name}<i class="ph ph-caret-down" aria-hidden="true"></i></summary><div>
      ${pic ? pictureChoice(pic[0], pic[1], pic[0] === 'mug' ? 'Mug picture' : 'Main picture') : ''}
      ${fields.map(([key, label, long]) => siteField(`texts.${key}`, label, { long, max: long ? 400 : 90, part })).join('')}</div></details>`).join('')}`;
}
function toggleSection(id) {
  const s = site.sections.find(x => x.id === id);
  s.show = !s.show;
  const row = document.querySelector(`#site-sections [data-id="${id}"]`);
  row.classList.toggle('off', !s.show);
  const button = row.querySelector('[data-do]');
  button.setAttribute('aria-label', `${s.show ? 'Hide' : 'Show'} ${SECTION_NAMES[id]}`);
  button.firstElementChild.className = `ph ph-${s.show ? 'eye' : 'eye-slash'}`;
  siteTouched();
}

function questionsTab() {
  return `<h2>Questions and answers</h2>${WORDS_HINT}
    ${site.faq.map((f, i) => `<div class="qa">${siteField(`faq.${i}.q`, `Question ${i + 1}`, { max: 160 })}${siteField(`faq.${i}.a`, 'Answer', { long: 1, max: 1000 })}
      <div class="qa-acts"><button type="button" class="icon" data-do="moveQuestion" data-id="${i}" data-by="-1" aria-label="Move question ${i + 1} up"${i ? '' : ' disabled'}><i class="ph ph-arrow-up" aria-hidden="true"></i></button>
        <button type="button" class="icon" data-do="moveQuestion" data-id="${i}" data-by="1" aria-label="Move question ${i + 1} down"${i < site.faq.length - 1 ? '' : ' disabled'}><i class="ph ph-arrow-down" aria-hidden="true"></i></button>
        <button type="button" class="icon text-danger" data-do="removeQuestion" data-id="${i}" aria-label="Delete question ${i + 1}"><i class="ph ph-trash" aria-hidden="true"></i></button></div></div>`).join('')}
    <button type="button" class="link" data-do="addQuestion"><i class="ph ph-plus" aria-hidden="true"></i> Add a question</button>`;
}
function addQuestion() { site.faq.push({ q: '', a: '' }); siteBody(); siteTouched(); byId(`s-faq-${site.faq.length - 1}-q`).focus(); }
function moveQuestion(id, el) {
  const from = Number(id), to = from + Number(el.dataset.by);
  site.faq.splice(to, 0, ...site.faq.splice(from, 1));
  siteBody();
  siteTouched();
}
async function removeQuestion(i) {
  if ((site.faq[i].q || site.faq[i].a) && !await ask('Delete this question?', site.faq[i].q, 'Delete question')) return;
  site.faq.splice(i, 1);
  siteBody();
  siteTouched();
}

function policiesTab() {
  return `<h2>Privacy and returns</h2><p class="hint gap">Links at the bottom of the website open these texts. An empty text hides its link.</p>
    ${siteField('policies.privacy', 'Privacy', { long: 1, max: 6000 })}${siteField('policies.returns', 'Returns', { long: 1, max: 6000, hint: 'For example what happens if a gift arrives broken' })}`;
}

function historyTab() {
  const parts = { theme: 'colors', pictures: 'pictures', delivery: 'delivery', payment: 'payment', contact: 'contact', sections: 'sections', texts: 'words', faq: 'questions', policies: 'policies' };
  return `<h2>Published versions</h2><p class="hint gap">The last 20 are kept.</p><div class="rows">${data.versions.map((v, i) => {
    const before = data.versions[i + 1]?.content;
    const changed = before ? Object.keys(parts).filter(k => sameText(before[k]) !== sameText(v.content[k])).map(k => parts[k]) : [];
    return `<div class="row"><span class="grow"><strong>${niceDate(v.published_at)}</strong><p>${changed.length ? `Changed: ${changed.join(', ')}` : before ? 'No changes' : 'Oldest kept version'}</p></span>
      ${i ? `<button type="button" class="btn btn-ghost" data-do="restoreSite" data-id="${v.id}" aria-label="Restore the version of ${niceDate(v.published_at)}">Restore</button>` : '<span class="marks">On the website</span>'}</div>`;
  }).join('')}</div>`;
}

async function sitePicture(slot, el) {
  const picked = await pickPictures(el.dataset.kind, [site.pictures[slot]], true);
  if (!picked?.[0] || picked[0] === site.pictures[slot]) return;
  site.pictures[slot] = picked[0];
  const open = [...document.querySelectorAll('.words[open]')].map(d => d.dataset.part);
  siteBody();
  document.querySelectorAll('.words').forEach(d => { d.open = open.includes(d.dataset.part); });
  siteTouched();
}

view.addEventListener('input', (e) => {
  const { path, color } = e.target.dataset;
  if (!site || (!path && !color)) return;
  if (color) {
    const value = e.target.value.trim().toLowerCase();
    site.theme[color] = value;
    if (isColor(value)) { byId(`c-${color}`).value = value; if (e.target.type === 'color') byId(`h-${color}`).value = value; }
    byId('color-problems').innerHTML = problemsMarkup();
    document.querySelectorAll('.theme').forEach((b, i) => b.setAttribute('aria-pressed', String(sameColors(site.theme, THEMES[i].colors))));
  } else {
    let value = e.target.value;
    if (e.target.type === 'number') value = value === '' ? null : Number(value);
    if (path === 'contact.whatsapp') value = value.replace(/\D/g, '').replace(/^00/, '').replace(/^0/, '92');
    if (path === 'contact.instagram') value = value.trim().replace(/^.*instagram\.com\//i, '').replace(/^@/, '').replace(/[/?].*$/, '');
    setPath(path, value);
  }
  siteTouched();
});
// The preview shows the part being edited
view.addEventListener('focusin', (e) => { if (e.target.dataset.part) sendPreview(e.target.dataset.part === 'footer' ? 'year' : e.target.dataset.part); });

// ---------- Preview ----------
function sendPreview(show) {
  const frame = byId('preview');
  if (!frame || !site) return;
  const pictures = Object.fromEntries(Object.values(site.pictures).map(pictureOf).filter(Boolean).map(p => [p.id, { srcs: p.srcs, alt: p.alt, cutout: p.cutout }]));
  frame.contentWindow.postMessage({ website: site, pictures, show }, location.origin);
}
window.addEventListener('message', (e) => { if (e.origin === location.origin && e.source === byId('preview')?.contentWindow && e.data === 'preview-ready') sendPreview(); });
function fitPreview() {
  const box = byId('preview-frame');
  if (!box?.clientWidth) return;
  const width = previewWide ? 1280 : 390;
  const scale = Math.min(1, box.clientWidth / width);
  Object.assign(byId('preview').style, { width: `${width}px`, height: `${box.clientHeight / scale}px`, transform: `scale(${scale})`, marginLeft: `${Math.max(0, (box.clientWidth - width * scale) / 2)}px` });
}
function previewSize(id) {
  previewWide = id === 'computer';
  document.querySelectorAll('.preview-head .chip').forEach(b => b.setAttribute('aria-pressed', String(b.dataset.id === id)));
  glidePill(document.querySelector('.preview-head'));
  fitPreview();
}
function openPreview() { byId('site-preview').classList.add('open'); document.querySelector('.preview-close').focus(); }
function closePreview() { byId('site-preview').classList.remove('open'); document.querySelector('.preview-open').focus(); }

// ---------- Save draft, publish, restore ----------
let previewWait;
function siteTouched() {
  siteState();
  clearTimeout(previewWait);
  previewWait = setTimeout(sendPreview, 120);
}
function siteState() {
  const changed = siteChanged();
  byId('site-state').textContent = changed ? 'Not saved yet' : data.draft ? 'Draft saved. Customers do not see it yet.' : 'No changes';
  byId('site-undo').hidden = !changed && !data.draft;
  byId('site-draft').disabled = !changed;
}
window.addEventListener('beforeunload', (e) => { if (siteChanged()) e.preventDefault(); });

// The first thing that must be corrected: [part of the page, message, field]
function siteProblem() {
  const { theme, delivery, payment, contact, texts, faq } = site;
  const whole = (n, max) => Number.isInteger(n) && n >= 0 && n <= max;
  const wrong = [
    [Object.keys(THEME_COLORS).every(k => isColor(theme[k])), 'look', 'One of the colors is not valid.', `h-${Object.keys(THEME_COLORS).find(k => !isColor(theme[k]))}`],
    [whole(delivery.charge, 99999), 'delivery', 'Write the delivery charge as a whole number. Use 0 for free delivery.', 's-delivery-charge'],
    [delivery.free_above === null || (whole(delivery.free_above, 9999999) && delivery.free_above > 0), 'delivery', 'Write a whole number for free delivery, or leave it empty.', 's-delivery-free_above'],
    [delivery.cities.every(c => c.name.trim() && whole(c.charge, 99999)), 'delivery', 'Every city needs a name and a charge.'],
    [new Set(delivery.cities.map(c => cityKey(c.name))).size === delivery.cities.length, 'delivery', 'A city is written twice.'],
    [delivery.note.trim(), 'delivery', 'Write what you do not deliver. Customers must always see it.', 's-delivery-note'],
    [payment.advance === null || (whole(payment.advance, 100) && payment.advance > 0), 'delivery', 'Write the advance as a whole number from 1 to 100, or leave it empty.', 's-payment-advance'],
    [/^(92\d{10}|(?!92)[1-9]\d{9,14})$/.test(contact.whatsapp), 'contact', 'Check the WhatsApp number, for example 0333-1234567.', 's-contact-whatsapp'],
    [/^[A-Za-z0-9._]{0,30}$/.test(contact.instagram), 'contact', 'Check the Instagram name. Use only letters, numbers, dots and underscores.', 's-contact-instagram'],
    ...Object.keys(DEFAULT_WEBSITE.texts).filter(k => /title|button/.test(k)).map(k => [texts[k].trim(), 'home', 'A heading or button is empty.', `s-texts-${k}`]),
    ...faq.map((f, i) => [f.q.trim() && f.a.trim(), 'questions', 'Every question needs an answer, and every answer a question.', `s-faq-${i}-${f.q.trim() ? 'a' : 'q'}`]),
  ].find(([ok]) => !ok);
  return wrong?.slice(1);
}

async function storeSite(action, message, pressedButton, words) {
  // Nothing can be edited until the saved version is back on the screen, so no typing is lost
  const page = view.querySelector('.site-edit');
  const bar = view.querySelector('.site-bar');
  const button = document.activeElement;
  page.inert = bar.inert = true;
  const progress = pressedButton && progressButton(pressedButton, words[0]);
  try {
    if (!await save(action, message)) return;
    await progress?.done(words[1]);
    progress?.end();
    await load();
    loadSite();
    siteBody();
    siteState();
    sendPreview();
  } finally {
    progress?.end();
    page.inert = bar.inert = false;
    if (button?.isConnected) button.focus({ preventScroll: true });
  }
}
const saveDraft = (_, button) => storeSite(db.rpc('save_draft', { content: site }), 'Draft saved. Customers do not see it yet.', button, ['Saving draft', 'Draft saved']);
async function discardDraft() {
  if (!await ask('Undo all changes?', 'Your changes and the draft will be removed. The website stays as customers see it now.', 'Undo all', true)) return;
  await storeSite(db.rpc('save_draft', { content: null }), 'Changes removed');
}
async function publishSite(_, button) {
  const problem = siteProblem();
  if (problem) {
    const [tab, message, field] = problem;
    if (siteTab !== tab) openSiteTab(tab);
    const el = field && byId(field);
    if (el) { el.closest('details')?.setAttribute('open', ''); el.focus(); }
    return toast(message, true);
  }
  if (!siteChanged() && !data.draft) return toast('There is nothing new to publish.');
  const hard = colorProblems(site.theme);
  if (hard.length && !await ask('Publish with colors that are hard to read?', `${hard.map(h => h[1]).join('\n')}\n\nYou can go back and use the suggested color.`, 'Publish anyway')) return;
  await storeSite(db.rpc('publish_website', { content: site }), 'Published. Customers see it now.', button, ['Publishing', 'Published']);
}
async function restoreSite(id) {
  const v = data.versions.find(x => String(x.id) === id);
  if (!await ask('Restore this version?', `The website goes back to ${niceDate(v.published_at)} right away.${siteChanged() || data.draft ? ' Your draft will be removed.' : ''}`, 'Restore', true)) return;
  // A picture deleted since then keeps the current one
  const pictures = Object.fromEntries(Object.entries({ ...data.site, ...v.content.pictures }).map(([slot, p]) => [slot, pictureOf(p) ? p : data.site[slot]]));
  await storeSite(db.rpc('publish_website', { content: { ...completeWebsite(v.content), pictures } }), 'Restored. Customers see it now.');
}
