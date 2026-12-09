// The rules of the Spresenter plugin: "when this media goes on air, do that in Church Lower
// Thirds". Pure logic, with no Spresenter and no network in it, so that it can be tested.

export const KINDS = ['element', 'name', 'rundown', 'profile', 'hideall'];
export const ELEMENTS = [
  'lower',
  'top',
  'ticker',
  'card',
  'agenda',
  'social',
  'comment',
  'countdown',
  'raffle',
  'bug',
];
const text = (v, max = 200) => (typeof v === 'string' ? v.slice(0, max) : '');
const same = (a, b) => text(a).trim().toLowerCase() === text(b).trim().toLowerCase();
export const newId = () => Math.random().toString(36).slice(2, 10);

/** A rule as it is kept: anything odd in what was saved is put right or left out. */
export function cleanRule(raw) {
  const r = raw && typeof raw === 'object' ? raw : {},
    a = r.asset && typeof r.asset === 'object' ? r.asset : {},
    act = r.action && typeof r.action === 'object' ? r.action : {},
    kind = KINDS.includes(act.kind) ? act.kind : 'element';
  const asset = { guid: text(a.guid), title: text(a.title), type: text(a.type, 40) };
  if (!asset.guid && !asset.title.trim()) return undefined;
  const action = { kind };
  if (kind === 'element') action.element = ELEMENTS.includes(act.element) ? act.element : 'top';
  if (kind === 'name') {
    action.item = text(act.item);
    action.label = text(act.label);
    if (!action.item) return undefined;
  }
  if (kind === 'rundown') action.action = act.action === 'restart' ? 'restart' : 'next';
  if (kind === 'profile') {
    action.profile = text(act.profile);
    action.label = text(act.label);
    if (!action.profile) return undefined;
  }
  return {
    id: text(r.id, 40) || newId(),
    enabled: r.enabled !== false,
    asset,
    /** '' = on any output; otherwise the output's index, as text */
    output: /^\d{1,3}$/.test(String(r.output ?? '')) ? String(r.output) : '',
    action,
    // Only what can be hidden: an element or a name. The others have nothing to undo.
    leave: (kind === 'element' || kind === 'name') && r.leave !== false,
  };
}
export const cleanRules = (raw) =>
  (Array.isArray(raw) ? raw : []).map(cleanRule).filter(Boolean).slice(0, 100);

/** Whether the rule is about this media: the same item of the library, or one with its title. */
export function matches(rule, asset, output) {
  if (!rule.enabled || !asset) return false;
  if (rule.output !== '' && rule.output !== String(output)) return false;
  if (rule.asset.guid && asset.guid) return rule.asset.guid === asset.guid;
  return !!rule.asset.title.trim() && same(rule.asset.title, asset.title);
}

/**
 * What is on air now, from what Spresenter says of each output: one entry for each media
 * showing on a layer that is not hidden. `outputs` is [{ index, layers: (Presentation|null)[],
 * states: LayerState[] }].
 */
export function onAir(outputs) {
  const list = [];
  for (const o of outputs || [])
    (o.layers || []).forEach((p, layer) => {
      const a = p?.asset;
      if (!a || (!a.guid && !a.title)) return;
      if (o.states?.[layer]?.show === false) return;
      list.push({
        output: String(o.index),
        layer,
        guid: text(a.guid),
        title: text(a.title || p.title),
        type: text(a.type, 40),
      });
    });
  return list;
}

/** The rules that hold now: each with the media that makes it hold. */
export const holding = (rules, air) =>
  rules.filter((r) => air.some((a) => matches(r, a, a.output))).map((r) => r.id);

/**
 * What to do when what is on air changes: the rules that started to hold are run, the ones
 * that stopped holding undo what they did (when set to). A rule that goes on holding, as a
 * song does from verse to verse, is not run again.
 */
export function changes(rules, before, air) {
  const now = holding(rules, air),
    was = new Set(before);
  const commands = [];
  for (const r of rules) {
    const holds = now.includes(r.id);
    if (holds && !was.has(r.id)) commands.push(enter(r));
    else if (!holds && was.has(r.id) && r.leave) commands.push(leave(r));
  }
  return { holding: now, commands: commands.filter(Boolean) };
}

/** The address of Church Lower Thirds that does what the rule says. */
export function enter(rule) {
  const a = rule.action;
  if (a.kind === 'element') return `/api/live/${a.element}/show`;
  if (a.kind === 'name') return `/api/live/lower/show?item=${encodeURIComponent(a.item)}`;
  if (a.kind === 'rundown') return `/api/rundown/${a.action}`;
  if (a.kind === 'profile') return `/api/profile/use?id=${encodeURIComponent(a.profile)}`;
  return '/api/live/all/hide';
}
export function leave(rule) {
  const a = rule.action;
  if (a.kind === 'element') return `/api/live/${a.element}/hide`;
  if (a.kind === 'name') return '/api/live/lower/hide';
  return undefined;
}
