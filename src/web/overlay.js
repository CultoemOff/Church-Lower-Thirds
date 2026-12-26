import {
  COMMENT_ICON,
  dateText,
  decorFor,
  decorName,
  fillCss,
  fontCss,
  givingQr,
  givingText,
  onColor,
  qrInk,
  cardQr,
  qrUrl,
  rgba,
  shadowCss,
  SOCIAL_ICONS,
  themed,
} from './js/look.js';
import { applyCustom, scopeCss, selectors } from './js/custom.js';
import { applyModel, MODELS, modelTemplate } from './js/models.js';

// The browser source page. Everything is laid out on a 1920x1080 stage (1080x1920 with
// ?layout=vertical) and scaled to the source size, so the same settings look the same at
// 720p, 1080p or 4K.
const stage = document.getElementById('stage');
const params = new URLSearchParams(location.search);
// ?preview=lower: the settings page shows one element, always on, over a sample background.
const preview = params.get('preview');
// ?only=lower (or lower,card): one OBS source per element; without it, every element.
// /source/names, /source/badge… are the same thing with the names of the source files.
const SLUGS = {
  all: '',
  names: 'lower',
  badge: 'top',
  ticker: 'ticker',
  'qr-card': 'card',
  schedule: 'agenda',
  social: 'social',
  comments: 'comment',
  countdown: 'countdown',
  raffle: 'raffle',
  logo: 'bug',
};
const slug = location.pathname.match(/^\/source\/([\w-]+)/)?.[1];
const only = (slug ? SLUGS[slug] : params.get('only'))?.split(',').filter(Boolean);
const vertical = params.get('layout') === 'vertical';
// ?preview=model&model=<id>: the small picture of a ready-made model in the settings. The
// saved settings are drawn with that model put on, on a smaller stage so that the
// elements, at their real size, can be told apart in a small frame.
// "custom:<id>" is one of the church's own models.
const shotCustom = preview === 'model' ? params.get('model')?.match(/^custom:(.+)$/)?.[1] : '';
const shot =
  preview === 'model' && !shotCustom
    ? MODELS.find((m) => m.id === params.get('model')) || MODELS[0]
    : null;
const small = !!shot || !!shotCustom;
const W = small ? 1440 : vertical ? 1080 : 1920,
  H = small ? 810 : vertical ? 1920 : 1080;
// Several elements shown together, to judge a whole look.
const together = preview === 'theme' || small;
// ?preview=card&thumb=1: the miniature of the QR card in the OBS dock. Only the card, as it
// will go on air, filling the frame; the dock sends what is being typed (a "card" message)
// so that it shows before "Mostrar" is clicked.
const thumb = preview === 'card' && params.get('thumb') === '1';
let cardDraft = null;
// ?edit=1: the settings page's layout editor. Everything is shown, still, and can be
// dragged to a new place or resized by its corner.
const edit = params.get('edit') === '1';
const roots = Object.fromEntries(
  [...document.querySelectorAll('.el')].map((e) => [e.dataset.el, e]),
);
const $ = (el, sel) => roots[el].querySelector(sel);
let config = null,
  // The settings as the server sent them; `config` is what is drawn (see dress()).
  saved = null,
  live = null,
  givingStamp = '';
const shown = {
  lower: {},
  top: {},
  card: {},
  bug: {},
  ticker: {},
  agenda: {},
  social: {},
  comment: {},
  countdown: {},
  raffle: {},
};

// ---- Custom models ----
// The CSS of the church's own model, read rule by rule before use (js/custom.js).
const customStyle = document.head.appendChild(document.createElement('style'));
// A model being written in the settings page: shown in its previews before it is saved.
let draft = null,
  customText = null;
/** The settings to draw: as saved, or with the model of a picture or of a draft put on. */
function dress() {
  if (!saved) return;
  config = saved;
  const tried = draft || (shotCustom && saved.customModels.find((m) => m.id === shotCustom));
  if (shot || tried || cardDraft) config = structuredClone(saved);
  if (cardDraft) Object.assign(config.card, cardDraft);
  if (shot) applyModel(config, shot);
  if (tried) {
    if (!config.customModels.some((m) => m.id === tried.id)) config.customModels.push(tried);
    // What the model does not draw stays as it is; out of an earlier custom model it
    // falls back to the first ready-made one.
    applyCustom(
      config,
      tried,
      Object.fromEntries(Object.keys(roots).map((el) => [el, modelTemplate(MODELS[0], el)])),
    );
  }
  const model = config.customModels.find((m) => m.id === config.theme.custom);
  if ((model?.css || '') !== customText) {
    customText = model?.css || '';
    customStyle.textContent = customText ? scopeCss(customText).css : '';
  }
}
addEventListener('message', (e) => {
  if (e.origin !== location.origin || e.data?.type !== 'draft' || !preview) return;
  draft = e.data.css ? { id: 'draft', name: '', css: String(e.data.css) } : null;
  dress();
  apply();
});

function fit() {
  if (thumb) return fitThumb();
  const s = Math.min(innerWidth / W, innerHeight / H) || 1;
  stage.style.transform = `scale(${s})`;
}
/** The miniature: the stage is moved and scaled so that the card alone fills the frame. */
let thumbShape = '';
function fitThumb() {
  const box = roots.card.querySelector('.box');
  stage.style.transform = 'none';
  const r = box.getBoundingClientRect();
  if (!r.width || !r.height) return;
  // Room for the shadow around the card.
  const pad = 26,
    s = Math.min(innerWidth / (r.width + pad * 2), innerHeight / (r.height + pad * 2), 1),
    x = innerWidth / 2 - s * (r.left + r.width / 2),
    y = innerHeight / 2 - s * (r.top + r.height / 2);
  stage.style.transform = `translate(${x}px, ${y}px) scale(${s})`;
  // The dock gives the frame the shape of the card (a tall card, a wide one).
  const shape = `${Math.round(r.width + pad * 2)}x${Math.round(r.height + pad * 2)}`;
  if (shape !== thumbShape) {
    thumbShape = shape;
    parent.postMessage(
      { source: 'clt-thumb', width: r.width + pad * 2, height: r.height + pad * 2 },
      location.origin,
    );
  }
}
addEventListener('resize', fit);
fit();
if (preview) document.documentElement.classList.add('preview');
if (thumb) {
  document.documentElement.classList.add('thumb');
  // The card changes size with its texts and when the QR or the logo arrives.
  new ResizeObserver(fitThumb).observe(roots.card.querySelector('.box'));
  for (const img of roots.card.querySelectorAll('img')) img.addEventListener('load', fitThumb);
  document.fonts?.ready.then(fitThumb);
  addEventListener('message', (e) => {
    if (e.origin !== location.origin || e.data?.type !== 'card') return;
    const { title, subtitle, qr, qrText } = e.data.card || {};
    cardDraft = e.data.card
      ? {
          title: String(title ?? ''),
          subtitle: String(subtitle ?? ''),
          qr: ['giving', 'pixkey', 'url', 'image'].includes(qr) ? qr : 'giving',
          qrText: String(qrText ?? ''),
        }
      : null;
    dress();
    apply();
  });
}
if (small) document.documentElement.classList.add('compact');
if (edit) document.documentElement.classList.add('edit');
if (vertical) document.documentElement.classList.add('vertical');

