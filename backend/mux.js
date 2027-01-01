'use strict';

/**
 * ffmpeg download/mux jobs.
 *
 * A job is identified by `uid:id`. The download page subscribes to the WS topic
 * `download:<uid>` and receives:
 *   progress {indeterminate, pct, phase, elapsed_str, total_str}
 *   done {}
 *   error {message}
 *
 * Job state is kept in memory so a reconnecting/reloading client can be flushed
 * on JOIN (see flush()).
 *
 * No-persistence policy: output files are temporary. They are deleted as soon
 * as they have been fully delivered to the client (markDelivered), removed on
 * job failure, swept when left undelivered for too long (startSweep), and the
 * whole directory is wiped at startup (purge). Nothing survives a restart.
 */

const { spawn, execFile } = require('child_process');
const fs = require('fs');
const path = require('path');
const store = require('./lib/store');
const config = require('./lib/config');
const urlSafety = require('./lib/urlSafety');
const httpSafe = require('./lib/httpSafe');
const egressProxy = require('./lib/egressProxy');
const storage = require('./lib/storage');
const logger = require('./lib/logger');

const DOWNLOADS_DIR = config.DOWNLOADS_DIR;
const USER_AGENT = config.USER_AGENT;

function activeJobCount() {
  let n = 0;
  for (const j of jobs.values()) if (j.state === 'analyzing' || j.state === 'running') n++;
  return n;
}

const jobs = new Map(); // `${uid}:${id}` -> job

// Undelivered output is swept after this long (safety net — the normal path
// deletes the file the moment it has been fully streamed to the client).
const JOB_TTL_MS = 15 * 60 * 1000;
const SWEEP_MS = 60 * 1000;

function jobKey(uid, id) {
  return uid + ':' + id;
}

function deleteFile(p) {
  try {
    fs.unlinkSync(p);
  } catch (_) {}
}

function fileExists(p) {
  try {
    return fs.statSync(p).size > 0;
  } catch (_) {
    return false;
  }
}

function fmtTime(sec) {
  sec = Math.max(0, Math.round(sec));
  const h = Math.floor(sec / 3600);
  const m = Math.floor((sec % 3600) / 60);
  const s = sec % 60;
  const mm = String(m).padStart(2, '0');
  const ss = String(s).padStart(2, '0');
  return h > 0 ? h + ':' + mm + ':' + ss : m + ':' + ss;
}

function tail(str, n) {
  str = String(str || '');
  return str.length > n ? str.slice(-n) : str;
}

/**
 * Some CDNs reject requests without a matching Referer (hotlink protection —
 * media hosts 403 without a Referer from the host page). The worker records 
 * the host page URL as `video.referer`; when present it is sent to 
 * ffmpeg/ffprobe as the Referer header.
 */
function cleanReferer(video) {
  const r = video && typeof video.referer === 'string' ? video.referer.trim() : '';
  if (!/^https?:\/\/\S+$/i.test(r)) return '';
  // Strip CR/LF so a crafted page URL cannot inject extra headers.
  return r.replace(/[\r\n]+/g, '');
}

/**
 * Resolve the exact byte size of a media URL with a 1-byte range GET, and
 * whether it is a playlist (HLS/DASH manifest).
 *
 * Some CDNs reject ffmpeg's default open-ended "Range: bytes=0-" with 403 but
 * answer bounded ranges; the size they report lets the mux request the whole
 * file with a bounded range instead. Playlist URLs are flagged because their
 * segment requests inherit the same headers — a bounded range sized to the
 * playlist would truncate every segment.
 *
 * Best effort: resolves { size: 0, playlist: false } on any failure (error,
 * non-206 response, timeout), so callers simply skip the range override and
 * keep the open-ended request.
 */
