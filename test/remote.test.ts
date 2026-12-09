import assert from 'node:assert/strict';
import { test } from 'node:test';
import { createServer, type Server } from 'node:http';
import { mkdtempSync, mkdirSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import WebSocket, { WebSocketServer } from 'ws';
import {
  allowedPath,
  Attempts,
  checkPassword,
  cookieOf,
  createRemote,
  hashPassword,
  lanAddresses,
  newCode,
  remoteConfigFrom,
  remoteUrl,
  Sessions,
  shownCode,
  typedCode,
  type RemoteConfig,
} from '../src/server/remote.js';

test('the network reaches the panel and what the panel needs, and nothing else', () => {
  for (const path of [
    '/dock',
    '/overlay',
    '/ui.css',
    '/dock.css',
    '/dock.js',
    '/overlay.js',
    '/js/common.js',
    '/js/i18n/pt-PT.js',
    '/icons/app.svg',
    '/fonts/fonts.css',
    '/fonts/anton-latin-400-normal.woff2',
    '/media/logo-3f2a.png',
    '/api/state',
    '/api/qr.svg',
  ])
    assert.ok(allowedPath('GET', path), path);
  for (const path of [
    '/api/patch',
    '/api/live/lower/show',
    '/api/live/all/hide',
    '/api/rundown/next',
    '/api/profile/use',
  ])
    assert.ok(allowedPath('POST', path), path);
  for (const path of [
    '/settings',
    '/settings.html',
    '/settings.js',
    '/settings.css',
    '/',
    '/api/backup',
    '/api/remote',
    '/api/info',
    '/api/update',
    '/api/fonts',
    '/api/health',
    '/api/giving',
    '/api/share/profile',
    '/api/share/model',
    '/license.txt',
    '/source/all',
    '/js/../settings.js',
    '/js/i18n/../../settings.js',
    '/media/../config.json',
    '/media/a/b.png',
    '/media/.hidden',
    '/icons/app.svg/../../settings.js',
    '/dock//',
    '/dock%2f..%2fsettings',
    '/DOCK',
    '/ws',
    // The plugins are for this computer only.
    '/api/integrations',
    '/api/integrations/state',
  ])
    assert.ok(!allowedPath('GET', path), path);
  for (const path of [
    '/api/config',
    '/api/reset',
    '/api/restore',
    '/api/media',
    '/api/remote',
    '/api/open-settings',
    '/api/open-folder',
    '/api/update/install',
    '/api/update/reveal',
    '/api/obs/sources',
    '/api/share/import',
    '/api/profile/add',
    '/api/profile/remove',
    '/api/lower/items',
    '/api/live/lower',
    '/api/live/lower/show/extra',
    '/dock',
    '/api/integrations/streamdeck/install',
    '/api/integrations/companion/export',
  ])
    assert.ok(!allowedPath('POST', path), path);
  for (const method of ['PUT', 'DELETE', 'PATCH', 'OPTIONS']) {
    assert.ok(!allowedPath(method, '/api/config'), method);
    assert.ok(!allowedPath(method, '/api/patch'), method);
    assert.ok(!allowedPath(method, '/api/lower/items/abc'), method);
  }
});

test('the access code: easy to read out, typed any way, never trusted from a bad file', () => {
  const code = newCode();
  assert.match(code, /^[A-HJ-NP-Z2-9]{8}$/, 'no 0/O or 1/I to confuse');
  assert.notEqual(newCode(), code);
  assert.equal(shownCode('ABCDEFGH'), 'ABCD-EFGH');
  assert.equal(typedCode(' abcd-efgh '), 'ABCDEFGH');
  assert.equal(typedCode(undefined), '');
  assert.equal(typedCode({}), 'OBJECTOBJECT');
  const made = remoteConfigFrom(undefined);
  assert.equal(made.enabled, false);
  assert.match(made.code, /^[A-HJ-NP-Z2-9]{8}$/);
  assert.notEqual(remoteConfigFrom({ code: 'AAAA' }).code, 'AAAA');
  assert.notEqual(remoteConfigFrom({ code: '00000000' }).code, '00000000');
  assert.equal(remoteConfigFrom({ enabled: 1 }).enabled, false, 'only true turns it on');
  const kept = remoteConfigFrom({ enabled: true, code, password: hashPassword('abcd') });
  assert.equal(kept.code, code);
  assert.ok(kept.enabled && kept.password);
});

test('a password is kept as a salted hash', () => {
  const stored = hashPassword('culto123');
  assert.ok(!JSON.stringify(stored).includes('culto123'));
  assert.ok(checkPassword(stored, 'culto123'));
  assert.ok(!checkPassword(stored, 'culto124'));
  assert.ok(!checkPassword(stored, ''));
  assert.ok(!checkPassword(stored, undefined));
  assert.ok(!checkPassword(stored, 'x'.repeat(5000)));
});

test('wrong tries wait; sessions end and are forgotten', () => {
  const a = new Attempts(3, 1000);
  for (let i = 0; i < 3; i++) a.fail('10.0.0.5', i);
  assert.ok(a.blocked('10.0.0.5', 10));
  assert.ok(!a.blocked('10.0.0.6', 10));
  assert.ok(!a.blocked('10.0.0.5', 1500));
  const s = new Sessions(1000);
  const token = s.create(0);
  assert.ok(s.valid(token, 500));
  assert.ok(!s.valid(token, 1500));
  assert.ok(!s.valid('made-up', 0));
  const again = s.create(0);
  s.clear();
  assert.ok(!s.valid(again, 1));
});

test('addresses, the QR address and the cookie', () => {
  const v4 = (address: string, internal = false) =>
    ({ address, family: 'IPv4', internal, netmask: '', mac: '', cidr: null }) as any;
  assert.deepEqual(
    lanAddresses({
      'vEthernet (WSL)': [v4('172.28.0.1')],
      lo: [v4('127.0.0.1', true)],
      'Wi-Fi': [v4('192.168.0.23')],
      Ethernet: [v4('169.254.10.2')],
    }),
    ['192.168.0.23', '172.28.0.1'],
  );
  assert.equal(remoteUrl('192.168.0.23', 8895, 'ABCDEFGH'), 'http://192.168.0.23:8895/#c=ABCDEFGH');
  assert.equal(cookieOf('a=1; clt_session=tok; b=2'), 'tok');
  assert.equal(cookieOf('xclt_session=no'), '');
  assert.equal(cookieOf(undefined), '');
});

// ---- the door itself, in front of a stand-in for the program ----
function site() {
  const dir = mkdtempSync(join(tmpdir(), 'clt-remote-'));
  mkdirSync(join(dir, 'icons'));
  writeFileSync(join(dir, 'remote-gate.html'), '<!doctype html><title>door</title>');
  writeFileSync(join(dir, 'remote-gate.js'), '// door');
  writeFileSync(join(dir, 'remote-gate.css'), '/* door */');
  writeFileSync(join(dir, 'icons', 'app.svg'), '<svg/>');
  writeFileSync(join(dir, 'settings.html'), 'THE SETTINGS');
  return dir;
}
async function served(config: RemoteConfig) {
  const asked: { method: string; url: string; host: string; origin?: string; body: string }[] = [];
  const main: Server = createServer((q, r) => {
    let body = '';
    q.on('data', (c) => (body += c));
    q.on('end', () => {
      asked.push({
        method: q.method || '',
        url: q.url || '',
        host: q.headers.host || '',
        origin: q.headers.origin,
        body,
      });
      r.writeHead(200, { 'Content-Type': 'application/json', 'X-Secret': 'inside' });
      r.end(JSON.stringify({ from: 'program', url: q.url }));
    });
  });
  const mainWs = new WebSocketServer({ server: main, path: '/ws' });
  const fromClients: string[] = [];
  mainWs.on('connection', (ws) => {
    ws.send(JSON.stringify({ type: 'state', version: '9.9.9' }));
    ws.on('message', (m) => fromClients.push(String(m)));
  });
  await new Promise<void>((ok) => main.listen(0, '127.0.0.1', ok));
  const mainPort = (main.address() as { port: number }).port;
  const remote = createRemote({ webRoot: site(), config: () => config, mainPort: () => mainPort });
  await remote.apply(0, '127.0.0.1');
  const base = () => `http://127.0.0.1:${remote.port}`;
  const ask = (path: string, init: RequestInit & { cookie?: string } = {}) =>
    fetch(base() + path, {
      redirect: 'manual',
      ...init,
      headers: { ...(init.headers as object), ...(init.cookie ? { Cookie: init.cookie } : {}) },
    });
  const pair = async (body: unknown) => {
    const r = await ask('/pair', { method: 'POST', body: JSON.stringify(body) });
    return { r, cookie: (r.headers.get('set-cookie') || '').split(';')[0] };
  };
  const close = async () => {
    await remote.close();
    mainWs.close();
    await new Promise((ok) => main.close(ok));
    main.closeAllConnections();
  };
  return { remote, asked, ask, pair, close, base, mainWs, fromClients, config };
}

test('before the code: the door, and nothing of the program', async () => {
  const s = await served({ enabled: true, code: 'ABCDEFGH' });
  try {
    for (const path of ['/', '/dock']) {
      const r = await s.ask(path);
      assert.equal(r.status, 200, path);
      assert.match(await r.text(), /door/);
      assert.equal(r.headers.get('referrer-policy'), 'no-referrer');
    }
    for (const path of ['/remote-gate.js', '/remote-gate.css', '/remote-gate.svg'])
      assert.equal((await s.ask(path)).status, 200, path);
    for (const path of [
      '/api/state',
      '/dock.js',
      '/settings',
      '/settings.html',
      '/api/backup',
      '/media/x.png',
      '/overlay',
    ])
      assert.equal((await s.ask(path)).status, 401, path);
    assert.equal((await s.ask('/api/live/all/hide', { method: 'POST' })).status, 401);
    assert.equal((await s.ask('/api/state', { cookie: 'clt_session=made-up' })).status, 401);
    assert.equal(s.asked.length, 0, 'nothing reached the program');
  } finally {
    await s.close();
  }
});

test('the code opens the door; the list decides what passes', async () => {
  const s = await served({ enabled: true, code: 'ABCDEFGH' });
  try {
    assert.equal((await s.pair({ code: 'ABCD-EFGX' })).r.status, 401);
    assert.equal((await s.pair({})).r.status, 401);
    const bad = await s.ask('/pair', { method: 'POST', body: 'not json' });
    assert.equal(bad.status, 400);
    const { r, cookie } = await s.pair({ code: ' abcd-efgh ' });
    assert.equal(r.status, 200);
    assert.match(r.headers.get('set-cookie') || '', /HttpOnly; SameSite=Strict/);
    assert.match(cookie, /^clt_session=.{20,}$/);

    const home = await s.ask('/', { cookie });
    assert.equal(home.status, 302);
    assert.equal(home.headers.get('location'), '/dock');
    const state = await s.ask('/api/state?x=1', { cookie });
    assert.equal(state.status, 200);
    assert.deepEqual(await state.json(), { from: 'program', url: '/api/state?x=1' });
    assert.equal(state.headers.get('x-secret'), null, 'only known headers come back');
    const sent = await s.ask('/api/patch', {
      method: 'POST',
      cookie,
      body: JSON.stringify({ 'top.pinned': 'Oi' }),
      headers: { 'Content-Type': 'application/json', 'X-Client': 'abc' },
    });
    assert.equal(sent.status, 200);
    const last = s.asked.at(-1)!;
    assert.equal(last.method, 'POST');
    assert.equal(last.body, '{"top.pinned":"Oi"}');
    assert.match(last.host, /^127\.0\.0\.1:\d+$/, 'the program is asked as from this computer');
    assert.equal(last.origin, undefined);

    const before = s.asked.length;
    for (const [method, path] of [
      ['GET', '/settings'],
      ['GET', '/settings.html'],
      ['GET', '/api/backup'],
      ['GET', '/api/remote'],
      ['GET', '/js/../settings.js'],
      ['POST', '/api/reset'],
      ['POST', '/api/restore'],
      ['POST', '/api/media'],
      ['POST', '/api/remote'],
      ['POST', '/api/open-folder'],
      ['POST', '/api/update/install'],
      ['PUT', '/api/config'],
      ['DELETE', '/api/lower/items/abc'],
    ]) {
      const no = await s.ask(path, { method, cookie });
      assert.equal(no.status, 404, `${method} ${path}`);
      assert.ok(!(await no.text()).includes('THE SETTINGS'));
    }
    assert.equal(s.asked.length, before, 'what is not in the list never reaches the program');

    // A page of another site, even in a browser that has the cookie, is refused.
    const foreign = await s.ask('/api/live/all/hide', {
      method: 'POST',
      cookie,
      headers: { Origin: 'http://evil.example' },
    });
    assert.equal(foreign.status, 403);
    const big = await s.ask('/api/patch', { method: 'POST', cookie, body: 'x'.repeat(300 * 1024) });
    assert.equal(big.status, 413);
    assert.equal(s.asked.length, before);
  } finally {
    await s.close();
  }
});

test('with a password, the code alone is not enough; wrong tries wait', async () => {
  const s = await served({ enabled: true, code: 'ABCDEFGH', password: hashPassword('culto123') });
  try {
    const asks = await s.pair({ code: 'ABCDEFGH' });
    assert.equal(asks.r.status, 401);
    assert.deepEqual(await asks.r.json(), { error: 'password' });
    assert.equal(asks.cookie, '');
    const wrong = await s.pair({ code: 'ABCDEFGH', password: 'errada' });
    assert.deepEqual(await wrong.r.json(), { error: 'wrong' });
    const ok = await s.pair({ code: 'ABCDEFGH', password: 'culto123' });
    assert.equal(ok.r.status, 200);
    assert.equal((await s.ask('/api/state', { cookie: ok.cookie })).status, 200);
    // The password changed on the computer: everyone goes back to the door.
    s.remote.forget();
    assert.equal((await s.ask('/api/state', { cookie: ok.cookie })).status, 401);
    for (let i = 0; i < 8; i++) await s.pair({ code: 'ZZZZ' + i });
    assert.equal((await s.pair({ code: 'ABCDEFGH', password: 'culto123' })).r.status, 429);
  } finally {
    await s.close();
  }
});

test('the live connection passes what the program says, only to who is inside', async () => {
  const s = await served({ enabled: true, code: 'ABCDEFGH' });
  const url = () => s.base().replace('http', 'ws') + '/ws';
  const opens = (headers: Record<string, string>, path = '') =>
    new Promise<{ ws?: WebSocket; first?: string }>((done) => {
      const ws = new WebSocket(url() + path, { headers });
      ws.on('message', (m) => done({ ws, first: String(m) }));
      ws.on('error', () => done({}));
      ws.on('close', () => done({}));
    });
  try {
    assert.equal((await opens({})).ws, undefined, 'no session');
    assert.equal((await opens({ Cookie: 'clt_session=made-up' })).ws, undefined);
    const { cookie } = await s.pair({ code: 'ABCDEFGH' });
    assert.equal((await opens({ Cookie: cookie, Origin: 'http://evil.example' })).ws, undefined);
    const inside = await opens({ Cookie: cookie, Origin: s.base() });
    assert.ok(inside.ws);
    assert.deepEqual(JSON.parse(inside.first!), { type: 'state', version: '9.9.9' });
    // What the other side says is not passed on to the program.
    inside.ws!.send('{"type":"config","config":{}}');
    await new Promise((ok) => setTimeout(ok, 80));
    assert.deepEqual(s.fromClients, []);
    // A new code: the connection is dropped.
    const dropped = new Promise((ok) => inside.ws!.on('close', ok));
    s.remote.forget();
    await dropped;
  } finally {
    await s.close();
  }
});

test('turned off, it is not on the network at all', async () => {
  const s = await served({ enabled: true, code: 'ABCDEFGH' });
  const port = s.remote.port;
  s.config.enabled = false;
  await s.remote.apply(0, '127.0.0.1');
  assert.equal(s.remote.running, false);
  await assert.rejects(fetch(`http://127.0.0.1:${port}/`));
  await s.close();
});