const setVars = (node, vars) => {
  for (const [k, v] of Object.entries(vars)) node.style.setProperty('--' + k, v);
};
function setImage(img, src) {
  if (img.getAttribute('src') !== src)
    src ? img.setAttribute('src', src) : img.removeAttribute('src');
}
// In the previews of the settings, a QR that cannot be made yet (the church has not filled
// in how it receives) shows a sample one, so the layout can still be judged. On air an
// incomplete QR stays empty: nothing wrong is ever broadcast.
const SAMPLE_QR = qrUrl('url', 'https://example.org');
// (Not in the dock's miniature: it shows what would really go on air.)
if (preview && !thumb)
  for (const img of document.querySelectorAll('.card .qrw img, .lower .qr img'))
    img.addEventListener('error', () => {
      if (img.getAttribute('src') !== SAMPLE_QR) img.setAttribute('src', SAMPLE_QR);
    });
const font = (c) => fontCss(c.font || config.brand.font);

// ---- Glass (theme.glass): the look of liquid glass on any model ----
// The plates become clear (their color at a third of its strength) and blur what is behind
// them, with a bright rim. Which parts are plates is read from the stylesheet itself: every
// rule that paints a background with the plate colors. So each model, today's and the ones
// still to come, gets the effect without a list to keep.
const GLASS = 0.3;
/** How solid the plates of an element are, in %. */
const plate = (c) => (c.opacity ?? 100) * (config.theme.glass ? GLASS : 1);
{
  const parts = [];
  for (const sheet of document.styleSheets) {
    let rules = [];
    try {
      rules = sheet.cssRules;
    } catch {
      // A stylesheet from elsewhere: not ours.
    }
    for (const r of rules) {
      if (!(r instanceof CSSStyleRule)) continue;
      const paint = [r.style.background, r.style.backgroundImage, r.style.backgroundColor];
      if (!paint.some((v) => /var\(--fill2?(-soft)?\)/.test(v))) continue;
      for (const sel of selectors(r.selectorText)) {
        const m = sel.match(
          /^\.(lower|top|ticker|card|agenda|social|comment|countdown|raffle)(?![\w-])/,
        );
        // The liquid models are glass already, in their own way.
        if (m && !sel.includes("'liquid'") && !sel.includes('"liquid"'))
          parts.push(`.${m[1]}[data-glass]${sel.slice(m[0].length)}`);
      }
    }
  }
  if (parts.length)
    document.head.appendChild(document.createElement('style')).textContent = `
.el[data-glass] .scaler { filter: none; }
${parts.join(',\n')} {
  -webkit-backdrop-filter: blur(22px) saturate(1.7);
  backdrop-filter: blur(22px) saturate(1.7);
  box-shadow:
    inset 0 0 0 1.5px rgba(255, 255, 255, 0.5),
    inset 0 2px 1px rgba(255, 255, 255, 0.8),
    inset 0 -18px 26px -14px rgba(0, 0, 0, 0.18),
    0 16px 40px -10px rgba(0, 0, 0, 0.36);
  text-shadow: 0 1px 8px rgba(0, 0, 0, 0.28);
}`;
}
// Elements enter from the edge they sit on.
const from = { left: [-1, 0], right: [1, 0], center: [0, 1], top: [0, -1], bottom: [0, 1] };
function common(el, c, side) {
  const root = roots[el];
  root.dataset.anim = c.animation;
  // Ministry models bring a drawing (flowers, stars…); the others leave it empty.
  const deco = root.querySelector('.deco'),
    art = `${c.template}|${config.theme.decor}`;
  if (deco && deco.dataset.art !== art) {
    deco.dataset.art = art;
    deco.innerHTML = decorFor(config, el, c.template);
    // Some drawings have their own place on the element (CSS).
    root.dataset.decor = decorName(config, c.template);
  }
  const [sx, sy] = from[side];
  setVars(root, {
    dur: c.duration + 'ms',
    sx,
    sy,
    scale: (c.size ?? 100) / 100,
    font: font(c),
    shadow: shadowCss(c.shadow, c.shadowStrength, c.accent?.a || '#ffffff'),
    radius: (c.radius ?? 0) + 'px',
  });
  root.toggleAttribute('data-glass', !!c.fill && !!config.theme.glass);
  if (c.fill) {
    root.style.setProperty('--fill-glass', fillCss(c.fill, (c.opacity ?? 100) * GLASS));
    // A logo drawn on the plate keeps its own colors while they can be read there.
    const dark = onColor(c.fill.a) === '#ffffff',
      text = c.text1 || c.text;
    setVars(root, { 'logo-ink': dark ? text : '#793b13', 'logo-sub': dark ? text : '#1d1d1b' });
  }
  place(el);
}

/** Dragged elements sit where they were dropped; the others follow their "place" setting. */
const FULL_WIDTH = { lower: ['news'], agenda: ['banner', 'center'] };
const canMove = (el) => 'free' in config[el] && !FULL_WIDTH[el]?.includes(config[el].template);
function place(el) {
  const c = config[el],
    root = roots[el],
    // The picture of a model has its own stage: places chosen by dragging do not fit it.
    on = !small && canMove(el) && (vertical ? c.vfree : c.free);
  root.toggleAttribute('data-free', on);
  if (on) setVars(root, { fx: (vertical ? c.vx : c.x) + 'px', fy: (vertical ? c.vy : c.y) + 'px' });
}