function probeSize(url, referer, timeoutMs = 8000) {
  const headers = { 'user-agent': USER_AGENT, range: 'bytes=0-0' };
  if (referer) headers.referer = referer;
  // lib/httpSafe validates the URL (and every redirect hop) before connecting.
  return httpSafe
    .safeRequest(url, { headers, timeoutMs, maxRedirects: 3 })
    .then((res) => {
      let size = 0;
      if (res.status === 206) {
        const m = /^bytes \d+-\d+\/(\d+)/i.exec(String(res.headers['content-range'] || ''));
        if (m) size = Number(m[1]) || 0;
      }
      const playlist = /mpegurl|dash\+xml/i.test(String(res.headers['content-type'] || ''));
      httpSafe.discard(res.stream);
      return { size: playlist ? 0 : size, playlist };
    })
    .catch(() => ({ size: 0, playlist: false }));
}

/**
 * The bounded Range header line for a probed input, or '' when the default
 * open-ended request should be used: unknown size, playlist (HLS/DASH), or
 * the server accepted the open-ended range probe (some servers misbehave on
 * an explicit range end even when they accept open ranges, so the override
 * is only sent when the probe saw the open range rejected).
 */
function boundedRange(probe, openProbe) {
  if (!probe || probe.playlist || !(probe.size > 1)) return '';
  if (!openProbe || openProbe.openOk) return '';
  return 'Range: bytes=0-' + (probe.size - 1);
}

/**
 * Probe whether the server accepts an open-ended range request ("Range:
 * bytes=0-") — the form ffmpeg sends by default. Only the response headers
 * are read; the body is discarded. Resolves { openOk } on any outcome;
 * openOk defaults to true on probe failure so callers keep the default
 * (open-ended) request.
 */
function probeOpenRange(url, referer, timeoutMs = 8000) {
  const headers = { 'user-agent': USER_AGENT, range: 'bytes=0-' };
  if (referer) headers.referer = referer;
  return httpSafe
    .safeRequest(url, { headers, timeoutMs, maxRedirects: 3, discard: true })
    .then((res) => ({ openOk: res.status === 200 || res.status === 206 }))
    .catch(() => ({ openOk: true }));
}

/** Probe duration + audio codec of a source URL; best effort. */
async function probeSource(url, referer, timeoutMs = 8000, extraHeader = '') {
  try {
    await urlSafety.assertPublicUrl(url);
  } catch (err) {
    return { duration: 0, audioCodec: '', blocked: err.message };
  }
  // Connection-time SSRF filter for the child process (see lib/egressProxy).
  const proxyUrl = await egressProxy.start().catch(() => null);
  return new Promise((resolve) => {
    let settled = false;
    const finish = (val) => {
      if (!settled) {
        settled = true;
        resolve(val);
      }
    };
    let proc;
    try {
      const args = ['-v', 'error', '-print_format', 'json', '-show_format', '-show_streams',
        '-user_agent', USER_AGENT];
      if (proxyUrl) args.push('-http_proxy', proxyUrl);
      // Per-input options apply to the probe target only; send the browser UA
      // always and the Referer / bounded Range when known (some CDNs 403
      // requests without them or with an open-ended range).
      const headers = [];
      if (referer) headers.push('Referer: ' + referer);
      if (extraHeader) headers.push(extraHeader);
      if (headers.length) args.push('-headers', headers.join('\r\n') + '\r\n');
      args.push(url);
      proc = execFile(
        'ffprobe',
        args,
        { timeout: timeoutMs, maxBuffer: 8 * 1024 * 1024 },
        (err, stdout) => {
          if (err) return finish({ duration: 0, audioCodec: '' });
          try {
            const j = JSON.parse(stdout);
            const duration = Number(j && j.format && j.format.duration) || 0;
            const streams = Array.isArray(j.streams) ? j.streams : [];
            const audio = streams.find((s) => s.codec_type === 'audio');
            finish({
              duration: Number.isFinite(duration) && duration > 0 ? duration : 0,
              audioCodec: (audio && audio.codec_name) || '',
            });
          } catch (_) {
            finish({ duration: 0, audioCodec: '' });
          }
        }
      );
    } catch (_) {
      finish({ duration: 0, audioCodec: '' });
      return;
    }
    const t = setTimeout(() => {
      try {
        proc.kill('SIGKILL');
      } catch (_) {}
      finish({ duration: 0, audioCodec: '' });
    }, timeoutMs + 1000);
    if (t.unref) t.unref();
  });
}

