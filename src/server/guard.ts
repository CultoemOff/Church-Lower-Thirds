import type { IncomingHttpHeaders } from 'node:http';
import { randomBytes, timingSafeEqual } from 'node:crypto';

// Only pages served by this program (the OBS dock, the sources, the settings page) may talk
// to it. A site open in the browser must not be able to read the church's settings or
// change what is on air, so every request is checked three ways:
//  - Host: the address used must be this computer's own (blocks DNS rebinding);
//  - Origin: when the browser says which page is asking, it must be one of ours;
//  - Sec-Fetch-Site: a page of another site cannot reach the API even with a plain link,
//    image or form. Tools that are not browsers (Stream Deck, Companion, curl) send none of
//    this and keep working.
const HOST = /^(127\.0\.0\.1|localhost|\[::1\])(:\d+)?$/i;
const ORIGIN = /^https?:\/\/(127\.0\.0\.1|localhost|\[::1\])(:\d+)?$/i;

/** Why a request is refused, or '' when it may go on. `path` is the URL path ('/ws' for the socket). */
export function refusal(headers: IncomingHttpHeaders, path: string) {
  if (!HOST.test(headers.host || '')) return 'Forbidden host';
  const origin = headers.origin;
  // "null" is a page opened from a file: the stub files in "OBS Sources" only wait for
  // /api/health and then move to this program's own address.
  if (origin && origin !== 'null' && !ORIGIN.test(origin)) return 'Forbidden origin';
  const guarded = (path.startsWith('/api/') || path === '/ws') && path !== '/api/health';
  if (guarded && (origin === 'null' || headers['sec-fetch-site'] === 'cross-site'))
    return 'Forbidden origin';
  return '';
}

/**
 * Bitfocus Companion on another computer of the same network.
 *
 * Off by default. When the person turns it on, the server listens on the network too, and a
 * request that does not come from this computer is answered only when all of this holds:
 *  - it comes from a private address (the local network, never the internet);
 *  - it carries the token the settings page shows (`X-CLT-Token` header, or `?token=` on
 *    the WebSocket, whose browser API has no headers);
 *  - it asks one of the few routes the Companion module uses. The dock, the sources, the
 *    settings and everything else do not exist for the network.
 * A web page cannot add that header without a CORS preflight, which this server never
 * answers, so neither DNS rebinding nor CSRF reach these routes.
 */
export interface NetworkConfig {
  enabled: boolean;
  token: string;
}
export const TOKEN = /^[\w-]{16,64}$/;
export const newToken = () => randomBytes(16).toString('base64url');
export function networkConfigFrom(raw: unknown): NetworkConfig {
  const r = (raw && typeof raw === 'object' ? raw : {}) as Partial<NetworkConfig>;
  return {
    enabled: r.enabled === true,
    token: typeof r.token === 'string' && TOKEN.test(r.token) ? r.token : newToken(),
  };
}
const PRIVATE =
  /^(10\.|127\.|192\.168\.|169\.254\.|172\.(1[6-9]|2\d|3[01])\.|f[cd][0-9a-f]{2}:|fe80:|::1$)/i;
/** An address of a local network: the only ones the network access answers. */
export function isPrivateAddress(address: string | undefined) {
  if (!address) return false;
  return PRIVATE.test(address.replace(/^::ffff:/i, '').replace(/%.*$/, ''));
}
/** The routes the Companion module uses: the only ones that exist for the network. */
export const NETWORK_ROUTES =
  /^\/(ws|api\/(health|integrations\/state|live\/[\w-]+\/[\w-]+|rundown\/[\w-]+|profile\/use))$/;
export function sameToken(a: string | undefined, b: string | undefined) {
  if (!a || !b) return false;
  const x = Buffer.from(a),
    y = Buffer.from(b);
  return x.length === y.length && timingSafeEqual(x, y);
}
export interface NetworkRequest {
  remoteAddress: string | undefined;
  headers: IncomingHttpHeaders;
  /** The URL path ('/ws' for the socket) */
  path: string;
  token: string | undefined;
}
/** Why a request is allowed: from this computer, from the network with the token, or not. */
export function networkDecision(
  q: NetworkRequest,
  cfg: NetworkConfig | undefined,
): 'local' | 'network' | 'forbidden' | 'unknown' {
  const fromHere = !q.remoteAddress || /^((::ffff:)?127\.|::1$)/i.test(q.remoteAddress);
  if (fromHere) return refusal(q.headers, q.path) ? 'forbidden' : 'local';
  if (!cfg?.enabled || !isPrivateAddress(q.remoteAddress)) return 'forbidden';
  if (!NETWORK_ROUTES.test(q.path)) return 'unknown';
  return sameToken(q.token, cfg.token) ? 'network' : 'forbidden';
}
