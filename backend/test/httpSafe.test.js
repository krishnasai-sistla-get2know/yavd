'use strict';
// lib/httpSafe: the single safe outbound client. The SSRF module is replaced
// with a test double here (seeded into require.cache before httpSafe is
// loaded) so the redirect / pinning logic can be exercised against a local
// fixture server while still rejecting private redirect targets.

const { test } = require('node:test');
const assert = require('node:assert');
const http = require('http');
const fs = require('fs');

const urlSafetyPath = require.resolve('../lib/urlSafety');
const realUrlSafety = require('../lib/urlSafety');

// Test double: "public" for the fixture server (127.0.0.1), blocked for the
// addresses we want to prove are refused. `pinStrict` flips the connect-time
// classifier for the DNS-rebinding test.
const BLOCKED = /169\.254\.|10\.\d+\.|^localhost$/i;
let pinStrict = false;
const stub = Object.assign({}, realUrlSafety, {
  isPrivateHost: (h) => BLOCKED.test(String(h)),
  isPrivateIp: (ip) => (pinStrict ? /^127\./.test(String(ip)) : /^10\./.test(String(ip))),
  checkUrl: (u) => {
    let parsed;
    try {
      parsed = new URL(String(u));
    } catch (_) {
      return { ok: false, reason: 'invalid URL' };
    }
    if (!/^https?:$/.test(parsed.protocol)) return { ok: false, reason: 'only http/https' };
    if (BLOCKED.test(parsed.hostname)) return { ok: false, reason: 'blocked host' };
    return { ok: true };
  },
});
stub.assertPublicUrl = async (u) => {
  const check = stub.checkUrl(u);
  if (!check.ok) throw new Error(check.reason);
  return new URL(String(u));
};
require.cache[urlSafetyPath] = { id: urlSafetyPath, filename: urlSafetyPath, loaded: true, exports: stub };

const httpSafe = require('../lib/httpSafe');

let server;
let base;
let hits = { metadata: 0 };

function startServer() {
  // Close any previous fixture server first: a lingering listening handle
  // keeps the test process's event loop alive and the suite never exits.
  if (server) {
    try {
      server.close();
    } catch (_) {}
  }
  server = http.createServer((req, res) => {
    if (req.url === '/to-metadata') {
      res.writeHead(302, { location: 'http://169.254.169.254/latest/meta-data/' });
      return res.end();
    }
    if (req.url === '/to-localhost') {
      res.writeHead(302, { location: 'http://localhost/secret' });
      return res.end();
    }
    if (req.url === '/loop') {
      res.writeHead(302, { location: '/loop' });
      return res.end();
    }
    if (req.url === '/big') {
      res.writeHead(200, { 'content-type': 'application/octet-stream' });
      const chunk = Buffer.alloc(64 * 1024, 1);
      let sent = 0;
      const iv = setInterval(() => {
        if (sent >= 2 * 1024 * 1024 || res.writableEnded) {
          clearInterval(iv);
          return res.end();
        }
        res.write(chunk);
        sent += chunk.length;
      }, 1);
      return;
    }
    if (req.url === '/metadata') {
      hits.metadata += 1;
      res.writeHead(200);
      return res.end('secret');
    }
    res.writeHead(200, { 'content-type': 'text/plain' });
    res.end('ok');
  });
  return new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
}

test('a public URL is fetched through the safe client', async () => {
  await startServer();
  base = 'http://127.0.0.1:' + server.address().port;
  const res = await httpSafe.safeText(base + '/hello');
  assert.equal(res.status, 200);
  assert.equal(res.text, 'ok');
});

test('redirects are followed, and every hop is re-validated', async () => {
  // Redirect to a blocked host: rejected before the target is contacted.
  await assert.rejects(
    httpSafe.safeText(base + '/to-metadata'),
    (err) => /blocked/i.test(err.message)
  );
  assert.equal(hits.metadata, 0, 'the metadata host must never be contacted');
  await assert.rejects(httpSafe.safeText(base + '/to-localhost'), (err) => /blocked/i.test(err.message));
});

test('redirect loops are capped', async () => {
  await assert.rejects(httpSafe.safeText(base + '/loop'), (err) => /too many redirects/i.test(err.message));
});

