'use strict';
// lib/egressProxy: connection-time SSRF filter for child processes.
// Runs with the SSRF guard ON (default) so private targets must be refused.

const { test, before, after } = require('node:test');
const assert = require('node:assert');
const net = require('net');
const http = require('http');

const proxy = require('../lib/egressProxy');
const config = require('../lib/config');

let proxyUrl;
let echoServer;
let echoPort;

before(async () => {
  proxyUrl = await proxy.start();
  assert.ok(proxyUrl, 'proxy starts when EGRESS_PROXY is not 0');
  echoServer = http.createServer((req, res) => {
    res.writeHead(200, { 'content-type': 'text/plain' });
    res.end('echo:' + req.url);
  });
  await new Promise((resolve) => echoServer.listen(0, '127.0.0.1', resolve));
  echoPort = echoServer.address().port;
});

after(async () => {
  echoServer.close();
  await proxy.stop();
});

test('the proxy listens on loopback only', () => {
  const url = new URL(proxyUrl);
  assert.ok(url.hostname === '127.0.0.1' || url.hostname === 'localhost', 'loopback only');
});

test('targets are validated before a tunnel is opened', async () => {
  await assert.rejects(proxy.assertTarget('127.0.0.1', 443), /private/);
  await assert.rejects(proxy.assertTarget('localhost', 443), /private/);
  await assert.rejects(proxy.assertTarget('169.254.169.254', 80), /private/);
  await assert.rejects(proxy.assertTarget('10.0.0.5', 443), /private/);
  await assert.rejects(proxy.assertTarget('8.8.8.8', 22), /port/);
  await assert.rejects(proxy.assertTarget('8.8.8.8', 8080), /port/);
  // Public web ports are fine (IP literals need no DNS).
  await proxy.assertTarget('8.8.8.8', 443);
  await proxy.assertTarget('93.184.216.34', 80);
});

test('CONNECT to a private target is refused with 403', async () => {
  const url = new URL(proxyUrl);
  await new Promise((resolve, reject) => {
    const socket = net.connect(Number(url.port), url.hostname, () => {
      socket.write('CONNECT 127.0.0.1:' + echoPort + ' HTTP/1.1\r\nHost: 127.0.0.1:' + echoPort + '\r\n\r\n');
    });
    let data = '';
    socket.on('data', (buf) => {
      data += buf.toString();
      if (data.includes('\r\n\r\n')) {
        socket.destroy();
        try {
          assert.match(data, /^HTTP\/1\.1 403/, 'private CONNECT must be refused');
          resolve();
        } catch (err) {
          reject(err);
        }
      }
    });
    socket.on('error', reject);
  });
});

test('absolute-form requests to a private target are refused', async () => {
  const res = await fetch(proxyUrl + '/http://127.0.0.1:' + echoPort + '/x').catch((e) => e);
  // fetch() itself refuses proxy-style absolute URLs, so drive it with http.
  const viaHttp = await new Promise((resolve) => {
    const req = http.get(
      { host: new URL(proxyUrl).hostname, port: Number(new URL(proxyUrl).port), path: 'http://127.0.0.1:' + echoPort + '/x', headers: { host: new URL(proxyUrl).host } },
      (r) => {
        r.resume();
        r.on('end', () => resolve(r.statusCode));
      }
    );
    req.on('error', () => resolve(0));
  });
  assert.ok(viaHttp === 403 || viaHttp === 0, 'private absolute-form request must not succeed (' + viaHttp + ')');
  void res;
});

test('the guard is off in fixture mode (ALLOW_PRIVATE_URLS)', () => {
  // config is read once at require time; this test file runs with the guard on.
  assert.equal(config.allowPrivateUrls, false);
  assert.equal(proxy.enabled(), process.env.EGRESS_PROXY !== '0');
});

// Fixture mode is a process-level env flag (config is frozen at require time),
// so it must be exercised in a child process: ALLOW_PRIVATE_URLS=1 has to allow
// private hosts AND non-web ports, end to end through the proxy — this is what
// keeps the local fixture mux/e2e flows working.
test('fixture mode allows private + non-web targets through the proxy', async () => {
  const { execFile } = require('node:child_process');
  const script = `
    const http = require('http');
    const proxy = require(${JSON.stringify(require.resolve('../lib/egressProxy'))});
    (async () => {
      // Private host on a non-web port must be allowed in fixture mode.
      await proxy.assertTarget('127.0.0.1', ${echoPort});
      await proxy.assertTarget('169.254.169.254', 22);
      const url = await proxy.start();
      const status = await new Promise((resolve) => {
        const u = new URL(url);
        const req = http.get(
          { host: u.hostname, port: Number(u.port), path: 'http://127.0.0.1:${echoPort}/fixture', headers: { host: u.host } },
          (r) => { r.resume(); r.on('end', () => resolve(r.statusCode)); }
        );
        req.on('error', () => resolve(0));
      });
      if (status !== 200) { console.log('FAIL proxy status ' + status); process.exit(1); }
      console.log('PASS');
      await proxy.stop();
    })().catch((e) => { console.log('FAIL ' + e.message); process.exit(1); });
  `;
  const out = await new Promise((resolve) => {
    execFile(process.execPath, ['-e', script], { env: Object.assign({}, process.env, { ALLOW_PRIVATE_URLS: '1' }) }, (_err, stdout) => resolve(stdout));
  });
  assert.match(out, /PASS/, 'fixture-mode child must allow private targets (output: ' + out.trim() + ')');
});