// ---- Lower third ----
function lowerItem() {
  const items = config.lower.items;
  const quick = config.lower.quick;
  if (preview === 'lower' || together || edit)
    return items.find((i) => i.id === params.get('item')) || items[0] || quick;
  return live.lower.item === 'quick' ? quick : items.find((i) => i.id === live.lower.item);
}
function renderLower() {
  const c = themed(config, 'lower'),
    item = lowerItem(),
    root = roots.lower,
    box = $('lower', '.box');
  root.dataset.template = c.template;
  root.dataset.pos = c.position;
  common('lower', c, c.template === 'news' ? 'bottom' : c.position);
  setVars(root, {
    fill: fillCss(c.fill, plate(c)),
    fill2: fillCss(c.fill2, plate(c)),
    'fill-soft': fillCss(c.fill, plate(c) * 0.72),
    'fill2-soft': fillCss(c.fill2, plate(c) * 0.72),
    accent: fillCss(c.accent),
    'accent-a': c.accent.a,
    'on-accent': onColor(c.accent.type === 'gradient' ? c.accent.b : c.accent.a),
    'accent-glow': rgba(c.accent.a, 0.55),
    t1: c.text1,
    t2: c.text2,
    w1: c.weight1,
    w2: c.weight2,
    case: c.uppercase ? 'uppercase' : 'none',
    mx: c.marginX + 'px',
    my: c.marginY + 'px',
  });
  if (!item) return '';
  const logo = item.logo && config.brand.logo,
    qr =
      item.qr === 'giving'
        ? givingQr(config, { stamp: givingStamp })
        : item.qr === 'url' && item.qrText
          ? qrUrl('url', item.qrText)
          : '';
  $('lower', '.l1 span').textContent = item.line1;
  $('lower', '.l2 span').textContent = item.line2;
  $('lower', '.side').textContent = config.brand.name;
  setImage($('lower', '.logo img'), logo || '');
  setImage($('lower', '.qr img'), qr);
  box.classList.toggle('has-logo', !!logo);
  box.classList.toggle('has-qr', !!qr);
  box.classList.toggle('no-l1', !item.line1);
  box.classList.toggle('no-l2', !item.line2);
  return [item.id, item.line1, item.line2, item.logo, item.qr, item.qrText].join('|');
}

// ---- Corner badge: logo, name, message, "AO VIVO", time ----
let messageIndex = -1,
  messageTimer = 0,
  messageKey = '';
// "Messages" switched off hides them all, the one fixed from the dock included.
const topMessages = () => {
  const c = themed(config, 'top');
  return !c.showMessages ? [] : c.pinned ? [c.pinned] : c.messages;
};
function nextMessage(first = false) {
  const c = themed(config, 'top'),
    span = $('top', '.msg span'),
    list = topMessages();
  if (!list.length) return void (span.textContent = '');
  if (c.order === 'random' && list.length > 1) {
    let n;
    do n = Math.floor(Math.random() * list.length);
    while (n === messageIndex);
    messageIndex = n;
  } else messageIndex = (messageIndex + 1) % list.length;
  const put = () => (span.textContent = list[messageIndex]);
  if (first === true || list.length === 1) return put();
  span.classList.add('swap');
  setTimeout(() => {
    put();
    span.classList.remove('swap');
  }, 380);
}
const LOCALES = {
  'pt-BR': 'pt-BR',
  'pt-PT': 'pt-PT',
  es: 'es',
  en: 'en-US',
  it: 'it',
  de: 'de',
  fr: 'fr',
};
const locale = () => LOCALES[config.language] || navigator.language || 'pt-BR';
function tick() {
  if (!config) return;
  const c = themed(config, 'top'),
    now = new Date(),
    time = (seconds) =>
      now.toLocaleTimeString(locale(), {
        hour: '2-digit',
        minute: '2-digit',
        second: seconds ? '2-digit' : undefined,
        hour12: c.clock12h,
      });
  $('top', '.time').textContent = time(c.clockSeconds);
  $('ticker', '.time').textContent = time(false);
  $('top', '.date').textContent = dateText(now, locale(), c);
}
setInterval(tick, 1000);
function renderTop() {
  const c = themed(config, 'top'),
    root = roots.top,
    box = $('top', '.box');
  root.dataset.template = c.template;
  root.dataset.pos = c.position;
  common('top', c, sideOf(c.position));
  setVars(root, {
    fill: fillCss(c.fill, plate(c)),
    accent: fillCss(c.accent),
    'accent-a': c.accent.a,
    'on-accent': onColor(c.accent.type === 'gradient' ? c.accent.b : c.accent.a),
    t1: c.text,
    t2: c.text2,
    w1: c.weight,
    mx: c.marginX + 'px',
    my: c.marginY + 'px',
  });
  const logo = c.showLogo && config.brand.logo,
    name = c.showName ? config.brand.name : '',
    messages = topMessages();
  setImage($('top', '.logo img'), logo || '');
  $('top', '.name').textContent = name;
  $('top', '.live b').textContent = c.liveText;
  box.classList.toggle('has-logo', !!logo);
  box.classList.toggle('has-name', !!name);
  box.classList.toggle('has-msg', messages.length > 0);
  box.classList.toggle('has-live', c.showLive && !!c.liveText);
  // The date can be there with the time or by itself.
  const dated = c.showDate || c.showWeekday;
  box.classList.toggle('has-clock', c.showClock || dated);
  box.classList.toggle('no-time', !c.showClock);
  box.classList.toggle('has-date', dated);
  tick();
  const key = JSON.stringify([messages, c.order, c.interval]);
  if (key !== messageKey) {
    messageKey = key;
    messageIndex = -1;
    clearInterval(messageTimer);
    nextMessage(true);
    messageTimer = setInterval(nextMessage, c.interval * 1000);
  }
  return logo || name || messages.length || (c.showLive && c.liveText) || c.showClock ? 'top' : '';
}

