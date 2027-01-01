'use strict';

/**
 * Video extraction via the extractor binary (yt-dlp).
 *
 * Many pages do not expose a usable <video> src (the player uses a blob: URL
 * backed by MediaSource) and their responses are not plain media files — some
 * sites serve a non-standard content type, others serve `.m4s` fragments that
 * look like HLS segments — so neither the DOM scan nor the response sniffer
 * can detect them. The extractor binary resolves all of this: one invocation
 * returns every entry (single video or every entry of a playlist / channel)
 * together with each entry's format list, from which we pick a best video-only
 * + best audio-only format and let mux.js merge them with ffmpeg.
 *
 * Detection is universal — there is no per-site allowlist. Every http(s) page
 * is offered to the extractor binary, which carries ~1900 site extractors and
 * is updated independently, so a new site needs no code change here. The page
 * URL is tried through a short candidate ladder, stopping at the first
 * candidate that yields a descriptor:
 *
 *   1. the URL as given (identity — preserves the user's full URL + query);
 *   2. the same URL with a leading locale segment stripped (`/en/`, `/en-US/`);
 *   3. an embed/player URL rewritten to `/video/<id>` on the registrable host
 *      (when the query carries an id-like parameter).
 *
 * A candidate killed by the per-candidate timeout ends the ladder (the site is
 * slow, not the URL form wrong); a candidate that yields no descriptor falls
 * through to the next one. Generic DOM/response detection stays as the
 * fallback when extraction delivers nothing.
 *
 * The extractor binary (yt-dlp) is installed in the backend image (see
 * Containerfile) and is expected on PATH for local dev (download the standalone
 * Linux binary from https://github.com/yt-dlp/yt-dlp).
 */

const { spawn } = require('child_process');
const config = require('./config');
const urlSafety = require('./urlSafety');
const egressProxy = require('./egressProxy');

const CANDIDATE_TIMEOUT_MS = 305000;

/**
 * The registrable host: the last two labels of the hostname
 * (player.example.com / www.example.com -> example.com).
 */
function registrableHost(hostname) {
  const labels = String(hostname || '').split('.');
  if (labels.length <= 2) return String(hostname || '');
  return labels.slice(-2).join('.');
}

/**
 * First id-like query parameter value: a canonical id parameter (v / vid /
 * video) wins, otherwise any parameter whose name ends in "id". Empty when
 * the query carries none.
 */
function findContentId(u) {
  for (const name of ['v', 'vid', 'video']) {
    const value = u.searchParams.get(name);
    if (value) return value;
  }
  for (const [name, value] of u.searchParams) {
    if (/id$/i.test(name) && value) return value;
  }
  return '';
}

/**
 * Ordered candidate URLs to try for `url`, most-likely-first, deduplicated.
 * Empty for non-http(s) or unparseable input. See the module header for the
 * ladder semantics.
 */
function extractorCandidates(url) {
  const out = [];
  const push = (candidate) => {
    if (candidate && out.indexOf(candidate) === -1) out.push(candidate);
  };
  let u;
  try {
    u = new URL(String(url || ''));
  } catch (_) {
    return out;
  }
  if (!/^https?:$/i.test(u.protocol)) return out;

  // 1. identity — the URL exactly as given (query preserved).
  push(String(url));

  // 2. strip a leading locale segment (`/en/`, `/en-US/`) when present.
  const locale = /^\/([a-z]{2}(?:-[a-z]{2})?)\//i.exec(u.pathname);
  if (locale) {
    const stripped = new URL(String(url));
    stripped.pathname = stripped.pathname.slice(locale[0].length - 1);
    push(stripped.href);
  }

  // 3. embed/player rewrite: an id-like query parameter -> /video/<id> on the
  //    registrable host (subdomains dropped down to two labels).
  const id = findContentId(u);
  if (id) {
    push(u.protocol + '//' + registrableHost(u.hostname) + '/video/' + encodeURIComponent(id));
  }
  return out;
}

/**
 * Best video-only format: prefer H.264 (avc1) MP4 so the output container
 * stays mp4 (mux.js writes .mp4 and serves video/mp4), highest resolution
 * first. Falls back to any MP4 video-only format, then any video-only
 * format, then any muxed (video+audio) format.
 */
function pickBestVideoFormat(formats) {
  const list = Array.isArray(formats) ? formats : [];
  // Skip HLS manifest formats (protocol m3u8_native, manifest URLs): they
  // resolve to a playlist, not a direct stream — mux.js and the preview
  // passthrough need a direct media URL.
  const direct = list.filter((f) => f && f.protocol !== 'm3u8_native' &&
    !String(f.url || '').includes('/manifest/'));
  const videoOnly = direct.filter((f) => f.vcodec && f.vcodec !== 'none' &&
    (!f.acodec || f.acodec === 'none'));
  const h264Mp4 = videoOnly.filter((f) => f.ext === 'mp4' &&
    typeof f.vcodec === 'string' && f.vcodec.indexOf('avc1') === 0);
  if (h264Mp4.length) {
    h264Mp4.sort((a, b) => (b.height || 0) - (a.height || 0) ||
      (b.tbr || 0) - (a.tbr || 0));
    return h264Mp4[0];
  }
  const mp4 = videoOnly.filter((f) => f.ext === 'mp4');
  if (mp4.length) {
    mp4.sort((a, b) => (b.height || 0) - (a.height || 0) || (b.tbr || 0) - (a.tbr || 0));
    return mp4[0];
  }
  if (videoOnly.length) {
    videoOnly.sort((a, b) => (b.height || 0) - (a.height || 0) || (b.tbr || 0) - (a.tbr || 0));
    return videoOnly[0];
  }
  const muxed = direct.filter((f) => f.vcodec && f.vcodec !== 'none' &&
    f.acodec && f.acodec !== 'none');
  if (muxed.length) {
    muxed.sort((a, b) => (b.height || 0) - (a.height || 0) || (b.tbr || 0) - (a.tbr || 0));
    return muxed[0];
  }
  return null;
}

