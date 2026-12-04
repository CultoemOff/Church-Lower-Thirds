import {
  createServer,
  request as httpRequest,
  type IncomingMessage,
  type Server,
  type ServerResponse,
} from 'node:http';
import { randomBytes, randomInt, scryptSync, timingSafeEqual } from 'node:crypto';
import { networkInterfaces, type NetworkInterfaceInfo } from 'node:os';
import { createReadStream } from 'node:fs';
import { join } from 'node:path';
import type { Duplex } from 'node:stream';
import WebSocket, { WebSocketServer } from 'ws';

/**
 * The control panel (dock) on another computer, tablet or phone of the same network.
 *
 * The program itself goes on listening on 127.0.0.1 only. When the person turns this on, a
 * second server opens on the network, and it is this file: a door in front of the program.
 *
 *  - Whoever arrives types the access code shown in the settings (or reads the QR code that
 *    carries it) and, when one was set, the password. Wrong tries are counted and made to
 *    wait. Who passes gets a session cookie.
 *  - With a session, the door hands on to the program a short list of addresses: the panel,
 *    its files, the previews, the live connection, and the commands the panel gives. The
 *    settings page, backup, restore, reset, update, image upload, the OBS connection and the
 *    files of the computer are not in the list: for the network they do not exist.
 */
export interface RemoteConfig {
  enabled: boolean;
  /** The access code: eight letters and digits that are hard to confuse */
  code: string;
  /** The optional password, as salt and scrypt hash */
  password?: { salt: string; hash: string };
}
const ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
export const newCode = () =>
  Array.from({ length: 8 }, () => ALPHABET[randomInt(ALPHABET.length)]).join('');
/** What a person typed, as the code is kept: capitals, with no spaces or dashes. */
export const typedCode = (text: unknown) =>
  String(text ?? '')
    .toUpperCase()
    .replace(/[^A-Z0-9]/g, '')
    .slice(0, 16);
export const shownCode = (code: string) => `${code.slice(0, 4)}-${code.slice(4)}`;
/** What was saved, made whole: a missing or odd code is replaced, never trusted. */
export function remoteConfigFrom(raw: unknown): RemoteConfig {
  const r = (raw && typeof raw === 'object' ? raw : {}) as Partial<RemoteConfig>,
    p = r.password;
  return {
    enabled: r.enabled === true,
    code:
      typeof r.code === 'string' &&
      r.code.length === 8 &&
      [...r.code].every((c) => ALPHABET.includes(c))
        ? r.code
        : newCode(),
    password:
      p && typeof p.salt === 'string' && typeof p.hash === 'string' && p.salt && p.hash
        ? { salt: p.salt, hash: p.hash }
        : undefined,
  };
}

export const MAX_PASSWORD = 128;
export function hashPassword(password: string, salt = randomBytes(16).toString('hex')) {
  return { salt, hash: scryptSync(password, salt, 32).toString('hex') };
}
/** Compared without telling, by the time it takes, how much of it was right. */
export function sameSecret(a: string, b: string) {
  const x = Buffer.from(a),
    y = Buffer.from(b);
  return x.length === y.length && timingSafeEqual(x, y);
}
export function checkPassword(stored: { salt: string; hash: string }, password: unknown) {
  if (typeof password !== 'string' || !password || password.length > MAX_PASSWORD) return false;
  return sameSecret(hashPassword(password, stored.salt).hash, stored.hash);
}

/** Wrong tries by who made them: after `max` of them in `windowMs`, that one waits. */
export class Attempts {
  private failed = new Map<string, number[]>();
  constructor(
    private max = 8,
    private windowMs = 10 * 60_000,
  ) {}
  private recent(who: string, now: number) {
    const list = (this.failed.get(who) || []).filter((t) => now - t < this.windowMs);
    if (list.length) this.failed.set(who, list);
    else this.failed.delete(who);
    return list;
  }
  blocked(who: string, now = Date.now()) {
    return this.recent(who, now).length >= this.max;
  }
  fail(who: string, now = Date.now()) {
    const list = this.recent(who, now);
    list.push(now);
    this.failed.set(who, list);
    if (this.failed.size > 2000) this.failed.delete(this.failed.keys().next().value as string);
  }
  ok(who: string) {
    this.failed.delete(who);
  }
}

