'use strict';

/**
 * Playwright-based "browser worker".
 *
 * One isolated browser context per client uid. The frontend drives the session
 * over the WS topic `browser:<uid>`:
 *
 *   client -> server : navigate {url, frames}, nextFrame, input {...}, back, close
 *   server -> client : binary frames, pageInfo {title,url}, videoUrl {video},
 *                      videoThumbnail {id, thumbnail}, popupBlocked {count}, error {message}
 *
 * Frames are pull-based: the client emits `nextFrame` after drawing each frame.
 * We keep a cached screenshot and re-capture when it is stale or the page
 * changed (input / navigation), so a static page does not spin the CPU.
 *
 * Binary frame layout (matches the client decoder in js/disk.js):
 *   byte 0   = 86
 *   byte 1   = 1
 *   bytes 2-3  = width  (uint16 LE)
 *   bytes 4-5  = height (uint16 LE)
 *   bytes 6-7  = reserved (0)
 *   bytes 8..  = JPEG payload
 */

const { chromium } = require('playwright');
const { execFile } = require('child_process');
const store = require('./lib/store');
const detect = require('./lib/detect');
const stealth = require('./lib/stealth');
const config = require('./lib/config');
const media = require('./lib/media');
const urlSafety = require('./lib/urlSafety');
const httpSafe = require('./lib/httpSafe');
const extractor = require('./lib/extractor');
const egressProxy = require('./lib/egressProxy');

const VIEWPORT = { width: 1280, height: 720 };
const PUMP_MS = 250;         // server frame pump interval (~4 fps backbone)
const IDLE_STALE_MS = 2000;  // pump re-captures an idle page at most this often
const ANIM_REFRESH_MS = 800; // how often we re-check "is the page animating"
const HIGHLIGHT_WINDOW_MS = 10000; // detectedAfterUserGesture window
const USER_AGENT =
  'Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36';

let ORIGIN = 'http://localhost:8000';
let browserPromise = null;

function setOrigin(origin) {
  ORIGIN = origin;
}

/** Chromium launch args: sandbox where the kernel allows it, egress proxy on. */
async function chromiumArgs() {
  const args = [
    '--disable-dev-shm-usage',
    '--disable-gpu',
    '--autoplay-policy=no-user-gesture-required',
    '--mute-audio',
    ...stealth.LAUNCH_ARGS, // --disable-blink-features=AutomationControlled
  ];
  // Chromium's sandbox needs unprivileged user namespaces, which Docker's
  // default seccomp profile blocks — hence CHROMIUM_SANDBOX (default off in
  // containers). Set CHROMIUM_SANDBOX=1 + seccomp:unconfined to keep it.
  if (!config.chromiumSandbox) args.unshift('--no-sandbox');
  // Route every browser request through the connection-time SSRF filter so a
  // page cannot reach a private address even after a re-resolution.
  const proxyUrl = await egressProxy.start().catch(() => null);
  if (proxyUrl) {
    args.push('--proxy-server=' + proxyUrl, '--proxy-bypass-list=<-loopback>');
  }
  return args;
}

async function launchChromium(useChannel) {
  const options = {
    headless: true,
    args: await chromiumArgs(),
  };
  // Full Chromium in "new headless" mode, not the headless-shell build:
  // restores window.chrome, navigator.plugins and pdfViewerEnabled.
  if (useChannel) options.channel = 'chromium';
  const browser = await chromium.launch(options);
  // If the shared Chromium dies, drop the stale promise so the next
  // session relaunches instead of reusing a dead browser.
  try { browser.on('disconnected', () => { browserPromise = null; }); } catch (_) {}
  return browser;
}

function getBrowser() {
  if (!browserPromise) {
    browserPromise = launchChromium(true)
      .catch(() => {
        // Full Chromium channel not installed (only headless shell present):
        // fall back to the headless shell — the stealth init script still
        // strips webdriver / plugins / chrome markers.
        return launchChromium(false);
      })
      .catch((err) => {
        browserPromise = null;
        throw err;
      });
  }
  return browserPromise;
}

function safeHost(url) {
  try {
    return new URL(url).hostname;
  } catch (_) {
    return '';
  }
}

