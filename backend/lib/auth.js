'use strict';

/**
 * Session ownership (HMAC-signed, stateless) — REQUIRED, not optional.
 *
 * Every video / mux / stream / storage operation and every WebSocket topic is
 * bound to a server-issued session:
 *
 *   - POST /api/session creates a session: a cryptographically random uid and
 *     an HMAC token, returned as JSON and set as an HttpOnly SameSite=Strict
 *     cookie. There is no endpoint that issues a token for an arbitrary uid,
 *     so a uid cannot be claimed by guessing.
 *   - HTTP requests present the session via the cookie, the X-Session-Token
 *     header or ?token= (the token is self-describing: uid.exp.sig, and the
 *     signature covers both, so the uid is only trusted after verification).
 *   - The WebSocket upgrade resolves the same session and JOIN only accepts a
 *     topic whose uid matches the session uid (or a token that verifies for
 *     it). Non-browser clients (tests/curl) may present the header instead.
 *   - Origin is checked at upgrade: PUBLIC_ORIGIN, the request's own Host
 *     (same-origin) or a loopback host in local dev.
 *
 * The signing secret is per-process unless SESSION_SECRET is set, so sessions
 * do not survive a restart — consistent with the no-persistence policy.
 */

const crypto = require('crypto');
const config = require('./config');
const { UID_RE } = require('./store');

const TOKEN_TTL_MS = config.sessionLifetimeMs;

/** Cryptographically random uid (never Math.random — it is guessable). */
function newUid() {
  return crypto.randomBytes(12).toString('base64url');
}

function issueToken(uid, ttlMs = TOKEN_TTL_MS) {
  if (!UID_RE.test(String(uid))) return null;
  const exp = Date.now() + ttlMs;
  const payload = String(uid) + '.' + exp;
  const sig = crypto.createHmac('sha256', config.sessionSecret).update(payload).digest('base64url');
  return payload + '.' + sig;
}

function verifyToken(uid, token) {
  if (!UID_RE.test(String(uid)) || typeof token !== 'string' || !token) return false;
  const parts = token.split('.');
  if (parts.length !== 3 || parts[0] !== String(uid)) return false;
  const exp = Number(parts[1]);
  if (!Number.isFinite(exp) || Date.now() > exp) return false;
  const expected = crypto.createHmac('sha256', config.sessionSecret).update(parts[0] + '.' + parts[1]).digest('base64url');
  try {
    return crypto.timingSafeEqual(Buffer.from(expected), Buffer.from(parts[2]));
  } catch (_) {
    return false;
  }
}

/** Create a fresh session: random uid + signed token + expiry. */
function createSession() {
  const uid = newUid();
  const token = issueToken(uid);
  if (!token) return null;
  return { uid, token, expires_at: Date.now() + TOKEN_TTL_MS, expires_in: Math.round(TOKEN_TTL_MS / 1000) };
}

/** Verify a token and return its uid, or null when invalid/expired. */
function sessionFromToken(token) {
  if (typeof token !== 'string' || !token) return null;
  const parts = token.split('.');
  if (parts.length !== 3) return null;
  const uid = parts[0];
  if (!verifyToken(uid, token)) return null;
  return { uid, token };
}

function parseCookies(header) {
  const out = {};
  if (!header || typeof header !== 'string') return out;
  for (const part of header.split(';')) {
    const idx = part.indexOf('=');
    if (idx < 1) continue;
    const name = part.slice(0, idx).trim();
    if (!name) continue;
    try {
      out[name] = decodeURIComponent(part.slice(idx + 1).trim());
    } catch (_) {
      out[name] = part.slice(idx + 1).trim();
    }
  }
  return out;
}

/** The session token presented by a request (cookie > header > query). */
function tokenFromRequest(req) {
  const cookies = parseCookies(req.headers && req.headers.cookie);
  const fromCookie = cookies[config.sessionCookieName];
  if (typeof fromCookie === 'string' && fromCookie) return fromCookie;
  const fromHeader = req.headers && req.headers['x-session-token'];
  if (typeof fromHeader === 'string' && fromHeader) return fromHeader;
  try {
    const q = new URL(req.url || '', 'http://localhost').searchParams.get('token');
    if (q) return q;
  } catch (_) {}
  return null;
}

/** Resolve the session of a request, or null when absent/invalid. */
function sessionFromRequest(req) {
  return sessionFromToken(tokenFromRequest(req));
}

/** Authorise `uid` for this request: the session must exist and own the uid. */
function authorize(req, uid) {
  const session = sessionFromRequest(req);
  if (!session) return false;
  return session.uid === String(uid);
}

function setSessionCookie(res, token, maxAgeMs = TOKEN_TTL_MS) {
  const secure = /^https:/i.test(String(config.PUBLIC_ORIGIN));
  const parts = [
    config.sessionCookieName + '=' + encodeURIComponent(token),
    'Path=/',
    'HttpOnly',
    'SameSite=Strict',
    'Max-Age=' + Math.max(1, Math.round(maxAgeMs / 1000)),
  ];
  if (secure) parts.push('Secure');
  res.setHeader('set-cookie', parts.join('; '));
}

function clearSessionCookie(res) {
  res.setHeader(
    'set-cookie',
    config.sessionCookieName + '=; Path=/; HttpOnly; SameSite=Strict; Max-Age=0'
  );
}

/** Allowed WebSocket Origin values, plus the request's own host (same-origin). */
function allowedOrigins(hostHeader) {
  const set = new Set();
  let publicHost = '';
  try {
    const u = new URL(config.PUBLIC_ORIGIN);
    set.add(u.origin);
    publicHost = u.hostname.toLowerCase();
  } catch (_) {}
  if (hostHeader) {
    try {
      const u = new URL(/^https?:\/\//i.test(String(hostHeader)) ? String(hostHeader) : 'http://' + hostHeader);
      set.add(u.origin);
      set.add('__host__' + u.hostname.toLowerCase());
    } catch (_) {}
  }
  // Local dev: PUBLIC_ORIGIN on a loopback host means any loopback port is the
  // same app (mapped/changed ports).
  if (publicHost === 'localhost' || publicHost === '127.0.0.1' || publicHost === '::1') {
    set.add('__loopback__');
  }
  return set;
}

function isLoopbackHostname(hostname) {
  const h = String(hostname || '').toLowerCase();
  return h === 'localhost' || h === '127.0.0.1' || h === '::1';
}

function originAllowed(origin, hostHeader) {
  if (!origin) return true; // non-browser clients (tests/curl) have no Origin
  let o;
  try {
    o = new URL(String(origin));
  } catch (_) {
    return false;
  }
  if (!/^https?:$/.test(o.protocol)) return false;
  const allowed = allowedOrigins(hostHeader);
  if (allowed.has(o.origin)) return true;
  if (allowed.has('__loopback__') && isLoopbackHostname(o.hostname)) return true;
  // Same hostname on another port: only loopback (local dev with mapped ports).
  if (allowed.has('__host__' + o.hostname.toLowerCase()) && isLoopbackHostname(o.hostname)) return true;
  return false;
}

module.exports = {
  TOKEN_TTL_MS,
  newUid,
  issueToken,
  verifyToken,
  createSession,
  sessionFromToken,
  sessionFromRequest,
  tokenFromRequest,
  authorize,
  parseCookies,
  setSessionCookie,
  clearSessionCookie,
  allowedOrigins,
  originAllowed,
};