/** Who passed the door: a token each, forgotten when the code or the password changes. */
export class Sessions {
  private open = new Map<string, number>();
  constructor(
    private lifeMs = 30 * 24 * 3600_000,
    private max = 64,
  ) {}
  create(now = Date.now()) {
    const token = randomBytes(24).toString('base64url');
    if (this.open.size >= this.max) this.open.delete(this.open.keys().next().value as string);
    this.open.set(token, now + this.lifeMs);
    return token;
  }
  valid(token: unknown, now = Date.now()) {
    if (typeof token !== 'string' || !token) return false;
    const until = this.open.get(token);
    if (!until) return false;
    if (until < now) {
      this.open.delete(token);
      return false;
    }
    return true;
  }
  clear() {
    this.open.clear();
  }
}

const NAME = '[A-Za-z0-9][A-Za-z0-9._-]{0,120}';
const GET = [
  /^\/(dock|overlay)$/,
  /^\/(ui|dock|overlay)\.css$/,
  /^\/(dock|overlay)\.js$/,
  new RegExp(`^/js/(i18n/)?${NAME}\\.js$`),
  new RegExp(`^/icons/${NAME}\\.(svg|png)$`),
  new RegExp(`^/fonts/${NAME}\\.(css|woff2|txt)$`),
  new RegExp(`^/media/${NAME}$`),
  /^\/api\/(state|qr\.svg)$/,
];
const POST = [
  /^\/api\/patch$/,
  /^\/api\/live\/[a-z]{1,20}\/[a-z]{1,20}$/,
  /^\/api\/rundown\/[a-z]{1,20}$/,
  /^\/api\/profile\/use$/,
];
/**
 * What the network may ask of the program once past the door: the panel, what it is drawn
 * with, and the commands it gives. `path` is the address as it came, before any `?`.
 */
export function allowedPath(method: string, path: string) {
  if (path.includes('..') || path.includes('//') || !/^\/[A-Za-z0-9._/-]*$/.test(path))
    return false;
  const list = method === 'GET' || method === 'HEAD' ? GET : method === 'POST' ? POST : [];
  return list.some((re) => re.test(path));
}

const VIRTUAL =
    /virtual|vethernet|vmware|vbox|hyper-v|docker|wsl|tailscale|zerotier|loopback|bluetooth|utun|awdl|llw|bridge/i,
  REAL = /wi-?fi|wlan|wireless|ethernet|^en\d|^eth\d|^wl/i;
/** The addresses of this computer on the network, the likeliest first. */
export function lanAddresses(
  nets: NodeJS.Dict<NetworkInterfaceInfo[]> = networkInterfaces(),
): string[] {
  const found: { address: string; rank: number }[] = [];
  for (const [name, list] of Object.entries(nets))
    for (const n of list || []) {
      if (n.family !== 'IPv4' || n.internal || n.address.startsWith('169.254.')) continue;
      const home = /^(192\.168\.|10\.|172\.(1[6-9]|2\d|3[01])\.)/.test(n.address);
      found.push({
        address: n.address,
        rank: (VIRTUAL.test(name) ? 4 : REAL.test(name) ? 0 : 2) + (home ? 0 : 1),
      });
    }
  return [...new Set(found.sort((a, b) => a.rank - b.rank).map((f) => f.address))];
}
/** The address the QR code carries: the door, and the code after the #, which is never sent. */
export const remoteUrl = (address: string, port: number, code: string) =>
  `http://${address}:${port}/#c=${code}`;

export const COOKIE = 'clt_session';
export function cookieOf(header: string | undefined, name = COOKIE) {
  for (const part of String(header || '').split(';')) {
    const at = part.indexOf('=');
    if (at > 0 && part.slice(0, at).trim() === name) return part.slice(at + 1).trim();
  }
  return '';
}

export interface RemoteDeps {
  /** The folder of the door's own page (remote-gate.html, .js, .css) and the app icon */
  webRoot: string;
  config: () => RemoteConfig;
  /** The port the program itself answers on, on 127.0.0.1 */
  mainPort: () => number;
  now?: () => number;
}
const GATE: Record<string, [string, string]> = {
  '/remote-gate.js': ['remote-gate.js', 'text/javascript; charset=utf-8'],
  '/remote-gate.css': ['remote-gate.css', 'text/css; charset=utf-8'],
  '/remote-gate.svg': ['icons/app.svg', 'image/svg+xml'],
};
const MAX_BODY = 256 * 1024;
/** Headers of the program's answer that go on to the network; nothing else does. */
const PASS_BACK = [
  'content-type',
  'content-length',
  'cache-control',
  'etag',
  'last-modified',
  'content-security-policy',
];

