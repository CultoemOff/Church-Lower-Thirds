import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  changes,
  cleanRule,
  cleanRules,
  enter,
  leave,
  matches,
  onAir,
  // @ts-expect-error plain JS module bundled into the Spresenter plugin
} from '../integrations/spresenter/src/rules.js';
// @ts-expect-error plain JS module bundled into the Spresenter plugin
import { start } from '../integrations/spresenter/src/code.js';

const video = { guid: 'vid-1', title: 'Vinheta de Ofertas', type: 'video' },
  song = { guid: 'song-1', title: 'Grande é o Senhor', type: 'music' };
const rule = (more: object = {}) =>
  cleanRule({
    id: 'r1',
    asset: video,
    action: { kind: 'element', element: 'card' },
    ...more,
  });

test('a rule is made whole, and one that points at nothing is left out', () => {
  assert.deepEqual(rule(), {
    id: 'r1',
    enabled: true,
    asset: video,
    output: '',
    action: { kind: 'element', element: 'card' },
    leave: true,
  });
  assert.equal(rule({ action: { kind: 'element', element: 'nope' } }).action.element, 'top');
  assert.equal(rule({ action: { kind: 'rundown' } }).leave, false, 'nothing to undo');
  assert.equal(rule({ output: '1' }).output, '1');
  assert.equal(rule({ output: 'main' }).output, '');
  assert.equal(cleanRule({ asset: {}, action: { kind: 'hideall' } }), undefined);
  assert.equal(cleanRule({ asset: video, action: { kind: 'name' } }), undefined, 'no name chosen');
  assert.equal(cleanRules([rule(), null, 'x', { asset: { title: ' ' } }]).length, 1);
  assert.equal(cleanRules('nothing').length, 0);
});

test('a rule is about a media by its item of the library, or by its title', () => {
  assert.ok(matches(rule(), video, '0'));
  assert.ok(!matches(rule(), song, '0'));
  assert.ok(!matches(rule(), { ...video, guid: 'other' }, '0'), 'another item, same title');
  // Saved by title only (typed, or the library was rebuilt): the title decides.
  const byTitle = rule({ asset: { title: 'vinheta de ofertas ' } });
  assert.ok(matches(byTitle, video, '0'));
  assert.ok(!matches(rule({ enabled: false }), video, '0'));
  assert.ok(matches(rule({ output: '1' }), video, 1));
  assert.ok(!matches(rule({ output: '1' }), video, '0'));
});

test('what is on air: each media on a layer that is showing', () => {
  const air = onAir([
    {
      index: 0,
      layers: [{ asset: song }, null, { asset: video }, { title: 'x', asset: {} }],
      states: [{ show: true }, { show: true }, { show: false }],
    },
    { index: 1, layers: [{ asset: video }], states: [] },
  ]);
  assert.deepEqual(
    air.map((a: { output: string; layer: number; guid: string }) => [a.output, a.layer, a.guid]),
    [
      ['0', 0, 'song-1'],
      ['1', 0, 'vid-1'],
    ],
  );
});

test('a rule runs when its media goes on air, once, and undoes it when the media leaves', () => {
  const rules = [
    rule(),
    cleanRule({ id: 'r2', asset: song, action: { kind: 'name', item: 'n1' }, leave: false }),
    cleanRule({ id: 'r3', asset: song, action: { kind: 'rundown', action: 'next' } }),
  ];
  const air = (...assets: object[]) =>
    onAir([{ index: 0, layers: assets.map((asset) => ({ asset })), states: [] }]);
  let step = changes(rules, [], air(video));
  assert.deepEqual(step.commands, ['/api/live/card/show']);
  assert.deepEqual(step.holding, ['r1']);
  // The same media goes on showing (a song from verse to verse): nothing is sent again.
  step = changes(rules, step.holding, air(video));
  assert.deepEqual(step.commands, []);
  // The video gives place to the song: the card is hidden, the name shown, the rundown moves.
  step = changes(rules, step.holding, air(song));
  assert.deepEqual(step.commands, [
    '/api/live/card/hide',
    '/api/live/lower/show?item=n1',
    '/api/rundown/next',
  ]);
  // The song leaves: its rules have nothing to undo (one said not to, the other cannot).
  step = changes(rules, step.holding, air());
  assert.deepEqual(step.commands, []);
  assert.deepEqual(step.holding, []);
  assert.equal(
    enter(cleanRule({ asset: video, action: { kind: 'hideall' } })),
    '/api/live/all/hide',
  );
  assert.equal(
    enter(cleanRule({ asset: video, action: { kind: 'profile', profile: 'p 2' } })),
    '/api/profile/use?id=p%202',
  );
  assert.equal(leave(rules[2]), undefined);
});