function emitTo(job, event, data) {
  try {
    if (typeof job.emit === 'function') job.emit(event, data);
  } catch (_) {}
}

function currentProgress(job) {
  if (job.totalDuration > 0) {
    return {
      indeterminate: false,
      pct: Math.min(99, Math.max(0, job.pct)),
      phase: job.phase,
      elapsed_str: fmtTime(job.outTimeSec || 0),
      total_str: fmtTime(job.totalDuration),
    };
  }
  return {
    indeterminate: true,
    pct: 0,
    phase: job.phase,
    elapsed_str: fmtTime(job.outTimeSec || 0),
    total_str: '',
  };
}

function maybeEmitProgress(job) {
  const now = Date.now();
  if (now - job.lastEmitAt < 400) return;
  job.lastEmitAt = now;
  if (job.totalDuration > 0) {
    job.pct = Math.min(99, Math.round(((job.outTimeSec || 0) / job.totalDuration) * 100));
  }
  emitTo(job, 'progress', currentProgress(job));
}

function fail(job, message) {
  if (job.state === 'error' || job.state === 'done') return;
  job.state = 'error';
  job.error = message;
  job.phase = 'Failed';
  stopSizeMonitor(job);
  // No-persistence: never keep a partial/failed output around.
  deleteFile(job.outFile);
  emitTo(job, 'error', { message });
}

// Output-size watchdog: MAX_MUX_BYTES is enforced against the REAL output file
// (not an estimate), and the storage budget is enforced against the whole
// downloads directory. A job that grows past either limit is killed.
const SIZE_CHECK_MS = 1000;

function startSizeMonitor(job) {
  if (job.sizeTimer) return;
  job.sizeTimer = setInterval(() => {
    if (job.state !== 'running' && job.state !== 'analyzing') {
      stopSizeMonitor(job);
      return;
    }
    let size = 0;
    try {
      size = fs.statSync(job.outFile).size;
    } catch (_) {}
    job.outputBytes = size;
    if (size > config.maxMuxBytes) {
      killProc(job);
      fail(job, 'Video exceeds the maximum download size');
      return;
    }
    if (storage.usedBytes() > config.storageLimitBytes) {
      killProc(job);
      fail(job, 'Storage limit reached — try again after the current downloads are delivered');
    }
  }, SIZE_CHECK_MS);
  if (job.sizeTimer.unref) job.sizeTimer.unref();
}

function stopSizeMonitor(job) {
  if (job.sizeTimer) {
    clearInterval(job.sizeTimer);
    job.sizeTimer = null;
  }
}

function killProc(job) {
  if (!job.proc) return;
  try {
    job.proc.kill('SIGKILL');
  } catch (_) {}
}

