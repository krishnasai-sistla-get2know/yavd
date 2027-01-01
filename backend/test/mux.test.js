'use strict';
// Fixture mux test: serve backend/fixtures/clip.mp4 over a local HTTP
// server and mux it with ffmpeg. Requires ffmpeg + ALLOW_PRIVATE_URLS=1
// (local fixture only). These are required integration tests: they FAIL
// (not skip) when ffmpeg/ffprobe are missing, so CI cannot silently pass
// without them (CI installs ffmpeg; local dev needs it on PATH).
process.env.ALLOW_PRIVATE_URLS = '1';
const { test } = require('node:test');
const assert = require('node:assert');
const { execSync } = require('child_process');
const fs = require('fs');
const http = require('http');
const path = require('path');

function hasFfmpeg() {
  try { execSync('ffmpeg -version', { stdio: 'ignore' }); return true; } catch (_) { return false; }
}

// Required integration test: fail loudly when the dependency is missing.
function requireFfmpeg() {
  assert.ok(hasFfmpeg(), 'ffmpeg/ffprobe must be installed — the mux integration tests are required, not optional');
}

test('mux fixture clip.mp4 end-to-end', async () => {
  requireFfmpeg();
  const mux = require('../mux');
  const clip = path.join(__dirname, '..', 'fixtures', 'clip.mp4');
  assert.ok(fs.existsSync(clip), 'fixture exists');
  const server = http.createServer((req, res) => {
    fs.createReadStream(clip).pipe(res);
  });
  await new Promise((r) => server.listen(0, r));
  const url = 'http://127.0.0.1:' + server.address().port + '/clip.mp4';
  const job = mux.start('testuid', 'testid', url, { estimate_size: 1000 }, () => {});
  // Wait for done/error (up to 60s).
  const deadline = Date.now() + 60000;
  while (job.state !== 'done' && job.state !== 'error' && Date.now() < deadline) {
    await new Promise((r) => setTimeout(r, 250));
  }
  server.close();
  assert.equal(job.state, 'done', 'job error: ' + (job.error || ''));
  assert.ok(fs.existsSync(job.outFile), 'output exists');
  assert.ok(fs.statSync(job.outFile).size > 0);
  mux.markDelivered('testuid', 'testid');
  assert.equal(fs.existsSync(job.outFile), false, 'delivered file is deleted');
});

test('mux video-only + audio-only inputs (host) merges into one mp4', async () => {
  requireFfmpeg();
  const mux = require('../mux');
  const clip = path.join(__dirname, '..', 'fixtures', 'clip.mp4');
  // Serve the same clip at two paths: the video input takes stream 0
  // (video) and the audio input takes stream 1 (audio) — same merge
  // shape yt-dlp's separate video/audio formats need.
  const server = http.createServer((req, res) => {
    fs.createReadStream(clip).pipe(res);
  });
  await new Promise((r) => server.listen(0, r));
  const base = 'http://127.0.0.1:' + server.address().port;
  const job = mux.start(
    'exuid', 'exid',
    base + '/video.mp4',
    { estimate_size: 1000, audio_url: base + '/audio.mp4' },
    () => {}
  );
  const deadline = Date.now() + 60000;
  while (job.state !== 'done' && job.state !== 'error' && Date.now() < deadline) {
    await new Promise((r) => setTimeout(r, 250));
  }
  server.close();
  assert.equal(job.state, 'done', 'job error: ' + (job.error || ''));
  assert.ok(fs.existsSync(job.outFile), 'output exists');
  // Output must carry both a video and an audio stream.
  const probe = execSync('ffprobe -v error -show_streams ' + job.outFile, { maxBuffer: 1024 * 1024 }).toString();
  assert.ok(probe.includes('codec_type=video'), 'has video stream');
  assert.ok(probe.includes('codec_type=audio'), 'has audio stream');
  mux.markDelivered('exuid', 'exid');
});

