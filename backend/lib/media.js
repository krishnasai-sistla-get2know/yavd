'use strict';

/**
 * Outbound media helpers used by the browser worker (and tests):
 * HEAD size, image fetch, ffprobe duration.
 *
 * Every request goes through lib/httpSafe (SSRF guard + per-redirect
 * validation + connect-time address pinning) and through the egress proxy for
 * the ffprobe child process, so no path can reach a private address.
 * Cached results are bounded (LRU) so a long-lived session cannot grow the
 * cache without limit.
 */

const { execFile } = require('child_process');
const config = require('./config');
const httpSafe = require('./httpSafe');
const egressProxy = require('./egressProxy');
const urlSafety = require('./urlSafety');

const USER_AGENT = config.USER_AGENT;
const MAX_IMAGE_BYTES = 4 * 1024 * 1024;

/** Bounded LRU cache: url -> {duration, at}. */
const probeCache = new Map();

function cacheGet(key) {
  const hit = probeCache.get(key);
  if (!hit) return undefined;
  // refresh recency
  probeCache.delete(key);
  probeCache.set(key, hit);
  return hit;
}

function cacheSet(key, value) {
  probeCache.set(key, value);
  while (probeCache.size > config.maxProbeCacheEntries) {
    const oldest = probeCache.keys().next().value;
    if (oldest === undefined) break;
    probeCache.delete(oldest);
  }
}

function clearProbeCache() {
  probeCache.clear();
}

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
    const headers = { 'user-agent': USER_AGENT };
    const ref = cleanReferer(referer);
    if (ref) headers.referer = ref;
    const res = await httpSafe.safeHead(url, { headers, timeoutMs: 5000, maxBytes: 0 });
    const len = Number(res.headers['content-length'] || 0);
    return Number.isFinite(len) && len > 0 ? len : 0;
  } catch (_) {
    return 0;
  }
}

async function fetchImage(url) {
  try {
    const res = await httpSafe.safeBuffer(url, {
      headers: { 'user-agent': USER_AGENT },
      timeoutMs: 5000,
      maxBytes: MAX_IMAGE_BYTES,
    });
    if (res.status < 200 || res.status >= 300) return null;
    const ct = String(res.headers['content-type'] || '');
    if (!/^image\//i.test(ct)) return null;
    return res.buffer.length > 0 ? res.buffer : null;
  } catch (_) {
    return null;
  }
}

/** ffprobe duration of a remote media URL; 0 on failure/timeout. Cached, bounded. */
function probeDuration(url, referer, timeoutMs = 6000) {
  const cached = cacheGet(url);
  if (cached && Date.now() - cached.at < 5 * 60 * 1000) return Promise.resolve(cached.duration);
  return (async () => {
    try {
      // Validation happens here (sync + DNS); the proxy re-checks at connect
      // time so a re-resolved private address cannot slip through.
      await urlSafety.assertPublicUrl(url);
    } catch (_) {
      cacheSet(url, { duration: 0, at: Date.now() });
      return 0;
    }
    const proxyUrl = await egressProxy.start().catch(() => null);
    return new Promise((resolve) => {
      let settled = false;
      const finish = (val) => {
        if (settled) return;
        settled = true;
        cacheSet(url, { duration: val, at: Date.now() });
        resolve(val);
      };
      let proc;
      try {
        const args = ['-v', 'error', '-print_format', 'json', '-show_format'];
        const ref = cleanReferer(referer);
        if (proxyUrl) args.push('-http_proxy', proxyUrl);
        if (ref) args.push('-user_agent', USER_AGENT, '-headers', 'Referer: ' + ref + '\r\n');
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
        try {
          proc.kill('SIGKILL');
        } catch (_) {}
        finish(0);
      }, timeoutMs + 1000);
      if (t.unref) t.unref();
    });
  })();
}

module.exports = {
  headSize,
  fetchImage,
  probeDuration,
  probeCache,
  clearProbeCache,
  cleanReferer,
  MAX_IMAGE_BYTES,
};
