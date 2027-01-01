'use strict';

/**
 * Static frontend serving (local-dev mode). In Docker, nginx serves
 * these files; this handler is only used when `node server.js` runs
 * directly. Never serves backend internals, /data, or dotfiles.
 */

const fs = require('fs');
const path = require('path');
const config = require('./config');

const MIME = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.mjs': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.map': 'application/json; charset=utf-8',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.gif': 'image/gif',
  '.svg': 'image/svg+xml',
  '.webp': 'image/webp',
  '.ico': 'image/x-icon',
  '.woff': 'font/woff',
  '.woff2': 'font/woff2',
  '.ttf': 'font/ttf',
  '.otf': 'font/otf',
  '.eot': 'application/vnd.ms-fontobject',
  '.mp4': 'video/mp4',
  '.webm': 'video/webm',
  '.mp3': 'audio/mpeg',
  '.txt': 'text/plain; charset=utf-8',
  '.xml': 'application/xml; charset=utf-8',
};

function sendJson(res, code, obj) {
  const body = JSON.stringify(obj);
  res.writeHead(code, {
    'content-type': 'application/json; charset=utf-8',
    'content-length': Buffer.byteLength(body),
    'cache-control': 'no-store',
  });
  res.end(body);
}

/**
 * fs.stat with a local-dev fallback. The minified companions (js/disk.min.js,
 * js/Ws.browser.min.js, css/app.min.css) are generated at container-build time
 * by frontend/Containerfile and are not checked in, so they don't exist when
 * `node server.js` runs directly. Serve the readable source instead of 404.
 */
function statWithMinSourceFallback(filePath, cb) {
  fs.stat(filePath, (err, st) => {
    if (!err && st.isFile()) return cb(null, filePath, st);
    if (!/\.min\.[a-z]+$/i.test(filePath)) return cb(err, st);
    const source = filePath.replace(/\.min\.([a-z]+)$/i, '.$1');
    fs.stat(source, (err2, st2) => {
      if (!err2 && st2.isFile()) return cb(null, source, st2);
      cb(err, st);
    });
  });
}

function serveStatic(req, res, pathname) {
  let rel;
  try {
    rel = decodeURIComponent(pathname);
  } catch (_) {
    return sendJson(res, 400, { status: 'error', message: 'Bad request' });
  }
  if (rel.endsWith('/')) rel += 'index.html';
  if (
    rel === '/backend' || rel.startsWith('/backend/') ||
    rel === '/data' || rel.startsWith('/data/') ||
    /(^|\/)\.[^/]/.test(rel)
  ) {
    return sendJson(res, 404, { status: 'error', message: 'Not found' });
  }
  const filePath = path.normalize(path.join(config.STATIC_ROOT, rel));
  if (filePath !== path.join(config.STATIC_ROOT, 'index.html') &&
      !filePath.startsWith(config.STATIC_ROOT + path.sep)) {
    return sendJson(res, 403, { status: 'error', message: 'Forbidden' });
  }
  statWithMinSourceFallback(filePath, (err, resolved, st) => {
    if (err || !st || !st.isFile()) return sendJson(res, 404, { status: 'error', message: 'Not found' });
    const ext = path.extname(resolved).toLowerCase();
    // Assets are NOT versioned by filename, so they must not be cached as
    // immutable: a redeploy would otherwise leave clients on stale code for a
    // year. Short cache + ETag revalidation keeps deploys effective within
    // minutes while still avoiding most requests. HTML stays no-cache.
    const cacheControl =
      ext === '.html' ? 'no-cache' : 'public, max-age=300';
    const etag = 'W/"' + st.size.toString(16) + '-' + Math.round(st.mtimeMs).toString(16) + '"';
    const headers = {
      'content-type': MIME[ext] || 'application/octet-stream',
      'content-length': st.size,
      'cache-control': cacheControl,
      'etag': etag,
      'last-modified': st.mtime.toUTCString(),
      'x-content-type-options': 'nosniff',
    };
    const reqEtag = req.headers['if-none-match'];
    if (reqEtag && String(reqEtag) === etag) {
      res.writeHead(304, { etag, 'cache-control': cacheControl });
      return res.end();
    }
    res.writeHead(200, headers);
    if (req.method === 'HEAD') return res.end();
    const stream = fs.createReadStream(resolved);
    stream.on('error', () => res.destroy());
    stream.pipe(res);
  });
}

module.exports = { serveStatic, MIME, sendJson };