function makeHeader(width, height) {
  const b = Buffer.alloc(8);
  b[0] = 86;
  b[1] = 1;
  b.writeUInt16LE(width, 2);
  b.writeUInt16LE(height, 4);
  return b;
}

function mapButton(name) {
  return name === 'middle' || name === 'right' ? name : 'left';
}

function mapKey(key) {
  if (key === ' ') return 'Space';
  if (key === 'Esc') return 'Escape';
  return key;
}

const sessions = new Map(); // uid -> Session

class Session {
  constructor(uid, hooks) {
    this.uid = uid;
    this.hooks = hooks; // { emit(event, data), emitBinary(buffer) }
    this.context = null;
    this.page = null;
    this.closed = false;
    this.dirty = false;
    this.capturing = false;
    this.captureQueued = false;
    this.lastFrame = null;
    this.lastFrameAt = 0;
    this.lastSentAt = 0;
    this.pumpTimer = null;
    this._animAt = 0;
    this._animatingCached = false;
    this.detected = new Set();
    this._suppressGeneric = false;
    this.lastUserInputAt = 0;
    this.pageUrl = '';
    this.pageTitle = '';
    this.popupCount = 0;
    this.startedAt = Date.now();
  }

  async start(url) {
    const browser = await getBrowser();
    this.context = await browser.newContext({
      viewport: VIEWPORT,
      userAgent: USER_AGENT,
      // Certificates are verified by default; IGNORE_HTTPS_ERRORS=1 is a
      // local-fixture escape hatch only (never enable it in production).
      ignoreHTTPSErrors: config.ignoreHttpsErrors,
      locale: 'en-US',
    });
    this.page = await this.context.newPage();
    // Stealth: strip navigator.webdriver / CDP automation markers BEFORE the
    // page loads, so page scripts see a human-like navigator. Must precede
    // goto() — addInitScript only applies to pages loaded after registration.
    await stealth.applyStealth(this.page);
    // Popups: the context 'page' event also fires for the main page, so attach
    // after newPage() and skip it by identity. Block real popups + report count.
    this.context.on('page', (popup) => {
      if (popup === this.page) return;
      this.popupCount += 1;
      this.hooks.emit('popupBlocked', { count: this.popupCount });
      popup.close().catch(() => {});
    });
    this._wirePage();
    try {
      await this.page.goto(url, { waitUntil: 'domcontentloaded', timeout: 45000 });
    } catch (_) {
      // Partial/failed loads still produce frames; don't abort the session.
    }
    // Every page is offered to the extractor binary first: suppress generic
    // DOM/response detection while extraction runs so it cannot race ahead
    // of _scanExtractor and deliver a duplicate. Re-enabled (with a re-scan)
    // if extraction delivers nothing.
    this._suppressGeneric = true;
    await this._emitPageInfo();
    this._scanExtractor();
    this._startPump();
    this._tick(); // seed the first frame
  }

  _wirePage() {
    const page = this.page;
    page.on('framenavigated', (frame) => {
      if (frame === page.mainFrame()) {
        this.dirty = true;
        this._emitPageInfo().catch(() => {});
        this._scanDom();
      }
    });
    page.on('load', () => {
      this.dirty = true;
      this._emitPageInfo().catch(() => {});
      this._scanDom();
    });
    page.on('response', (res) => {
      this._onResponse(res).catch(() => {});
    });
    page.on('close', () => {
      this.closed = true;
    });
  }

  async _emitPageInfo() {
    if (this.closed || !this.page) return;
    let url = '';
    let title = '';
    try {
      url = this.page.url();
    } catch (_) {}
    try {
      title = await this.page.title();
    } catch (_) {}
    this.pageUrl = url;
    this.pageTitle = title;
    this.hooks.emit('pageInfo', { title, url });
  }

  // ---- media detection -------------------------------------------------------

  async _onResponse(res) {
    if (this._suppressGeneric) return;
    const url = res.url();
    if (!url || !/^https?:/i.test(url)) return;
    let ct = '';
    try {
      ct = res.headers()['content-type'] || '';
    } catch (_) {}
    if (!urlSafety.isPublicUrl(url)) return;
    const kind = detect.classifyMedia(url, ct);
    if (!kind || kind === 'dash') return;
    if (detect.isSegmentUrl(url)) return;
    await this._processMedia(url, kind, res.headers());
  }

