import { test } from 'node:test';
import assert from 'node:assert/strict';
import { EventEmitter } from 'node:events';
import { mkdtemp, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
// @ts-expect-error plain JS module shared with the plugin bundles
import { Keys, KINDS, kindOf, normalize, render, wrap } from '../integrations/core/keys.js';
// @ts-expect-error plain JS module shared with the plugin bundles
import { lang, word } from '../integrations/core/words.js';
// @ts-expect-error plain JS module shared with the plugin bundles
import { kindFromAction } from '../integrations/core/inspector.js';
// @ts-expect-error plain JS module shared with the plugin bundles
import { dataDir, readPort, DEFAULT_PORT } from '../integrations/core/clt.js';

class FakeClt extends EventEmitter {
  online = true;
  calls: string[] = [];
  fails = false;
  state = {
    language: 'pt-BR',
    profile: 'p1',
    profiles: [
      { id: 'p1', name: 'Domingo' },
      { id: 'p2', name: 'Natal no Egito' },
    ],
    elements: {
      lower: { enabled: true, on: true, pin: false },
      top: { enabled: true, on: true },
      card: { enabled: true, on: false },
      raffle: { enabled: false, on: false },
    } as Record<string, { enabled: boolean; on: boolean; pin?: boolean }>,
    name: 'n2',
    names: [
      { id: 'n1', line1: 'Maria Aparecida', line2: 'Louvor', group: 'g1' },
      { id: 'n2', line1: 'Pr. João', line2: '', group: '' },
    ],
    groups: [{ id: 'g1', name: 'Louvor' }],
    socials: [],
    rundown: {
      enabled: true,
      step: 'r1',
      steps: [
        { id: 'r1', kind: 'lower', label: 'Pr. João', note: '' },
        { id: 'r2', kind: 'card', label: '', note: '' },
        { id: 'r3', kind: 'hide', label: '', note: '' },
      ],
    },
    raffle: { winners: 0 },
  };
  get language() {
    return this.state.language;
  }
  private run(what: string) {
    this.calls.push(what);
    return this.fails ? Promise.reject(new Error('refused')) : Promise.resolve();
  }
  live = (el: string, action: string, item?: string) =>
    this.run(`live ${el} ${action}${item ? ' ' + item : ''}`);
  hideAll = () => this.run('hideall');
  rundown = (a: string) => this.run('rundown ' + a);
  raffle = (a: string) => this.run('raffle ' + a);
  profile = (id: string) => this.run('profile ' + id);
}

test('the kind of a key comes from the UUID of its action, in the plugin and in the inspector', () => {
  for (const k of KINDS) {
    assert.equal(kindOf(`com.cultoemoff.churchlowerthirds.${k}`), k);
    assert.equal(kindOf(`com.cultoemoff.ulanzistudio.churchlowerthirds.${k}`), k);
    // The inspector must show the choices of the same kind the key has.
    assert.equal(kindFromAction(`com.cultoemoff.churchlowerthirds.${k}`), k);
  }
  assert.equal(kindOf('com.other.thing'), undefined);
});

test('settings are made whole; words follow the language of the program', () => {
  assert.deepEqual(normalize('element', { element: 'x', action: 'y' }), {
    element: 'top',
    action: 'toggle',
  });
  assert.deepEqual(normalize('element', { element: 'card', action: 'hide' }), {
    element: 'card',
    action: 'hide',
  });
  assert.deepEqual(normalize('name', { item: 5 }), { item: '' });
  assert.deepEqual(normalize('rundown', null), { action: 'next' });
  assert.equal(lang('pt-BR'), 'pt');
  assert.equal(lang('pt-PT'), 'pt');
  assert.equal(lang('ja'), 'en');
  assert.equal(word('fr', 'countdown'), 'Décompte');
  assert.equal(word('it', 'next'), 'Avanti');
  assert.equal(wrap('Maria Aparecida da Silva Santos'), 'Maria\nAparecida\nda Silva…');
});

test('keys light up with what is on air, and say what they would do', () => {
  const clt = new FakeClt();
  const r = (kind: string, s: object) => render(kind, normalize(kind, s), clt);
  assert.deepEqual(r('element', { element: 'top' }), { image: 'top-on', title: 'Selo' });
  assert.deepEqual(r('element', { element: 'card' }), { image: 'card', title: 'Ofertas' });
  // A key that only hides is never lit.
  assert.equal(r('element', { element: 'top', action: 'hide' }).image, 'top');
  assert.deepEqual(r('name', { item: 'n2' }), { image: 'name-on', title: 'Pr. João' });
  assert.deepEqual(r('name', { item: 'n1' }), { image: 'name', title: 'Maria\nAparecida' });
  assert.deepEqual(r('name', { item: 'gone' }), { image: 'name', title: '?' });
  // "Next" says what comes next: here the offerings, which have no words of their own.
  assert.deepEqual(r('rundown', { action: 'next' }), { image: 'rundown-next', title: 'Ofertas' });
  assert.deepEqual(r('rundown', { action: 'prev' }), { image: 'rundown-prev', title: 'Anterior' });
  assert.deepEqual(r('profile', { profile: 'p1' }), { image: 'profile-on', title: 'Domingo' });
  assert.deepEqual(r('profile', { profile: 'p2' }), {
    image: 'profile',
    title: 'Natal no\nEgito',
  });
  assert.deepEqual(r('hideall', {}), { image: 'hideall', title: 'Tirar\ntudo' });
  clt.state.rundown.step = 'r3';
  assert.equal(r('rundown', { action: 'next' }).title, 'Próximo', 'at the end');
  clt.state.elements.lower.on = false;
  assert.equal(r('name', { item: 'n2' }).image, 'name', 'the name left the air');
});

test('each key sends its command; a refused one shows the alert', async () => {
  const clt = new FakeClt();
  const drawn: string[] = [],
    said: string[] = [];
  const keys = new Keys(clt, {
    draw: (c: string, i: string) => drawn.push(`${c}:${i}`),
    alert: (c: string) => said.push('alert ' + c),
    ok: (c: string) => said.push('ok ' + c),
  });
  keys.appear('e', 'element', { element: 'card', action: 'show' });
  keys.appear('n', 'name', { item: 'n1' });
  keys.appear('r', 'rundown', { action: 'restart' });
  keys.appear('d', 'raffle', {});
  keys.appear('p', 'profile', { profile: 'p2' });
  keys.appear('h', 'hideall', {});
  keys.appear('empty', 'name', {});
  for (const k of ['e', 'n', 'r', 'd', 'p', 'h']) await keys.press(k);
  assert.deepEqual(clt.calls, [
    'live card show',
    'live lower toggle n1',
    'rundown restart',
    'raffle draw',
    'profile p2',
    'hideall',
  ]);
  // A key with no name chosen sends nothing.
  await keys.press('empty');
  assert.equal(clt.calls.length, 6);
  assert.equal(said.at(-1), 'alert empty');
  clt.fails = true;
  await keys.press('e');
  assert.equal(said.at(-1), 'alert e');
  // Something changed in the program: every key is drawn again.
  const before = drawn.length;
  clt.state.elements.card.on = true;
  clt.emit('change');
  assert.equal(drawn.length, before + 7);
  assert.ok(drawn.includes('e:card-on'));
  assert.deepEqual(Object.keys(keys.lists()).sort(), [
    'elements',
    'groups',
    'language',
    'names',
    'online',
    'profiles',
  ]);
});

test('the plugins find the port this account uses in the same file the program writes', async () => {
  assert.match(
    dataDir({ APPDATA: 'C:\\Users\\a\\AppData\\Roaming' }, 'win32', 'C:\\Users\\a'),
    /Church Lower Thirds$/,
  );
  // (The test also runs on Windows, where the separators of a path are the other ones.)
  assert.equal(
    dataDir({}, 'darwin', '/Users/a').replaceAll('\\', '/'),
    '/Users/a/Library/Application Support/Church Lower Thirds',
  );
  const dir = await mkdtemp(join(tmpdir(), 'clt-port-'));
  const file = join(dir, 'location.json');
  assert.equal(readPort(file), DEFAULT_PORT, 'never started in this account');
  await writeFile(file, JSON.stringify({ folder: 'x', port: 8797 }));
  assert.equal(readPort(file), 8797);
  await writeFile(file, '\uFEFF' + JSON.stringify({ port: 'abc' }));
  assert.equal(readPort(file), DEFAULT_PORT);
});
