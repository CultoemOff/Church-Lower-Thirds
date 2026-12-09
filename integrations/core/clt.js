// Client shared by the Stream Deck and Ulanzi plugins. It only talks to the local Church
// Lower Thirds server (HTTP for commands, WebSocket to hear that something changed): the
// names, the looks and what is on air all stay in the program.
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { homedir } from 'node:os';
import { EventEmitter } from 'node:events';
import WebSocket from 'ws';

export const DEFAULT_PORT = 8795;

/** Same folder the server uses for location.json (src/server/paths.ts). */
export function dataDir(env = process.env, platform = process.platform, home = homedir()) {
  if (platform === 'win32')
    return join(env.APPDATA || join(home, 'AppData', 'Roaming'), 'Church Lower Thirds');
  if (platform === 'darwin')
    return join(home, 'Library', 'Application Support', 'Church Lower Thirds');
  return join(env.XDG_CONFIG_HOME || join(home, '.config'), 'church-lower-thirds');
}

/** The port this account's server took (another account or program may hold the usual one). */
export function readPort(file = join(dataDir(), 'location.json')) {
  try {
    const n = Number(JSON.parse(readFileSync(file, 'utf8').replace(/^﻿/, '')).port);
    if (Number.isInteger(n) && n > 0 && n < 65536) return n;
  } catch {
    // The program was never started in this account.
  }
  return DEFAULT_PORT;
}

const EMPTY = {
  language: 'en',
  profile: '',
  profiles: [],
  elements: {},
  name: '',
  nameOnAir: '',
  social: '',
  names: [],
  groups: [],
  socials: [],
  rundown: { enabled: false, step: '', steps: [] },
  raffle: { winners: 0 },
};

export class CltClient extends EventEmitter {
  constructor({ port = readPort, fetchImpl = globalThis.fetch, WebSocketImpl = WebSocket } = {}) {
    super();
    this.portSource = port;
    this.fetch = fetchImpl;
    this.WebSocket = WebSocketImpl;
    this.port = typeof port === 'function' ? port() : port;
    this.online = false;
    this.state = EMPTY;
    this.queue = Promise.resolve();
    this.ws = null;
    this.retry = null;
    this.soon = null;
    this.stopped = false;
  }

  get language() {
    return this.state.language;
  }

  start() {
    this.stopped = false;
    this.connect();
    return this;
  }

  stop() {
    this.stopped = true;
    clearTimeout(this.retry);
    clearTimeout(this.soon);
    this.ws?.close();
  }

  connect() {
    if (this.stopped) return;
    if (typeof this.portSource === 'function') this.port = this.portSource();
    let ws;
    try {
      ws = new this.WebSocket(`ws://127.0.0.1:${this.port}/ws`);
    } catch {
      return this.reconnect();
    }
    this.ws = ws;
    ws.on('open', () => this.refresh());
    // The program says that something changed (on air, or in the settings); what changed is
    // read in the small form made for the plugins. Several changes in a row are read once.
    ws.on('message', () => {
      clearTimeout(this.soon);
      this.soon = setTimeout(() => this.refresh(), 30);
    });
    ws.on('error', () => {});
    ws.on('close', () => {
      if (this.ws !== ws) return;
      this.setOnline(false);
      this.reconnect();
    });
  }

  reconnect() {
    if (this.stopped) return;
    clearTimeout(this.retry);
    this.retry = setTimeout(() => this.connect(), 2000);
  }

  setOnline(on) {
    if (this.online === on) return;
    this.online = on;
    this.emit('change');
  }

  async refresh() {
    try {
      const s = await this.request('GET', '/api/integrations/state');
      if (s?.app !== 'church-lower-thirds') throw new Error('Another program answers there');
      this.state = { ...EMPTY, ...s };
      this.online = true;
      this.emit('change');
    } catch {
      this.setOnline(false);
    }
  }

  async request(method, path, body) {
    const r = await this.fetch(`http://127.0.0.1:${this.port}${path}`, {
      method,
      headers: body ? { 'Content-Type': 'application/json' } : undefined,
      body: body ? JSON.stringify(body) : undefined,
      signal: AbortSignal.timeout(5000),
    });
    const text = await r.text();
    const data = text ? JSON.parse(text) : null;
    if (!r.ok) throw new Error(data?.error || `HTTP ${r.status}`);
    return data;
  }

  /** Commands run one after another, in the order the keys were pressed. */
  command(path, body) {
    const run = this.queue.then(() => this.request('POST', path, body ?? {}));
    this.queue = run.catch(() => {});
    // What the command changed shows on the keys at once, even if the socket is slow.
    run.then(() => this.refresh()).catch(() => {});
    return run;
  }

  element(name) {
    return this.state.elements[name];
  }

  /** show, hide, toggle, pin, unpin or togglepin; `item` chooses the name or the network. */
  live(element, action, item) {
    const q = item ? `?item=${encodeURIComponent(item)}` : '';
    return this.command(`/api/live/${encodeURIComponent(element)}/${action}${q}`);
  }

  hideAll() {
    return this.command('/api/live/all/hide');
  }

  /** next, prev or restart. */
  rundown(action) {
    return this.command(`/api/rundown/${action}`);
  }

  /** draw or reset. */
  raffle(action) {
    return this.command(`/api/live/raffle/${action}`);
  }

  profile(id) {
    return this.command('/api/profile/use', { id });
  }
}
