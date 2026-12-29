'use strict';
// Fixture mux test: serve backend/fixtures/clip.mp4 over a local HTTP
// server and mux it with ffmpeg. Requires ffmpeg + ALLOW_PRIVATE_URLS=1
// (local fixture only). Skips when ffmpeg is unavailable.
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

test('mux fixture clip.mp4 end-to-end', { skip: !hasFfmpeg() }, async () => {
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