  async _scanDom() {
    if (this.closed || !this.page || this._suppressGeneric) return;
    let items = [];
    try {
      items = await this.page.evaluate(() => {
        const out = [];
        const push = (src, poster, title) => {
          if (src) out.push({ src, poster: poster || '', title: title || '' });
        };
        document.querySelectorAll('video').forEach((v) => {
          const source = v.querySelector('source');
          push(v.currentSrc || v.src || (source && source.src) || '', v.poster, v.title || '');
        });
        document.querySelectorAll('source').forEach((s) => push(s.src, '', ''));
        return out;
      });
    } catch (_) {
      return;
    }
    for (const item of items) {
      const src = item.src;
      if (!src || !/^https?:/i.test(src) || !urlSafety.isPublicUrl(src)) continue;
      const kind = detect.classifyMedia(src, '');
      if (!kind || kind === 'dash' || detect.isSegmentUrl(src)) continue;
      await this._processMedia(src, kind, {}, item);
    }
  }

  // ---- Extractor (via the extractor binary) --------------------------------
  //
  // The host's < video> src is a blob: URL and its media responses are not
  // plain files (a non-standard content type, or `.m4s` fragments that look
  // like HLS segments), so neither DOM scan nor response sniffing sees a
  // usable stream. Every http(s) page is offered to the extractor binary,
  // which resolves it (single video, playlist or channel) into entries with a
  // best video-only + best audio-only format; we deliver one video per entry.
  // Generic detection is suppressed while extraction runs and re-enabled
  // (with a re-scan) if it fails.

  async _scanExtractor() {
    if (this.closed || !this.page) return;
    let pageUrl = '';
    try {
      pageUrl = this.page.url();
    } catch (_) {
      return;
    }
    if (!/^https?:/i.test(pageUrl)) return;
    this._suppressGeneric = true;
    let delivered = 0;
    try {
      await extractor.extractStreaming(pageUrl, (entry) => {
        if (this.closed) return;
        // Enforced cap: a channel page must not register thousands of videos.
        if (delivered >= config.maxDetections) return;
        const video = this._buildExtractorVideo(entry, pageUrl);
        if (video) {
          delivered += 1;
          this._deliver(video);
        }
      });
    } catch (_) {}
    if (!delivered) {
      this._suppressGeneric = false;
      this._scanDom();
    }
  }

  _buildExtractorVideo(entry, pageUrl) {
    if (!entry || !entry.videoFormat || !entry.videoFormat.url) return null;
    const key = 'ex:' + (entry.id || entry.videoFormat.url);
    if (this.detected.has(key)) return null;
    this.detected.add(key);
    const vf = entry.videoFormat;
    const af = entry.audioFormat || null;
    const video = {
      id: detect.randomId(),
      uid: this.uid,
      ext: vf.ext === 'm3u8' ? 'hls' : 'stream',
      quality: vf.height ? vf.height + 'p' : '',
      duration: Math.round(entry.duration || 0),
      estimate_size: (Number(vf.filesize) || 0) + (af ? Number(af.filesize) || 0 : 0),
      domain: safeHost(vf.url),
      website: safeHost(pageUrl),
      display_url: vf.url,
      url: vf.url,
      referer: pageUrl || undefined,
      proxy_url: '/api/video-stream/' + this.uid + '/' + this._pendingId,
      worker_domain: ORIGIN,
      demuxed: false,
      title: entry.title || '',
      ad: false,
      verifiedPlaylist: false,
      detectedAfterUserGesture:
        this.lastUserInputAt > 0 && Date.now() - this.lastUserInputAt <= HIGHLIGHT_WINDOW_MS,
      audio_url: af ? af.url : undefined,
      thumbnail_url: entry.thumbnail || undefined,
    };
    return video;
  }

  async _processMedia(url, kind, resHeaders, hint) {
    const key = kind + '|' + url;
    if (this.detected.has(key)) return;
    // Enforced detection cap (channel/playlist pages must not flood the UI).
    if (this.detected.size >= config.maxDetections) return;
    this.detected.add(key);
    let video = null;
    try {
      video = kind === 'hls' ? await this._buildHlsVideo(url) : await this._buildStreamVideo(url, resHeaders);
    } catch (_) {
      return;
    }
    if (!video) return;
    if (hint && hint.title && !video.title) video.title = hint.title;
    this._deliver(video);
  }

