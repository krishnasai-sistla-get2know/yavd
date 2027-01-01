'use strict';
// Integration tests for the HTTP surface: session bootstrap, mandatory
// authorization on every video/mux/stream/storage route, static serving and
// health. Runs the real server on an ephemeral port with temp data dirs.

process.env.PORT = '0'; // ephemeral port
process.env.PUBLIC_ORIGIN = 'http://localhost:8000';
process.env.DATA_DIR = require('fs').mkdtempSync(require('path').join(require('os').tmpdir(), 'yavd-data-'));
process.env.DOWNLOADS_DIR = require('fs').mkdtempSync(require('path').join(require('os').tmpdir(), 'yavd-dl-'));
process.env.ALLOW_PRIVATE_URLS = '1'; // fixture-friendly; auth is unaffected

const { test, before, after } = require('node:test');
const assert = require('node:assert');
const http = require('http');
const fs = require('fs');
const path = require('path');

const { server } = require('../server');
const store = require('../lib/store');
const config = require('../lib/config');

let base = '';
let cookie = '';

function request(pathname, opts = {}) {
  const url = base + pathname;
  const headers = Object.assign({}, opts.headers);
  if (cookie && !opts.noCookie) headers.cookie = cookie;
  return fetch(url, { method: opts.method || 'GET', headers, body: opts.body });
}

function saveCookie(res) {
  const set = res.headers.getSetCookie ? res.headers.getSetCookie() : [res.headers.get('set-cookie')].filter(Boolean);
  const first = set.find((c) => /^yavd_session=/.test(c));
  if (first) cookie = first.split(';')[0];
}

before(async () => {
  await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
  base = 'http://127.0.0.1:' + server.address().port;
});

after(() => {
  server.close();
  fs.rmSync(config.DATA_DIR, { recursive: true, force: true });
  fs.rmSync(config.DOWNLOADS_DIR, { recursive: true, force: true });
});

test('session bootstrap issues a random uid, a token and an HttpOnly cookie', async () => {
  const res = await request('/api/session', { method: 'POST', noCookie: true });
  assert.equal(res.status, 200);
  const body = await res.json();
  assert.equal(body.status, 'ok');
  assert.ok(/^[A-Za-z0-9_-]{1,64}$/.test(body.data.uid), 'uid is URL/token safe');
  assert.equal(body.data.token.split('.').length, 3);
  saveCookie(res);
  const raw = res.headers.get('set-cookie') || '';
  assert.match(raw, /HttpOnly/i);
  assert.match(raw, /SameSite=Strict/i);
  assert.ok(cookie, 'cookie captured');
});

test('uids are not guessable: two sessions differ and are not Math.random-shaped', async () => {
  const a = await (await request('/api/session', { method: 'POST', noCookie: true })).json();
  const b = await (await request('/api/session', { method: 'POST', noCookie: true })).json();
  assert.notEqual(a.data.uid, b.data.uid);
  // 16 base64url chars = 96 bits of entropy, not a 32-hex Math.random string.
  assert.equal(a.data.uid.length, 16);
});

test('video / mux / stream / storage routes require a session', async () => {
  const uid = store.isValidUid('someone-else') ? 'someone-else' : 'x';
  for (const p of [
    '/api/video/' + uid + '/v1',
    '/api/video-stream/' + uid + '/v1',
    '/api/mux-proxy/' + uid + '/v1',
    '/api/mux-stream/' + uid + '/v1',
    '/api/storage',
    '/api/folders',
    '/api/me',
  ]) {
    const res = await fetch(base + p); // no cookie, no token
    assert.equal(res.status, 401, p + ' must require a session');
    const body = await res.json();
    assert.equal(body.status, 'error');
  }
});

test('a session for one uid cannot read another uid\'s videos', async () => {
  // Fresh session for "alice" (uid from the bootstrap), then ask for "bob".
  const res = await request('/api/session', { method: 'POST' });
  saveCookie(res);
  const body = await res.json();
  const mine = body.data.uid;
  const other = mine === 'bob' ? 'alice' : 'bob';
  const denied = await fetch(base + '/api/video/' + other + '/v1');
  assert.equal(denied.status, 401);
  const own = await request('/api/video/' + mine + '/v1');
  assert.equal(own.status, 404, 'own uid is reachable (video not registered)');
});