export function createRemote(deps: RemoteDeps) {
  const attempts = new Attempts(),
    everyone = new Attempts(60),
    sessions = new Sessions(),
    now = deps.now ?? Date.now,
    live = new Set<WebSocket>(),
    wss = new WebSocketServer({ noServer: true });
  let server: Server | undefined,
    port = 0;

  const json = (
    r: ServerResponse,
    status: number,
    body: unknown,
    headers: Record<string, string> = {},
  ) => {
    const text = JSON.stringify(body);
    r.writeHead(status, {
      'Content-Type': 'application/json; charset=utf-8',
      'Content-Length': Buffer.byteLength(text),
      ...headers,
    }).end(text);
  };
  const file = (r: ServerResponse, name: string, type: string) => {
    r.writeHead(200, { 'Content-Type': type });
    createReadStream(join(deps.webRoot, name))
      .on('error', () => r.destroy())
      .pipe(r);
  };
  /** The page that asked is this door's own page, not some site open in the same browser. */
  const sameOrigin = (q: IncomingMessage) =>
    !q.headers.origin || q.headers.origin === `http://${q.headers.host}`;
  const inside = (q: IncomingMessage) => sessions.valid(cookieOf(q.headers.cookie), now());

  function body(q: IncomingMessage, max: number) {
    return new Promise<Buffer>((ok, fail) => {
      const parts: Buffer[] = [];
      let size = 0;
      q.on('data', (c: Buffer) => {
        size += c.length;
        if (size > max) {
          fail(new Error('too large'));
          q.destroy();
        } else parts.push(c);
      });
      q.on('end', () => ok(Buffer.concat(parts)));
      q.on('error', fail);
    });
  }
  async function pair(q: IncomingMessage, r: ServerResponse) {
    const cfg = deps.config(),
      from = q.socket.remoteAddress || '?',
      t = now();
    if (attempts.blocked(from, t) || everyone.blocked('*', t))
      return json(r, 429, { error: 'wait' });
    let sent: { code?: unknown; password?: unknown };
    try {
      sent = JSON.parse((await body(q, 2048)).toString('utf8') || '{}');
    } catch {
      return json(r, 400, { error: 'bad' });
    }
    if (!sameSecret(typedCode(sent?.code), cfg.code)) {
      attempts.fail(from, t);
      everyone.fail('*', t);
      return json(r, 401, { error: 'code' });
    }
    if (cfg.password) {
      // The right code with no password yet: the page now asks for it. Not a wrong try.
      if (!sent.password) return json(r, 401, { error: 'password' });
      if (!checkPassword(cfg.password, sent.password)) {
        attempts.fail(from, t);
        return json(r, 401, { error: 'wrong' });
      }
    }
    attempts.ok(from);
    json(
      r,
      200,
      { ok: true },
      {
        'Set-Cookie': `${COOKIE}=${sessions.create(t)}; HttpOnly; SameSite=Strict; Path=/; Max-Age=2592000`,
      },
    );
  }
  /** One of the program's own addresses, asked from inside and handed back. */
  function forward(q: IncomingMessage, r: ServerResponse) {
    const mainPort = deps.mainPort(),
      headers: Record<string, string> = { host: `127.0.0.1:${mainPort}` };
    for (const h of [
      'content-type',
      'content-length',
      'accept',
      'x-client',
      'if-none-match',
      'if-modified-since',
    ]) {
      const v = q.headers[h];
      if (typeof v === 'string') headers[h] = v;
    }
    if (Number(headers['content-length'] || 0) > MAX_BODY)
      return json(r, 413, { error: 'File too large' });
    const up = httpRequest(
      { host: '127.0.0.1', port: mainPort, method: q.method, path: q.url, headers },
      (res) => {
        const back: Record<string, string | string[]> = {};
        for (const h of PASS_BACK)
          if (res.headers[h] !== undefined) back[h] = res.headers[h] as string;
        r.writeHead(res.statusCode || 502, back);
        res.pipe(r);
      },
    );
    up.on('error', () => {
      if (!r.headersSent) json(r, 502, { error: 'The program is not answering' });
      else r.destroy();
    });
    let size = 0;
    q.on('data', (c: Buffer) => {
      size += c.length;
      if (size > MAX_BODY) {
        up.destroy();
        q.destroy();
      }
    });
    q.pipe(up);
  }
  function handle(q: IncomingMessage, r: ServerResponse) {
    const method = q.method || 'GET',
      path = (q.url || '/').split('?')[0];
    r.setHeader('X-Content-Type-Options', 'nosniff');
    r.setHeader('Referrer-Policy', 'no-referrer');
    r.setHeader('X-Frame-Options', 'SAMEORIGIN');
    r.setHeader('Cache-Control', 'no-store');
    if (!sameOrigin(q)) return json(r, 403, { error: 'Forbidden origin' });
    if (method === 'GET' && GATE[path]) return file(r, ...GATE[path]);
    if (method === 'POST' && path === '/pair') return void pair(q, r);
    if (!inside(q)) {
      // Not past the door yet: the door itself, wherever the person was going.
      if (method === 'GET' && (path === '/' || path === '/dock')) {
        r.setHeader(
          'Content-Security-Policy',
          "default-src 'self'; style-src 'self'; script-src 'self'; frame-ancestors 'none'",
        );
        return file(r, 'remote-gate.html', 'text/html; charset=utf-8');
      }
      return json(r, 401, { error: 'Not allowed' });
    }
    if (method === 'GET' && path === '/') return void r.writeHead(302, { Location: '/dock' }).end();
    if (method === 'POST' && path === '/leave')
      return json(
        r,
        200,
        { ok: true },
        { 'Set-Cookie': `${COOKIE}=; HttpOnly; SameSite=Strict; Path=/; Max-Age=0` },
      );
    if (!allowedPath(method, path)) return json(r, 404, { error: 'Unknown address' });
    forward(q, r);
  }
  /** The live connection of the panel: what the program says is passed on; nothing goes back. */
  function upgrade(q: IncomingMessage, socket: Duplex, head: Buffer) {
    const path = (q.url || '').split('?')[0];
    if (path !== '/ws' || !sameOrigin(q) || !inside(q)) return void socket.destroy();
    wss.handleUpgrade(q, socket, head, (client) => {
      const up = new WebSocket(`ws://127.0.0.1:${deps.mainPort()}/ws`);
      live.add(client);
      const end = () => {
        live.delete(client);
        if (client.readyState <= WebSocket.OPEN) client.close();
        if (up.readyState <= WebSocket.OPEN) up.terminate();
      };
      up.on('message', (data, binary) => {
        if (client.readyState === WebSocket.OPEN) client.send(data, { binary });
      });
      up.on('close', end);
      up.on('error', end);
      client.on('close', end);
      client.on('error', end);
    });
  }
  const dropLive = () => {
    for (const c of [...live]) c.terminate();
    live.clear();
  };
  const close = () =>
    new Promise<void>((done) => {
      const s = server;
      server = undefined;
      port = 0;
      dropLive();
      if (!s) return done();
      s.close(() => done());
      s.closeAllConnections?.();
    });
  const open = (first: number, host: string, tries: number) =>
    new Promise<number>((ok, fail) => {
      const attempt = (p: number) => {
        const s = createServer((q, r) => {
          try {
            handle(q, r);
          } catch {
            if (!r.headersSent) json(r, 500, { error: 'Internal error' });
          }
        });
        s.on('upgrade', upgrade);
        s.once('error', (e: NodeJS.ErrnoException) => {
          if (e.code === 'EADDRINUSE' && first !== 0 && p < first + tries - 1) attempt(p + 1);
          else fail(e);
        });
        s.listen(p, host, () => {
          server = s;
          port = (s.address() as { port: number }).port;
          ok(port);
        });
      };
      attempt(first);
    });
  return {
    get port() {
      return port;
    },
    get running() {
      return !!server;
    },
    /** Opens on the network when it is on and not yet open; closes when it is off. */
    async apply(firstPort: number, host = '0.0.0.0', tries = 10) {
      if (!deps.config().enabled) return close();
      if (!server) await open(firstPort, host, tries);
    },
    close,
    /** The code or the password changed: everyone goes back to the door. */
    forget() {
      sessions.clear();
      dropLive();
    },
  };
}
