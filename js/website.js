// What the owner can change in /admin under "Website": colors, delivery, contact, texts, sections, questions, policies.
// These are the starting values. After the database is connected, the published version comes from there.

const DEFAULT_WEBSITE = {
  theme: {
    main: '#2456e6', accent: '#1f86f2', bg: '#f5f9ff', text: '#0f1a3d',
    button: '#2456e6', button_text: '#ffffff', button_hover: '#1b44bd', shape: 'pill', font: 'Gabarito',
  },
  delivery: { charge: 300, free_above: null, cities: [], days: '', note: 'We do not deliver cakes or fresh flowers.' },
  // Empty means the website does not show it
  payment: { methods: '', advance: null, cancel: '' },
  contact: { whatsapp: '923336861680', instagram: 'dreamygift_studio', address: 'Muzaffargarh, Punjab', hours: '' },
  sections: [
    { id: 'categories', show: true }, { id: 'occasions', show: true }, { id: 'popular', show: true }, { id: 'customize', show: true }, { id: 'how', show: true },
    { id: 'delivery', show: true }, { id: 'reviews', show: true }, { id: 'faq', show: true }, { id: 'contact', show: true },
  ],
  texts: {
    hero_title: 'Handmade gifts, made for their {occasion}',
    hero_text: 'Baskets, bouquets, gift boxes, name mugs and pens, made in Muzaffargarh and delivered all over Pakistan.',
    hero_button: 'Shop gifts', hero_button2: 'Customize a gift',
    categories_title: 'What would you like to give?',
    occasions_title: 'What are you celebrating?', occasions_text: 'Pick the occasion and see gifts that suit it.',
    popular_title: 'Popular gifts', popular_text: 'Every gift is made after you order, so you can change the colors and what goes inside.', popular_button: 'See all gifts',
    customize_title: 'Put their *name* on it', customize_text: 'Tell us the name, the words or the design. We confirm the spelling with you before we start.',
    try_title: 'See their name before you order', try_text: 'Type a name and watch it appear on the gift.',
    mug_title: 'Name mug', mug_text: 'Add a name, a message and your own photo, and see the mug before you order.', mug_button: 'Design your mug',
    pen_title: 'Metallic name pen', pen_text: 'Comes in a box. Write a name on the pen, and your own words on the box.', pen_button: 'Design your pen',
    card_title: 'Printed card', card_text: 'Your own words on a card, with a gift or on its own.', card_button: 'Order a card',
    pipe_title: 'Pipe cleaner designs', pipe_text: 'Tap a keyring to order it in any color. Saw another design on Pinterest? Send us the picture on WhatsApp.', pipe_button: 'Send your own',
    how_title: 'How to order',
    step1_title: 'Choose your gifts', step1_text: 'Press Order on a gift. You can add more gifts to the same order.',
    step2_title: 'Tell us the details', step2_text: 'Add your colors, names, address and delivery date.',
    step3_title: 'Confirm on WhatsApp', step3_text: 'We agree the price with you, then we start making it.',
    delivery_title: 'We deliver all over Pakistan', delivery_text: 'Packed in Muzaffargarh and sent to any city.',
    studio_title: 'From our studio', studio_text: 'A closer look at gifts we made.',
    reviews_title: 'Bought a gift from us?', reviews_text: 'Tell other customers how it went. We show reviews here after we check them.', reviews_button: 'Write a review',
    reviews_title_full: 'What customers say', reviews_text_full: 'Reviews from people who ordered from us.',
    faq_title: 'Questions and answers',
    contact_title: 'Have an idea of your own?', form_title: 'Send us your idea', form_button: 'Send via WhatsApp',
    footer_text: 'Handmade gifts from Muzaffargarh, delivered all over Pakistan.',
  },
  faq: [
    { q: 'How do I place an order?', a: 'Tap Order on any gift and fill in the short form, or message us on WhatsApp at {whatsapp}. We confirm the price and delivery date with you before we start.' },
    { q: 'Can I choose the colors and design?', a: 'Yes. Tell us your colors, theme and budget. For pipe cleaner keyrings you can also send a Pinterest picture or your own drawing.' },
    { q: 'Where do you deliver?', a: 'We deliver all over Pakistan. Delivery charges are {delivery charge}. {not delivered}' },
    { q: 'How do I check my order?', a: 'You get a tracking ID after ordering. Press Track order on this page, or send the ID to us on WhatsApp.' },
    { q: 'How is my information used?', a: 'Your name, number, address and any photo you send are used only to prepare and deliver your order. We delete your photo 60 days after delivery.' },
  ],
  policies: { privacy: 'Your name, number, address and any photo you send are used only to prepare and deliver your order. We delete your photo 60 days after delivery.', returns: '' },
};