/** A Spresenter with one output, a library, storage, and a Church Lower Thirds on port 8797. */
function fakeSpresenter() {
  const store = new Map<string, unknown>(),
    posts: string[] = [],
    ui: any[] = [],
    handlers: Record<string, (() => void)[]> = {},
    nodes: any[] = [];
  let layers: (object | null)[] = [];
  const clt = {
    app: 'church-lower-thirds',
    version: '1.5.0',
    language: 'pt-BR',
    elements: { card: { enabled: true, on: false } },
    names: [],
    profiles: [],
  };
  let open = true;
  const sp = {
    manifest: { name: 'Church Lower Thirds' },
    storage: {
      get: async (k: string) => store.get(k),
      set: async (k: string, v: unknown) => void store.set(k, v),
    },
    outputs: { list: async () => [{ index: 0, name: 'Main', disabledLayers: [] }] },
    live: { read: async () => layers, readState: async () => layers.map(() => ({ show: true })) },
    assets: { search: async (q: string) => [video, song].filter((a) => a.title.includes(q)) },
    net: {
      httpRequest: async (o: { url: string; method?: string }) => {
        const u = new URL(o.url);
        if (!open || u.port !== '8797')
          return { ok: false, status: 0, statusText: '', body: '', error: 'refused' };
        if (o.method === 'POST') {
          posts.push(u.pathname + u.search);
          if (u.pathname === '/api/live/card/show') clt.elements.card.on = true;
          if (u.pathname === '/api/live/card/hide') clt.elements.card.on = false;
          return { ok: true, status: 200, statusText: 'OK', body: '{"ok":true}' };
        }
        return { ok: true, status: 200, statusText: 'OK', body: JSON.stringify(clt) };
      },
    },
    on: (event: string, cb: () => void) => void (handlers[event] ||= []).push(cb),
    ui: { postMessage: (m: unknown) => ui.push(m), onmessage: undefined as any },
    automation: {
      registerCategory() {},
      registerNode: (def: unknown) => nodes.push(def),
    },
  };
  return {
    sp,
    store,
    posts,
    ui,
    nodes,
    show: (...assets: object[]) => {
      layers = assets.map((asset) => ({ asset }));
      for (const cb of handlers.live || []) cb();
    },
    close: () => (open = false),
    state: () => ui.filter((m) => m.type === 'state').at(-1),
  };
}

test('in Spresenter: the program is found, rules are kept, and a media going on air shows the element', async () => {
  const f = fakeSpresenter();
  // Something was already on air when the plugin started, and a rule about it was saved.
  f.store.set('rules', [rule()]);
  f.show(video);
  const plugin = start(f.sp, { setTimer: () => 0 });
  await plugin.ready;
  assert.equal(f.state().online, true);
  assert.equal(f.state().port, 8797, 'found on the third port tried');
  assert.equal(f.store.get('port'), 8797);
  assert.deepEqual(f.posts, [], 'starting in the middle of a service shows nothing');
  assert.deepEqual(f.state().held, ['r1']);
  // The video leaves, then comes back.
  f.show();
  await plugin.scan();
  assert.deepEqual(f.posts, ['/api/live/card/hide']);
  f.show(video, song);
  f.show(video, song); // Spresenter says "live" more than once for one change
  await plugin.scan();
  assert.deepEqual(f.posts, ['/api/live/card/hide', '/api/live/card/show']);
  assert.equal(f.state().clt.elements.card.on, true, 'the panel shows it on air');
  assert.deepEqual(
    f.state().air.map((a: { title: string }) => a.title),
    ['Vinheta de Ofertas', 'Grande é o Senhor'],
  );

  // From the panel: a new rule, a search, a button, a rule switched off and removed.
  await f.sp.ui.onmessage({
    type: 'addRule',
    rule: { asset: song, action: { kind: 'rundown', action: 'next' } },
  });
  assert.equal((f.store.get('rules') as unknown[]).length, 2);
  // The song was already on air: the new rule waits for the next time.
  assert.equal(f.posts.length, 2);
  await f.sp.ui.onmessage({ type: 'search', q: 'Grande' });
  assert.deepEqual(f.ui.filter((m) => m.type === 'results').at(-1).assets, [song]);
  await f.sp.ui.onmessage({ type: 'live', element: 'top' });
  await f.sp.ui.onmessage({ type: 'live', element: '../../x' });
  await f.sp.ui.onmessage({ type: 'hideall' });
  assert.deepEqual(f.posts.slice(2), ['/api/live/top/toggle', '/api/live/all/hide']);
  await f.sp.ui.onmessage({ type: 'toggleRule', id: 'r1' });
  assert.equal(f.state().rules[0].enabled, false);
  await f.sp.ui.onmessage({ type: 'removeRule', id: 'r1' });
  assert.equal(f.state().rules.length, 1);

  // The nodes for Spresenter's own automations do the same commands.
  const node = (id: string) => f.nodes.find((n) => n.id === id);
  await node('element').execute({}, { element: 'ticker', action: 'hide' });
  await node('element').execute({}, { element: 'x', action: 'y' });
  await node('name').execute({}, { n: 3 });
  await node('rundown-next').execute({}, {});
  assert.deepEqual(f.posts.slice(4), [
    '/api/live/ticker/hide',
    '/api/live/top/show',
    '/api/live/lower/show?item=3',
    '/api/rundown/next',
  ]);

  // Church Lower Thirds is closed: the panel says so, and a rule that fires says why it failed.
  f.close();
  await plugin.refresh();
  assert.equal(f.state().online, false);
  f.show();
  await plugin.scan();
  f.show(song);
  await plugin.scan();
  assert.match(f.ui.filter((m) => m.type === 'error').at(-1).message, /not open/);
});