  async _buildHlsVideo(url) {
    let info = await this._fetchPlaylist(url);
    if (!info) return null;
    let playlistUrl = url;
    if (info.isMaster && info.bestVariantUrl) {
      playlistUrl = info.bestVariantUrl;
      const sub = await this._fetchPlaylist(playlistUrl);
      if (sub && !sub.isMaster) info = sub;
    }
    const video = this._baseVideo('hls', playlistUrl);
    video.verifiedPlaylist = true;
    if (info.duration > 0) video.duration = Math.round(info.duration);
    if (info.quality) video.quality = info.quality;
    // Best-effort size estimate: first segment size x segment count, or
    // bandwidth x duration when only a master playlist was available.
    if (info.segmentUrls.length && info.duration > 0) {
      const segSize = await media.headSize(info.segmentUrls[0], this.pageUrl);
      if (segSize > 0) video.estimate_size = Math.round(segSize * info.segmentUrls.length);
    } else if (info.bandwidth > 0 && info.duration > 0) {
      video.estimate_size = Math.round((info.bandwidth * info.duration) / 8);
    }
    return video;
  }

  async _fetchPlaylist(url) {
    try {
      const headers = { 'user-agent': USER_AGENT, accept: '*/*' };
      // Playlist CDNs 403 without a Referer from the host page.
      if (typeof this.pageUrl === 'string' && /^https?:\/\/\S+$/i.test(this.pageUrl)) {
        headers.referer = this.pageUrl.replace(/[\r\n]+/g, '');
      }
      // lib/httpSafe validates the URL and every redirect hop and pins the
      // connection to a validated address (no check-then-connect rebinding
      // gap like a raw fetch() would have). Playlists are small; cap the body.
      const res = await httpSafe.safeText(url, {
        headers,
        timeoutMs: 8000,
        maxRedirects: 5,
        maxBytes: 4 * 1024 * 1024,
      });
      if (res.status < 200 || res.status >= 300) return null;
      const body = res.text;
      if (!body || body.indexOf('#EXTM3U') === -1) return null;
      return detect.parseHlsPlaylist(body, res.url || url);
    } catch (_) {
      return null;
    }
  }

  async _buildStreamVideo(url, resHeaders) {
    const video = this._baseVideo('stream', url);
    let len = Number((resHeaders && resHeaders['content-length']) || 0);
    if (!Number.isFinite(len) || len <= 0) len = await media.headSize(url, this.pageUrl);
    if (Number.isFinite(len) && len > 0) video.estimate_size = len;
    const dur = await media.probeDuration(url, this.pageUrl);
    if (dur > 0) video.duration = Math.round(dur);
    return video;
  }

  _baseVideo(ext, url) {
    const video = {
      id: detect.randomId(),
      uid: this.uid,
      ext,
      quality: '',
      duration: 0,
      estimate_size: 0,
      domain: safeHost(url),
      website: safeHost(this.pageUrl),
      display_url: url,
      url,
      // Host page URL — mux.js sends it as the ffmpeg Referer header because
      // many CDNs 403 direct media requests without it (hotlink protection).
      referer: this.pageUrl || undefined,
      proxy_url: '/api/video-stream/' + this.uid + '/' + this._pendingId,
      worker_domain: ORIGIN,
      demuxed: false,
      title: detect.titleFromUrl(url) || this.pageTitle || '',
      ad: false,
      verifiedPlaylist: false,
      detectedAfterUserGesture:
        this.lastUserInputAt > 0 && Date.now() - this.lastUserInputAt <= HIGHLIGHT_WINDOW_MS,
    };
    return video;
  }

  _deliver(video) {
    if (this.closed || !video) return;
    // proxy_url must reference the video id — patch it now that id exists.
    video.proxy_url = '/api/video-stream/' + this.uid + '/' + video.id;
    store.register(this.uid, video);
    this.hooks.emit('videoUrl', video);
    this._sendThumbnail(video);
  }

