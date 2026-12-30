'use strict';

/**
 * Outbound media helpers used by the browser worker (and tests):
 * HEAD size, image fetch, ffprobe duration. All go through the SSRF
 * guard (urlSafety.assertPublicUrl) before any network call, and
 * probeDuration results are cached per URL so repeated detections
 * of the same stream don't re-probe.
 */

const { execFile } = require('child_process');
const config = require('./config');
const urlSafety = require('./urlSafety');

const USER_AGENT = config.USER_AGENT;
const probeCache = new Map(); // url -> {duration, at}

/**
 * Validate a Referer value (hotlink-protected CDNs 403 without one).
 * http(s) URLs only; CR/LF stripped so a crafted URL can't inject headers.
 */
function cleanReferer(referer) {
  const r = typeof referer === 'string' ? referer.trim() : '';
  if (!/^https?:\/\/\S+$/i.test(r)) return '';
  return r.replace(/[\r\n]+/g, '');
}

async function headSize(url, referer) {
  try {
    await urlSafety.assertPublicUrl(url);
    const ctrl = new AbortController();
    const timer = setTimeout(() => ctrl.abort(), 5000);
    const headers = { 'user-agent': USER_AGENT };
    const ref = cleanReferer(referer);
    if (ref) headers.referer = ref;
    const res = await fetch(url, {
      method: 'HEAD',
      signal: ctrl.signal,
      headers,
    });
    clearTimeout(timer);
    const len = Number(res.headers.get('content-length') || 0);
    return Number.isFinite(len) && len > 0 ? len : 0;
  } catch (_) {
    return 0;
  }
}

async function fetchImage(url) {
  try {
    await urlSafety.assertPublicUrl(url);
    const ctrl = new AbortController();
    const timer = setTimeout(() => ctrl.abort(), 5000);
    const res = await fetch(url, {
      signal: ctrl.signal,
      headers: { 'user-agent': USER_AGENT },
    });
    clearTimeout(timer);
    if (!res.ok) return null;
    const ct = String(res.headers.get('content-type') || '');
    if (!/^image\//i.test(ct)) return null;
    const buf = Buffer.from(await res.arrayBuffer());
    return buf.length > 0 ? buf : null;
  } catch (_) {
    return null;
  }
}

/** ffprobe duration of a remote media URL; 0 on failure/timeout. Cached. */
function probeDuration(url, referer, timeoutMs = 6000) {
  const cached = probeCache.get(url);
  if (cached && Date.now() - cached.at < 5 * 60 * 1000) return Promise.resolve(cached.duration);
  return (async () => {
    try {
      await urlSafety.assertPublicUrl(url);
    } catch (_) {
      probeCache.set(url, { duration: 0, at: Date.now() });
      return 0;
    }
    return new Promise((resolve) => {
      let settled = false;
      const finish = (val) => {
        if (!settled) {
          settled = true;
          probeCache.set(url, { duration: val, at: Date.now() });
          resolve(val);
        }
      };
      let proc;
      try {
        const args = ['-v', 'error', '-print_format', 'json', '-show_format'];
        const ref = cleanReferer(referer);
        if (ref) {
          args.push('-user_agent', USER_AGENT, '-headers', 'Referer: ' + ref + '\r\n');
        }
        args.push(url);
        proc = execFile(
          'ffprobe',
          args,
          { timeout: timeoutMs, maxBuffer: 4 * 1024 * 1024 },
          (err, stdout) => {
            if (err) return finish(0);
            try {
              const j = JSON.parse(stdout);
              const d = Number(j && j.format && j.format.duration);
              finish(Number.isFinite(d) && d > 0 ? d : 0);
            } catch (_) {
              finish(0);
            }
          }
        );
      } catch (_) {
        finish(0);
        return;
      }
      const t = setTimeout(() => {
        try { proc.kill('SIGKILL'); } catch (_) {}
        finish(0);
      }, timeoutMs + 1000);
      if (t.unref) t.unref();
    });
  })();
}

module.exports = { headSize, fetchImage, probeDuration, probeCache };
