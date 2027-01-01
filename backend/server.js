'use strict';

/**
 * Local Video Downloader backend.
 *
 * Implements the full
 * backend contract the frontend expects (js/disk.js):
 *
 *   GET  /api/assign-worker          -> plain-text worker origin
 *   GET|POST /api/session            -> create a session: {uid, token} + HttpOnly cookie
 *   GET  /api/video/<uid>/<id>       -> {status:"ok",data:{video}}          [session]
 *   POST /api/stat/<uid>/<action>    -> {status:"ok"}                        [session]
 *   GET  /api/storage                -> {status:"ok",data:{used_bytes,...}}  [session]
 *   GET  /api/folders                -> {status:"ok",data:[]}                [session]
 *   GET  /api/me                     -> {status:"ok",data:{user}}            [session]
 *   POST /api/error-report           -> {status:"ok"}
 *   GET  /api/video-stream/<uid>/<id]-> passthrough media / HLS hint page    [session]
 *   GET  /api/mux-proxy/<uid>/<id>   -> start ffmpeg job                     [session]
 *   GET  /api/mux-stream/<uid>/<id>  -> download the muxed file              [session]
 *   GET  /download-hls, /download-mp4-> download progress page
 *   WS   /adonis-ws                  -> adonis-websocket packet protocol     [session]
 *
 * Single port => same origin for static, API and WS (no CORS, no ?worker= pin).
 * [session] = a server-issued session (cookie / X-Session-Token / ?token=) whose
 * uid must match the uid in the path — see lib/auth.js.
 */

const http = require('http');
const fs = require('fs');
const path = require('path');
const { once } = require('events');

const config = require('./lib/config');
const store = require('./lib/store');
const browserWorker = require('./browserWorker');
const mux = require('./mux');
const auth = require('./lib/auth');
const urlSafety = require('./lib/urlSafety');
const httpSafe = require('./lib/httpSafe');
const egressProxy = require('./lib/egressProxy');
const storage = require('./lib/storage');
const logger = require('./lib/logger');
const { serveStatic } = require('./lib/static');
const wsServer = require('./lib/wsServer');

const PORT = config.PORT;
const ORIGIN = config.PUBLIC_ORIGIN;
const ROOT = config.STATIC_ROOT;
const DOWNLOAD_PAGE = path.join(__dirname, 'index.html');
const STORAGE_LIMIT_BYTES = config.storageLimitBytes;
const USER_AGENT = config.USER_AGENT;
const STARTED_AT = Date.now();

// Scheme fallback for request-derived origins: PUBLIC_ORIGIN's own scheme when
// the proxy does not send X-Forwarded-Proto (https deployments set it).
const ORIGIN_PROTO_FALLBACK = (() => {
  try {
    return new URL(ORIGIN).protocol === 'https:' ? 'https' : 'http';
  } catch (_) {
    return 'http';
  }
})();

/**
 * The origin clients should use for same-origin requests — /api/assign-worker
 * reports it and disk.js builds the WS URL from it. Derived from the request
 * itself (X-Forwarded-Proto + X-Forwarded-Host, else Host) so it matches the
 * host the user actually accessed (localhost vs 127.0.0.1 vs LAN IP vs
 * domain): the session cookie lives on the ACCESS origin and must be sent
 * with the WS handshake, or JOIN fails with "Sign in required". Falls back to
 * PUBLIC_ORIGIN when the headers are missing or unusable.
 */
function requestOrigin(req) {
  const fwdProto = String(req.headers['x-forwarded-proto'] || '').split(',')[0].trim().toLowerCase();
  const proto = fwdProto === 'http' || fwdProto === 'https' ? fwdProto : ORIGIN_PROTO_FALLBACK;
  const host = String(req.headers['x-forwarded-host'] || req.headers.host || '').split(',')[0].trim();
  if (!host || !/^[a-z0-9._[\]:%]+$/i.test(host)) return ORIGIN;
  let u;
  try {
    u = new URL(proto + '://' + host);
  } catch (_) {
    return ORIGIN;
  }
  // Only a bare origin: no path, query, credentials or fragment.
  if (u.pathname !== '/' || u.search || u.hash || u.username || u.password) return ORIGIN;
  return u.origin;
}