const THEME_COLORS = {
  main: 'Main color', accent: 'Ribbon color', bg: 'Background', text: 'Text',
  button: 'Button', button_text: 'Button text', button_hover: 'Button when touched',
};
const THEMES = [
  { name: 'Dreamy Blue', colors: DEFAULT_WEBSITE.theme },
  { name: 'Eid', colors: { main: '#0f6b4a', accent: '#c9982f', bg: '#f3faf6', text: '#10291f', button: '#0f6b4a', button_text: '#ffffff', button_hover: '#0a5138' } },
  { name: 'Wedding', colors: { main: '#9b2f52', accent: '#d98aa0', bg: '#fdf5f7', text: '#3a1522', button: '#9b2f52', button_text: '#ffffff', button_hover: '#7c2241' } },
  { name: 'Birthday', colors: { main: '#c2361f', accent: '#f2a03d', bg: '#fff8f1', text: '#38190f', button: '#c2361f', button_text: '#ffffff', button_hover: '#9d2915' } },
];
const SHAPES = { pill: ['Round', '999px'], soft: ['Soft corners', '14px'], square: ['Square', '4px'] };
// Heading fonts, with the name Google Fonts uses
const FONTS = { Gabarito: '', Poppins: 'Poppins:wght@600;700', Quicksand: 'Quicksand:wght@600;700', 'Baloo 2': 'Baloo+2:wght@600;700', 'Playfair Display': 'Playfair+Display:wght@600;700' };

// Texts of the first design. Where the owner never changed them, the website uses the new ones above.
const OLD_TEXTS = {
  hero_title: 'Gifts sent all over Pakistan', customize_title: 'Put their name on it',
  hero_text: 'Handmade baskets, bouquets, gift boxes, name mugs and pens, made to order in Muzaffargarh.',
};

// Anything missing or wrong in a saved version is filled from the starting values
function completeWebsite(saved) {
  const site = structuredClone(DEFAULT_WEBSITE);
  if (!saved) return site;
  for (const part of ['theme', 'delivery', 'payment', 'contact', 'texts', 'policies']) Object.assign(site[part], saved[part]);
  for (const key in OLD_TEXTS) if (site.texts[key] === OLD_TEXTS[key]) site.texts[key] = DEFAULT_WEBSITE.texts[key];
  for (const key of Object.keys(THEME_COLORS)) if (!isColor(site.theme[key])) site.theme[key] = DEFAULT_WEBSITE.theme[key];
  if (!Object.hasOwn(SHAPES, site.theme.shape)) site.theme.shape = 'pill';
  if (!Object.hasOwn(FONTS, site.theme.font)) site.theme.font = 'Gabarito';
  if (Array.isArray(saved.faq)) site.faq = saved.faq;
  if (Array.isArray(saved.sections)) {
    const known = saved.sections.filter(s => site.sections.some(d => d.id === s.id));
    site.sections = [...known, ...site.sections.filter(d => !known.some(s => s.id === d.id))];
  }
  return site;
}

// ---------- Delivery: the same rule as public.delivery_for() in the database, which has the final word ----------
const cityKey = (name) => String(name ?? '').trim().replace(/\s+/g, ' ').toLowerCase();
function deliveryFor(delivery, city, subtotal) {
  if (delivery.free_above && subtotal !== null && subtotal >= delivery.free_above) return 0;
  const found = delivery.cities.find(c => cityKey(c.name) === cityKey(city));
  return Number(found ? found.charge : delivery.charge);
}
const chargeText = (n) => Number(n) ? rupees(n) : 'Free';
const localNumber = (whatsapp) => whatsapp.replace(/^92(\d{3})(\d{7})$/, '0$1-$2');

// {delivery charge}, {whatsapp} and {not delivered} inside any text follow the settings
function fillText(text, site) {
  const words = { 'delivery charge': chargeText(site.delivery.charge), whatsapp: localNumber(site.contact.whatsapp), 'not delivered': site.delivery.note, studio: site.contact.address.split(',')[0] || 'our studio' };
  return String(text).replace(/\{([a-z ]+)\}/gi, (all, word) => words[word.toLowerCase()] ?? all).trim();
}

// Headings can have a word in handwriting: *name*. {occasion} is the word that changes at the top of the page.
const HERO_WORDS = ['moment', 'birthday', 'Eid', 'wedding', 'graduation'];
const richText = (text) => escapeHtml(text).replace(/\*([^*]+)\*/g, '<em class="hand">$1</em>');
function heroTitle(text) {
  const word = `<span class="occasion"><span class="sr-only">${HERO_WORDS[0]}</span><span class="words" aria-hidden="true">${HERO_WORDS.map((w, i) => `<span${i ? '' : ' class="on"'}>${w}</span>`).join('')}</span><svg class="ribbon-line" viewBox="0 0 300 20" preserveAspectRatio="none" aria-hidden="true"><path d="M5 13C60 3 118 3 158 10S252 17 295 6" pathLength="1"></path></svg></span>`;
  return text.split(/(?<=,)\s+/).map(line => `<span class="h-line">${richText(line).replace('{occasion}', word)}</span>`).join(' ');
}

