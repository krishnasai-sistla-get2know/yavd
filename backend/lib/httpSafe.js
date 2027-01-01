'use strict';

/**
 * The one safe outbound HTTP client used by every Node-side request:
 * media HEAD/size probes, thumbnail + playlist fetches, ffprobe duration
 * checks and the /api/video-stream passthrough.
 *
 * Two properties make it safe where a plain fetch() is not:
 *
 *  1. Redirects are followed manually and EVERY hop is re-validated
 *     (lib/urlSafety.assertPublicUrl: protocol, credentials, host blocklist,
 *     resolved addresses). A public URL that 302s to http://169.254.169.254/
 *     is rejected instead of followed.
 *  2. The TCP connection is pinned to an address that passed the private-range
 *     check (custom `lookup`), so a resolver that answers differently for the
 *     check and for the connect (DNS rebinding) cannot slip a private address
 *     through between the two lookups.
 *
 * Child processes that cannot be pinned this way (ffmpeg / ffprobe / yt-dlp /
 * Chromium) are covered by lib/egressProxy.js, which validates at connect time.
 *
 * ALLOW_PRIVATE_URLS=1 (local fixture testing) disables both the blocklist and
 * the pinning, so fixture servers on 127.0.0.1 keep working.
 */

const http = require('http');
const https = require('https');
const dns = require('dns');
const config = require('./config');
const urlSafety = require('./urlSafety');

const DEFAULT_TIMEOUT_MS = 8000;
const DEFAULT_MAX_REDIRECTS = 5;
const REDIRECT_STATUS = new Set([301, 302, 303, 307, 308]);

// Node's global agents keep sockets alive since v19; a pooled socket would keep
// the event loop (and a fixture server's close()) alive after a job finished.
// Every request here is short-lived, so use agents that close on completion.
const AGENT_HTTP = new http.Agent({ keepAlive: false, maxSockets: 64 });
const AGENT_HTTPS = new https.Agent({ keepAlive: false, maxSockets: 64 });

/**
 * DNS lookup that rejects private addresses at connect time.
 *
 * Node calls a custom lookup two ways (net.js): the legacy single-address
 * form `(err, address, family)`, and — when autoSelectFamily is on (the
 * default on modern Node/Linux) — the `all: true` form `(err, addresses)`
 * with an array of `{address, family}`. The callback shape must match the
 * `options.all` flag node passed in, or net throws ERR_INVALID_IP_ADDRESS.
 * Always resolve with `all: true` internally (so every returned address is
 * checked, not just the first), then adapt the output to the requested form.
 */
function safeLookup(hostname, options, callback) {
  const all = !!(options && options.all);
  dns.lookup(hostname, { all: true }, (err, addresses) => {
    if (err) return callback(err);
    if (!addresses || !addresses.length) {
      const e = new Error('DNS returned no addresses for ' + hostname);
      e.code = 'ENOTFOUND';
      return callback(e);
    }
    let allowed = addresses;
    if (!config.allowPrivateUrls) {
      allowed = addresses.filter((a) => !urlSafety.isPrivateIp(a.address));
      if (!allowed.length) {
        const e = new Error('blocked private address for ' + hostname);
        e.code = 'EADDRBLOCKED';
        return callback(e);
      }
    }
    if (all) return callback(null, allowed);
    return callback(null, allowed[0].address, allowed[0].family);
  });
}

function isRedirect(status) {
  return REDIRECT_STATUS.has(Number(status));
}

/** Destroy a response stream without reading it. */
function discard(stream) {
  try {
    if (stream && typeof stream.destroy === 'function') stream.destroy();
  } catch (_) {}
}

/**
 * Request `targetUrl`, following redirects manually (each hop re-validated).
 * Resolves { status, headers, url, stream } — `stream` is the Node response
 * stream (null when opts.discard is set), left PAUSED so the caller's
 * iterator receives every byte. Rejects on network errors, blocked URLs,
 * too many redirects and timeouts.
 *
 * opts.maxBytes is a consumption-time cap, not a stream-side one: a 'data'
 * listener here would flip the response into flowing mode and eat the body
 * before the caller attaches. readBody() (safeText/safeBuffer) enforces it;
 * manual stream consumers (media passthrough) enforce it in their own loop.
 */