// Per-IP rate limiting (sliding window, in-memory).
const rateBuckets = new Map(); // ip -> {window, count}
function rateAllowed(ip, limit) {
  const now = Date.now();
  const window = Math.floor(now / 60000);
  let b = rateBuckets.get(ip);
  if (!b || b.window !== window) { b = { window, count: 0 }; rateBuckets.set(ip, b); }
  if (b.count >= limit) return false;
  b.count++;
  return true;
}

/**
 * Authorization: every video / mux / stream / storage operation belongs to a
 * server-issued session. `authorize(req, uid)` requires a valid session whose
 * uid matches the uid in the path, so a guessed uid cannot read another
 * session's videos. Returns null when allowed, or the JSON error payload.
 */
function requireSession(req, uid) {
  if (!auth.authorize(req, uid)) {
    return { code: 401, body: { status: 'error', message: 'Sign in required' } };
  }
  return null;
}

/** Any valid session (no uid binding) — for session-scoped, uid-less endpoints. */
function requireAnySession(req) {
  if (!auth.sessionFromRequest(req)) {
    return { code: 401, body: { status: 'error', message: 'Sign in required' } };
  }
  return null;
}


// ---- helpers -----------------------------------------------------------------

function sendJson(res, code, obj) {
  const body = JSON.stringify(obj);
  res.writeHead(code, {
    'content-type': 'application/json; charset=utf-8',
    'content-length': Buffer.byteLength(body),
    'cache-control': 'no-store',
  });
  res.end(body);
}

function sendText(res, code, text, type) {
  res.writeHead(code, {
    'content-type': (type || 'text/plain') + '; charset=utf-8',
    'cache-control': 'no-store',
  });
  res.end(text);
}

function sendHtml(res, code, html) {
  res.writeHead(code, {
    'content-type': 'text/html; charset=utf-8',
    'cache-control': 'no-store',
  });
  res.end(html);
}

function sanitizeFilename(name) {
  let s = String(name || '')
    .replace(/[^\w.\- ]+/g, '')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, 100);
  s = s.replace(/\.mp4$/i, '');
  return s || 'video';
}

function readBody(req, limit) {
  return new Promise((resolve) => {
    const chunks = [];
    let size = 0;
    req.on('data', (c) => {
      size += c.length;
      if (size > limit) {
        req.destroy();
        resolve(Buffer.alloc(0));
        return;
      }
      chunks.push(c);
    });
    req.on('end', () => resolve(Buffer.concat(chunks)));
    req.on('error', () => resolve(Buffer.alloc(0)));
  });
}

// storage usage (cached directory scan — see lib/storage.js)
function storageUsed() {
  return storage.usedBytes();
}

// ---- media passthrough (preview) ------------------------------------------------

const HLS_HINT_HTML =
  '<!DOCTYPE html><html><head><meta charset="utf-8"><style>' +
  'body{margin:0;min-height:100vh;display:flex;align-items:center;justify-content:center;' +
  'background:#0b1220;color:#e2e8f0;font-family:system-ui,sans-serif;text-align:center;padding:24px}' +
  '.box{max-width:420px}h2{margin:0 0 10px;font-size:1.1rem}p{color:#94a3b8;font-size:.9rem;line-height:1.5;margin:0}' +
  '</style></head><body><div class="box"><h2>HLS stream detected</h2>' +
  '<p>Browsers cannot play an M3U8 stream inline. Use the <b>Download</b> button for this ' +
  'video &mdash; it will be converted to a single MP4 file.</p></div></body></html>';

