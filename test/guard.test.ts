import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  isPrivateAddress,
  networkConfigFrom,
  networkDecision,
  refusal,
} from '../src/server/guard.js';

const host = 'host';
test('the program only answers on its own address', () => {
  assert.equal(refusal({ [host]: '127.0.0.1:8795' }, '/api/state'), '');
  assert.equal(refusal({ [host]: 'localhost:8795' }, '/dock'), '');
  // DNS rebinding: another name pointing at this computer.
  assert.equal(refusal({ [host]: 'evil.example:8795' }, '/api/state'), 'Forbidden host');
  assert.equal(refusal({}, '/api/state'), 'Forbidden host');
});

test('pages of other sites cannot read the settings or change what is on air', () => {
  const ours = { [host]: '127.0.0.1:8795' };
  // The dock, the sources and the settings page.
  assert.equal(
    refusal(
      { ...ours, origin: 'http://127.0.0.1:8795', 'sec-fetch-site': 'same-origin' },
      '/api/reset',
    ),
    '',
  );
  // A site trying a form, a fetch, an image or the WebSocket.
  assert.equal(
    refusal({ ...ours, origin: 'https://evil.example' }, '/api/reset'),
    'Forbidden origin',
  );
  assert.equal(refusal({ ...ours, origin: 'https://evil.example' }, '/ws'), 'Forbidden origin');
  assert.equal(
    refusal({ ...ours, 'sec-fetch-site': 'cross-site' }, '/api/live/all/hide'),
    'Forbidden origin',
  );
  assert.equal(
    refusal({ ...ours, 'sec-fetch-site': 'cross-site' }, '/api/state'),
    'Forbidden origin',
  );
});

test('Stream Deck, Companion and the files in "OBS Sources" keep working', () => {
  const ours = { [host]: '127.0.0.1:8795' };
  // Tools that are not browsers send neither Origin nor Sec-Fetch-Site.
  assert.equal(refusal(ours, '/api/live/lower/toggle'), '');
  // A link typed or opened from another program.
  assert.equal(refusal({ ...ours, 'sec-fetch-site': 'none' }, '/api/live/top/toggle'), '');
  // A source file opened from disk waits for the program, then moves to its address.
  assert.equal(
    refusal({ ...ours, origin: 'null', 'sec-fetch-site': 'cross-site' }, '/api/health'),
    '',
  );
  assert.equal(refusal({ ...ours, 'sec-fetch-site': 'cross-site' }, '/source/names'), '');
  assert.equal(refusal({ ...ours, 'sec-fetch-site': 'cross-site' }, '/overlay.js'), '');
  // ...but a file on disk cannot drive the API by itself.
  assert.equal(refusal({ ...ours, origin: 'null' }, '/api/reset'), 'Forbidden origin');
});

test('network access: private addresses only', () => {
  for (const a of ['192.168.0.10', '10.1.2.3', '172.16.0.1', '::ffff:192.168.1.5', 'fe80::1%eth0'])
    assert.ok(isPrivateAddress(a), a);
  for (const a of ['8.8.8.8', '172.32.0.1', '2001:db8::1', undefined, ''])
    assert.ok(!isPrivateAddress(a), String(a));
});

test('network access: decision per request', () => {
  const cfg = { enabled: true, token: 'abcdefghijklmnopqrstuv' },
    lan = (over = {}) => ({
      remoteAddress: '192.168.0.20',
      headers: { host: '192.168.0.10:8795' },
      path: '/api/live/lower/show',
      token: cfg.token,
      ...over,
    });
  // This computer: as always, by host and origin, token or not.
  assert.equal(
    networkDecision(
      lan({ remoteAddress: '127.0.0.1', headers: { host: '127.0.0.1:8795' }, token: undefined }),
      cfg,
    ),
    'local',
  );
  assert.equal(
    networkDecision(
      lan({ remoteAddress: '::ffff:127.0.0.1', headers: { host: 'evil.example' } }),
      cfg,
    ),
    'forbidden',
  );
  // The network, with the token, on the Companion routes.
  for (const path of [
    '/ws',
    '/api/health',
    '/api/integrations/state',
    '/api/live/all/hide',
    '/api/rundown/next',
    '/api/rundown/go',
    '/api/profile/use',
  ])
    assert.equal(networkDecision(lan({ path }), cfg), 'network', path);
  // Wrong or missing token, off, or from the internet: nothing.
  assert.equal(networkDecision(lan({ token: 'abcdefghijklmnopqrstuw' }), cfg), 'forbidden');
  assert.equal(networkDecision(lan({ token: undefined }), cfg), 'forbidden');
  assert.equal(networkDecision(lan(), { ...cfg, enabled: false }), 'forbidden');
  assert.equal(networkDecision(lan(), undefined), 'forbidden');
  assert.equal(networkDecision(lan({ remoteAddress: '200.1.2.3' }), cfg), 'forbidden');
  // The rest of the program does not exist for the network, token or not.
  for (const path of [
    '/dock',
    '/settings',
    '/api/state',
    '/api/config',
    '/api/backup',
    '/api/media',
    '/overlay',
    '/api/live/lower',
  ])
    assert.equal(networkDecision(lan({ path }), cfg), 'unknown', path);
});

test('network access: saved config is made whole', () => {
  assert.equal(networkConfigFrom(undefined).enabled, false);
  assert.match(networkConfigFrom(undefined).token, /^[\w-]{20,}$/);
  assert.equal(
    networkConfigFrom({ enabled: true, token: 'abcdefghijklmnopqrstuv' }).token,
    'abcdefghijklmnopqrstuv',
  );
  assert.notEqual(networkConfigFrom({ token: 'short' }).token, 'short');
});
