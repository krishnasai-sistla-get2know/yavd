'use strict';

/**
 * SSRF guard for every outbound fetch: page navigation (Playwright goto),
 * media fetches (headSize / fetchImage / playlist), ffprobe, ffmpeg and
 * the /api/video-stream passthrough.
 *
 * Rules (sync part, always applied):
 *   - Only http: / https: URLs.
 *   - No credentials in the URL (user:pass@).
 *   - Host must not be localhost / *.local / metadata hostnames.
 *   - IP literals must not be loopback, RFC1918, link-local, multicast,
 *     unspecified or reserved.
 * Async part (assertPublicUrl): resolve the hostname and reject if ANY
 * resolved address is private — this catches DNS rebinding / public
 * names that resolve to internal addresses. Use it before goto/fetch/
 * ffprobe/ffmpeg. ALLOW_PRIVATE_URLS=1 (config) disables the guard
 * for local fixture testing only.
 */

const dns = require('dns');
const net = require('net');
const config = require('./config');

const BLOCKED_HOSTNAMES = new Set([
  'localhost', 'metadata.google.internal', 'metadata', '169.254.169.254',
]);

function isPrivateIp(ip) {
  if (!net.isIP(ip)) return true; // unknown form -> treat as unsafe
  if (net.isIP(ip) === 4) {
    const parts = ip.split('.').map(Number);
    const [a, b] = parts;
    if (a === 0 || a === 127 || a >= 224) return true; // unspecified/loopback/multicast/reserved
    if (a === 10) return true;
    if (a === 172 && b >= 16 && b <= 31) return true;
    if (a === 192 && b === 168) return true;
    if (a === 169 && b === 254) return true; // link-local incl. cloud metadata
    if (a === 192 && b === 0 && parts[2] === 0) return true; // 192.0.0.0/24
    return false;
  }
  const lower = ip.toLowerCase();
  if (lower === '::' || lower === '::1') return true;
  if (lower.startsWith('fe80:') || lower.startsWith('fe9') || lower.startsWith('fea') || lower.startsWith('feb')) return true;
  if (lower.startsWith('fc00:') || lower.startsWith('fd')) return true; // ULA
  if (lower.startsWith('ff')) return true; // multicast
  return false;
}

function isPrivateHost(hostname) {
  const h = String(hostname || '').toLowerCase().replace(/\.$/, '').replace(/^\[|\]$/g, '');
  if (!h) return true;
  if (BLOCKED_HOSTNAMES.has(h)) return true;
  if (h.endsWith('.local') || h.endsWith('.internal')) return true;
  if (net.isIP(h)) return isPrivateIp(h);
  // Numeric hostnames in alternate notations (2130706433, 0x7f000001, 127.1)
  if (/^0x[0-9a-f]+$/i.test(h) || /^\d+$/.test(h) || /^(\d+\.){1,3}\d+$/.test(h)) {
    // Try to interpret as IPv4 dotted/short form.
    const dec = /^\d+$/.test(h) ? Number(h) : null;
    if (dec !== null) {
      const ip = [(dec >>> 24) & 255, (dec >>> 16) & 255, (dec >>> 8) & 255, dec & 255].join('.');
      return isPrivateIp(ip);
    }
    if (/^(\d+\.){1,3}\d+$/.test(h)) return true; // short dotted form, be safe
    return true;
  }
  return false;
}

/** Synchronous check. Returns {ok, reason} — never throws. */
function checkUrl(url) {
  let u;
  try {
    u = new URL(String(url || ''));
  } catch (_) {
    return { ok: false, reason: 'invalid URL' };
  }
  if (u.protocol !== 'http:' && u.protocol !== 'https:') {
    return { ok: false, reason: 'only http/https URLs are allowed' };
  }
  if (u.username || u.password) return { ok: false, reason: 'credentials in URL are not allowed' };
  if (config.allowPrivateUrls) return { ok: true };
  if (isPrivateHost(u.hostname)) {
    return { ok: false, reason: 'private/loopback/link-local host blocked (SSRF guard)' };
  }
  return { ok: true };
}

function isPublicUrl(url) {
  return checkUrl(url).ok;
}

/** Async check including DNS resolution. Rejects private resolved addresses. */
async function assertPublicUrl(url) {
  const sync = checkUrl(url);
  if (!sync.ok) throw new Error(sync.reason);
  if (config.allowPrivateUrls) return new URL(String(url));
  const host = new URL(String(url)).hostname;
  if (net.isIP(host)) return new URL(String(url));
  let addrs;
  try {
    addrs = await dns.promises.lookup(host, { all: true, timeout: 5000 });
  } catch (err) {
    throw new Error('DNS lookup failed for ' + host + ': ' + err.message);
  }
  if (!addrs || !addrs.length) throw new Error('DNS returned no addresses for ' + host);
  for (const a of addrs) {
    if (isPrivateIp(a.address)) {
      throw new Error('host ' + host + ' resolves to a private address ' + a.address);
    }
  }
  return new URL(String(url));
}

module.exports = { isPrivateIp, isPrivateHost, checkUrl, isPublicUrl, assertPublicUrl };
