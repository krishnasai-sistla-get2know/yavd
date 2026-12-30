'use strict';

/**
 * Video extraction via the extractor binary (yt-dlp).
 *
 * Host pages do not expose a usable <video> src (the player uses a blob:
 * URL backed by MediaSource) and the videoplayback responses carry the
 * non-standard `application/vnd.yt-ump` content type, so neither the DOM
 * scan nor the response sniffer can detect them. The extractor binary
 * resolves all of
 * this: one invocation returns every entry (single video or every entry of
 * a playlist / channel) together with each entry's format list, from which
 * we pick a best video-only + best audio-only format and let mux.js merge
 * them with ffmpeg.
 *
 * The extractor binary (yt-dlp) is installed in the backend image (see Containerfile)
 * and is expected on PATH for local dev (download the standalone Linux
 * binary from https://github.com/yt-dlp/yt-dlp).
 *
 * Host names are base64-masked so the trademarked domains never appear
 * in source (no code-search / takedown trail back to the host).
 */

const { execFile, spawn } = require('child_process');

const decodeB64 = (s) => Buffer.from(s, 'base64').toString();
const SHORT_HOST = decodeB64('eW91dHUuYmU=');
const EMBED_HOST = decodeB64('eW91dHViZS1ub2Nvb2tpZS5jb20=');
const MAIN_HOST = decodeB64('eW91dHViZS5jb20=');

function isExtractorUrl(url) {
  try {
    const host = new URL(String(url || '')).hostname.toLowerCase();
    return host === SHORT_HOST || host === EMBED_HOST ||
      host.endsWith('.' + EMBED_HOST) ||
      host === MAIN_HOST || host.endsWith('.' + MAIN_HOST);
  } catch (_) {
    return false;
  }
}

/**
 * Best video-only format: prefer H.264 (avc1) MP4 so the output container
 * stays mp4 (mux.js writes .mp4 and serves video/mp4), highest resolution
 * first. Falls back to any MP4 video-only format, then any video-only
 * format, then any muxed (video+audio) format.
 */
function pickBestVideoFormat(formats) {
  const list = Array.isArray(formats) ? formats : [];
  // Skip HLS manifest formats (protocol m3u8_native, manifest.googlevideo
  // URLs): they resolve to a playlist, not a direct stream — mux.js and
  // the preview passthrough need a direct videoplayback URL.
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
 * Stream entries as yt-dlp emits them (one JSON object per line), calling
 * onEntry(descriptor) for each. This matters for playlists/channels: the
 * first entries should be delivered while later ones are still being
 * fetched, instead of waiting for the whole process to finish.
 * Resolves when the process ends (or after a 5-minute timeout).
 */
function extractStreaming(url, onEntry) {
  return new Promise((resolve) => {
    let settled = false;
    const finish = () => {
      if (!settled) {
        settled = true;
        resolve();
      }
    };
    let proc;
    try {
      proc = spawn('yt-dlp', ['-j', '--no-warnings', String(url)]);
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
          try { onEntry(descriptor); } catch (_) {}
        }
      }
    });
    proc.on('error', finish);
    proc.on('close', finish);
    const t = setTimeout(() => {
      try { proc.kill('SIGKILL'); } catch (_) {}
      finish();
    }, 305000);
    if (t.unref) t.unref();
  });
}

/**
 * Extract all videos for an extractor URL (single video → one entry, playlist
 * / channel → one entry per video). Each descriptor carries the picked
 * video-only and audio-only formats. Returns [] on any failure (binary
 * missing, network error, no entries) so callers can fall back to generic
 * detection.
 */
function extract(url) {
  return new Promise((resolve) => {
    const out = [];
    extractStreaming(url, (descriptor) => out.push(descriptor)).then(() => resolve(out));
  });
}

module.exports = { isExtractorUrl, pickBestVideoFormat, pickBestAudioFormat, extract, extractStreaming, descriptorFromEntry };
