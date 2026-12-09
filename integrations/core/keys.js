// What each key does and how it looks. The Stream Deck and Ulanzi adapters only translate
// their host's events into press/appear calls and draw what render() returns.
import { word } from './words.js';

export const KINDS = ['element', 'name', 'rundown', 'raffle', 'profile', 'hideall'];
export const ELEMENTS = [
  'lower',
  'top',
  'card',
  'bug',
  'ticker',
  'agenda',
  'social',
  'comment',
  'countdown',
  'raffle',
];
export const ACTIONS = ['toggle', 'show', 'hide'];
export const RUNDOWN = ['next', 'prev', 'restart'];
export const RAFFLE = ['draw', 'reset'];

export const DEFAULTS = {
  element: { element: 'top', action: 'toggle' },
  name: { item: '' },
  rundown: { action: 'next' },
  raffle: { action: 'draw' },
  profile: { profile: '' },
  hideall: {},
};

/** The action UUID ends with the kind: com.cultoemoff.churchlowerthirds.element, ….name */
export function kindOf(actionUuid = '') {
  const last = String(actionUuid).split('.').pop();
  return KINDS.includes(last) ? last : undefined;
}

const pick = (v, list, d) => (list.includes(v) ? v : d);
const text = (v) => (typeof v === 'string' ? v : '');

export function normalize(kind, raw = {}) {
  const s = { ...DEFAULTS[kind], ...(raw && typeof raw === 'object' ? raw : {}) };
  if (kind === 'element')
    return { element: pick(s.element, ELEMENTS, 'top'), action: pick(s.action, ACTIONS, 'toggle') };
  if (kind === 'name') return { item: text(s.item) };
  if (kind === 'rundown') return { action: pick(s.action, RUNDOWN, 'next') };
  if (kind === 'raffle') return { action: pick(s.action, RAFFLE, 'draw') };
  if (kind === 'profile') return { profile: text(s.profile) };
  return {};
}

/** Key titles have no automatic wrapping: break long names over up to three lines. */
export function wrap(value, width = 9, lines = 3) {
  const words = String(value).trim().split(/\s+/).filter(Boolean);
  const out = [];
  let line = '';
  for (const w of words) {
    if (!line) line = w;
    else if ((line + ' ' + w).length <= width) line += ' ' + w;
    else {
      out.push(line);
      line = w;
    }
  }
  if (line) out.push(line);
  if (out.length > lines) {
    const kept = out.slice(0, lines);
    kept[lines - 1] = kept[lines - 1].slice(0, width - 1) + '…';
    return kept.join('\n');
  }
  return out.join('\n');
}

/** The step of the order of service that "Next" would run, and the one that ran last. */
export function steps(state) {
  const list = state.rundown?.steps || [],
    at = list.findIndex((s) => s.id === state.rundown?.step);
  return { list, at, next: list[at + 1], prev: list[at - 1] };
}
const stepTitle = (state, step) =>
  step ? step.label || word(state.language, step.kind === 'hide' ? 'hideall' : step.kind) : '';

/** Image name (see icons/make-icons.py) and title for a key. */
export function render(kind, s, clt) {
  const state = clt.state,
    L = state.language;
  switch (kind) {
    case 'element': {
      const e = state.elements?.[s.element],
        on = !!e?.on;
      // A key that only hides is never lit; the others light up while the element is on air.
      return {
        image: `${s.element}${on && s.action !== 'hide' ? '-on' : ''}`,
        title: word(L, s.element),
      };
    }
    case 'name': {
      const item = state.names.find((n) => n.id === s.item),
        on = !!state.elements?.lower?.on && !!item && state.name === item.id;
      return { image: on ? 'name-on' : 'name', title: item ? wrap(item.line1) : '?' };
    }
    case 'rundown': {
      const { next, prev } = steps(state);
      // "Next" and "Previous" say what they would put on air.
      const step = s.action === 'next' ? next : s.action === 'prev' ? prev : undefined;
      return {
        image: 'rundown-' + s.action,
        title: wrap(stepTitle(state, step) || word(L, s.action)),
      };
    }
    case 'raffle':
      return {
        image:
          s.action === 'draw' && state.elements?.raffle?.on ? 'raffle-on' : 'raffle-' + s.action,
        title: word(L, s.action),
      };
    case 'profile': {
      const p = state.profiles.find((x) => x.id === s.profile);
      return {
        image: p && p.id === state.profile ? 'profile-on' : 'profile',
        title: p ? wrap(p.name) : '?',
      };
    }
    default:
      return { image: 'hideall', title: word(L, 'hideall') };
  }
}

export class Keys {
  /**
   * @param clt CltClient
   * @param ui { draw(context, image, title), alert(context), ok?(context) }
   */
  constructor(clt, ui) {
    this.clt = clt;
    this.ui = ui;
    this.keys = new Map();
    clt.on('change', () => this.renderAll());
  }

  appear(context, kind, settings) {
    if (!kind) return;
    this.keys.set(context, { kind, settings: normalize(kind, settings) });
    this.draw(context);
  }

  update(context, settings) {
    const k = this.keys.get(context);
    if (!k) return;
    k.settings = normalize(k.kind, settings);
    this.draw(context);
  }

  disappear(context) {
    this.keys.delete(context);
  }

  draw(context) {
    const k = this.keys.get(context);
    if (!k) return;
    const { image, title } = render(k.kind, k.settings, this.clt);
    this.ui.draw(context, image, title);
  }

  renderAll() {
    for (const context of this.keys.keys()) this.draw(context);
  }

  async press(context) {
    const k = this.keys.get(context);
    if (!k) return;
    const s = k.settings,
      clt = this.clt;
    try {
      if (k.kind === 'element') await clt.live(s.element, s.action);
      else if (k.kind === 'name') {
        if (!s.item) throw new Error('No name chosen');
        await clt.live('lower', 'toggle', s.item);
      } else if (k.kind === 'rundown') await clt.rundown(s.action);
      else if (k.kind === 'raffle') await clt.raffle(s.action);
      else if (k.kind === 'profile') {
        if (!s.profile) throw new Error('No profile chosen');
        await clt.profile(s.profile);
      } else await clt.hideAll();
      this.ui.ok?.(context);
    } catch {
      this.ui.alert(context);
    }
  }

  /** Keys act on the press; nothing is held. */
  async release() {}

  /** Data for the property inspector: the names and the profiles to choose from. */
  lists() {
    const s = this.clt.state;
    return {
      online: this.clt.online,
      language: s.language,
      names: s.names,
      groups: s.groups,
      profiles: s.profiles,
      elements: Object.fromEntries(
        Object.entries(s.elements || {}).map(([k, v]) => [k, { enabled: !!v.enabled }]),
      ),
    };
  }
}
