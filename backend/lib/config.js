'use strict';

/**
 * Central configuration. Every module reads env through here so defaults
 * and validation live in one place and fail fast at startup instead of
 * silently falling back in three different files.
 *
 * Security defaults (all overridable for local fixture testing only):
 *   ALLOW_PRIVATE_URLS=1   allow loopback/RFC1918/link-local targets
 *                          (SSRF guard is OFF in that mode — never in prod)
 * Resource limits are enforced, not just reported (see mux.js / server.js).
 */

const fs = require('fs');
const path = require('path');
const crypto = require('crypto');

function intEnv(name, fallback, min, max) {
  const raw = process.env[name];
  if (raw === undefined || raw === '') return fallback;
  const n = Number(raw);
  if (!Number.isInteger(n) || n < min || n > max) {
    throw new Error(`Invalid ${name}=${JSON.stringify(raw)}: must be an integer ${min}..${max}`);
  }
  return n;
}

function boolEnv(name, fallback) {
  const raw = process.env[name];
  if (raw === undefined || raw === '') return fallback;
  return ['1', 'true', 'yes', 'on'].includes(String(raw).toLowerCase());
}

// PORT=0 asks the OS for an ephemeral port (used by the integration tests).
const PORT = intEnv('PORT', 8000, 0, 65535);
// Interface to bind. 0.0.0.0 inside the container (nginx reaches it over the
// compose network); set BIND_HOST=127.0.0.1 for a loopback-only local run.
const BIND_HOST = process.env.BIND_HOST || '0.0.0.0';

const PUBLIC_ORIGIN = process.env.PUBLIC_ORIGIN || 'http://localhost:' + PORT;
try {
  const u = new URL(PUBLIC_ORIGIN);
  if (!/^https?:$/.test(u.protocol)) throw new Error('protocol must be http/https');
} catch (e) {
  throw new Error(`Invalid PUBLIC_ORIGIN=${JSON.stringify(PUBLIC_ORIGIN)}: ${e.message}`);
}

const STATIC_ROOT = process.env.STATIC_ROOT || path.resolve(__dirname, '..', '..', 'frontend');
const DATA_DIR = process.env.DATA_DIR || path.join(__dirname, '..', 'data');
// Preserve the historical default: repo-root data/downloads (backend/../data).
const DOWNLOADS_DIR = process.env.DOWNLOADS_DIR || path.join(__dirname, '..', '..', 'data', 'downloads');

const config = Object.freeze({
  PORT,
  BIND_HOST,
  PUBLIC_ORIGIN,
  STATIC_ROOT,
  DATA_DIR,
  DOWNLOADS_DIR,
  USER_AGENT:
    'Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36',
  // SSRF guard: private/loopback/link-local targets are blocked by default.
  allowPrivateUrls: boolEnv('ALLOW_PRIVATE_URLS', false),
  // Connection-time egress filter for child processes (ffmpeg / ffprobe /
  // yt-dlp / Chromium). See lib/egressProxy.js.
  egressProxy: boolEnv('EGRESS_PROXY', true),
  // Session ownership: per-process secret unless set (production should set it).
  sessionSecret: process.env.SESSION_SECRET || crypto.randomBytes(32).toString('hex'),
  sessionCookieName: process.env.SESSION_COOKIE_NAME || 'yavd_session',
  // Resource caps (enforced).
  maxSessions: intEnv('MAX_SESSIONS', 10, 1, 100),
  maxMuxJobs: intEnv('MAX_MUX_JOBS', 3, 1, 20),
  maxMuxDurationSec: intEnv('MAX_MUX_DURATION_SEC', 7200, 1, 86400),
  maxMuxBytes: intEnv('MAX_MUX_BYTES', 2 * 1024 * 1024 * 1024, 1024, 50 * 1024 * 1024 * 1024),
  // Cap on a single /api/video-stream passthrough response body.
  maxStreamBytes: intEnv('MAX_STREAM_BYTES', 2 * 1024 * 1024 * 1024, 1024, 50 * 1024 * 1024 * 1024),
  // Cap on request bodies accepted by the API (stats / error reports).
  maxBodyBytes: intEnv('MAX_BODY_BYTES', 65536, 1024, 10 * 1024 * 1024),
  // Per-browser-session detection caps (a channel page must not register
  // thousands of videos): extractor entries and generic detections.
  maxDetections: intEnv('MAX_DETECTIONS', 50, 1, 1000),
  maxExtractorEntries: intEnv('MAX_EXTRACTOR_ENTRIES', 50, 1, 500),
  // Bounded caches (LRU) so probe results / detections cannot grow without limit.
  maxProbeCacheEntries: intEnv('MAX_PROBE_CACHE_ENTRIES', 200, 1, 5000),
  sessionLifetimeMs: intEnv('SESSION_LIFETIME_MS', 30 * 60 * 1000, 60000, 24 * 3600 * 1000),
  jobTimeoutMs: intEnv('JOB_TIMEOUT_MS', 30 * 60 * 1000, 60000, 24 * 3600 * 1000),
  storageLimitBytes: intEnv('STORAGE_LIMIT_BYTES', 50 * 1024 * 1024 * 1024, 1024, 1024 * 1024 * 1024 * 1024),
  // Browser hardening. Chromium's sandbox needs unprivileged user namespaces,
  // which Docker's default seccomp profile blocks — keep --no-sandbox in
  // containers; set CHROMIUM_SANDBOX=1 (+ security_opt seccomp:unconfined)
  // only where the kernel allows it. Certificates are verified by default;
  // IGNORE_HTTPS_ERRORS=1 is a local-fixture escape hatch only.
  chromiumSandbox: boolEnv('CHROMIUM_SANDBOX', false),
  ignoreHttpsErrors: boolEnv('IGNORE_HTTPS_ERRORS', false),
  // HTTP per-IP rate limits (requests per minute; generous for local use).
  httpRatePerMin: intEnv('HTTP_RATE_PER_MIN', 300, 10, 10000),
  muxRatePerMin: intEnv('MUX_RATE_PER_MIN', 20, 1, 200),
});

try {
  fs.accessSync(STATIC_ROOT, fs.constants.F_OK);
} catch (_) {
  // Not fatal in Docker (nginx serves static); only warn — local dev needs it.
  if (process.env.NODE_ENV !== 'production') {
    // eslint-disable-next-line no-console
    console.warn('config: STATIC_ROOT does not exist: ' + STATIC_ROOT + ' (static serving will 404)');
  }
}

module.exports = config;
