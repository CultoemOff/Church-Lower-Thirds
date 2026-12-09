// Smoke test of the Companion module, run by integrations/build.mjs: against a small fake of
// Church Lower Thirds, it reads the state, defines actions, feedbacks, variables and
// presets, and sends each kind of command. It does not need Companion.
import { createServer } from 'node:http';
import assert from 'node:assert/strict';
import { ChurchLowerThirds, ELEMENTS } from './src/module.js';

const state = {
  app: 'church-lower-thirds',
  version: '9.9.9',
  language: 'pt-BR',
  profile: 'p1',
  profiles: [
    { id: 'p1', name: 'Domingo' },
    { id: 'p2', name: 'Natal' },
  ],
  elements: Object.fromEntries(ELEMENTS.map(([id]) => [id, { enabled: true, on: false }])),
  name: 'n2',
  nameOnAir: 'Pr. João',
  social: 'all',
  names: [
    { id: 'n1', line1: 'Maria', line2: 'Louvor', group: 'g1' },
    { id: 'n2', line1: 'Pr. João', line2: '', group: '' },
  ],
  groups: [{ id: 'g1', name: 'Louvor' }],
  socials: [{ id: 's1', label: '@igreja' }],
  rundown: {
    enabled: true,
    step: 'r1',
    steps: [
      { id: 'r1', kind: 'lower', label: 'Pr. João', note: '' },
      { id: 'r2', kind: 'card', label: 'Ofertas', note: '' },
      { id: 'r3', kind: 'hide', label: '', note: '' },
    ],
  },
  raffle: { winners: 2 },
};
state.elements.lower = { enabled: true, on: true, pin: true };
const calls = [];
const server = createServer((q, r) => {
  let body = '';
  q.on('data', (d) => (body += d));
  q.on('end', () => {
    if (q.method === 'POST') calls.push(q.url + (body && body !== '{}' ? ' ' + body : ''));
    r.setHeader('content-type', 'application/json');
    if (q.url === '/api/integrations/state') return r.end(JSON.stringify(state));
    if (q.url.startsWith('/api/rundown/go?n=99'))
      return ((r.statusCode = 404), r.end('{"error":"No such step"}'));
    r.end('{"ok":true}');
  });
});
await new Promise((ok) => server.listen(0, '127.0.0.1', ok));

// The module without Companion around it: what it would hand to Companion is kept here.
const seen = { log: [] };
const m = Object.create(ChurchLowerThirds.prototype);
Object.assign(m, {
  state: { profiles: [], elements: {}, names: [], groups: [], socials: [], rundown: { steps: [] } },
  shape: '',
  config: { port: server.address().port },
  setActionDefinitions: (d) => (seen.actions = d),
  setFeedbackDefinitions: (d) => (seen.feedbacks = d),
  setVariableDefinitions: (d) => (seen.variables = d),
  setPresetDefinitions: (d) => (seen.presets = d),
  setVariableValues: (v) => (seen.values = v),
  checkFeedbacks: () => {},
  updateStatus: (s) => (seen.status = s),
  log: (level, text) => seen.log.push(text),
});
// In Companion this is the name the person gave the connection; variables are read by it.
Object.defineProperty(m, 'label', { value: 'clt' });
await m.poll();
assert.equal(seen.status, 'ok');
assert.deepEqual(Object.keys(seen.actions).sort(), [
  'element',
  'hideAll',
  'name',
  'pin',
  'profile',
  'raffle',
  'rundown',
  'rundownGo',
  'social',
]);
assert.deepEqual(
  {
    profile: seen.values.profile,
    name: seen.values.name_on_air,
    step: seen.values.rundown_step,
    current: seen.values.rundown_current,
    next: seen.values.rundown_next,
    lower: seen.values.lower_on_air,
    top: seen.values.top_on_air,
    raffle: seen.values.raffle_winners,
  },
  {
    profile: 'Domingo',
    name: 'Pr. João',
    step: '1',
    current: 'Name: Pr. João',
    next: 'Offerings & Tithes: Ofertas',
    lower: 'on',
    top: 'off',
    raffle: '2',
  },
);
// Every variable that gets a value was declared.
const declared = seen.variables.map((v) => v.variableId);
for (const id of Object.keys(seen.values)) assert.ok(declared.includes(id), id);
const fb = (id, options) => seen.feedbacks[id].callback({ options });
assert.equal(fb('element', { element: 'lower' }), true);
assert.equal(fb('element', { element: 'top' }), false);
assert.equal(fb('pinned', { element: 'lower' }), true);
assert.equal(fb('name', { item: 'n2' }), true);
assert.equal(fb('name', { item: 'n1' }), false);
assert.equal(fb('profile', { profile: 'p1' }), true);
assert.equal(fb('step', { n: 1 }), true);
assert.equal(fb('step', { n: 2 }), false);
// The names are offered with their group; the buttons use actions and feedbacks that exist.
assert.ok(seen.actions.name.options[0].choices.some((c) => c.label === 'Louvor › Maria · Louvor'));
for (const [id, b] of Object.entries(seen.presets)) {
  for (const step of b.steps)
    for (const a of step.down) assert.ok(seen.actions[a.actionId], `${id}: ${a.actionId}`);
  for (const f of b.feedbacks) assert.ok(seen.feedbacks[f.feedbackId], `${id}: ${f.feedbackId}`);
}
assert.ok(seen.presets.element_top && seen.presets.name_n1 && seen.presets.profile_p2);
assert.match(seen.presets.rundown_next.style.text, /\$\(clt:rundown_next\)/);
const run = (id, options) => seen.actions[id].callback({ options });
await run('element', { element: 'top', action: 'toggle' });
await run('name', { item: 'n1', action: 'show' });
await run('name', { item: 'n1', action: 'hide' });
await run('social', { item: 's1', action: 'toggle' });
await run('pin', { element: 'comment', action: 'pin' });
await run('hideAll', {});
await run('rundown', { action: 'next' });
await run('rundownGo', { n: 3 });
await run('raffle', { action: 'draw' });
await run('profile', { profile: 'p2' });
assert.deepEqual(calls, [
  '/api/live/top/toggle',
  '/api/live/lower/show?item=n1',
  '/api/live/lower/hide',
  '/api/live/social/toggle?item=s1',
  '/api/live/comment/pin',
  '/api/live/all/hide',
  '/api/rundown/next',
  '/api/rundown/go?n=3',
  '/api/live/raffle/draw',
  '/api/profile/use {"id":"p2"}',
]);
// A refused command goes to the log, and the module carries on.
await run('rundownGo', { n: 99 });
assert.ok(seen.log.some((l) => l.includes('No such step')));
// The program closed: the status says so, nothing shows as on air, the lists are kept.
await new Promise((ok) => server.close(ok));
server.closeAllConnections?.();
await m.poll();
assert.equal(seen.status, 'connection_failure');
assert.equal(fb('element', { element: 'lower' }), false);
assert.equal(seen.values.name_on_air, '');
assert.equal(m.state.names.length, 2);
console.log(
  `Companion module OK: ${Object.keys(seen.actions).length} actions, ${Object.keys(seen.feedbacks).length} feedbacks, ${Object.keys(seen.presets).length} presets.`,
);