// ---------- Colors ----------
const isColor = (value) => /^#[0-9a-f]{6}$/i.test(value);
const channels = (hex) => [1, 3, 5].map(i => parseInt(hex.slice(i, i + 2), 16));
const mix = (a, b, share) => { const y = channels(b); return `#${channels(a).map((v, i) => Math.round(v + (y[i] - v) * share).toString(16).padStart(2, '0')).join('')}`; };
const glass = (hex, alpha) => `rgba(${channels(hex).join(', ')}, ${alpha})`;
function brightness(hex) {
  const [r, g, b] = channels(hex).map(v => { const c = v / 255; return c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4; });
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}
// 4.5 or more is easy to read (WCAG AA)
function contrast(a, b) { const [x, y] = [brightness(a), brightness(b)].sort((m, n) => n - m); return (x + 0.05) / (y + 0.05); }
const isReadable = (color, grounds) => grounds.every(g => contrast(color, g) >= 4.5);
// The closest darker or lighter shade that can be read on every ground, or null
function readableColor(color, grounds) {
  for (let share = 0; share <= 1.001; share += 0.02) {
    for (const end of ['#000000', '#ffffff']) { const c = mix(color, end, Math.min(1, share)); if (isReadable(c, grounds)) return c; }
  }
  return null;
}
const surfaceOf = (theme) => brightness(theme.bg) < 0.2 ? mix(theme.bg, '#ffffff', 0.08) : '#ffffff';

// Text that is hard to read with these colors: [setting, message, better color]
function colorProblems(theme) {
  const surface = surfaceOf(theme);
  return [
    ['text', 'The text is hard to read on the background.', [theme.bg, surface]],
    ['main', 'Links and icons in the main color are hard to see on the background.', [theme.bg, surface]],
    ['button_text', 'The button text is hard to read on the button.', [theme.button]],
    ['button_text', 'The button text is hard to read when the button is touched.', [theme.button_hover]],
  ].filter(([key, , grounds]) => !isReadable(theme[key], grounds)).map(([key, message, grounds]) => {
    if (key !== 'button_text') {
      const better = readableColor(theme[key], grounds);
      // A few middle backgrounds suit neither dark nor light text: first make the background a little lighter
      return better ? [key, message, better] : ['bg', message, readableColor(theme.bg, ['#000000'])];
    }
    const both = readableColor(theme.button_text, [theme.button, theme.button_hover]);
    if (both) return [key, message, both];
    // No text color suits both button colors: first fix the text, then the color for touching
    return isReadable(theme.button_text, [theme.button]) ? ['button_hover', message, readableColor(theme.button_hover, [theme.button_text])] : [key, message, readableColor(theme.button_text, [theme.button])];
  });
}

// CSS values for a theme. The starting theme needs none: css/site.css already has it.
function themeStyle(theme) {
  const style = { '--r-btn': SHAPES[theme.shape][1], '--btn': theme.button, '--btn-text': theme.button_text, '--btn-hover': theme.button_hover };
  if (theme.font !== 'Gabarito') style['--font-display'] = `'${theme.font}', 'Outfit', system-ui, sans-serif`;
  if (['main', 'accent', 'bg', 'text'].every(k => theme[k].toLowerCase() === DEFAULT_WEBSITE.theme[k])) return style;
  const { main, accent, bg, text } = theme;
  const surface = surfaceOf(theme);
  const tint = mix(bg, main, 0.1);
  const on = (ground) => contrast('#ffffff', ground) >= 4.5 ? '#ffffff' : '#14141c';
  return Object.assign(style, {
    '--bg': bg, '--bg-2': tint, '--surface': surface, '--tile': mix(bg, main, 0.17), '--lilac': mix(bg, accent, 0.22),
    '--ink': text, '--ink-2': readableColor(mix(text, surface, 0.3), [bg, surface, tint]) || text, '--line': glass(text, 0.14),
    '--accent': main, '--accent-2': mix(main, '#000000', 0.2), '--on-accent': on(main), '--on-accent-2': on(main), '--accent-soft': glass(main, 0.09),
    '--on-ink': on(text), '--on-ink-2': readableColor(mix(on(text), text, 0.2), [text]) || on(text), '--name': readableColor(mix(accent, '#ffffff', 0.4), [text]) || on(text),
    '--ribbon-dark': mix(accent, '#000000', 0.22), '--ribbon': accent, '--ribbon-light': mix(accent, '#ffffff', 0.45),
  });
}
