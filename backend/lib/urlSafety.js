'use strict';

/**
 * SSRF guard for every outbound fetch: page navigation (Playwright goto),
 * media fetches (headSize / fetchImage / playlist), ffprobe, ffmpeg, yt-dlp
 * and the /api/video-stream passthrough.
 *
 * Rules (sync part, always applied):
 *   - Only http: / https: URLs.
 *   - No credentials in the URL (user:pass@).
 *   - Host must not be localhost / *.local / metadata hostnames.
 *   - IP literals must not be loopback, RFC1918, link-local, CGNAT, multicast,
 *     unspecified, reserved, documentation or NAT64/6to4-wrapped private
 *     addresses (IPv4-mapped and IPv4-embedded IPv6 forms are unwrapped first).
 * Async part (assertPublicUrl): resolve the hostname and reject if ANY
 * resolved address is private — this catches DNS rebinding / public names that
 * resolve to internal addresses. Use it before goto/fetch/ffprobe/ffmpeg.
 * ALLOW_PRIVATE_URLS=1 (config) disables the guard for local fixture testing
 * only.
 *
 * The sync check alone cannot stop a resolver that answers differently on the
 * second lookup (DNS rebinding), so lib/httpSafe.js pins the connection to the
 * validated address and lib/egressProxy.js checks child-process connections
 * (ffmpeg / ffprobe / yt-dlp / Chromium) at connect time.
 */

const dns = require('dns');
const net = require('net');
const config = require('./config');

const BLOCKED_HOSTNAMES = new Set([
  'localhost', 'metadata.google.internal', 'metadata', '169.254.169.254',
  'metadata.googleusercontent.com', '169.254.169.253', '169.254.170.2',
]);

const BLOCKED_SUFFIXES = ['.local', '.internal', '.localhost', '.localdomain', '.lan', '.intranet', '.home.arpa'];

/**
 * Expand an IPv6 text address into 8 x 16-bit groups. Returns null when the
 * text is not a valid IPv6 address. IPv4 suffixes (::ffff:1.2.3.4) are folded
 * into the last two groups so the embedded address can be classified too.
 */
function parseIPv6(input) {
  let s = String(input || '').trim().toLowerCase().split('%')[0]; // strip zone index
  if (!s || s.indexOf(':') === -1) return null;
  // Fold a trailing dotted-quad into two hex groups.
  const m = /^(.*:)(\d{1,3})\.(\d{1,3})\.(\d{1,3})\.(\d{1,3})$/.exec(s);
  if (m) {
    const oct = [Number(m[2]), Number(m[3]), Number(m[4]), Number(m[5])];
    if (oct.some((n) => !Number.isInteger(n) || n < 0 || n > 255)) return null;
    s = m[1] + ((oct[0] << 8) | oct[1]).toString(16) + ':' + ((oct[2] << 8) | oct[3]).toString(16);
  }
  const halves = s.split('::');
  if (halves.length > 2) return null;
  const side = (txt) => {
    if (txt === '') return [];
    const parts = txt.split(':');
    const out = [];
    for (const p of parts) {
      if (!/^[0-9a-f]{1,4}$/.test(p)) return null;
      out.push(parseInt(p, 16));
    }
    return out;
  };
  const left = side(halves[0]);
  if (left === null) return null;
  if (halves.length === 1) return left.length === 8 ? left : null;
  const right = side(halves[1]);
  if (right === null) return null;
  const missing = 8 - left.length - right.length;
  if (missing < 0) return null;
  // "::" must not stand for the whole address when both sides are empty.
  if (left.length === 0 && right.length === 0) return null;
  return left.concat(new Array(missing).fill(0), right);
}

/** IPv4 dotted-quad -> private? (also used for IPv4-embedded IPv6 forms). */
function isPrivateIPv4(ip) {
  const parts = String(ip).split('.').map(Number);
  if (parts.length !== 4 || parts.some((n) => !Number.isInteger(n) || n < 0 || n > 255)) return true;
  const [a, b] = parts;
  if (a === 0) return true;                       // 0.0.0.0/8 "this network"
  if (a === 10) return true;                      // 10.0.0.0/8
  if (a === 127) return true;                     // 127.0.0.0/8 loopback
  if (a === 100 && b >= 64 && b <= 127) return true; // 100.64.0.0/10 CGNAT
  if (a === 169 && b === 254) return true;        // 169.254.0.0/16 link-local + metadata
  if (a === 172 && b >= 16 && b <= 31) return true; // 172.16.0.0/12
  if (a === 192 && b === 0) return true;          // 192.0.0.0/24 + 192.0.2.0/24
  if (a === 192 && b === 168) return true;        // 192.168.0.0/16
  if (a === 192 && b === 88) return true;         // 192.88.99.0/24 6to4 relay anycast
  if (a === 198 && b === 51 && parts[2] === 100) return true; // 198.51.100.0/24 TEST-NET-2
  if (a === 198 && (b === 18 || b === 19)) return true;       // 198.18.0.0/15 benchmarking
  if (a === 203 && b === 0 && parts[2] === 113) return true;  // 203.0.113.0/24 TEST-NET-3
  if (a >= 224) return true;                      // 224.0.0.0/4 multicast + reserved
  if (a === 192 && b === 0 && parts[2] === 2) return true;    // 192.0.2.0/24 TEST-NET-1
  return false;
}

