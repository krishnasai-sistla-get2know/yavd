'use strict';
// Browser smoke tests: load the real pages in Playwright Chromium against
// the real server and assert the load-order / session-bootstrap invariants
// that static checks cannot prove:
//   * home page: CDN-first loader (or vendored fallback) loads, Angular
//     un-cloaks, /api/me is tried then /api/session creates a session and
//     the server-issued uid lands in localStorage;
//   * download page: same-origin vendor bootstrap loads and the session
//     bootstrap runs before any mux call.
// Skips when Playwright Chromium is not installed (CI installs it).
process.env.PORT = '0';
process.env.PUBLIC_ORIGIN = 'http://localhost:8000';
process.env.DATA_DIR = require('fs').mkdtempSync(require('path').join(require('os').tmpdir(), 'yavd-browser-data-'));
process.env.DOWNLOADS_DIR = require('fs').mkdtempSync(require('path').join(require('os').tmpdir(), 'yavd-browser-dl-'));
process.env.ALLOW_PRIVATE_URLS = '1';

const { test, before, after } = require('node:test');
const assert = require('node:assert');
const fs = require('fs');
const path = require('path');

function chromiumInstalled() {
  try {
    const root = process.env.PLAYWRIGHT_BROWSERS_PATH || path.join(require('os').homedir(), '.cache', 'ms-playwright');
    return fs.existsSync(root) && fs.readdirSync(root).some((d) => d.startsWith('chromium'));
  } catch (_) { return false; }
}

const { server } = require('../server');
let base = '';

before(async () => {
  await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
  base = 'http://127.0.0.1:' + server.address().port;
});

after(() => {
  server.close();
  fs.rmSync(process.env.DATA_DIR, { recursive: true, force: true });
  fs.rmSync(process.env.DOWNLOADS_DIR, { recursive: true, force: true });
});

async function loadPage(page, url) {
  const requests = [];
  page.on('request', (r) => requests.push(r.url()));
  await page.goto(url);
  await page.waitForTimeout(4000);
  return requests;
}

test('home page loads, un-cloaks and bootstraps a server session', { skip: !chromiumInstalled(), timeout: 30000 }, async () => {
  const { chromium } = require('playwright');
  const browser = await chromium.launch({ headless: true, channel: 'chromium' });
  try {
    const page = await browser.newPage();
    const requests = await loadPage(page, base + '/');
    assert.equal(await page.title(), 'YAVD — Yet Another Video Downloader');
    assert.equal(await page.evaluate(() => document.body.getAttribute('ng-cloak')), null, 'Angular must un-cloak the page');
    assert.equal(await page.evaluate(() => document.getElementById('vf-lib-error').hidden), true,
      'loader error banner must stay hidden when libraries load');
    const uid = await page.evaluate(() => localStorage.getItem('video_downloader:uid'));
    assert.ok(uid, 'session bootstrap must store the server-issued uid');
    assert.ok(requests.some((u) => u.endsWith('/api/me')), '/api/me must be tried first');
    assert.ok(requests.some((u) => u.endsWith('/api/session')), '/api/session must create a session on 401');
    assert.ok(requests.indexOf(requests.find((u) => u.endsWith('/api/me'))) < requests.indexOf(requests.find((u) => u.endsWith('/api/session'))),
      '/api/me must precede /api/session');
    assert.ok(requests.some((u) => u.includes('jquery') && (u.includes('cdnjs') || u.includes('vendor/'))),
      'jQuery must load from CDN or vendored fallback');
  } finally {
    await browser.close();
  }
});

test('download page bootstraps a session and shows the no-selection state', { skip: !chromiumInstalled(), timeout: 30000 }, async () => {
  const { chromium } = require('playwright');
  const browser = await chromium.launch({ headless: true, channel: 'chromium' });
  try {
    const page = await browser.newPage();
    const requests = await loadPage(page, base + '/download-mp4');
    const uid = await page.evaluate(() => localStorage.getItem('video_downloader:uid'));
    assert.ok(uid, 'download page must bootstrap a session');
    assert.ok(requests.some((u) => u.endsWith('/api/me')), '/api/me must be tried first');
    assert.ok(requests.some((u) => u.endsWith('/api/session')), '/api/session must create a session on 401');
    assert.ok(!requests.some((u) => u.includes('/api/mux-proxy')), 'no mux call without a selected video');
    assert.match(await page.evaluate(() => document.body.innerText), /No video selected/,
      'download page must show the no-selection state');
  } finally {
    await browser.close();
  }
});
