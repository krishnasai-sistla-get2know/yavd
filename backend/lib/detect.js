'use strict';

/**
 * Media detection helpers: response classification, HLS playlist parsing,
 * URL/file utilities. Pure functions, no I/O.
 */

const path = require('path');

const HLS_MIME_RE = /application\/vnd\.apple\.mpegurl|x-mpegurl|i-audio\/mpegurl/i;
const DASH_MIME_RE = /application\/dash\+xml/i;
const VIDEO_MIME_RE = /^video\//i;
// The host's videoplayback responses carry this non-standard type (the
// < video> element itself uses a blob: URL, so only the response sniffer
// can see it). Treated as a plain stream.
const UMP_MIME_RE = /application\/vnd\.yt-ump/i;
// Direct media files. Note: .ts segments are NOT classified here — the worker
// filters them out explicitly so HLS segments don't each become a "video".
const MEDIA_EXT_RE = /\.(mp4|m4v|webm|mkv|avi|mov|flv|wmv|ogv|3gp|m3u8|mpd)(?=\?|#|$)/i;

const SEGMENT_RE = /\.(ts|m4s|vtt|m0s8|aauc|dashinit)(\?|#|$)/i;

/**
 * Classify an HTTP response as 'hls' | 'dash' | 'stream' | null.
 */
function classifyMedia(url, contentType) {
  const ct = String(contentType || '').split(';')[0].trim().toLowerCase();
  if (HLS_MIME_RE.test(ct) || /\.m3u8(?=\?|#|$)/i.test(url)) return 'hls';
  if (DASH_MIME_RE.test(ct) || /\.mpd(?=\?|#|$)/i.test(url)) return 'dash';
  if (UMP_MIME_RE.test(ct)) return 'stream';
  if (VIDEO_MIME_RE.test(ct) || MEDIA_EXT_RE.test(url)) return 'stream';
  return null;
}

function isSegmentUrl(url) {
  return SEGMENT_RE.test(url);
}

function parseAttrs(str) {
  const out = {};
  const re = /([A-Z0-9-]+)="([^"]*)"|([A-Z0-9-]+)=([^,\s]+)/g;
  let m;
  while ((m = re.exec(str))) {
    const key = m[1] || m[3];
    const value = m[2] !== undefined ? m[2] : m[4];
    out[key] = value;
  }
  return out;
}

function resolveUrl(href, base) {
  try {
    return new URL(href, base).href;
  } catch (_) {
    return href;
  }
}

/**
 * Parse an HLS playlist body.
 * Handles both media playlists (#EXTINF segments) and master playlists
 * (#EXT-X-STREAM-INF variants → picks the highest-bandwidth one).
 */
function parseHlsPlaylist(body, baseUrl) {
  const out = {
    isMaster: false,
    duration: 0,
    segments: 0,
    segmentUrls: [],
    quality: '',
    bandwidth: 0,
    bestVariantUrl: null,
  };
  const lines = String(body || '').split(/\r?\n/);
  const variants = [];
  let pendingAttrs = null;

  for (const raw of lines) {
    const line = raw.trim();
    if (!line) continue;
    if (line.startsWith('#EXT-X-STREAM-INF')) {
      out.isMaster = true;
      pendingAttrs = parseAttrs(line.slice('#EXT-X-STREAM-INF:'.length));
      continue;
    }
    if (pendingAttrs && !line.startsWith('#')) {
      variants.push({
        bandwidth: Number(pendingAttrs['BANDWIDTH'] || 0) || 0,
        resolution: pendingAttrs['RESOLUTION'] || '',
        uri: line,
      });
      pendingAttrs = null;
      continue;
    }
    if (line.startsWith('#EXTINF')) {
      const m = line.match(/^#EXTINF:\s*([0-9.]+)/);
      if (m) out.duration += parseFloat(m[1]) || 0;
      out.segments += 1;
      continue;
    }
    if (!line.startsWith('#')) {
      // Segment URI line (media playlists only; master URIs are handled above)
      if (!out.isMaster) out.segmentUrls.push(resolveUrl(line, baseUrl));
    }
  }

  if (variants.length) {
    variants.sort((a, b) => b.bandwidth - a.bandwidth);
    const best = variants[0];
    out.bandwidth = best.bandwidth;
    out.quality = best.resolution || (best.bandwidth ? Math.round(best.bandwidth / 1000) + ' kbps' : '');
    out.bestVariantUrl = resolveUrl(best.uri, baseUrl);
  } else {
    const resMatch = String(body || '').match(/RESOLUTION=(\d{2,5}x\d{2,5})/);
    if (resMatch) out.quality = resMatch[1];
  }
  return out;
}

function fileNameFromUrl(url) {
  try {
    const u = new URL(url);
    const name = decodeURIComponent(path.basename(u.pathname || ''));
    return name && name.length <= 120 ? name : '';
  } catch (_) {
    return '';
  }
}

// Server-side script / document extensions make for useless, confusing titles
// (e.g. "remote_control.php?file=..." would otherwise title a video
// "remote_control.php"). Kept in sync with the display-side guard in
// backend/index.html and the mux-stream filename guard in server.js.
const SCRIPT_EXT_RE =
  /\.(php\d?|phtml|asp|aspx|asmx|ashx|jsp|jspx|cgi|pl|py|sh|cfm|do|action|shtml|html?|xml)$/i;

/** URL filename usable as a display title ('' when it is script/document-y). */
function titleFromUrl(url) {
  const name = fileNameFromUrl(url);
  return name && !SCRIPT_EXT_RE.test(name) ? name : '';
}

function randomId() {
  return Date.now().toString(36) + Math.random().toString(36).slice(2, 8);
}

module.exports = {
  classifyMedia,
  isSegmentUrl,
  parseHlsPlaylist,
  resolveUrl,
  fileNameFromUrl,
  titleFromUrl,
  randomId,
};