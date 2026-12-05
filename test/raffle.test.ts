import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  cleanConfig,
  cleanLive,
  defaults,
  liveDefaults,
  raffleDraw,
  rafflePool,
  raffleTotal,
} from '../src/server/store.js';

const raffle = (over: Partial<ReturnType<typeof defaults>['raffle']> = {}) => ({
  ...defaults().raffle,
  ...over,
});
const NAMES = ['Ana', 'Bruno', 'Carla', 'Davi', 'Ester', 'Fábio'];

test('the raffle comes switched off, with a large centered card', () => {
  const c = defaults();
  assert.equal(c.enabled.raffle, false);
  assert.equal(c.raffle.position, 'center');
  assert.equal(c.raffle.mode, 'names');
  assert.equal(c.raffle.reveal, 'all');
  assert.deepEqual(liveDefaults().raffle, { on: false, winners: [], fresh: 0, at: 0 });
});

test('the list of names is tidied: no empty lines, no endless names', () => {
  const c = cleanConfig({
    raffle: { names: '  Ana  \n\n\nBruno\r\n' + 'x'.repeat(200) + '\n', count: 999, mode: 'nope' },
  });
  const lines = c.raffle.names.split('\n');
  assert.deepEqual(lines.slice(0, 2), ['Ana', 'Bruno']);
  assert.equal(lines.length, 3);
  assert.equal(lines[2].length, 80);
  assert.equal(c.raffle.count, 50);
  assert.equal(c.raffle.mode, 'names');
});

test('all at once: the winners asked for, none twice, new ones on every draw', () => {
  const c = raffle({ names: NAMES.join('\n'), count: 3 });
  assert.equal(rafflePool(c), 6);
  assert.equal(raffleTotal(c), 3);
  for (let i = 0; i < 50; i++) {
    const r = raffleDraw(c, ['Ana', 'Bruno', 'Carla']);
    assert.equal(r.winners.length, 3);
    assert.equal(r.fresh, 3);
    assert.equal(new Set(r.winners).size, 3);
    for (const w of r.winners) assert.ok(NAMES.includes(w));
  }
  // More asked for than there are names: everyone comes out, once.
  const all = raffleDraw(raffle({ names: NAMES.join('\n'), count: 20 }), []);
  assert.deepEqual([...all.winners].sort(), [...NAMES].sort());
});

test('one at a time: each draw adds one, until everyone asked for is out', () => {
  const c = raffle({ names: NAMES.join('\n'), count: 3, reveal: 'one' });
  let winners: string[] = [];
  for (let i = 1; i <= 3; i++) {
    const r = raffleDraw(c, winners);
    assert.equal(r.fresh, 1);
    assert.equal(r.winners.length, i);
    assert.deepEqual(r.winners.slice(0, i - 1), winners);
    winners = r.winners;
  }
  assert.equal(new Set(winners).size, 3);
  assert.throws(() => raffleDraw(c, winners), /Everyone was already drawn/);
});

test('each line is one entry: a name written twice can come out twice', () => {
  const c = raffle({ names: 'Ana\nAna\nBruno', count: 5 });
  const r = raffleDraw(c, []);
  assert.deepEqual([...r.winners].sort(), ['Ana', 'Ana', 'Bruno']);
});

test('an empty list cannot be drawn', () => {
  assert.throws(() => raffleDraw(raffle({ names: '' }), []), /The raffle list is empty/);
});

test('numbers: inside the range, either way round, never repeated', () => {
  const c = raffle({ mode: 'numbers', min: 10, max: 1, count: 10 });
  assert.equal(rafflePool(c), 10);
  const r = raffleDraw(c, []);
  assert.deepEqual(
    r.winners.map(Number).sort((a, b) => a - b),
    [1, 2, 3, 4, 5, 6, 7, 8, 9, 10],
  );
  // A huge range is drawn without being listed.
  const big = raffleDraw(raffle({ mode: 'numbers', min: -999999, max: 999999, count: 50 }), []);
  assert.equal(new Set(big.winners).size, 50);
  for (const n of big.winners) assert.ok(Math.abs(Number(n)) <= 999999);
  // One at a time skips what is already out: with the pick fixed at the first free number.
  const one = raffle({ mode: 'numbers', min: 1, max: 5, count: 5, reveal: 'one' });
  assert.deepEqual(raffleDraw(one, ['1', '3'], () => 0).winners, ['1', '3', '2']);
  assert.deepEqual(raffleDraw(one, ['1', '3', '2'], () => 1).winners, ['1', '3', '2', '5']);
});

test('the saved raffle result is kept, within limits', () => {
  const config = cleanConfig(undefined);
  const live = cleanLive(
    { raffle: { on: true, winners: ['Ana', 7, 'x'.repeat(300)], fresh: 99, at: 123 } },
    config,
  );
  assert.equal(live.raffle.winners[0], 'Ana');
  assert.ok(live.raffle.winners.every((w) => typeof w === 'string' && w.length <= 80));
  assert.ok(live.raffle.fresh <= live.raffle.winners.length);
});