function runJob(job) {
  // Enforced limits (not just reported): refuse if the disk cannot hold a
  // max-size output, the storage budget is exhausted, or the job has already
  // exceeded its timeout.
  if (Date.now() - job.startedAt > config.jobTimeoutMs) {
    fail(job, 'Job timed out before starting');
    return;
  }
  fs.mkdirSync(DOWNLOADS_DIR, { recursive: true });
  if (storage.freeBytes(DOWNLOADS_DIR) < config.maxMuxBytes) {
    fail(job, 'Not enough free disk space for this download');
    return;
  }
  if (storage.usedBytes() + config.maxMuxBytes > config.storageLimitBytes) {
    fail(job, 'Storage limit reached — deliver or wait for the current downloads to expire');
    return;
  }
  const args = [
    '-hide_banner',
    '-loglevel', 'error',
    '-progress', 'pipe:1',
    '-nostats',
  ];
  // Per-input network options: ffmpeg applies the options placed before an
  // -i to that input only, so the UA, Referer and bounded Range must precede
  // every -i. Two CDN behaviours are handled here:
  //  - Hotlink protection: some media hosts 403 without a browser UA and/or a
  //    Referer from the host page (job.referer).
  //  - Open-range rejection: some CDNs 403 ffmpeg's default open-ended
  //    "Range: bytes=0-"; when the probe saw that rejection AND resolved an
  //    exact size for a direct media file, request the whole file with a
  //    bounded range instead. Playlist (HLS/DASH) inputs are excluded: their
  //    segment requests inherit the same headers and would be truncated to
  //    the playlist's size.
  const inputArgs = (url, probe, openProbe) => {
    const out = ['-user_agent', USER_AGENT];
    const headers = [];
    if (job.referer) headers.push('Referer: ' + job.referer);
    const range = boundedRange(probe, openProbe);
    if (range) headers.push(range);
    if (headers.length) out.push('-headers', headers.join('\r\n') + '\r\n');
    out.push('-i', url);
    return out;
  };
  // Extractor videos arrive as a separate video-only + audio-only format
  // (no muxed format exists), so feed both inputs and take one stream
  // from each.
  if (job.audioUrl) {
    args.push(
      ...inputArgs(job.sourceUrl, job.sourceProbe, job.sourceOpen),
      ...inputArgs(job.audioUrl, job.audioProbe, job.audioOpen),
      '-map', '0:v:0', '-map', '1:a:0', '-shortest'
    );
  } else {
    args.push(...inputArgs(job.sourceUrl, job.sourceProbe, job.sourceOpen));
  }
  args.push('-c', 'copy');
  // ADTS->ASC bitstream filter is only correct for AAC-in-ADTS sources
  // (HLS/TS). MP4 sources already store AAC in ASC form.
  if (job.needsBsf) args.push('-bsf:a', 'aac_adtstoasc');
  // Connection-time SSRF filter for the child process (lib/egressProxy.js).
  if (job.proxyUrl) args.push('-http_proxy', job.proxyUrl);
  args.push('-movflags', '+faststart', '-y', job.outFile);

  let proc;
  try {
    proc = spawn('ffmpeg', args, { stdio: ['ignore', 'pipe', 'pipe'] });
  } catch (err) {
    fail(job, 'Could not start ffmpeg: ' + (err && err.message ? err.message : 'unknown error'));
    return;
  }
  job.proc = proc;
  startSizeMonitor(job);
  // Per-job timeout: kill a hung ffmpeg rather than holding a slot forever.
  job.timeoutTimer = setTimeout(() => {
    try { proc.kill('SIGKILL'); } catch (_) {}
    fail(job, 'Job timed out after ' + Math.round(config.jobTimeoutMs / 1000) + 's');
  }, config.jobTimeoutMs);
  if (job.timeoutTimer.unref) job.timeoutTimer.unref();

  let stderr = '';
  proc.stderr.on('data', (d) => {
    stderr += d.toString();
    if (stderr.length > 8000) stderr = stderr.slice(-8000);
  });

  proc.stdout.on('data', (chunk) => {
    const lines = chunk.toString().split('\n');
    for (const line of lines) {
      // ffmpeg emits out_time_us (microseconds) and, in some builds, a
      // mislabelled out_time_ms that also carries microseconds. Prefer the
      // explicit us field; fall back to the ms field (divide by 1000).
      let us = null;
      const mu = line.match(/^out_time_us=(\d+)/);
      const mm = line.match(/^out_time_ms=(\d+)/);
      if (mu) us = Number(mu[1]);
      else if (mm) us = Number(mm[1]);
      if (us !== null && Number.isFinite(us)) {
        job.outTimeSec = us / 1e6;
        maybeEmitProgress(job);
      }
    }
  });

  proc.on('error', (err) => {
    job.proc = null;
    stopSizeMonitor(job);
    if (job.timeoutTimer) { clearTimeout(job.timeoutTimer); job.timeoutTimer = null; }
    fail(job, 'ffmpeg error: ' + (err && err.message ? err.message : 'unknown error'));
  });

  proc.on('close', (code) => {
    job.proc = null;
    stopSizeMonitor(job);
    if (job.timeoutTimer) { clearTimeout(job.timeoutTimer); job.timeoutTimer = null; }
    if (job.state === 'error') return;
    let size = 0;
    try {
      size = fs.statSync(job.outFile).size;
    } catch (_) {}
    job.outputBytes = size;
    storage.invalidate();
    // The size watchdog runs once a second; a fast job can finish between two
    // ticks, so enforce the caps on the real output size here as well.
    if (code === 0 && size > config.maxMuxBytes) {
      fail(job, 'Video exceeds the maximum download size');
      return;
    }
    if (code === 0 && storage.usedBytes() > config.storageLimitBytes) {
      fail(job, 'Storage limit reached — deliver or wait for the current downloads to expire');
      return;
    }
    if (code === 0 && size > 0) {
      job.state = 'done';
      job.pct = 100;
      job.phase = 'Complete';
      job.finishedAt = Date.now();
      try {
        store.markDemuxed(job.uid, job.id, { muxed_size: size });
      } catch (_) {}
      emitTo(job, 'done', {});
    } else {
      fail(job, 'ffmpeg exited with code ' + code + (stderr ? ' — ' + tail(stderr, 300) : ''));
    }
  });
}

