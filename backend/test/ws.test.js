'use strict';
// WebSocket integration tests: session-bound JOINs, single-owner claim and
// Origin checking at upgrade.

process.env.PORT = '0';
process.env.PUBLIC_ORIGIN = 'http://localhost:8000';
process.env.DATA_DIR = require('fs').mkdtempSync(require('path').join(require('os').tmpdir(), 'yavd-ws-data-'));
process.env.DOWNLOADS_DIR = require('fs').mkdtempSync(require('path').join(require('os').tmpdir(), 'yavd-ws-dl-'));

const { test, before, after } = require('node:test');
const assert = require('node:assert');
const http = require('http');
const fs = require('fs');
const { WebSocket } = require('ws');

const auth = require('../lib/auth');
const store = require('../lib/store');
const wsServer = require('../lib/wsServer');

const browserWorkerStub = {
  sessions: new Map(),
  navigate: () => {},
  requestFrame: () => {},
  input: () => {},
  back: () => {},
  closeSession: async () => {},
  sessionCount: () => 0,
};
const muxStub = { flush: () => {}, latestJobForUid: () => null };

let server;
let base;
let ws;

function connect(opts = {}) {
  return new Promise((resolve, reject) => {
    const socket = new WebSocket(base.replace('http', 'ws') + '/adonis-ws', opts);
    const events = [];
    socket.addEventListener('message', (ev) => {
      try {
        events.push(JSON.parse(ev.data.toString()));
      } catch (_) {}
    });
    socket.addEventListener('open', () => resolve({ socket, events }));
    socket.addEventListener('error', (ev) => reject(ev.error || new Error('ws error')));
  });
}

function join(socket, topic, token) {
  socket.send(JSON.stringify({ t: 1, d: { topic, token } }));
}

function waitFor(events, predicate, timeoutMs = 3000) {
  return new Promise((resolve, reject) => {
    const started = Date.now();
    const tick = () => {
      const hit = events.find(predicate);
      if (hit) return resolve(hit);
      if (Date.now() - started > timeoutMs) return reject(new Error('timed out waiting for packet'));
      setTimeout(tick, 25);
    };
    tick();
  });
}

before(async () => {
  const wsSvc = wsServer.create({ browserWorker: browserWorkerStub, mux: muxStub, store });
  server = http.createServer();
  server.on('upgrade', (req, socket, head) => wsSvc.handleUpgrade(req, socket, head));
  await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
  base = 'http://127.0.0.1:' + server.address().port;
});

after(() => {
  if (ws && ws.readyState === 1) ws.close();
  server.close();
  fs.rmSync(process.env.DATA_DIR, { recursive: true, force: true });
  fs.rmSync(process.env.DOWNLOADS_DIR, { recursive: true, force: true });
});

test('JOIN without a session is refused', async () => {
  const { socket, events } = await connect();
  join(socket, 'browser:someuid');
  const err = await waitFor(events, (p) => p.t === 7 && p.d.event === 'error');
  assert.match(err.d.data.message, /Sign in required/);
  socket.close();
});

test('JOIN with a valid token for the topic uid is accepted', async () => {
  const session = auth.createSession();
  const { socket, events } = await connect();
  join(socket, 'browser:' + session.uid, session.token);
  const ack = await waitFor(events, (p) => p.t === 3);
  assert.equal(ack.d.topic, 'browser:' + session.uid);
  socket.close();
});

test('a token for another uid does not authorise the topic', async () => {
  const session = auth.createSession();
  const { socket, events } = await connect();
  join(socket, 'browser:victim', session.token);
  const err = await waitFor(events, (p) => p.t === 7 && p.d.event === 'error');
  assert.match(err.d.data.message, /Sign in required/);
  socket.close();
});

test('the upgrade session (cookie) authorises the JOIN without a packet token', async () => {
  const session = auth.createSession();
  const { socket, events } = await connect({ headers: { cookie: 'yavd_session=' + session.token } });
  join(socket, 'browser:' + session.uid);
  const ack = await waitFor(events, (p) => p.t === 3);
  assert.equal(ack.d.topic, 'browser:' + session.uid);
  socket.close();
});

test('invalid uids are refused before they reach any map', async () => {
  const session = auth.createSession();
  const { socket, events } = await connect({ headers: { cookie: 'yavd_session=' + session.token } });
  join(socket, 'browser:__proto__');
  const err = await waitFor(events, (p) => p.t === 7 && p.d.event === 'error');
  assert.match(err.d.data.message, /Sign in required/);
  assert.equal(Object.prototype.hasOwnProperty.call({}, '__proto__'), false);
  socket.close();
});

test('a second live socket cannot hijack an active browser session', async () => {
  const session = auth.createSession();
  const first = await connect({ headers: { cookie: 'yavd_session=' + session.token } });
  join(first.socket, 'browser:' + session.uid);
  await waitFor(first.events, (p) => p.t === 3);
  const second = await connect({ headers: { cookie: 'yavd_session=' + session.token } });
  join(second.socket, 'browser:' + session.uid);
  const err = await waitFor(second.events, (p) => p.t === 7 && p.d.event === 'error');
  assert.match(err.d.data.message, /already in use/);
  first.socket.close();
  second.socket.close();
});

test('upgrade Origin is checked against PUBLIC_ORIGIN / the request host', async () => {
  // Same-origin host header is accepted.
  const ok = await connect({ headers: { origin: 'http://127.0.0.1:' + server.address().port } });
  ok.socket.close();
  // A foreign origin is rejected (the handshake never completes).
  await assert.rejects(
    connect({ headers: { origin: 'https://evil.example' } }),
    (err) => !!err
  );
});
