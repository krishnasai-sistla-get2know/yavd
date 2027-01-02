'use strict';
// Checked-in frontend smoke tests (no browser required).
//
// These guard the invariants that used to be checked only in the Pages job
// (pushes to main) or by an ad-hoc harness in /tmp/opencode:
//   * first-party JS parses (node --check);
//   * the chained loader loads regenerator-runtime before Ws.browser before
//     disk, with CDN-first + vendored-fallback order and SRI hashes;
//   * session bootstrap happens before any WS connect / mux call;
//   * WS topics, detection persistence and the download flow keep the
//     expected localStorage keys and endpoints.
// Run from the repo root:  node --test scripts/frontend-smoke.test.js
// (also via `npm test` at the root, which then runs the backend suite).
const { test } = require('node:test');
const assert = require('node:assert');
const fs = require('fs');
const path = require('path');
const { spawnSync } = require('child_process');

const ROOT = path.join(__dirname, '..');
const read = (rel) => fs.readFileSync(path.join(ROOT, rel), 'utf8');

function indexOf(html, needle) {
  const idx = html.indexOf(needle);
  assert.notEqual(idx, -1, 'missing ' + needle + ' in frontend/index.html');
  return idx;
}

test('first-party frontend JS parses', () => {
  for (const rel of [
    'frontend/js/disk.js',
    'frontend/js/Ws.browser.js',
    'frontend/js/extension-handoff.js',
    'frontend/js/story-player.js',
    'scripts/build-assets.js',
    'scripts/inline-css.js',
  ]) {
    const result = spawnSync(process.execPath, ['--check', path.join(ROOT, rel)]);
    assert.equal(result.status, 0, rel + ' failed node --check: ' + result.stderr.toString());
  }
});

test('loader order: regenerator-runtime, then Ws.browser, then disk', () => {
  const html = read('frontend/index.html');
  assert.ok(indexOf(html, 'regenerator-runtime.min.js') < indexOf(html, 'Ws.browser.min.js'),
    'regenerator-runtime must load before Ws.browser (Ws needs regeneratorRuntime)');
  assert.ok(indexOf(html, 'Ws.browser.min.js') < indexOf(html, 'disk.min.js'),
    'Ws.browser must load before disk.js (disk depends on adonis.Ws)');
  assert.ok(indexOf(html, 'js/disk.min.js') > indexOf(html, 'vendor/angular.min.js'),
    'app scripts load only after the vendored/CDN library fallbacks');
});

test('CDN-first loader keeps SRI hashes and local vendor fallbacks', () => {
  const html = read('frontend/index.html');
  for (const [cdn, vendor] of [
    ['cdnjs.cloudflare.com/ajax/libs/jquery/', 'vendor/jquery.min.js'],
    ['cdnjs.cloudflare.com/ajax/libs/bootstrap/', 'vendor/bootstrap.bundle.min.js'],
    ['cdnjs.cloudflare.com/ajax/libs/angular.js/', 'vendor/angular.min.js'],
  ]) {
    assert.ok(html.includes(cdn), 'CDN-first URL for ' + vendor + ' is missing');
    assert.ok(html.includes("local: '" + vendor + "'"), 'vendored fallback ' + vendor + ' is missing');
    assert.ok(/sri: 'sha384-/.test(html), 'SRI hash missing for ' + vendor);
  }
  for (const vendor of ['vendor/jquery.min.js', 'vendor/bootstrap.bundle.min.js', 'vendor/angular.min.js']) {
    assert.ok(fs.existsSync(path.join(ROOT, 'frontend', vendor)), vendor + ' must exist');
  }
  assert.ok(html.includes('vf-lib-error'), 'loader must un-cloak and show #vf-lib-error if all copies fail');
});

test('session bootstrap precedes WS connect and subscribe', () => {
  const disk = read('frontend/js/disk.js');
  assert.ok(indexOf(disk, 'fetch("/api/me"') < indexOf(disk, 'fetch("/api/session"'),
    '/api/me must be tried before POST /api/session');
  assert.ok(indexOf(disk, 'fetch("/api/me"') < indexOf(disk, 'subscribe("browser:"'),
    'session bootstrap must happen before subscribing to browser:<uid>');
  assert.ok(indexOf(disk, 'fetch("/api/session"') < indexOf(disk, 'subscribe("browser:"'),
    'session creation must happen before subscribing to browser:<uid>');
  assert.ok(disk.includes('localStorage.setItem("video_downloader:uid"'),
    'bootstrap must persist the server-issued uid');
});

test('WS JOIN uses browser:<uid> and download:<uid> topics', () => {
  const disk = read('frontend/js/disk.js');
  assert.ok(disk.includes('subscribe("browser:"'), 'browser topic missing');
  assert.ok(read('backend/index.html').includes("subscribe('download:'"),
    'download topic missing in backend/index.html');
  const ws = read('frontend/js/Ws.browser.js');
  assert.ok(ws.includes('JOIN') || ws.includes('"join"') || ws.includes('join'),
    'Ws.browser should carry the JOIN packet shape');
});

test('detection persistence and download flow use the documented keys', () => {
  const disk = read('frontend/js/disk.js');
  assert.ok(disk.includes('localStorage.setItem("video_downloader:videos"'),
    'detected videos must be saved to video_downloader:videos');
  assert.ok(disk.includes('localStorage.getItem("video_downloader:videos"'),
    'detected videos must be loaded from video_downloader:videos');
  assert.ok(disk.includes('localStorage.setItem("video_downloader:download"'),
    'downloadVideo must record the download id');
  assert.ok(disk.includes('/download-mp4') || disk.includes('download-mp4'),
    'download flow must navigate to the download page');
});

test('download page bootstraps a session before calling mux-proxy', () => {
  const page = read('backend/index.html');
  assert.ok(page.includes('/api/me'), 'download page must try /api/me first');
  assert.ok(page.includes('/api/session'), 'download page must create a session on 401');
  // Execution order (not definition order): the boot section calls
  // ensureSession() and only then bootWithSession(), which starts the mux job.
  const boot = page.slice(page.indexOf('// ---- boot'));
  assert.ok(boot.includes('ensureSession()'), 'boot must call ensureSession()');
  assert.ok(boot.indexOf('ensureSession()') < boot.indexOf('bootWithSession()'),
    'session bootstrap must run before bootWithSession()/mux-proxy');
  assert.ok(page.includes('/api/mux-stream'), 'download page must redirect to /api/mux-stream');
  assert.ok(page.includes('video_downloader:download'), 'download page must read the download id');
});

test('inline-CSS markers and generated-CSS sources are present', () => {
  for (const page of ['frontend/index.html', 'backend/index.html']) {
    const text = read(page);
    assert.ok(text.includes('/* INLINE_CSS:BEGIN */'), page + ' missing BEGIN marker');
    assert.ok(text.includes('/* INLINE_CSS:END */'), page + ' missing END marker');
  }
  assert.ok(fs.existsSync(path.join(ROOT, 'frontend', 'css', 'icons.css')), 'icons.css missing');
  assert.ok(fs.existsSync(path.join(ROOT, 'frontend', 'css', 'app.css')), 'app.css missing');
});