/** Stop a job's timers and kill its ffmpeg process (used before replacing it). */
function teardown(job) {
  stopSizeMonitor(job);
  if (job.timeoutTimer) {
    clearTimeout(job.timeoutTimer);
    job.timeoutTimer = null;
  }
  killProc(job);
  deleteFile(job.outFile);
}

/** Record a failed job (blocked / busy / too large / invalid) and report it. */
function errorJob(uid, id, sourceUrl, video, emit, phase, message, extra) {
  // Paths are built from uid/id, so sanitise before joining — an invalid uid
  // must never influence the output path.
  const safeUid = store.isValidUid(uid) ? String(uid) : 'invalid';
  const safeId = store.isValidId(id) ? String(id) : 'invalid';
  const job = Object.assign(
    {
      uid, id, sourceUrl, video: video || null,
      outFile: path.join(DOWNLOADS_DIR, safeUid + '_' + safeId + '.mp4'),
      state: 'error', phase, pct: 0, outTimeSec: 0, totalDuration: 0,
      startedAt: Date.now(), finishedAt: 0, lastEmitAt: 0, proc: null,
      error: message, emit: emit || null, needsBsf: false,
      outputBytes: 0, sizeTimer: null, timeoutTimer: null, proxyUrl: null,
    },
    extra || {}
  );
  jobs.set(jobKey(uid, id), job);
  fail(job, message);
  return job;
}

/**
 * Start (or return the existing) job for uid:id. Idempotent, and it never
 * replaces a live job:
 *  - the existing entry is looked up FIRST, so a repeated request for an
 *    active job returns it instead of overwriting the map entry while the
 *    running ffmpeg process stays untracked (which undercounts active jobs and
 *    lets the concurrency cap be exceeded);
 *  - a stale entry (failed, or finished with its output already delivered) is
 *    torn down — watchdog stopped, process killed, partial output removed —
 *    before being replaced;
 *  - error -> restarts a fresh job.
 */