test('mux: hotlink CDN rejecting open ranges still muxes (UA + Referer + bounded Range)', async () => {
  requireFfmpeg();
  // Simulated hotlink CDN: requests without a browser UA or the page Referer
  // get 403; open-ended ranges get 403; bounded ranges get 206 with
  // Content-Range. Without per-input UA + bounded Range headers (ffmpeg's
  // default open-ended "Range: bytes=0-") the job fails with 403.
  const mux = require('../mux');
  const clip = path.join(__dirname, '..', 'fixtures', 'clip.mp4');
  assert.ok(fs.existsSync(clip), 'fixture exists');
  const server = http.createServer((req, res) => {
    const ua = String(req.headers['user-agent'] || '');
    const ref = String(req.headers.referer || '');
    if (!/Mozilla/i.test(ua) || ref.indexOf('page.test') === -1) {
      res.writeHead(403);
      return res.end('forbidden');
    }
    const st = fs.statSync(clip);
    const m = /^bytes=(\d+)-(\d+)$/.exec(String(req.headers.range || ''));
    if (!m) {
      res.writeHead(403); // open-ended or missing range
      return res.end('bounded range required');
    }
    const s = Number(m[1]);
    const e = Math.min(Number(m[2]), st.size - 1);
    if (s > st.size - 1) {
      res.writeHead(416);
      return res.end();
    }
    res.writeHead(206, {
      'content-type': 'video/mp4', 'content-length': e - s + 1,
      'content-range': 'bytes ' + s + '-' + e + '/' + st.size, 'accept-ranges': 'bytes',
    });
    fs.createReadStream(clip, { start: s, end: e }).pipe(res);
  });
  await new Promise((r) => server.listen(0, r));
  const base = 'http://127.0.0.1:' + server.address().port;
  const job = mux.start(
    'cdnuid', 'cdnid',
    base + '/video.mp4',
    { estimate_size: 1000, audio_url: base + '/audio.mp4', referer: 'https://page.test/watch' },
    () => {}
  );
  const deadline = Date.now() + 60000;
  while (job.state !== 'done' && job.state !== 'error' && Date.now() < deadline) {
    await new Promise((r) => setTimeout(r, 250));
  }
  server.close();
  assert.equal(job.state, 'done', 'job error: ' + (job.error || ''));
  assert.ok(fs.existsSync(job.outFile), 'output exists');
  const probe = execSync('ffprobe -v error -show_streams ' + job.outFile, { maxBuffer: 1024 * 1024 }).toString();
  assert.ok(probe.includes('codec_type=video'), 'has video stream');
  assert.ok(probe.includes('codec_type=audio'), 'has audio stream');
  mux.markDelivered('cdnuid', 'cdnid');
});

test('mux: server accepting open ranges but truncating bounded-range bodies still muxes', async () => {
  requireFfmpeg();
  // Simulates a server that answers the open-ended range (ffmpeg's default)
  // with the full body and the 1-byte size probe with a full Content-Range,
  // but truncates the body of any request with an explicit bounded range end
  // — ffmpeg/ffprobe choke on those ("moov atom not found"), so the mux must
  // not send an explicit range end to such a server.
  const mux = require('../mux');
  const clip = path.join(__dirname, '..', 'fixtures', 'clip.mp4');
  assert.ok(fs.existsSync(clip), 'fixture exists');
  const server = http.createServer((req, res) => {
    const st = fs.statSync(clip);
    const range = String(req.headers.range || '');
    if (range === 'bytes=0-0') {
      // Size probe: full Content-Range so the exact size is known.
      res.writeHead(206, {
        'content-type': 'video/mp4', 'content-length': 1,
        'content-range': 'bytes 0-0/' + st.size, 'accept-ranges': 'bytes',
      });
      return res.end('x');
    }
    const boundedEnd = /^bytes=0-(\d+)$/.exec(range);
    if (boundedEnd) {
      // Explicit bounded range end: announce the full length but close
      // early with a truncated body.
      res.writeHead(206, {
        'content-type': 'video/mp4', 'content-length': st.size,
        'content-range': 'bytes 0-' + boundedEnd[1] + '/' + st.size,
        'accept-ranges': 'bytes',
      });
      return fs.createReadStream(clip, { end: Math.floor(st.size / 2) }).pipe(res);
    }
    // Open-ended range (or none): full body.
    res.writeHead(200, { 'content-type': 'video/mp4', 'content-length': st.size, 'accept-ranges': 'bytes' });
    fs.createReadStream(clip).pipe(res);
  });
  await new Promise((r) => server.listen(0, r));
  const base = 'http://127.0.0.1:' + server.address().port;
  const job = mux.start('truncuid', 'truncid', base + '/clip.mp4', { estimate_size: 1000 }, () => {});
  const deadline = Date.now() + 60000;
  while (job.state !== 'done' && job.state !== 'error' && Date.now() < deadline) {
    await new Promise((r) => setTimeout(r, 250));
  }
  server.close();
  assert.equal(job.state, 'done', 'job error: ' + (job.error || ''));
  assert.ok(fs.existsSync(job.outFile), 'output exists');
  assert.ok(fs.statSync(job.outFile).size > 0);
  mux.markDelivered('truncuid', 'truncid');
});
