import { test } from 'node:test';
import assert from 'node:assert/strict';
import { integrationState, stepLabel } from '../src/server/integrationState.js';
import { cleanConfig, cleanLive, liveDefaults, type Config } from '../src/server/store.js';

function sample(): Config {
  const c = cleanConfig({});
  c.language = 'auto';
  c.lower.groups = [{ id: 'group1', name: 'Louvor' }];
  c.lower.items = [
    {
      id: 'name1',
      line1: 'Maria',
      line2: 'Louvor',
      logo: false,
      qr: 'none',
      qrText: '',
      group: 'group1',
    },
    { id: 'name2', line1: 'Pr. João', line2: '', logo: false, qr: 'none', qrText: '', group: '' },
  ];
  c.card.saved = [{ id: 'card1', title: 'Ofertas', subtitle: '', qr: 'giving', qrText: '' }];
  c.rundown = [
    { id: 'step1', kind: 'lower', ref: 'name2', note: 'depois do louvor' },
    { id: 'step2', kind: 'card', ref: 'card1', note: '' },
    { id: 'step3', kind: 'hide', ref: '', note: '' },
    { id: 'step4', kind: 'lower', ref: 'gone', note: '' },
  ];
  return cleanConfig(c);
}

test('the plugins get what is on air and the lists, and nothing of the looks', () => {
  const config = sample(),
    live = cleanLive({ ...liveDefaults(), top: { on: true } }, config);
  live.lower = { on: true, item: 'name2', pin: true };
  live.step = 'step1';
  const s = integrationState(config, live, '1.5.0', 'pt-BR');
  assert.equal(s.app, 'church-lower-thirds');
  assert.equal(s.version, '1.5.0');
  assert.equal(s.language, 'pt-BR', 'the language of the installer while the program is on "auto"');
  assert.deepEqual(s.elements.lower, { enabled: true, on: true, pin: true });
  assert.deepEqual(s.elements.top, { enabled: true, on: true });
  assert.deepEqual(s.elements.raffle, { enabled: false, on: false }, 'off until switched on');
  assert.equal(s.name, 'name2');
  assert.equal(s.nameOnAir, 'Pr. João');
  assert.deepEqual(s.names, [
    { id: 'name1', line1: 'Maria', line2: 'Louvor', group: 'group1' },
    { id: 'name2', line1: 'Pr. João', line2: '', group: '' },
  ]);
  assert.deepEqual(s.groups, [{ id: 'group1', name: 'Louvor' }]);
  assert.equal(s.profiles.length, 1);
  assert.equal(s.profile, s.profiles[0].id);
  assert.equal(s.rundown.step, 'step1');
  assert.deepEqual(
    s.rundown.steps.map((x) => [x.kind, x.label, x.note]),
    [
      ['lower', 'Pr. João', 'depois do louvor'],
      ['card', 'Ofertas', ''],
      ['hide', '', ''],
      ['lower', '', ''],
    ],
  );
  // Small: no model, color, font, image or text of the settings goes with it.
  const sent = JSON.stringify(s);
  assert.ok(sent.length < 2500, String(sent.length));
  for (const word of ['template', 'color', 'font', 'logo', 'pix', 'css'])
    assert.ok(!sent.toLowerCase().includes(`"${word}`), word);
});

test('the language chosen in the settings wins; an unknown one becomes English', () => {
  const config = sample(),
    live = cleanLive(liveDefaults(), config);
  assert.equal(integrationState(config, live, '1', 'xx').language, 'en');
  assert.equal(integrationState(config, live, '1').language, 'en');
  config.language = 'fr';
  assert.equal(integrationState(config, live, '1', 'pt-BR').language, 'fr');
  assert.equal(integrationState(config, live, '1').nameOnAir, '', 'nothing on air');
  assert.equal(stepLabel(config, { id: 'x', kind: 'agenda', ref: '', note: '' }), '');
});