/**
 * Best audio-only format: prefer m4a (mp4a) so it fits the mp4 container,
 * highest bitrate first. Falls back to any audio-only format.
 */
function pickBestAudioFormat(formats) {
  const list = Array.isArray(formats) ? formats : [];
  const audioOnly = list.filter((f) => f && f.acodec && f.acodec !== 'none' &&
    (!f.vcodec || f.vcodec === 'none'));
  const m4a = audioOnly.filter((f) => f.ext === 'm4a');
  if (m4a.length) {
    m4a.sort((a, b) => (b.abr || 0) - (a.abr || 0));
    return m4a[0];
  }
  if (audioOnly.length) {
    audioOnly.sort((a, b) => (b.abr || 0) - (a.abr || 0));
    return audioOnly[0];
  }
  return null;
}

function descriptorFromEntry(entry) {
  if (!entry) return null;
  const videoFormat = pickBestVideoFormat(entry.formats);
  if (!videoFormat || !videoFormat.url) return null;
  const audioFormat = pickBestAudioFormat(entry.formats);
  return {
    id: entry.id || '',
    title: entry.title || '',
    duration: Number.isFinite(entry.duration) ? entry.duration : 0,
    thumbnail: entry.thumbnail || '',
    webpageUrl: entry.webpage_url || '',
    videoFormat,
    audioFormat,
  };
}

/**
 * Run the extractor binary once for a single candidate URL, streaming one JSON
 * entry per line to onEntry(descriptor). Resolves with { delivered, killed }:
 * `delivered` counts entries that yielded a descriptor, `killed` is true when
 * the per-candidate timeout fired (SIGKILL). Resolves even if the binary is
 * missing or errors, so the ladder can fall through.
 *
 * The candidate is SSRF-checked before the binary runs, and the binary is told
 * to use the connection-time egress proxy (lib/egressProxy.js) so its own
 * requests cannot reach a private address either.
 */
function runCandidate(url, onEntry) {
  return new Promise((resolve) => {
    let settled = false;
    let delivered = 0;
    let killed = false;
    const finish = () => {
      if (!settled) {
        settled = true;
        resolve({ delivered, killed });
      }
    };
    (async () => {
      try {
        await urlSafety.assertPublicUrl(url);
      } catch (_) {
        finish(); // blocked target — never hand it to the binary
        return;
      }
      let proc;
      try {
        const proxyUrl = await egressProxy.start().catch(() => null);
        const env = Object.assign({}, process.env);
        if (proxyUrl) {
          env.HTTP_PROXY = proxyUrl;
          env.HTTPS_PROXY = proxyUrl;
          env.ALL_PROXY = proxyUrl;
        }
        proc = spawn('yt-dlp', ['--no-config', '--no-warnings', '-j', url], { env });
      } catch (_) {
        finish();
        return;
      }
      let buffer = '';
      proc.stdout.on('data', (chunk) => {
        buffer += chunk;
        let idx;
        while ((idx = buffer.indexOf('\n')) >= 0) {
          const line = buffer.slice(0, idx).trim();
          buffer = buffer.slice(idx + 1);
          if (!line) continue;
          let entry;
          try {
            entry = JSON.parse(line);
          } catch (_) {
            continue;
          }
          const descriptor = descriptorFromEntry(entry);
          if (descriptor) {
            delivered += 1;
            try { onEntry(descriptor); } catch (_) {}
          }
        }
      });
      proc.on('error', finish);
      proc.on('close', finish);
      const t = setTimeout(() => {
        killed = true;
        try { proc.kill('SIGKILL'); } catch (_) {}
        finish();
      }, CANDIDATE_TIMEOUT_MS);
      if (t.unref) t.unref();
    })();
  });
}

/**
 * Stream entries for `url`, calling onEntry(descriptor) for each. Tries the
 * candidate ladder in order and stops at the first candidate that delivers a
 * descriptor or is killed by the timeout. Resolves when the ladder ends.
 * At most config.maxExtractorEntries descriptors are delivered per call.
 */
async function extractStreaming(url, onEntry) {
  const candidates = extractorCandidates(url);
  let total = 0;
  for (const candidate of candidates) {
    if (total >= config.maxExtractorEntries) return;
    // eslint-disable-next-line no-await-in-loop
    const result = await runCandidate(candidate, (descriptor) => {
      if (total >= config.maxExtractorEntries) return;
      total += 1;
      onEntry(descriptor);
    });
    if (result.delivered > 0) return;
    if (result.killed) return;
  }
}

/**
 * Extract all videos for a URL (single video -> one entry, playlist / channel
 * -> one entry per video). Each descriptor carries the picked video-only and
 * audio-only formats. Returns [] on any failure (binary missing, network
 * error, no entries) so callers can fall back to generic detection.
 */
function extract(url) {
  return new Promise((resolve) => {
    const out = [];
    extractStreaming(url, (descriptor) => out.push(descriptor)).then(() => resolve(out));
  });
}

module.exports = {
  extractorCandidates,
  pickBestVideoFormat,
  pickBestAudioFormat,
  extract,
  extractStreaming,
  descriptorFromEntry,
};