test('response bodies are capped while streaming', async () => {
  await assert.rejects(
    httpSafe.safeText(base + '/big', { maxBytes: 128 * 1024, timeoutMs: 15000 }),
    (err) => err.code === 'EMAXBYTES' || /exceeded/.test(err.message)
  );
});

test('a finite maxBytes does not consume the response body (regression)', async () => {
  // Regression: safeRequest used to attach a 'data' listener when maxBytes was
  // finite, which flipped the response into flowing mode and consumed the body
  // before the caller's iterator attached — small bodies came back EMPTY (the
  // media passthrough then ended its response short of the declared
  // content-length and the client saw the socket aborted). The cap is enforced
  // at consumption time (readBody) instead; a finite cap must not lose bytes.
  await startServer();
  base = 'http://127.0.0.1:' + server.address().port;
  const res = await httpSafe.safeText(base + '/hello', { maxBytes: 4 * 1024 * 1024 });
  assert.equal(res.status, 200);
  assert.equal(res.text, 'ok');
  const buf = await httpSafe.safeBuffer(base + '/hello', { maxBytes: 1024 * 1024 });
  assert.equal(buf.buffer.toString(), 'ok');
  // A multi-chunk body under the cap still arrives in full.
  const big = await httpSafe.safeBuffer(base + '/big', { maxBytes: 8 * 1024 * 1024, timeoutMs: 15000 });
  assert.equal(big.buffer.length, 2 * 1024 * 1024);
});

test('the connection is pinned to a validated address (DNS rebinding)', async () => {
  // Simulate a resolver that answers "public" for the check and a private
  // address for the connect: the pinning lookup must refuse it.
  const dns = require('dns');
  const realLookup = dns.lookup;
  pinStrict = true;
  dns.lookup = (hostname, options, callback) => {
    if (typeof options === 'function') {
      callback = options;
      options = {};
    }
    if (hostname === 'rebind.test') return callback(null, [{ address: '127.0.0.1', family: 4 }]);
    return realLookup(hostname, options, callback);
  };
  try {
    await assert.rejects(
      httpSafe.safeText('http://rebind.test/x', { timeoutMs: 5000 }),
      (err) => err.code === 'EADDRBLOCKED' || /private/i.test(String(err.message))
    );
  } finally {
    dns.lookup = realLookup;
    pinStrict = false;
    server.close();
  }
});

test('hostname-based requests work through the custom lookup (both net callback forms)', async () => {
  // Regression: Node's autoSelectFamily (default on modern Node/Linux) calls
  // a custom lookup with the `all: true` ARRAY form; a lookup that always
  // answers the legacy (err, address, family) form makes net throw
  // ERR_INVALID_IP_ADDRESS for every hostname-based request. The tests above
  // use IP literals, which skip the lookup entirely — this one drives a real
  // hostname end to end. config is frozen at require time, so it runs in a
  // child process with ALLOW_PRIVATE_URLS=1 (fixture mode allows localhost).
  const { execFile } = require('node:child_process');
  const server = http.createServer((req, res) => {
    res.writeHead(200, { 'content-type': 'text/plain' });
    res.end('ok');
  });
  await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
  const port = server.address().port;
  const script = `
    const httpSafe = require(${JSON.stringify(require.resolve('../lib/httpSafe'))});
    httpSafe.safeText('http://localhost:${port}/x', { timeoutMs: 5000 })
      .then((r) => {
        if (r.status === 200 && r.text === 'ok') console.log('PASS');
        else { console.log('FAIL body ' + r.status + ' ' + r.text); process.exitCode = 1; }
      })
      .catch((e) => { console.log('FAIL ' + e.message); process.exitCode = 1; });
  `;
  const out = await new Promise((resolve) => {
    execFile(
      process.execPath,
      ['-e', script],
      { env: Object.assign({}, process.env, { ALLOW_PRIVATE_URLS: '1' }) },
      (_err, stdout) => resolve(stdout)
    );
  });
  server.close();
  assert.match(out, /PASS/, 'hostname-based safeText must succeed (output: ' + out.trim() + ')');
});