// ---- QR card ----
function renderCard() {
  const c = themed(config, 'card'),
    root = roots.card,
    box = $('card', '.box');
  root.dataset.template = c.template;
  // In the theme preview several elements show together: the card moves out of the way.
  root.dataset.pos = small ? 'top-right' : together ? 'center-right' : c.position;
  const side = c.position.endsWith('left')
    ? 'left'
    : c.position.endsWith('right')
      ? 'right'
      : 'center';
  common('card', c, side);
  setVars(root, {
    fill: fillCss(c.fill, plate(c)),
    accent: fillCss(c.accent),
    'accent-a': c.accent.a,
    'on-accent': onColor(c.accent.type === 'gradient' ? c.accent.b : c.accent.a),
    'fill-solid': rgba(c.fill.a, c.opacity / 100),
    t1: c.text,
    t2: c.text2,
    w1: c.weight,
    mx: c.marginX + 'px',
    my: c.marginY + 'px',
  });
  // The plaque draws the QR code in the dark color of the card itself.
  const ink = c.template === 'plaque' ? qrInk(c.fill.a) : '';
  const logo = c.showLogo && config.brand.logo,
    qr = cardQr(config, c.qr, c.qrText, { round: c.qrRound, stamp: givingStamp, dark: ink }),
    key = !c.showKey
      ? ''
      : c.qr === 'giving'
        ? givingText(config)
        : c.qr === 'image'
          ? ''
          : c.qrText.replace(/^https?:\/\//, '');
  for (const t of root.querySelectorAll('.title, .title2')) t.textContent = c.title;
  $('card', '.sub').textContent = c.subtitle;
  $('card', '.key').textContent = key;
  $('card', '.key').classList.toggle('multi', key.includes('\n'));
  setImage($('card', '.logo img'), logo || '');
  setImage($('card', '.qrw img'), qr);
  box.classList.toggle('has-logo', !!logo);
  box.classList.toggle('has-title', !!c.title);
  box.classList.toggle('has-sub', !!c.subtitle);
  box.classList.toggle('has-key', !!key);
  box.classList.toggle('has-qr', !!qr);
  return 'card';
}

// ---- Logo ----
function renderBug() {
  const c = config.bug,
    root = roots.bug;
  root.dataset.pos = c.position;
  common('bug', c, c.position.endsWith('left') ? 'left' : 'right');
  setVars(root, {
    w: c.size + 'px',
    alpha: c.opacity / 100,
    mx: c.marginX + 'px',
    my: c.marginY + 'px',
  });
  setImage($('bug', 'img'), config.brand.logo);
  return config.brand.logo ? 'bug' : '';
}

// ---- Bottom bar: text that scrolls all the time ----
let tickerKey = '';
function renderTicker() {
  const c = themed(config, 'ticker'),
    root = roots.ticker,
    box = $('ticker', '.box');
  root.dataset.template = c.template;
  common('ticker', c, 'bottom');
  setVars(root, {
    fill: fillCss(c.fill, plate(c)),
    'fill-soft': fillCss(c.fill, plate(c) * 0.35),
    accent: fillCss(c.accent),
    'accent-a': c.accent.a,
    'on-accent': onColor(c.accent.type === 'gradient' ? c.accent.b : c.accent.a),
    t1: c.text,
    w1: c.weight,
    margin: c.margin + 'px',
  });
  const logo = c.showLogo && config.brand.logo;
  setImage($('ticker', '.logo img'), logo || '');
  $('ticker', '.label').textContent = c.label;
  box.classList.toggle('has-logo', !!logo);
  box.classList.toggle('has-label', c.showLabel && !!c.label);
  box.classList.toggle('has-clock', c.showClock);
  const list = c.pinned ? [c.pinned] : c.messages;
  const key = JSON.stringify([
    list,
    c.separator,
    c.speed,
    c.size,
    c.template,
    c.font,
    config.brand.font,
    c.weight,
    c.showLabel,
    c.label,
    c.showLogo,
    c.showClock,
  ]);
  if (key !== tickerKey) {
    tickerKey = key;
    const run = $('ticker', '.run');
    const one = () =>
      list.flatMap((t) => {
        const m = document.createElement('span');
        m.textContent = t;
        const sep = document.createElement('i');
        sep.textContent = c.separator || '•';
        return [m, sep];
      });
    run.style.animation = 'none';
    run.replaceChildren(...one());
    // Repeat the messages until they are wider than the screen, then once more: the
    // strip moves left by exactly one half and starts over, with no visible jump.
    requestAnimationFrame(() => {
      const width = run.scrollWidth || 1,
        times = Math.max(1, Math.ceil(2000 / width));
      const half = [];
      for (let i = 0; i < times; i++) half.push(...one());
      run.replaceChildren(...half, ...half.map((n) => n.cloneNode(true)));
      run.style.animation = list.length
        ? `ticker ${(width * times) / c.speed}s linear infinite`
        : 'none';
    });
  }
  return list.length ? 'ticker' : '';
}
/** Names and whatever sits at the bottom move up while the bottom bar is on. */
function lift() {
  const on = roots.ticker.classList.contains('in');
  const h = on
    ? ($('ticker', '.box').offsetHeight + 14) * (config.ticker.size / 100) +
      (roots.ticker.dataset.template === 'full' ? 0 : config.ticker.margin)
    : 0;
  stage.style.setProperty('--lift', Math.round(h) + 'px');
}

// ---- Agenda: one day at a time, fading to the next ----
let agendaIndex = 0,
  agendaTimer = 0;
function showDay() {
  const days = config.agenda.days,
    d = days[agendaIndex % days.length];
  if (!d) return;
  $('agenda', '.dname').textContent = d.day;
  $('agenda', '.dlines').replaceChildren(
    ...d.lines
      .split('\n')
      .map((l) => Object.assign(document.createElement('div'), { textContent: l })),
  );
  [...roots.agenda.querySelectorAll('.dots i')].forEach((dot, i) =>
    dot.classList.toggle('on', i === agendaIndex % days.length),
  );
}
function startAgenda() {
  clearInterval(agendaTimer);
  agendaIndex = 0;
  showDay();
  const day = $('agenda', '.day');
  agendaTimer = setInterval(() => {
    const days = config.agenda.days;
    // On air the server hides it after the last day; the preview keeps going round.
    if (agendaIndex + 1 >= days.length && !config.agenda.loop && !preview)
      return clearInterval(agendaTimer);
    day.classList.add('swap');
    setTimeout(() => {
      agendaIndex = (agendaIndex + 1) % days.length;
      showDay();
      day.classList.remove('swap');
    }, 450);
  }, config.agenda.seconds * 1000);
}
const sideOf = (pos) =>
  pos.endsWith('left')
    ? 'left'
    : pos.endsWith('right')
      ? 'right'
      : pos.startsWith('top')
        ? 'top'
        : 'bottom';
function renderAgenda() {
  const c = themed(config, 'agenda'),
    root = roots.agenda;
  root.dataset.template = c.template;
  root.dataset.pos =
    c.template === 'banner' ? 'bottom-center' : c.template === 'center' ? 'center' : c.position;
  common('agenda', c, c.template === 'banner' ? 'bottom' : sideOf(c.position));
  setVars(root, {
    fill: fillCss(c.fill, plate(c)),
    'fill-soft': fillCss(c.fill, plate(c) * 0.35),
    accent: fillCss(c.accent),
    'accent-a': c.accent.a,
    'on-accent': onColor(c.accent.type === 'gradient' ? c.accent.b : c.accent.a),
    t1: c.text,
    t2: c.text2,
    w1: c.weight,
    mx: c.marginX + 'px',
    my: c.marginY + 'px',
  });
  const logo = c.showLogo && config.brand.logo;
  setImage($('agenda', '.logo img'), logo || '');
  $('agenda', '.title').textContent = c.title;
  $('agenda', '.box').classList.toggle('has-logo', !!logo);
  const dots = $('agenda', '.dots');
  if (dots.children.length !== c.days.length)
    dots.replaceChildren(...c.days.map(() => document.createElement('i')));
  showDay();
  return c.days.length ? JSON.stringify([c.days, c.seconds, c.loop]) : '';
}

// ---- Social networks ----
// One item, or all of them in sequence ("all"): each stays a few seconds, with a counter and
// a line that fills up as its time runs.
const ALL = 'all';
let socialIndex = 0,
  socialTimer;
function socialList(c) {
  const picked = preview === 'social' || edit ? params.get('item') : live.social.item;
  // In the settings preview the "plaque" model shows what it was made for: the sequence.
  const all = picked === ALL || (!picked && preview === 'social' && c.template === 'plaque');
  if (all) return { all: c.items.length > 1, items: c.items };
  const one =
    c.items.find((i) => i.id === picked) || (preview === 'social' || edit ? c.items[0] : null);
  return { all: false, items: one ? [one] : [] };
}
function showSocial() {
  const c = themed(config, 'social'),
    { all, items } = socialList(c),
    item = items[socialIndex % (items.length || 1)];
  if (!item) return;
  const icon = $('social', '.icon');
  const key = [item.network, item.icon].join('|');
  if (icon.dataset.key !== key) {
    icon.dataset.key = key;
    if (item.icon) icon.replaceChildren(Object.assign(new Image(), { src: item.icon, alt: '' }));
    else icon.innerHTML = SOCIAL_ICONS[item.network] || SOCIAL_ICONS.other;
  }
  $('social', '.prefix').textContent =
    item.text || [c.prefix, item.label].filter(Boolean).join(' ');
  $('social', '.handle').textContent = item.handle;
  const two = (n) => String(n).padStart(2, '0');
  $('social', '.count b').textContent = two((socialIndex % items.length) + 1);
  $('social', '.count i').textContent = `/ ${two(items.length)}`;
  // The time line starts over with each item.
  const line = $('social', '.progress i');
  line.style.animation = 'none';
  void line.offsetWidth;
  line.style.animation = all ? `social-progress ${c.seconds}s linear forwards` : 'none';
}
function startSocial() {
  clearInterval(socialTimer);
  socialIndex = 0;
  showSocial();
  const c = config.social;
  if (!socialList(c).all) return;
  const box = $('social', '.box');
  socialTimer = setInterval(() => {
    const list = socialList(config.social);
    if (!shown.social.on || !list.all) return clearInterval(socialTimer);
    box.classList.add('swap');
    setTimeout(() => {
      socialIndex = (socialIndex + 1) % list.items.length;
      showSocial();
      box.classList.remove('swap');
    }, 450);
  }, c.seconds * 1000);
}
function renderSocial() {
  const c = themed(config, 'social'),
    root = roots.social,
    { all, items } = socialList(c);
  root.dataset.template = c.template;
  root.dataset.pos = c.position;
  common('social', c, sideOf(c.position));
  setVars(root, {
    fill: fillCss(c.fill, plate(c)),
    'fill-soft': fillCss(c.fill, plate(c) * 0.35),
    accent: fillCss(c.accent),
    'accent-a': c.accent.a,
    'on-accent': onColor(c.accent.type === 'gradient' ? c.accent.b : c.accent.a),
    t1: c.text,
    t2: c.text2,
    w1: c.weight,
    mx: c.marginX + 'px',
    my: c.marginY + 'px',
  });
  const box = $('social', '.box');
  box.classList.toggle('has-count', all && c.counter);
  box.classList.toggle('has-progress', all && c.progress);
  if (!items.length) return '';
  // While it is on air, a change in the texts shows at once; only a different choice (or
  // another pace) makes it leave and come back.
  if (shown.social.on) showSocial();
  return all
    ? JSON.stringify([ALL, items.map((i) => i.id), c.seconds])
    : [
        items[0].id,
        items[0].network,
        items[0].label,
        items[0].handle,
        items[0].text,
        items[0].icon,
        c.prefix,
      ].join('|');
}

// ---- Comment: typed by hand in the dock (who wrote it and what it says) ----
// In the settings preview, while nothing was typed yet, an example shows the look.
const SAMPLE_COMMENT = {
  'pt-BR': ['Maria Souza', 'Que culto abençoado! Assistindo de casa com a família.'],
  'pt-PT': ['Maria Sousa', 'Que culto abençoado! A assistir de casa com a família.'],
  es: ['María Sosa', '¡Qué culto tan bendecido! Viéndolo desde casa con la familia.'],
  en: ['Mary Smith', 'What a blessed service! Watching from home with the family.'],
  it: ['Maria Rossi', 'Che culto benedetto! Lo seguo da casa con la famiglia.'],
  de: ['Maria Schmidt', 'Was für ein gesegneter Gottesdienst! Wir schauen von zu Hause zu.'],
};
function renderComment() {
  const c = themed(config, 'comment'),
    root = roots.comment,
    box = $('comment', '.box');
  root.dataset.template = c.template;
  root.dataset.pos = c.position;
  common('comment', c, sideOf(c.position));
  setVars(root, {
    fill: fillCss(c.fill, plate(c)),
    accent: fillCss(c.accent),
    'accent-a': c.accent.a,
    'on-accent': onColor(c.accent.type === 'gradient' ? c.accent.b : c.accent.a),
    t1: c.text,
    t2: c.text2,
    w1: c.weight,
    mx: c.marginX + 'px',
    my: c.marginY + 'px',
  });
  const sample =
    (preview === 'comment' || edit) && !c.said
      ? SAMPLE_COMMENT[config.language] || SAMPLE_COMMENT[navigator.language] || SAMPLE_COMMENT.en
      : null;
  const user = sample ? sample[0] : c.user,
    said = sample ? sample[1] : c.said;
  const icon = $('comment', '.icon');
  if (!icon.firstChild) icon.innerHTML = COMMENT_ICON;
  $('comment', '.user').textContent = user;
  $('comment', '.said').textContent = said;
  box.classList.toggle('has-user', !!user);
  box.classList.toggle('has-icon', c.showIcon);
  // Another comment leaves and comes back; the look changes at once.
  return said ? [user, said].join('|') : '';
}

// ---- Countdown ----
const clockText = (ms) => {
  const s = Math.max(0, Math.ceil(ms / 1000)),
    two = (n) => String(n).padStart(2, '0');
  return s >= 3600
    ? `${Math.floor(s / 3600)}:${two(Math.floor((s % 3600) / 60))}:${two(s % 60)}`
    : `${two(Math.floor(s / 60))}:${two(s % 60)}`;
};
/** The time left, written again a few times a second while the countdown is on screen. */
function tickCountdown() {
  if (!config || !live) return;
  const c = config.countdown,
    box = $('countdown', '.box'),
    // Off air (previews and the editor) it shows the time it would start with.
    left = live.countdown.on
      ? live.countdown.until - Date.now()
      : c.mode === 'clock'
        ? 4 * 60000 + 59000
        : c.minutes * 60000;
  const ended = left <= 0 && !!c.endText;
  box.classList.toggle('ended', ended);
  const text = clockText(left),
    time = $('countdown', '.time');
  if (time.textContent !== text) time.textContent = text;
}
setInterval(tickCountdown, 200);
function renderCountdown() {
  const c = themed(config, 'countdown'),
    root = roots.countdown,
    box = $('countdown', '.box');
  root.dataset.template = c.template;
  root.dataset.pos = c.position;
  common('countdown', c, sideOf(c.position));
  setVars(root, {
    fill: fillCss(c.fill, plate(c)),
    accent: fillCss(c.accent),
    'accent-a': c.accent.a,
    'on-accent': onColor(c.accent.type === 'gradient' ? c.accent.b : c.accent.a),
    t1: c.text,
    t2: c.text2,
    w1: c.weight,
    mx: c.marginX + 'px',
    my: c.marginY + 'px',
  });
  $('countdown', '.title').textContent = c.title;
  $('countdown', '.end').textContent = c.endText;
  box.classList.toggle('has-title', !!c.title);
  tickCountdown();
  // The numbers change in place; only another start brings it in again.
  return String(live.countdown.until);
}

// ---- Raffle ----
// Names from a list or numbers from a range. The program draws (so every source shows the
// same result) and says who came out; here the ones just drawn run through the list for a
// moment and stop one after the other.
const SAMPLE_NAMES = ['Ana Costa', 'Pedro Lima', 'Marta Souza', 'João Silva', 'Rute Alves'];
const raffleList = (c) => (c.names ? c.names.split('\n') : []);
/** Something that could come out, for the names that run before the real one stops. */
function raffleAny(c) {
  if (c.mode === 'numbers')
    return String(
      Math.min(c.min, c.max) + Math.floor(Math.random() * (Math.abs(c.max - c.min) + 1)),
    );
  const list = raffleList(c);
  return list.length ? list[Math.floor(Math.random() * list.length)] : '…';
}
/** Off air (previews and the editor): an example of how a draw looks with these settings. */
function raffleSample(c) {
  const n = Math.min(c.count, 5);
  if (c.mode === 'numbers') {
    const low = Math.min(c.min, c.max),
      size = Math.abs(c.max - c.min) + 1;
    return [
      ...new Set([0.07, 0.31, 0.52, 0.76, 0.93].map((k) => String(low + Math.floor(size * k)))),
    ].slice(0, n);
  }
  const list = raffleList(c);
  return (list.length ? list : SAMPLE_NAMES).slice(0, n);
}
// The size of the letters by how many there are to show, and how many columns they take.
const RAFFLE_SIZES = [
  [1, 'one', 150, 1, 190],
  [3, 'few', 100, 1, 130],
  [6, 'some', 72, 1, 100],
  [12, 'many', 52, 2, 78],
  [21, 'lots', 40, 3, 60],
  [32, 'crowd', 34, 4, 50],
  [Infinity, 'crowd', 28, 5, 44],
];
let raffleSeen = null,
  raffleTimer = 0,
  raffleDrawn = '';
function raffleParty() {
  const box = $('raffle', '.box'),
    bits = $('raffle', '.confetti'),
    colors = ['var(--accent-a)', 'var(--t1)', '#ff5d73', '#3ddc97', '#4cc9f0', '#ffd166'];
  bits.replaceChildren(
    ...Array.from({ length: 36 }, (_, i) => {
      const bit = document.createElement('i');
      setVars(bit, {
        x: Math.round(Math.random() * 100) + '%',
        c: colors[i % colors.length],
        r: Math.round(360 + Math.random() * 720) * (i % 2 ? 1 : -1) + 'deg',
        d: (1.5 + Math.random() * 1.4).toFixed(2) + 's',
        w: (Math.random() * 0.5).toFixed(2) + 's',
        s: (0.6 + Math.random() * 0.8).toFixed(2),
      });
      return bit;
    }),
  );
  box.classList.remove('party');
  void box.offsetWidth;
  box.classList.add('party');
}
/** Writes who was drawn; the last `fresh` of them run for `spin` seconds before stopping. */
function raffleShow(c, winners, fresh, total) {
  const box = $('raffle', '.box'),
    list = $('raffle', '.winners'),
    numbers = c.mode === 'numbers',
    [, many, names, cols, balls] = RAFFLE_SIZES.find(([most]) => winners.length <= most),
    size = numbers ? balls : names;
  clearInterval(raffleTimer);
  box.dataset.many = many;
  box.classList.toggle('waiting', !winners.length);
  box.classList.remove('party');
  const items = winners.map((w, i) => {
    const li = document.createElement('li'),
      n = document.createElement('i'),
      name = document.createElement('span');
    n.textContent = i + 1;
    name.textContent = w;
    li.append(n, name);
    return li;
  });
  setVars(list, { size: size + 'px', cols });
  list.replaceChildren(...items);
  // Long names get smaller letters so that the whole name fits: the widest one decides, as
  // far as half the size (three quarters in columns); a longer name ends in "…".
  const room = (vertical ? 860 : 1380) / cols;
  let letters = size;
  if (!numbers) {
    const widest = Math.max(1, ...items.map((li) => li.offsetWidth));
    if (widest > room) letters = Math.floor(size * Math.max(cols > 1 ? 0.75 : 0.5, room / widest));
    setVars(list, { size: letters + 'px', room: room + 'px' });
  }
  $('raffle', '.progress').textContent =
    c.reveal === 'one' && total > 1 && winners.length ? `${winners.length} / ${total}` : '';
  const running = items.slice(items.length - fresh);
  if (!running.length) return;
  if (!c.spin) {
    for (const li of running) li.classList.add('won');
    return raffleParty();
  }
  // Each one stops a little after the one before; the last few changes come slower.
  const start = performance.now(),
    step = Math.min(450, 4000 / running.length),
    state = running.map((li, i) => ({ li, stop: c.spin * 1000 + i * step, next: 0 }));
  // While the names run each place keeps one width, so the card does not grow and shrink
  // with every name that passes: the width of the name that will stop there or, when there
  // is a single name, room for the longest of the list.
  const longest = numbers ? 0 : Math.min(40, Math.max(0, ...raffleList(c).map((n) => n.length))),
    wide = winners.length === 1 ? Math.min(room, longest * letters * 0.58) : 0;
  for (const s of state) s.li.style.width = Math.max(wide, s.li.offsetWidth + 3) + 'px';
  for (const s of state) s.li.classList.add('running');
  raffleTimer = setInterval(() => {
    const t = performance.now() - start;
    let left = 0;
    for (const s of state) {
      if (!s.li.classList.contains('running')) continue;
      const name = s.li.lastChild;
      if (t >= s.stop) {
        name.textContent = winners[items.indexOf(s.li)];
        s.li.classList.remove('running');
        s.li.classList.add('won');
        s.li.style.width = '';
      } else {
        left++;
        if (t >= s.next) {
          name.textContent = raffleAny(c);
          s.next = t + 60 + 300 * (t / s.stop) ** 3;
        }
      }
    }
    if (!left) {
      clearInterval(raffleTimer);
      raffleParty();
    }
  }, 30);
}
function renderRaffle() {
  const c = themed(config, 'raffle'),
    root = roots.raffle,
    box = $('raffle', '.box');
  root.dataset.template = c.template;
  root.dataset.pos = c.position;
  root.dataset.mode = c.mode;
  common('raffle', c, sideOf(c.position));
  setVars(root, {
    fill: fillCss(c.fill, plate(c)),
    accent: fillCss(c.accent),
    'accent-a': c.accent.a,
    'on-accent': onColor(c.accent.type === 'gradient' ? c.accent.b : c.accent.a),
    t1: c.text,
    t2: c.text2,
    w1: c.weight,
    mx: c.marginX + 'px',
    my: c.marginY + 'px',
  });
  const logo = c.showLogo && config.brand.logo;
  setImage($('raffle', '.logo img'), logo || '');
  box.classList.toggle('has-logo', !!logo);
  box.classList.toggle('has-title', !!c.title);
  $('raffle', '.title').textContent = c.title;
  const onAir = !preview && !edit,
    winners = onAir ? live.raffle.winners : raffleSample(c),
    // A draw made while this source was open is played; one that was already there when it
    // opened (OBS reloading the source) is just shown.
    fresh = onAir && live.raffle.at !== raffleSeen ? live.raffle.fresh : 0,
    pool = c.mode === 'numbers' ? Math.abs(c.max - c.min) + 1 : raffleList(c).length,
    drawn = JSON.stringify([winners, c.mode, c.reveal, c.count, vertical]);
  raffleSeen = live.raffle.at;
  if (fresh || drawn !== raffleDrawn) {
    raffleDrawn = drawn;
    raffleShow(c, winners, fresh, Math.min(c.count, pool));
  }
  // Who was drawn changes in place: the card does not leave and come back.
  return 'raffle';
}

const render = {
  lower: renderLower,
  top: renderTop,
  card: renderCard,
  bug: renderBug,
  ticker: renderTicker,
  agenda: renderAgenda,
  social: renderSocial,
  comment: renderComment,
  countdown: renderCountdown,
  raffle: renderRaffle,
};
const onShow = { agenda: startAgenda, social: startSocial };
const wanted = (el) => {
  if (only?.length && !only.includes(el)) return false;
  if (edit) return true;
  // ?preview=theme: the main elements together, to judge the global look.
  if (together) return ['lower', 'top', 'ticker', 'card'].includes(el);
  return preview ? preview === el : !!live[el].on;
};

/**
 * Makes the next "in" or "out" play from its start. The animation has the same name coming
 * in and going out, and a browser does not start again one that is already there and only
 * changed its time or direction: it would sit at its end, and the element would appear or
 * vanish at once. So it is dropped for an instant (.reset: no animation) and then started.
 */
function restart(root) {
  root.classList.add('reset');
  void root.offsetWidth;
  root.classList.remove('reset');
}
/** Brings one element to the state asked: in, out, or out-and-in when its content changed. */
function sync(el) {
  const s = shown[el],
    root = roots[el];
  if (s.busy) return void (s.again = true);
  const want = wanted(el);
  // While it is hidden nothing is drawn; while it is on air, look changes apply at once
  // and only a different name leaves and comes back.
  const key = want || s.on ? render[el]() : '';
  if (s.on && (!want || !key || key !== s.key)) {
    // Going out is the entrance played backwards.
    root.classList.remove('in');
    restart(root);
    root.classList.add('out');
    s.busy = true;
    setTimeout(
      () => {
        root.classList.remove('out');
        s.on = s.busy = false;
        s.key = '';
        sync(el);
      },
      config[el].duration * 0.75 + 60,
    );
  } else if (!s.on && want && key) {
    s.key = key;
    restart(root);
    root.classList.add('in');
    s.on = true;
    onShow[el]?.();
  }
  if (el === 'ticker') lift();
  if (s.again) {
    s.again = false;
    sync(el);
  }
}
function apply() {
  if (!config || !live) return;
  for (const el of Object.keys(roots)) {
    sync(el);
    if (edit) roots[el].classList.toggle('fixed', !canMove(el));
  }
  // The miniature follows the card wherever the settings put it (its place and margins
  // change without changing its size).
  if (thumb) {
    fitThumb();
    requestAnimationFrame(fitThumb);
  }
}
function replay(el) {
  const s = shown[el];
  if (!s.on || s.busy) return;
  s.key = 'replay';
  sync(el);
}
addEventListener('message', (e) => {
  if (e.origin === location.origin && e.data?.type === 'replay' && roots[e.data.el])
    replay(e.data.el);
});

// ---- Layout editor: drag to move, drag the corner to resize ----
const SIZE_LIMITS = { bug: [40, 500] };
// Guides of the editor: a grid, the thirds, the centre lines and the safe area (5% in from
// each edge, where every TV and phone still shows the picture). The settings page turns
// them off with ?guides=0, and the snapping with ?snap=0.
const GUIDES = edit && params.get('guides') !== '0',
  SNAP = edit && params.get('snap') !== '0',
  GRID = W / 32,
  SAFE = 0.05,
  SNAP_PX = 12;
/** The lines an element's edges and centre are drawn to, in stage pixels: [value, kind]. */
function guideLines(size) {
  const lines = [
    [0, 'edge'],
    [size, 'edge'],
    [size / 2, 'centre'],
    [size / 3, 'third'],
    [(2 * size) / 3, 'third'],
    [size * SAFE, 'safe'],
    [size * (1 - SAFE), 'safe'],
  ];
  for (let v = GRID; v < size; v += GRID) lines.push([v, 'grid']);
  return lines;
}
function drawGuides() {
  const ns = 'http://www.w3.org/2000/svg',
    svg = document.createElementNS(ns, 'svg');
  svg.setAttribute('class', 'guides');
  svg.setAttribute('viewBox', `0 0 ${W} ${H}`);
  svg.setAttribute('aria-hidden', 'true');
  const line = (x1, y1, x2, y2, kind) => {
    const l = document.createElementNS(ns, 'line');
    for (const [k, v] of Object.entries({ x1, y1, x2, y2 })) l.setAttribute(k, v);
    l.setAttribute('class', kind);
    svg.append(l);
    return l;
  };
  for (const [x, kind] of guideLines(W)) if (kind !== 'edge') line(x, 0, x, H, kind);
  for (const [y, kind] of guideLines(H)) if (kind !== 'edge') line(0, y, W, y, kind);
  // The two lines that light up while something snaps.
  const hx = line(0, 0, 0, H, 'snap'),
    hy = line(0, 0, W, 0, 'snap');
  stage.append(svg);
  return {
    show(x, y) {
      hx.style.display = x == null ? 'none' : '';
      hy.style.display = y == null ? 'none' : '';
      if (x != null) (hx.setAttribute('x1', x), hx.setAttribute('x2', x));
      if (y != null) (hy.setAttribute('y1', y), hy.setAttribute('y2', y));
    },
  };
}
/**
 * Moves `pos` (the top-left corner of a box `len` long on this axis) so that its start,
 * centre or end lands on the nearest guide within SNAP_PX. Returns [pos, guide or null].
 */
function snapAxis(pos, len, size) {
  let best = null;
  for (const [v] of guideLines(size))
    for (const edge of [0, len / 2, len]) {
      const d = v - (pos + edge);
      if (Math.abs(d) <= SNAP_PX && (!best || Math.abs(d) < Math.abs(best.d))) best = { d, v };
    }
  return best ? [pos + best.d, best.v] : [pos, null];
}
function enableEdit() {
  const tell = (message) => parent.postMessage({ source: 'clt-edit', ...message }, location.origin);
  const guides = GUIDES ? drawGuides() : null;
  if (guides) guides.show(null, null);
  for (const [el, root] of Object.entries(roots)) {
    const scaler = root.querySelector('.scaler');
    const handle = document.createElement('div');
    handle.className = 'editHandle';
    scaler.append(handle);
    const spot = () => {
      const s = stage.getBoundingClientRect(),
        r = scaler.getBoundingClientRect(),
        k = s.width / W;
      return {
        k,
        x: (r.left - s.left) / k,
        y: (r.top - s.top) / k,
        w: r.width / k,
        h: r.height / k,
      };
    };
    scaler.addEventListener('pointerdown', (down) => {
      if (!config || !canMove(el)) return;
      down.preventDefault();
      scaler.setPointerCapture(down.pointerId);
      const start = spot(),
        resizing = down.target === handle,
        size0 = config[el].size ?? 100,
        [min, max] = SIZE_LIMITS[el] || [40, 250];
      // From here on the element is placed by its top-left corner, where it is now.
      let x = Math.round(start.x),
        y = Math.round(start.y),
        size = size0;
      root.setAttribute('data-free', '');
      setVars(root, { fx: x + 'px', fy: y + 'px' });
      root.classList.add('dragging');
      const move = (e) => {
        const dx = (e.clientX - down.clientX) / start.k,
          dy = (e.clientY - down.clientY) / start.k;
        if (resizing) {
          size = Math.round(Math.min(max, Math.max(min, (size0 * (start.w + dx)) / start.w)));
          if (el === 'bug') root.style.setProperty('--w', size + 'px');
          else root.style.setProperty('--scale', size / 100);
        } else {
          x = Math.min(W - 40, Math.max(-300, start.x + dx));
          y = Math.min(H - 40, Math.max(-200, start.y + dy));
          let gx = null,
            gy = null;
          // Alt held: free placement, without the guides pulling.
          if (SNAP && !e.altKey) {
            [x, gx] = snapAxis(x, start.w, W);
            [y, gy] = snapAxis(y, start.h, H);
          }
          x = Math.round(x);
          y = Math.round(y);
          guides?.show(gx, gy);
          setVars(root, { fx: x + 'px', fy: y + 'px' });
        }
      };
      const up = () => {
        scaler.removeEventListener('pointermove', move);
        root.classList.remove('dragging');
        guides?.show(null, null);
        tell({ type: 'place', el, x, y, size, vertical });
      };
      scaler.addEventListener('pointermove', move);
      scaler.addEventListener('pointerup', up, { once: true });
      scaler.addEventListener('pointercancel', up, { once: true });
    });
  }
}
if (edit) enableEdit();

let version = '';
function connect() {
  const ws = new WebSocket(`ws://${location.host}/ws`);
  ws.onmessage = (m) => {
    const e = JSON.parse(m.data);
    // After an update the program greets with another version: load the new overlay.
    // OBS keeps a browser source open for days; without this it would go on drawing with
    // the code of the version before (new settings, old looks).
    if (e.version && version && e.version !== version) return location.reload();
    version = e.version || version;
    if (e.config) {
      const giving = (c) => JSON.stringify([c.pix, c.giving]);
      if (config && giving(e.config) !== giving(config)) givingStamp = String(Date.now());
      saved = e.config;
      dress();
    }
    if (e.live) {
      // The draw that was already made when this source opened is not played again.
      if (raffleSeen === null) raffleSeen = e.live.raffle?.at ?? 0;
      live = e.live;
    }
    apply();
  };
  ws.onclose = () => setTimeout(connect, 1500);
  ws.onerror = () => ws.close();
}
connect();