function safeRequest(targetUrl, opts = {}) {
  const method = String(opts.method || 'GET').toUpperCase();
  const timeoutMs = Number.isFinite(opts.timeoutMs) ? opts.timeoutMs : DEFAULT_TIMEOUT_MS;
  const maxRedirects = Number.isFinite(opts.maxRedirects) ? opts.maxRedirects : DEFAULT_MAX_REDIRECTS;
  const headers = Object.assign({}, opts.headers);

  return new Promise((resolve, reject) => {
    let settled = false;
    let req = null;
    let timer = null;
    const done = (fn) => {
      if (settled) return;
      settled = true;
      if (timer) clearTimeout(timer);
      fn();
    };

    const attempt = (target) => {
      urlSafety
        .assertPublicUrl(target)
        .then((parsed) => {
          const mod = parsed.protocol === 'https:' ? https : http;
          const options = {
            protocol: parsed.protocol,
            hostname: parsed.hostname,
            port: parsed.port || (parsed.protocol === 'https:' ? 443 : 80),
            path: parsed.pathname + parsed.search,
            method,
            headers,
            agent: parsed.protocol === 'https:' ? AGENT_HTTPS : AGENT_HTTP,
            lookup: safeLookup,
          };
          req = mod.request(options, (res) => {
            if (isRedirect(res.statusCode) && maxRedirects > 0) {
              const location = res.headers.location;
              discard(res);
              if (!location) {
                return done(() => reject(new Error('redirect without Location header')));
              }
              let next;
              try {
                next = new URL(String(location), parsed).href;
              } catch (_) {
                return done(() => reject(new Error('invalid redirect Location')));
              }
              maxRedirectsLeft--;
              if (maxRedirectsLeft < 0) {
                return done(() => reject(new Error('too many redirects')));
              }
              return attempt(next);
            }
            let stream = res;
            if (opts.discard) {
              discard(res);
              stream = null;
            }
            // NOTE: no 'data' listener is attached here — attaching one would
            // flip the response into flowing mode and consume the body before
            // the caller's iterator attaches (small bodies would be lost).
            // The maxBytes cap is enforced at consumption time instead:
            // readBody() (safeText/safeBuffer) throws EMAXBYTES past the cap,
            // and manual stream consumers (the media passthrough) enforce it
            // in their own loop.
            done(() => resolve({ status: res.statusCode || 0, headers: res.headers, url: target, stream }));
          });
          req.on('error', (err) => done(() => reject(err)));
          req.setTimeout(timeoutMs, () => {
            const e = new Error('request timed out after ' + timeoutMs + 'ms');
            e.code = 'ETIMEDOUT';
            try {
              req.destroy(e);
            } catch (_) {}
            done(() => reject(e));
          });
          req.end();
        })
        .catch((err) => done(() => reject(err)));
    };

    let maxRedirectsLeft = maxRedirects;
    attempt(String(targetUrl));
  });
}

/** Collect the whole body of a safeRequest response (capped by opts.maxBytes). */
async function readBody(stream, maxBytes = 32 * 1024 * 1024) {
  if (!stream) return Buffer.alloc(0);
  const chunks = [];
  let size = 0;
  for await (const chunk of stream) {
    size += chunk.length;
    if (size > maxBytes) {
      const e = new Error('body exceeded ' + maxBytes + ' bytes');
      e.code = 'EMAXBYTES';
      discard(stream);
      throw e;
    }
    chunks.push(chunk);
  }
  return Buffer.concat(chunks);
}

/** safeRequest + full text body. Resolves { status, headers, url, text }. */
async function safeText(targetUrl, opts = {}) {
  const res = await safeRequest(targetUrl, opts);
  const text = (await readBody(res.stream, opts.maxBytes)).toString(opts.encoding || 'utf8');
  return { status: res.status, headers: res.headers, url: res.url, text };
}

/** safeRequest + full buffer body. */
async function safeBuffer(targetUrl, opts = {}) {
  const res = await safeRequest(targetUrl, opts);
  const buf = await readBody(res.stream, opts.maxBytes);
  return { status: res.status, headers: res.headers, url: res.url, buffer: buf };
}

/** safeRequest with the body discarded (HEAD / probe style requests). */
async function safeHead(targetUrl, opts = {}) {
  return safeRequest(targetUrl, Object.assign({}, opts, { method: opts.method || 'HEAD', discard: true }));
}

module.exports = {
  safeRequest,
  safeText,
  safeBuffer,
  safeHead,
  safeLookup,
  readBody,
  discard,
  DEFAULT_TIMEOUT_MS,
  DEFAULT_MAX_REDIRECTS,
};