test('registered videos are returned to their owning session', async () => {
  const res = await request('/api/session', { method: 'POST' });
  saveCookie(res);
  const uid = (await res.json()).data.uid;
  store.register(uid, { id: 'vid1', url: 'https://example.com/a.mp4', title: 'A' });
  const got = await request('/api/video/' + uid + '/vid1');
  assert.equal(got.status, 200);
  const body = await got.json();
  assert.equal(body.data.video.id, 'vid1');
  // A different uid's session cannot see it.
  const other = await request('/api/video/' + uid + '/vid1', {
    noCookie: true,
    headers: { cookie: 'yavd_session=' + require('../lib/auth').issueToken('otheruid') },
  });
  assert.equal(other.status, 401);
});

test('health is public and reports storage + job state', async () => {
  const res = await fetch(base + '/api/health');
  assert.equal(res.status, 200);
  const body = await res.json();
  assert.equal(body.ok, true);
  assert.ok(Number.isFinite(body.storage.used_bytes));
  assert.equal(body.storage.limit_bytes, config.storageLimitBytes);
});

test('assign-worker reports the access origin (Host / X-Forwarded-*) so the WS cookie matches', async () => {
  // The WS URL is built from this response; it must be the origin the user
  // actually accessed, or the session cookie (which lives on that origin) is
  // not sent with the WS handshake and JOIN fails with "Sign in required".
  const get = (headers) =>
    new Promise((resolve, reject) => {
      http.get(base + '/api/assign-worker', { headers }, (res) => {
        let body = '';
        res.on('data', (c) => (body += c));
        res.on('end', () => resolve({ status: res.statusCode, body }));
      }).on('error', reject);
    });
  const port = server.address().port;
  // Host header only: the scheme falls back to PUBLIC_ORIGIN's (http).
  let r = await get({ host: '127.0.0.1:' + port });
  assert.equal(r.status, 200);
  assert.equal(r.body, 'http://127.0.0.1:' + port);
  // X-Forwarded-Proto wins for the scheme (TLS-terminating proxy).
  r = await get({ host: '127.0.0.1:' + port, 'x-forwarded-proto': 'https' });
  assert.equal(r.body, 'https://127.0.0.1:' + port);
  // X-Forwarded-Host wins over Host (an outer proxy in front of nginx).
  r = await get({ host: 'backend:8000', 'x-forwarded-host': 'videos.example.com' });
  assert.equal(r.body, 'http://videos.example.com');
  // Unusable Host (path/query) falls back to PUBLIC_ORIGIN.
  r = await get({ host: 'evil.example.com/path?x=1' });
  assert.equal(r.body, config.PUBLIC_ORIGIN);
  // IPv6 loopback host is accepted.
  r = await get({ host: '[::1]:' + port });
  assert.equal(r.body, 'http://[::1]:' + port);
});

test('storage reports the enforced limit and never a negative allowance', async () => {
  const res = await request('/api/storage');
  const body = await res.json();
  assert.equal(body.data.limit_bytes, config.storageLimitBytes);
  assert.ok(body.data.available_bytes >= 0);
});

test('the removed /api/session-token endpoint no longer issues tokens for any uid', async () => {
  const res = await fetch(base + '/api/session-token?uid=victim');
  assert.equal(res.status, 404);
});

test('static serving: no immutable cache on unversioned assets, HTML no-cache', async () => {
  const res = await fetch(base + '/js/disk.js');
  assert.equal(res.status, 200);
  const cc = res.headers.get('cache-control') || '';
  assert.doesNotMatch(cc, /immutable/, 'assets must not be cached immutably');
  assert.match(cc, /max-age=\d+/);
  assert.ok(res.headers.get('etag'), 'assets carry an ETag for revalidation');
  const html = await fetch(base + '/');
  assert.equal(html.headers.get('cache-control'), 'no-cache');
});

test('static serving blocks backend internals and dotfiles', async () => {
  for (const p of ['/backend/server.js', '/data/videos.json', '/.git/config', '/../backend/server.js']) {
    const res = await fetch(base + p, { redirect: 'manual' });
    assert.ok(res.status === 404 || res.status === 403, p + ' must not be served');
  }
});

test('unknown API routes 404 and non-GET on pages is rejected', async () => {
  const res = await fetch(base + '/api/nope');
  assert.equal(res.status, 404);
  const bad = await fetch(base + '/download-mp4', { method: 'POST' });
  assert.equal(bad.status, 405);
});

test('request bodies are capped', async () => {
  const res = await request('/api/stat/' + 'uid' + '/click', {
    method: 'POST',
    body: 'x'.repeat(config.maxBodyBytes + 10),
  });
  assert.ok(res.status >= 400, 'oversized body must not be accepted silently');
});