/**
 * Private? Covers IPv4, IPv6 (loopback/unspecified/link-local/ULA/multicast/
 * documentation/discard) and every IPv4-embedded IPv6 form (::ffff:x.x.x.x,
 * ::x.x.x.x, 64:ff9b::x.x.x.x NAT64, 2002:x:x:: 6to4, ::ffff:0:0/96).
 * Anything that is not a recognised IP form is treated as unsafe.
 */
function isPrivateIp(ip) {
  const s = String(ip || '').trim();
  if (!s) return true;
  if (net.isIP(s) === 4) return isPrivateIPv4(s);
  if (net.isIP(s) !== 6) return true; // unknown form -> treat as unsafe
  const g = parseIPv6(s);
  if (!g) return true;
  // IPv4-embedded forms: classify the embedded address.
  const isZeros = (from, to) => g.slice(from, to).every((n) => n === 0);
  if (isZeros(0, 5) && g[5] === 0xffff) return isPrivateIPv4(ipv4FromGroups(g[6], g[7])); // ::ffff:x.x.x.x
  if (isZeros(0, 6)) return isPrivateIPv4(ipv4FromGroups(g[6], g[7])); // ::x.x.x.x (IPv4-compatible)
  if (g[0] === 0x0064 && g[1] === 0xff9b && isZeros(2, 6)) return isPrivateIPv4(ipv4FromGroups(g[6], g[7])); // NAT64
  if (g[0] === 0x2002) return isPrivateIPv4(ipv4FromGroups(g[1], g[2])); // 6to4
  if (isZeros(0, 7) && (g[7] === 0 || g[7] === 1)) return true;          // :: and ::1
  if ((g[0] & 0xffc0) === 0xfe80) return true;                           // fe80::/10 link-local
  if ((g[0] & 0xfe00) === 0xfc00) return true;                           // fc00::/7 ULA
  if ((g[0] & 0xff00) === 0xff00) return true;                   // ff00::/8 multicast
  if (g[0] === 0x2001 && g[1] === 0x0db8) return true;           // 2001:db8::/32 documentation
  if (g[0] === 0x0100 && g[1] === 0) return true;                // 0100::/64 discard-only
  if (g[0] === 0x2001 && (g[1] & 0xfff0) === 0x0020) return true; // 2001:20::/28 ORCHID
  if (g[0] === 0x3ffe) return true;                              // 3ffe::/16 old6bone
  return false;
}

function ipv4FromGroups(hi, lo) {
  return [(hi >> 8) & 255, hi & 255, (lo >> 8) & 255, lo & 255].join('.');
}

function isPrivateHost(hostname) {
  const h = String(hostname || '')
    .toLowerCase()
    .replace(/%.*$/, '')      // IPv6 zone index
    .replace(/\.$/, '')       // trailing root dot
    .replace(/^\[|\]$/g, ''); // [::1] literal
  if (!h) return true;
  if (BLOCKED_HOSTNAMES.has(h)) return true;
  for (const suffix of BLOCKED_SUFFIXES) if (h.endsWith(suffix)) return true;
  if (net.isIP(h)) return isPrivateIp(h);
  // Numeric hostnames are alternate IP notations (2130706433, 0x7f000001,
  // 127.1, 0177.0.0.1) that browsers still resolve to an address — treat them
  // as IP literals instead of hostnames so they cannot smuggle a private target.
  const labels = h.split('.');
  const allNumericLabels = labels.length > 0 && labels.every((l) => /^\d+$/.test(l));
  if (allNumericLabels || /^0x[0-9a-f]+$/i.test(h)) {
    if (/^\d+$/.test(h) || /^0x[0-9a-f]+$/i.test(h)) {
      const dec = /^\d+$/.test(h) ? Number(h) : Number(h);
      if (!Number.isSafeInteger(dec) || dec < 0 || dec > 0xffffffff) return true;
      return isPrivateIPv4([(dec >>> 24) & 255, (dec >>> 16) & 255, (dec >>> 8) & 255, dec & 255].join('.'));
    }
    return true; // short dotted / octal forms (127.1, 0177.0.0.1): never trust them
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

module.exports = {
  isPrivateIp,
  isPrivateHost,
  isPrivateIPv4,
  parseIPv6,
  checkUrl,
  isPublicUrl,
  assertPublicUrl,
};
