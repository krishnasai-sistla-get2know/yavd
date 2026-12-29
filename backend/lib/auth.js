'use strict';

/**
 * Session ownership tokens (HMAC-signed, stateless).
 *
 * The frontend's generated disk.js still uses bare client-supplied UIDs,
 * so tokens are OPTIONAL but supported everywhere:
 *   - GET /api/session-token?uid=<uid> issues a token bound to that uid.
 *   - WS JOIN / HTTP requests may present it (query `?token=`, packet
 *     `d.token`, or `X-Session-Token` header). When present it must
 *     verify — a forged/expired token is rejected, not ignored.
 *   - Without a token, the WS server enforces single-owner claims:
 *     one live browser:<uid> socket per uid (a second live socket does
 *     not take over the session), and download:<uid> joins require a
 *     registered video or an active mux job for that uid.
 * This blocks session hijacking by UID guessing without breaking the
 * existing generated client. When disk.js is rebuilt, it should fetch
 * a token and send it on every JOIN / request.
 */

const crypto = require('crypto');
const config = require('./config');
const { UID_RE } = require('./store');

function issueToken(uid, ttlMs = 30 * 60 * 1000) {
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

/** Allowed WebSocket Origin values. Browsers always send Origin on upgrade. */
function allowedOrigins() {
  const set = new Set();
  try { set.add(new URL(config.PUBLIC_ORIGIN).origin); } catch (_) {}
  try {
    const host = new URL(config.PUBLIC_ORIGIN).hostname;
    if (host === 'localhost' || host === '127.0.0.1') {
      // Local dev: any localhost/loopback port is the same app.
      set.add('__localhost_any__');
    }
  } catch (_) {}
  return set;
}

function originAllowed(origin) {
  if (!origin) return true; // non-browser clients (tests/curl) have no Origin
  const allowed = allowedOrigins();
  if (allowed.has('__localhost_any__')) {
    try {
      const h = new URL(origin).hostname;
      if (h === 'localhost' || h === '127.0.0.1') return true;
    } catch (_) {}
  }
  return allowed.has(origin);
}

module.exports = { issueToken, verifyToken, originAllowed };