  async _sendThumbnail(video) {
    if (this.closed || !this.page) return;
    try {
      let buf = null;
      // Extractor entries carry their own thumbnail (a page screenshot would
      // be the playlist page for every entry).
      if (video && video.thumbnail_url && /^https?:/i.test(video.thumbnail_url)) {
        buf = await media.fetchImage(video.thumbnail_url);
      }
      let poster = '';
      if (!buf) {
        try {
          poster = await this.page.evaluate(() => {
            const v = document.querySelector('video');
            if (!v) return '';
            const source = v.querySelector('source');
            return v.poster || (source && source.src) || '';
          });
        } catch (_) {}
      }
      if (!buf && poster && /^https?:/i.test(poster)) buf = await media.fetchImage(poster);
      if (!buf) buf = await this.page.screenshot({ type: 'jpeg', quality: 35 });
      if (buf && buf.length > 0) {
        this.hooks.emit('videoThumbnail', { id: video.id, thumbnail: buf.toString('base64') });
      }
    } catch (_) {}
  }

  // ---- frames ----------------------------------------------------------------
  //
  // The client only emits `nextFrame` *after* drawing a frame, so the server
  // must drive the stream. We run a pump that captures + sends whenever the
  // page changed (dirty), is animating/playing video, or the cached frame is
  // stale. A truly static page stops sending (the client canvas keeps the last
  // frame), which keeps CPU near zero while idle.

  _startPump() {
    if (this.pumpTimer) return;
    this.pumpTimer = setInterval(() => {
      this._refreshAnimating();
      this._tick();
    }, PUMP_MS);
  }

  _stopPump() {
    if (this.pumpTimer) {
      clearInterval(this.pumpTimer);
      this.pumpTimer = null;
    }
  }

  _refreshAnimating() {
    const now = Date.now();
    if (now - this._animAt < ANIM_REFRESH_MS) return;
    this._animAt = now;
    if (!this.page || this.closed) return;
    this.page
      .evaluate(() => {
        try {
          const v = document.querySelector('video');
          if (v && !v.paused && !v.ended && v.readyState > 1) return true;
          if (typeof document.getAnimations === 'function') {
            const anims = document.getAnimations();
            for (let i = 0; i < anims.length; i++) {
              if (anims[i].playState === 'running') return true;
            }
          }
        } catch (e) {}
        return false;
      })
      .then((r) => {
        this._animatingCached = !!r;
      })
      .catch(() => {
        this._animatingCached = false;
      });
  }

  /** Decide whether to capture + send a frame right now. */
  _tick() {
    if (this.closed || !this.page) return;
    if (Date.now() - this.startedAt > config.sessionLifetimeMs) {
      this.close().catch(() => {});
      return;
    }
    if (this.capturing) {
      this.captureQueued = true;
      return;
    }
    const age = Date.now() - this.lastFrameAt;
    const shouldCapture =
      !this.lastFrame || this.dirty || this._animatingCached || age >= IDLE_STALE_MS;
    if (shouldCapture) this._capture();
    // else: static page with a recent frame — nothing new to send.
  }

  /** Client asked for the next frame (emitted after it drew one). */
  requestFrame() {
    this._tick();
  }

  async _capture() {
    this.capturing = true;
    this.dirty = false;
    try {
      // Adaptive quality: full quality while animating, lower on idle
      // (stale-refresh) frames to save bandwidth/CPU on static pages.
      const jpeg = await this.page.screenshot({ type: 'jpeg', quality: this._animatingCached ? 60 : 35 });
      const buf = Buffer.concat([makeHeader(VIEWPORT.width, VIEWPORT.height), jpeg]);
      this.lastFrame = buf;
      this.lastFrameAt = Date.now();
      if (!this.closed) this._sendFrame(buf);
    } catch (_) {
      if (this.lastFrame && !this.closed) this._sendFrame(this.lastFrame);
    } finally {
      this.capturing = false;
      if (this.captureQueued && !this.closed) {
        this.captureQueued = false;
        this._tick();
      }
    }
  }

  _sendFrame(buf) {
    if (this.closed || !buf) return;
    this.lastSentAt = Date.now();
    this.hooks.emitBinary(buf);
  }