function start(uid, id, sourceUrl, video, emit) {
  const k = jobKey(uid, id);
  const existing = jobs.get(k);
  if (existing) {
    const stale =
      existing.state === 'error' ||
      ((existing.state === 'done' || existing.state === 'delivered' || existing.state === 'expired') &&
        !fileExists(existing.outFile));
    if (!stale) {
      if (emit) existing.emit = emit;
      return existing;
    }
    teardown(existing);
    jobs.delete(k);
  }

  if (!store.isValidUid(uid) || !store.isValidId(id)) {
    return errorJob(uid, id, sourceUrl, video, emit, 'Invalid', 'Invalid video identifier');
  }
  // An extractor video is a video-only format plus its separate audio-only
  // format; keep the audio URL so runJob can merge the two.
  const audioUrl = (video && video.audio_url) || null;
  if (audioUrl && !urlSafety.checkUrl(audioUrl).ok) {
    return errorJob(uid, id, sourceUrl, video, emit, 'Blocked', 'Blocked audio source', { audioUrl });
  }
  // Sync SSRF check + enforced caps before creating any job state.
  const syncCheck = urlSafety.checkUrl(sourceUrl);
  if (!syncCheck.ok) {
    return errorJob(uid, id, sourceUrl, video, emit, 'Blocked', 'Blocked source: ' + syncCheck.reason);
  }
  if (activeJobCount() >= config.maxMuxJobs) {
    return errorJob(uid, id, sourceUrl, video, emit, 'Busy', 'Too many concurrent mux jobs — try again shortly');
  }
  if (video && Number(video.estimate_size) > config.maxMuxBytes) {
    return errorJob(uid, id, sourceUrl, video, emit, 'Too large', 'Video exceeds the maximum download size', { video });
  }

  const job = {
    uid,
    id,
    sourceUrl,
    audioUrl,
    video: video || null,
    // Referer for hotlink-protected CDNs (host page URL recorded by the worker).
    referer: cleanReferer(video),
    outFile: path.join(DOWNLOADS_DIR, uid + '_' + id + '.mp4'),
    state: 'analyzing',
    phase: 'Analyzing source…',
    pct: 0,
    outTimeSec: 0,
    totalDuration: 0,
    startedAt: Date.now(),
    finishedAt: 0,
    lastEmitAt: 0,
    proc: null,
    error: '',
    emit: emit || null,
    needsBsf: /\.(m3u8|ts)(\?|#|$)/i.test(String(sourceUrl || '')),
    // Range probes (see probeSize / probeOpenRange): exact byte sizes and
    // whether the server accepts open-ended ranges, so runJob only sends a
    // bounded Range override when the default open-ended one is rejected.
    sourceProbe: null,
    audioProbe: null,
    sourceOpen: null,
    audioOpen: null,
    // Enforced limits: real output bytes watched by the size watchdog.
    outputBytes: 0,
    sizeTimer: null,
    timeoutTimer: null,
    proxyUrl: null,
  };
  jobs.set(k, job);

  (async () => {
    try {
      // Connection-time SSRF filter for ffmpeg/ffprobe (null when disabled).
      job.proxyUrl = await egressProxy.start();
      // Probe range behaviour + exact sizes of both inputs first (parallel
      // 1-byte / headers-only GETs), then probe duration/codec with the
      // resulting range override already in hand.
      const [sourceProbe, sourceOpen, audioProbe, audioOpen] = await Promise.all([
        probeSize(sourceUrl, job.referer),
        probeOpenRange(sourceUrl, job.referer),
        job.audioUrl ? probeSize(job.audioUrl, job.referer) : Promise.resolve(null),
        job.audioUrl ? probeOpenRange(job.audioUrl, job.referer) : Promise.resolve(null),
      ]);
      job.sourceProbe = sourceProbe;
      job.audioProbe = audioProbe;
      job.sourceOpen = sourceOpen;
      job.audioOpen = audioOpen;
      const probe = await probeSource(sourceUrl, job.referer, undefined, boundedRange(sourceProbe, sourceOpen));
      const cur = jobs.get(k);
      if (cur !== job) return; // replaced
      if (probe.blocked) {
        fail(job, 'Blocked source: ' + probe.blocked);
        return;
      }
      if (probe.duration > config.maxMuxDurationSec) {
        fail(job, 'Video exceeds the maximum duration (' + config.maxMuxDurationSec + 's)');
        return;
      }
      if (probe.duration > 0) job.totalDuration = probe.duration;
      job.state = 'running';
      job.phase = 'Processing…';
      runJob(job);
    } catch (err) {
      // Any async setup failure must still end the job — otherwise it stays
      // "analyzing" forever and holds a concurrency slot.
      const cur = jobs.get(k);
      if (cur === job) {
        logger.error('mux_setup_failed', { message: err && err.message ? String(err.message).slice(0, 200) : 'unknown' });
        fail(job, 'Could not start the download: ' + (err && err.message ? err.message : 'unknown error'));
      }
    }
  })();

  return job;
}

function latestJobForUid(uid) {
  let latest = null;
  for (const job of jobs.values()) {
    if (job.uid !== uid) continue;
    if (!latest || job.startedAt > latest.startedAt) latest = job;
  }
  return latest;
}

/** Flush the current job state to a freshly-joined download:<uid> subscriber. */
function flush(uid, send) {
  const job = latestJobForUid(uid);
  if (!job) return;
  if (job.state === 'done') {
    // Only claim "done" while the file is still on disk — it may already have
    // been delivered and deleted. mux-proxy will start a fresh job in that
    // case, and its events reach the page.
    if (fileExists(job.outFile)) send('done', {});
  } else if (job.state === 'error') {
    send('error', { message: job.error || 'Download failed' });
  } else if (job.state === 'running' || job.state === 'analyzing') {
    send('progress', currentProgress(job));
  }
  // delivered/expired: stay silent (a fresh job will be started on mux-proxy).
}

/**
 * Called once the muxed file has been fully streamed to the client. Deletes it
 * immediately — user videos are never kept on disk.
 */
function markDelivered(uid, id) {
  const job = jobs.get(jobKey(uid, id));
  if (job) {
    deleteFile(job.outFile);
    job.state = 'delivered';
    job.deliveredAt = Date.now();
  } else {
    deleteFile(path.join(DOWNLOADS_DIR, uid + '_' + id + '.mp4'));
  }
  storage.invalidate();
}

/** Wipe the downloads directory (called at startup: nothing survives restarts). */
function purge() {
  let entries;
  try {
    fs.mkdirSync(DOWNLOADS_DIR, { recursive: true });
    entries = fs.readdirSync(DOWNLOADS_DIR, { withFileTypes: true });
  } catch (_) {
    return;
  }
  for (const e of entries) {
    const p = path.join(DOWNLOADS_DIR, e.name);
    try {
      if (e.isDirectory()) fs.rmSync(p, { recursive: true, force: true });
      else fs.unlinkSync(p);
    } catch (_) {}
  }
  storage.invalidate();
}

/** Periodically delete undelivered output (safety net for abandoned jobs). */
function sweep() {
  const now = Date.now();
  for (const job of jobs.values()) {
    if (job.state === 'done' && now - job.finishedAt > JOB_TTL_MS) {
      deleteFile(job.outFile);
      job.state = 'expired';
    }
  }
  let entries;
  try {
    entries = fs.readdirSync(DOWNLOADS_DIR, { withFileTypes: true });
  } catch (_) {
    return;
  }
  const known = new Set();
  for (const job of jobs.values()) known.add(path.basename(job.outFile));
  let removed = false;
  for (const e of entries) {
    if (!e.isFile() || known.has(e.name)) continue;
    const p = path.join(DOWNLOADS_DIR, e.name);
    try {
      if (now - fs.statSync(p).mtimeMs > JOB_TTL_MS) {
        deleteFile(p);
        removed = true;
      }
    } catch (_) {}
  }
  if (removed) storage.invalidate();
}

function startSweep() {
  const t = setInterval(sweep, SWEEP_MS);
  if (t.unref) t.unref();
}

/** Path to the muxed file if it exists (job done OR left over from a restart). */
function getOutFile(uid, id) {
  const job = jobs.get(jobKey(uid, id));
  if (job && job.state === 'done') return job.outFile;
  const p = path.join(DOWNLOADS_DIR, uid + '_' + id + '.mp4');
  try {
    if (fs.statSync(p).size > 0) return p;
  } catch (_) {}
  return null;
}

function jobStatus(uid, id) {
  const job = jobs.get(jobKey(uid, id));
  if (!job) return 'none';
  return job.state;
}

module.exports = {
  DOWNLOADS_DIR,
  start,
  flush,
  getOutFile,
  jobStatus,
  latestJobForUid,
  markDelivered,
  purge,
  startSweep,
  probeSource,
  activeJobCount,
  jobFor: (uid, id) => jobs.get(jobKey(uid, id)) || null,
};