async function handleVideoStream(req, res, uid, id) {
  const video = store.get(uid, id);
  if (!video) return sendJson(res, 404, { status: 'error', message: 'Video not found' });

  if (video.ext === 'hls') {
    if (video.demuxed) {
      const file = mux.getOutFile(uid, id);
      if (file) {
        res.writeHead(302, { location: '/api/mux-stream/' + uid + '/' + id });
        return res.end();
      }
    }
    return sendHtml(res, 200, HLS_HINT_HTML);
  }

  const target = video.url;
  if (!target) return sendJson(res, 404, { status: 'error', message: 'No source URL' });

  const headers = { 'user-agent': USER_AGENT, accept: '*/*' };
  // Referer-based hotlink protection: many CDNs 403 direct media requests
  // without a Referer from the host page (the worker records it as video.referer).
  if (typeof video.referer === 'string' && /^https?:\/\/\S+$/i.test(video.referer)) {
    headers.referer = video.referer.replace(/[\r\n]+/g, '');
  }
  if (req.headers.range) headers.range = String(req.headers.range);

  // lib/httpSafe validates the URL and EVERY redirect hop, pins the connection
  // to a validated address and caps the response body (config.maxStreamBytes).
  let upstream;
  try {
    upstream = await httpSafe.safeRequest(target, {
      headers,
      timeoutMs: 20000,
      maxRedirects: 5,
      maxBytes: config.maxStreamBytes,
    });
  } catch (err) {
    const blocked = err && /blocked|private/i.test(String(err && err.message));
    return sendJson(res, blocked ? 400 : 502, {
      status: 'error',
      message: blocked ? 'Blocked source URL' : 'Upstream fetch failed',
    });
  }

  const outHeaders = {};
  for (const name of [
    'content-type', 'content-length', 'content-range', 'accept-ranges',
    'cache-control', 'expires', 'etag', 'last-modified', 'content-disposition',
  ]) {
    const v = upstream.headers[name];
    if (v) outHeaders[name] = String(v);
  }
  res.writeHead(upstream.status, outHeaders);
  if (req.method === 'HEAD') {
    httpSafe.discard(upstream.stream);
    return res.end();
  }

  try {
    let seen = 0;
    for await (const chunk of upstream.stream) {
      if (chunk && chunk.length) {
        seen += chunk.length;
        if (seen > config.maxStreamBytes) {
          // Response exceeds the configured passthrough cap: drop both sides
          // (headers are already out, so destroying is the only option).
          httpSafe.discard(upstream.stream);
          res.destroy();
          return;
        }
        if (!res.write(Buffer.from(chunk))) {
          // Wait for drain — but bail out if the client disconnects first,
          // otherwise once(res,'drain') would never resolve.
          const outcome = await Promise.race([once(res, 'drain'), once(res, 'close')]);
          if (outcome[0] === 'close') {
            httpSafe.discard(upstream.stream);
            return;
          }
        }
      }
    }
    res.end();
  } catch (err) {
    httpSafe.discard(upstream.stream);
    res.destroy();
  }
  res.on('close', () => httpSafe.discard(upstream.stream));
}

// ---- muxed file download (Range-aware) ------------------------------------------