  // ---- input ----------------------------------------------------------------

  async input(data) {
    if (this.closed || !this.page || !data) return;
    this.lastUserInputAt = Date.now();
    this.dirty = true;
    const x = Number(data.x);
    const y = Number(data.y);
    const hasPos = Number.isFinite(x) && Number.isFinite(y);
    try {
      switch (data.type) {
        case 'mousemove':
          if (hasPos) await this.page.mouse.move(x, y);
          break;
        case 'mousedown':
          if (hasPos) await this.page.mouse.move(x, y);
          await this.page.mouse.down({ button: mapButton(data.button) });
          break;
        case 'mouseup':
          await this.page.mouse.up({ button: mapButton(data.button) });
          break;
        case 'wheel':
          await this.page.mouse.wheel(Number(data.deltaX) || 0, Number(data.deltaY) || 0);
          break;
        case 'keydown':
          await this.page.keyboard.down(mapKey(String(data.key || '')));
          break;
        case 'keyup':
          await this.page.keyboard.up(mapKey(String(data.key || '')));
          break;
        default:
          break;
      }
    } catch (_) {
      // page may have navigated away or closed mid-action
    }
  }

  async back() {
    if (this.closed || !this.page) return;
    try {
      await this.page.goBack({ waitUntil: 'domcontentloaded', timeout: 20000 });
    } catch (_) {}
  }

  async close() {
    if (this.closed) return;
    this.closed = true;
    this._stopPump();
    try {
      if (this.context) await this.context.close();
    } catch (_) {}
    this.context = null;
    this.page = null;
  }
}

// ---- module API ---------------------------------------------------------------

function getHooks(uid) {
  return {
    emit: (event, data) => {
      const fn = module.exports._emitHook;
      if (fn) fn(uid, event, data);
    },
    emitBinary: (buf) => {
      const fn = module.exports._binaryHook;
      if (fn) fn(uid, buf);
    },
  };
}

async function navigate(uid, url, _unused) {
  await closeSession(uid);
  if (!uid || !url) return;
  // SSRF guard (sync + DNS) before any browser launch / goto.
  try {
    await urlSafety.assertPublicUrl(url);
  } catch (err) {
    module.exports._emitHook && module.exports._emitHook(uid, 'error', {
      message: 'Blocked navigation: ' + err.message,
    });
    return;
  }
  // Enforced session cap — do not spin up unbounded Chromium contexts.
  if (sessions.size >= config.maxSessions) {
    module.exports._emitHook && module.exports._emitHook(uid, 'error', {
      message: 'Too many browser sessions — try again shortly',
    });
    return;
  }
  const session = new Session(uid, getHooks(uid));
  sessions.set(uid, session);
  try {
    await session.start(url);
  } catch (err) {
    const msg = err && err.message ? err.message : 'unknown error';
    module.exports._emitHook && module.exports._emitHook(uid, 'error', {
      message: 'Failed to open the browser session: ' + msg,
    });
    await closeSession(uid);
  }
}

function requestFrame(uid) {
  const s = sessions.get(uid);
  if (s) s.requestFrame();
}

function input(uid, data) {
  const s = sessions.get(uid);
  if (s) s.input(data);
}

function back(uid) {
  const s = sessions.get(uid);
  if (s) s.back();
}

async function closeSession(uid) {
  const s = sessions.get(uid);
  sessions.delete(uid);
  if (s) await s.close();
}

function hasSession(uid) {
  return sessions.has(uid);
}

function sessionCount() {
  return sessions.size;
}

function browserState() {
  return browserPromise ? 'launching-or-ready' : 'not-started';
}

async function shutdown() {
  for (const uid of [...sessions.keys()]) {
    await closeSession(uid);
  }
  if (browserPromise) {
    try {
      const browser = await browserPromise;
      await browser.close();
    } catch (_) {}
    browserPromise = null;
  }
}

module.exports = {
  setOrigin,
  navigate,
  requestFrame,
  input,
  back,
  closeSession,
  hasSession,
  sessionCount,
  browserState,
  shutdown,
  // wired by server.js: (uid, event, data) and (uid, buffer)
  _emitHook: null,
  _binaryHook: null,
};