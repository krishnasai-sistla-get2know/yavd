'use strict';

/**
 * Connection-time egress filter (SSRF backstop for child processes).
 *
 * lib/httpSafe.js pins Node-side connections to validated addresses, but
 * ffmpeg, ffprobe, yt-dlp and Chromium resolve DNS themselves — a public name
 * that re-resolves to a private address between check and connect would slip
 * through. This proxy sits between them and the network and validates every
 * connection at connect time:
 *
 *   - CONNECT host:port  (HTTPS through the proxy): the host is checked
 *     against lib/urlSafety (blocklist, private ranges, IPv4-embedded IPv6,
 *     resolved addresses) before the tunnel is opened, and only 80/443 are
 *     allowed so the proxy cannot be used to reach internal service ports.
 *   - absolute-form GET/HEAD (plain HTTP through the proxy): the URL is
 *     validated, then proxied.
 *
 * The proxy listens on 127.0.0.1 only (never published by compose) and is
 * wired into ffmpeg/ffprobe (-http_proxy), yt-dlp (HTTP(S)_PROXY env) and
 * Chromium (--proxy-server) by the modules that spawn them.
 *
 * With ALLOW_PRIVATE_URLS=1 (local fixture testing) every target is allowed,
 * so fixture servers on 127.0.0.1 keep working; set EGRESS_PROXY=0 to disable
 * the proxy entirely.
 */

const http = require('http');
const net = require('net');
const dns = require('dns');
const config = require('./config');
const urlSafety = require('./urlSafety');

const ALLOWED_PORTS = new Set([80, 443]);

let server = null;
let started = null;

/** Is the filter enabled at all? (EGRESS_PROXY=0 turns it off.) */
function enabled() {
  return process.env.EGRESS_PROXY !== '0';
}

/** Validate a CONNECT target ("host" or "host:port"). Throws when blocked. */
async function assertTarget(host, port) {
  const literal = String(host || '').replace(/^\[|\]$/g, '').split('%')[0];
  if (!literal) throw new Error('empty host');
  // Fixture mode (ALLOW_PRIVATE_URLS=1): the SSRF guard is OFF — everything is
  // allowed, including private hosts and non-web ports (local fixture servers).
  if (config.allowPrivateUrls) return;
  if (urlSafety.isPrivateHost(literal)) {
    throw new Error('blocked private host ' + literal);
  }
  if (!ALLOWED_PORTS.has(Number(port))) {
    throw new Error('blocked non-web port ' + port);
  }
  if (net.isIP(literal)) return; // already classified above
  let addrs;
  try {
    addrs = await dns.promises.lookup(literal, { all: true, timeout: 5000 });
  } catch (err) {
    throw new Error('DNS lookup failed for ' + literal + ': ' + err.message);
  }
  for (const a of addrs || []) {
    if (urlSafety.isPrivateIp(a.address)) {
      throw new Error('host ' + literal + ' resolves to a private address ' + a.address);
    }
  }
}

function reject(socket, code, message) {
  try {
    socket.write('HTTP/1.1 ' + code + ' ' + message + '\r\nConnection: close\r\n\r\n');
  } catch (_) {}
  socket.destroy();
}

function handleConnect(req, socket, head) {
  const target = String(req.url || '');
  const idx = target.lastIndexOf(':');
  const host = idx > -1 ? target.slice(0, idx) : target;
  const port = idx > -1 ? target.slice(idx + 1) : '';
  assertTarget(host, port)
    .then(() => {
      const upstream = net.connect(Number(port), host, () => {
        socket.write('HTTP/1.1 200 Connection established\r\n\r\n');
        if (head && head.length) upstream.unshift(head);
        upstream.pipe(socket);
        socket.pipe(upstream);
      });
      upstream.on('error', (err) => {
        // eslint-disable-next-line no-console
        console.log(JSON.stringify({ ts: new Date().toISOString(), level: 'error', event: 'egress_connect_failed', host: urlSafety.isPrivateHost(host) ? '(blocked)' : host, message: String(err && err.message).slice(0, 120) }));
        socket.destroy();
      });
      socket.on('error', () => upstream.destroy());
    })
    .catch((err) => {
      // eslint-disable-next-line no-console
      console.log(JSON.stringify({ ts: new Date().toISOString(), level: 'error', event: 'egress_connect_blocked', host: String(host).slice(0, 120), message: String(err && err.message).slice(0, 160) }));
      reject(socket, 403, 'Forbidden');
    });
}

function handlePlainRequest(req, res) {
  let parsed;
  try {
    parsed = new URL(String(req.url || ''));
  } catch (_) {
    return reject(res.socket, 400, 'Bad Request');
  }
  if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') {
    return reject(res.socket, 403, 'Forbidden');
  }
  assertTarget(parsed.hostname, parsed.port || (parsed.protocol === 'https:' ? 443 : 80))
    .then(() => {
      const mod = parsed.protocol === 'https:' ? require('https') : http;
      const headers = Object.assign({}, req.headers);
      delete headers['proxy-connection'];
      const upstream = mod.request(
        {
          protocol: parsed.protocol,
          hostname: parsed.hostname,
          port: parsed.port || (parsed.protocol === 'https:' ? 443 : 80),
          path: parsed.pathname + parsed.search,
          method: req.method,
          headers,
          // Do not pool upstream sockets: a pooled connection would keep the
          // origin server (and its close()) open after the response ended.
          agent: new mod.Agent({ keepAlive: false }),
        },
        (up) => {
          res.writeHead(up.statusCode || 502, up.headers);
          up.pipe(res);
        }
      );
      upstream.on('error', () => {
        if (!res.headersSent) res.writeHead(502, { 'content-type': 'text/plain' });
        res.end();
      });
      req.on('error', () => upstream.destroy());
      req.pipe(upstream);
    })
    .catch(() => reject(res.socket, 403, 'Forbidden'));
}

/** Start the proxy (idempotent). Resolves with its URL, e.g. http://127.0.0.1:port. */
function start() {
  if (!enabled()) return Promise.resolve(null);
  if (server) return started;
  server = http.createServer((req, res) => handlePlainRequest(req, res));
  server.on('connect', handleConnect);
  server.on('clientError', (_err, socket) => {
    try {
      socket.destroy();
    } catch (_) {}
  });
  started = new Promise((resolve) => {
    server.listen(0, '127.0.0.1', () => {
      const addr = server.address();
      // Never hold the event loop open on its own: the app server keeps the
      // process alive, and tests should be able to exit.
      try { server.unref(); } catch (_) {}
      resolve('http://127.0.0.1:' + addr.port);
    });
  });
  return started;
}

async function stop() {
  if (!server) return;
  const s = server;
  server = null;
  started = null;
  await new Promise((resolve) => {
    try {
      s.close(() => resolve());
    } catch (_) {
      resolve();
    }
  });
}

module.exports = { start, stop, enabled, assertTarget, ALLOWED_PORTS };