function streamFileWithRange(req, res, filePath, filename, contentType, onFullDelivered) {
  let st;
  try {
    st = fs.statSync(filePath);
  } catch (_) {
    return sendJson(res, 404, { status: 'error', message: 'File not found' });
  }
  const total = st.size;
  const headers = {
    'content-type': contentType,
    'accept-ranges': 'bytes',
    'content-disposition': 'attachment; filename="' + filename.replace(/"/g, '') + '"',
    'cache-control': 'no-store',
  };
  const range = req.headers.range;
  let start = 0;
  let end = total - 1;
  let full = true;
  if (range) {
    const m = String(range).match(/bytes=(\d*)-(\d*)/);
    if (m) {
      if (m[1]) start = Number(m[1]);
      if (m[2]) end = Number(m[2]);
      if (!m[1] && m[2]) start = Math.max(0, total - Number(m[2]));
    }
    if (start > end || start >= total) {
      res.writeHead(416, { 'content-range': 'bytes */' + total });
      return res.end();
    }
    end = Math.min(end, total - 1);
    full = start === 0 && end === total - 1;
    res.writeHead(206, Object.assign(headers, {
      'content-length': end - start + 1,
      'content-range': 'bytes ' + start + '-' + end + '/' + total,
    }));
  } else {
    res.writeHead(200, Object.assign(headers, { 'content-length': total }));
  }
  if (req.method === 'HEAD') return res.end();
  const stream = fs.createReadStream(filePath, { start, end });
  stream.on('error', () => res.destroy());
  stream.pipe(res);
  // No-persistence: once the whole file has been delivered, drop it. 'finish'
  // only fires when the response was fully written; an aborted connection
  // leaves the file in place for a retry (or the periodic sweep).
  if (onFullDelivered && full) {
    res.on('finish', () => {
      try {
        onFullDelivered();
      } catch (_) {}
    });
  }
}

// ---- WebSocket protocol (lib/wsServer)
const ws = wsServer.create({ browserWorker, mux, store });
// wire browser worker emit hooks (resolve the current socket at emit time)
browserWorker._emitHook = (uid, event, data) => {
  const sock = ws.browserSockets.get(uid);
  if (sock && sock.readyState === 1) {
    try { sock.send(JSON.stringify({ t: 7, d: { topic: 'browser:' + uid, event, data: data === undefined ? '' : data } })); } catch (_) {}
  }
};
browserWorker._binaryHook = (uid, buf) => {
  const sock = ws.browserSockets.get(uid);
  if (sock && sock.readyState === 1) {
    try { sock.send(buf, { binary: true }); } catch (_) {}
  }
};
browserWorker.setOrigin(ORIGIN);

// ---- HTTP server -----------------------------------------------------------------

const server = http.createServer(async (req, res) => {
  let u;
  try {
    u = new URL(req.url, 'http://localhost');
  } catch (_) {
    return sendJson(res, 400, { status: 'error', message: 'Bad request' });
  }
  const pathname = u.pathname;
  const method = req.method.toUpperCase();
  let m;
  res.setHeader('x-content-type-options', 'nosniff');
  res.setHeader('referrer-policy', 'strict-origin-when-cross-origin');
  res.setHeader('x-frame-options', 'SAMEORIGIN');
  const ip = req.socket.remoteAddress || 'unknown';
  if (pathname.startsWith('/api/') && pathname !== '/api/health' &&
      !rateAllowed(ip, pathname.startsWith('/api/mux-proxy') ? config.muxRatePerMin : config.httpRatePerMin)) {
    return sendJson(res, 429, { status: 'error', message: 'Too many requests — slow down' });
  }

  try {
    // --- session bootstrap (server-issued uid + HttpOnly cookie) ---
    // There is deliberately no endpoint that issues a token for an arbitrary
    // uid: a session is created here with a cryptographically random uid.
    if (pathname === '/api/session' && (method === 'GET' || method === 'POST')) {
      const session = auth.createSession();
      if (!session) return sendJson(res, 500, { status: 'error', message: 'Session unavailable' });
      auth.setSessionCookie(res, session.token);
      return sendJson(res, 200, { status: 'ok', data: session });
    }

    // --- assign-worker ---
    if (pathname === '/api/assign-worker' && (method === 'GET' || method === 'HEAD')) {
      return sendText(res, 200, requestOrigin(req));
    }

    // --- video lookup ---
    if ((m = pathname.match(/^\/api\/video\/([^/]+)\/([^/]+)$/)) && method === 'GET') {
      const denied = requireSession(req, m[1]);
      if (denied) return sendJson(res, denied.code, denied.body);
      const video = store.get(m[1], m[2]);
      if (!video) return sendJson(res, 404, { status: 'error', message: 'Video not found' });
      return sendJson(res, 200, { status: 'ok', data: { video } });
    }

    // --- stats ---
    if ((m = pathname.match(/^\/api\/stat\/([^/]+)\/([^/]+)$/)) && method === 'POST') {
      const denied = requireSession(req, m[1]);
      if (denied) return sendJson(res, denied.code, denied.body);
      const body = await readBody(req, config.maxBodyBytes);
      // Never log user-supplied URLs/websites (no-persistence). Count only.
      logger.info('stat', { action: m[2] });
      return sendJson(res, 200, { status: 'ok' });
    }

    // --- storage ---
    if (pathname === '/api/storage' && method === 'GET') {
      const denied = requireAnySession(req);
      if (denied) return sendJson(res, denied.code, denied.body);
      const used = storageUsed();
      const pct = Math.round((used / STORAGE_LIMIT_BYTES) * 10000) / 100;
      return sendJson(res, 200, {
        status: 'ok',
        data: {
          used_bytes: used,
          limit_bytes: STORAGE_LIMIT_BYTES,
          used_percent: pct,
          available_bytes: Math.max(0, STORAGE_LIMIT_BYTES - used),
        },
      });
    }

    // --- folders / me / error-report ---
    if (pathname === '/api/folders' && method === 'GET') {
      const denied = requireAnySession(req);
      if (denied) return sendJson(res, denied.code, denied.body);
      return sendJson(res, 200, { status: 'ok', data: [] });
    }
    if (pathname === '/api/me' && method === 'GET') {
      const session = auth.sessionFromRequest(req);
      if (!session) return sendJson(res, 401, { status: 'error', message: 'Sign in required' });
      return sendJson(res, 200, {
        status: 'ok',
        data: {
          user: {
            uid: session.uid,
            email: 'local@localhost',
            name: 'Local User',
            plan: 'local',
            created_at: new Date(STARTED_AT).toISOString(),
          },
        },
      });
    }
    if (pathname === '/api/error-report' && method === 'POST') {
      await readBody(req, config.maxBodyBytes);
      return sendJson(res, 200, { status: 'ok' });
    }

    // --- media passthrough (preview iframe) ---
    if ((m = pathname.match(/^\/api\/video-stream\/([^/]+)\/([^/]+)$/)) && (method === 'GET' || method === 'HEAD')) {
      const denied = requireSession(req, m[1]);
      if (denied) return sendJson(res, denied.code, denied.body);
      return handleVideoStream(req, res, m[1], m[2]);
    }

    // --- start mux/download job ---
    if ((m = pathname.match(/^\/api\/mux-proxy\/([^/]+)\/([^/]+)$/)) && (method === 'GET' || method === 'POST')) {
      const uid = m[1];
      const id = m[2];
      const denied = requireSession(req, uid);
      if (denied) return sendJson(res, denied.code, denied.body);
      const video = store.get(uid, id);
      if (!video) return sendJson(res, 404, { status: 'error', message: 'Video not found' });
      const sourceUrl = u.searchParams.get('source_url') || video.url;
      if (!sourceUrl) return sendJson(res, 400, { status: 'error', message: 'No source URL' });
      if (!urlSafety.isPublicUrl(sourceUrl)) {
        return sendJson(res, 400, { status: 'error', message: 'Blocked source URL' });
      }
      const job = mux.start(uid, id, sourceUrl, video, (event, data) =>
        ws.emitToDownloadTopic(uid, event, data)
      );
      return sendJson(res, 200, { ok: true, status: job.state, pct: job.pct || 0 });
    }

    // --- serve muxed file ---
    if ((m = pathname.match(/^\/api\/mux-stream\/([^/]+)\/([^/]+)$/)) && (method === 'GET' || method === 'HEAD')) {
      const uid = m[1];
      const id = m[2];
      const denied = requireSession(req, uid);
      if (denied) return sendJson(res, denied.code, denied.body);
      const file = mux.getOutFile(uid, id);
      if (!file) return sendJson(res, 404, { status: 'error', message: 'Download not ready' });
      const video = store.get(uid, id);
      let filename = 'video.mp4';
      if (video) {
        // Titles/fallbacks that are server-side script names ("remote_control.php")
        // make for confusing downloads — keep in sync with detect.js SCRIPT_EXT_RE
        // and the subtitle guard in backend/index.html.
        const scriptish = /\.(php\d?|phtml|asp|aspx|asmx|ashx|jsp|jspx|cgi|pl|py|sh|cfm|do|action|shtml|html?|xml)$/i;
        let base = sanitizeFilename(video.title);
        if (base === 'video' || scriptish.test(base)) {
          const urlBase = sanitizeFilename(
            String(video.display_url || '').split('?')[0].split('/').pop() || ''
          );
          base =
            urlBase !== 'video' && !scriptish.test(urlBase)
              ? urlBase
              : sanitizeFilename(video.domain ? video.domain + ' video' : '');
        }
        filename = base + '.mp4';
      }
      // No-persistence: delete the muxed file right after it has been fully
      // delivered to the client.
      return streamFileWithRange(req, res, file, filename, 'video/mp4', () =>
        mux.markDelivered(uid, id)
      );
    }

    // --- health ---
    if (pathname === '/api/health') {
      return sendJson(res, 200, {
        ok: true,
        uptime_sec: Math.round((Date.now() - STARTED_AT) / 1000),
        sessions: browserWorker.sessionCount(),
        browser: browserWorker.browserState(),
        active_mux_jobs: mux.activeJobCount(),
        storage: { used_bytes: storageUsed(), limit_bytes: STORAGE_LIMIT_BYTES },
      });
    }

    // --- download pages ---
    if (pathname === '/download-hls' || pathname === '/download-mp4') {
      if (method !== 'GET' && method !== 'HEAD') return sendJson(res, 405, { status: 'error' });
      fs.readFile(DOWNLOAD_PAGE, 'utf8', (err, html) => {
        if (err) return sendJson(res, 500, { status: 'error', message: 'Download page missing' });
        return sendHtml(res, 200, html);
      });
      return;
    }

    // --- static frontend ---
    if (method === 'GET' || method === 'HEAD') {
      return serveStatic(req, res, pathname);
    }

    return sendJson(res, 404, { status: 'error', message: 'Not found' });
  } catch (err) {
    logger.error('http_error', { message: err && err.message ? String(err.message).slice(0, 200) : 'unknown' });
    if (!res.headersSent) sendJson(res, 500, { status: 'error', message: 'Internal server error' });
    else res.destroy();
  }
});

server.on('upgrade', (req, socket, head) => {
  ws.handleUpgrade(req, socket, head);
});

// No-persistence policy: the video registry lives only in memory and muxed
// output is deleted as soon as it has been delivered. Wipe anything a previous
// run left behind so no user videos survive a restart, and sweep away
// undelivered files periodically.
store.purge();
mux.purge();
mux.startSweep();

// Connection-time SSRF filter for ffmpeg / ffprobe / yt-dlp / Chromium
// (lib/egressProxy.js). Started eagerly so the first job does not pay for it.
egressProxy.start().catch(() => {});

server.listen(PORT, config.BIND_HOST, () => {
  logger.info('listening', { origin: ORIGIN, static_root: ROOT, port: PORT, bind: config.BIND_HOST });
});

// graceful shutdown
for (const sig of ['SIGINT', 'SIGTERM']) {
  process.on(sig, () => {
    logger.info('shutting_down', {});
    browserWorker
      .shutdown()
      .catch(() => {})
      .then(() => egressProxy.stop().catch(() => {}))
      .then(() => {
        server.close(() => process.exit(0));
        setTimeout(() => process.exit(0), 1500).unref();
      });
  });
}

module.exports = { server, ORIGIN };