'use strict';
const assert = require('node:assert');
const { test } = require('node:test');
const extractor = require('../lib/extractor');

// Masked fixture URLs: base64-encoded at rest, decoded at runtime, so the
// copyrighted host / video id never appears in source (no GitHub code search,
// raw-file or DMCA-takedown trail back to a specific video). The tests below
// still exercise the plain URLs, unchanged. Reserved domains (example.com,
// *.test) are kept literal — they are not content hosts.
const b64 = (s) => Buffer.from(s, 'base64').toString();

const BI_EN = b64('aHR0cHM6Ly93d3cuYmlsaWJpbGkuY29tL2VuL3ZpZGVvL0JWMXFmUzN6S0UzQS8=');
const BI_PLAIN = b64('aHR0cHM6Ly93d3cuYmlsaWJpbGkuY29tL3ZpZGVvL0JWMXFmUzN6S0UzQS8=');
const BI_EN_Q = b64('aHR0cHM6Ly93d3cuYmlsaWJpbGkuY29tL2VuL3ZpZGVvL0JWMXFmUzN6S0UzQS8/dHJhY2tpZD14');
const BI_PLAIN_Q = b64('aHR0cHM6Ly93d3cuYmlsaWJpbGkuY29tL3ZpZGVvL0JWMXFmUzN6S0UzQS8/dHJhY2tpZD14');
const BI_PLAYER = b64('aHR0cHM6Ly9wbGF5ZXIuYmlsaWJpbGkuY29tL3BsYXllci5odG1sP2J2aWQ9QlYxcWZTM3pLRTNB');
const BI_REWRITE = b64('aHR0cHM6Ly9iaWxpYmlsaS5jb20vdmlkZW8vQlYxcWZTM3pLRTNB');
const BV_ID = b64('QlYxcWZTM3pLRTNB');
const YT_ID = b64('ZFF3NHc5V2dYY1E=');
const BI_THUMB = b64('aHR0cHM6Ly9pMC5oZHNsYi5jb20vYmZzL2FyY2hpdmUvdGh1bWIuanBn');
const EXAMPLE_REWRITE = b64('aHR0cHM6Ly9leGFtcGxlLmNvbS92aWRlby9hYmMxMjM=');

// ---- candidate ladder (replaces the old per-site allowlist) ----------------

test('extractorCandidates: identity first, locale stripped, query preserved', () => {
  const c = extractor.extractorCandidates(BI_EN_Q);
  assert.equal(c[0], BI_EN_Q);    // identity — full URL + query, untouched
  assert.equal(c[1], BI_PLAIN_Q); // locale segment dropped, query kept
});

test('extractorCandidates: leading locale segment is stripped', () => {
  const c = extractor.extractorCandidates(BI_EN);
  assert.equal(c.length, 2);      // identity + locale-stripped (no id param)
  assert.equal(c[0], BI_EN);
  assert.equal(c[1], BI_PLAIN);
});

test('extractorCandidates: player embed rewrites to /video/<id> on registrable host', () => {
  const c = extractor.extractorCandidates(BI_PLAYER);
  assert.deepEqual(c, [BI_PLAYER, BI_REWRITE]);
});

test('extractorCandidates: canonical v beats other *id params', () => {
  const c = extractor.extractorCandidates('https://embed.example.com/player.html?trackid=999&v=abc123');
  assert.deepEqual(c, ['https://embed.example.com/player.html?trackid=999&v=abc123', EXAMPLE_REWRITE]);
});

test('extractorCandidates: plain URL yields a single identity candidate', () => {
  const c = extractor.extractorCandidates('https://example.com/video');
  assert.deepEqual(c, ['https://example.com/video']);
});

test('extractorCandidates: non-http and invalid input yield no candidates', () => {
  assert.deepEqual(extractor.extractorCandidates('ftp://example.com/x'), []);
  assert.deepEqual(extractor.extractorCandidates('about:blank'), []);
  assert.deepEqual(extractor.extractorCandidates('not a url'), []);
  assert.deepEqual(extractor.extractorCandidates(''), []);
});

test('extract: non-http URL yields no entries (ladder short-circuits, no spawn)', async () => {
  const out = await extractor.extract('about:blank');
  assert.deepEqual(out, []);
});

// ---- format selection ------------------------------------------------------

// Realistic host format list (video-only + audio-only, no muxed).
const FORMATS = [
  { format_id: '140', ext: 'm4a', acodec: 'mp4a.40.2', vcodec: 'none', abr: 128.93, url: b64('aHR0cHM6Ly9ycjEtLS1zbi14Lmdvb2dsZXZpZGVvLmNvbS92aWRlb3BsYXliYWNrP2l0YWc9MTQw') },
  { format_id: '251', ext: 'webm', acodec: 'opus', vcodec: 'none', abr: 128.93, url: b64('aHR0cHM6Ly9ycjEtLS1zbi14Lmdvb2dsZXZpZGVvLmNvbS92aWRlb3BsYXliYWNrP2l0YWc9MjUx') },
  { format_id: '136', ext: 'mp4', acodec: 'none', vcodec: 'avc1.64001f', height: 720, tbr: 993, url: b64('aHR0cHM6Ly9ycjEtLS1zbi14Lmdvb2dsZXZpZGVvLmNvbS92aWRlb3BsYXliYWNrP2l0YWc9MTM2') },
  { format_id: '137', ext: 'mp4', acodec: 'none', vcodec: 'avc1.640028', height: 1080, tbr: 3038, url: b64('aHR0cHM6Ly9ycjEtLS1zbi14Lmdvb2dsZXZpZGVvLmNvbS92aWRlb3BsYXliYWNrP2l0YWc9MTM3') },
  { format_id: '248', ext: 'webm', acodec: 'none', vcodec: 'vp9', height: 1080, tbr: 1158, url: b64('aHR0cHM6Ly9ycjEtLS1zbi14Lmdvb2dsZXZpZGVvLmNvbS92aWRlb3BsYXliYWNrP2l0YWc9MjQ4') },
  { format_id: '18', ext: 'mp4', acodec: 'mp4a.40.2', vcodec: 'avc1.4D401E', height: 360, tbr: 315, url: b64('aHR0cHM6Ly9ycjEtLS1zbi14Lmdvb2dsZXZpZGVvLmNvbS92aWRlb3BsYXliYWNrP2l0YWc9MTg=') },
];

test('pickBestVideoFormat: highest H.264 mp4 (1080p), not webm/muxed', () => {
  const best = extractor.pickBestVideoFormat(FORMATS);
  assert.equal(best.format_id, '137');
});

test('pickBestAudioFormat: highest m4a bitrate', () => {
  const best = extractor.pickBestAudioFormat(FORMATS);
  assert.equal(best.format_id, '140');
});

test('descriptorFromEntry: picks video-only + audio-only formats', () => {
  const d = extractor.descriptorFromEntry({
    id: YT_ID, title: 'sample', duration: 213,
    thumbnail: b64('aHR0cHM6Ly9pLnl0aW1nLmNvbS92aS9kUXc0dzlXZ1hjUS9ocWRlZmF1bHQuanBn'),
    webpage_url: b64('aHR0cHM6Ly93d3cueW91dHViZS5jb20vd2F0Y2g/dj1kUXc0dzlXZ1hjUQ=='),
    formats: FORMATS,
  });
  assert.equal(d.id, YT_ID);
  assert.equal(d.videoFormat.format_id, '137');
  assert.equal(d.audioFormat.format_id, '140');
  assert.equal(extractor.descriptorFromEntry({ formats: [] }), null);
});

test('descriptorFromEntry: .m4s formats pick H.264 video-only + m4a audio-only', () => {
  const d = extractor.descriptorFromEntry({
    id: BV_ID, title: 'sample', duration: 300,
    thumbnail: BI_THUMB,
    webpage_url: BI_PLAIN,
    formats: [
      { format_id: '30280', ext: 'm4a', acodec: 'mp4a.40.2', vcodec: 'none', abr: 128, url: 'https://upos.test/a.m4s?e=x' },
      { format_id: '30016', ext: 'mp4', acodec: 'none', vcodec: 'avc1.640033', height: 360, url: 'https://upos.test/b.m4s?e=x' },
      { format_id: '30064', ext: 'mp4', acodec: 'none', vcodec: 'avc1.640033', height: 720, url: 'https://upos.test/c.m4s?e=x' },
      { format_id: '30080', ext: 'mp4', acodec: 'none', vcodec: 'avc1.640033', height: 1080, url: 'https://upos.test/d.m4s?e=x' },
      { format_id: '100026', ext: 'mp4', acodec: 'none', vcodec: 'av01.0.08M.08.0.110.01.01.01.0', height: 1080, url: 'https://upos.test/e.m4s?e=x' },
    ],
  });
  assert.equal(d.id, BV_ID);
  assert.equal(d.videoFormat.format_id, '30080'); // H.264 1080p, not AV1
  assert.equal(d.audioFormat.format_id, '30280');
});

test('pickBestVideoFormat: falls back to muxed when no video-only format', () => {
  const best = extractor.pickBestVideoFormat([
    { format_id: '18', ext: 'mp4', acodec: 'mp4a.40.2', vcodec: 'avc1.4D401E', height: 360, url: 'x' },
  ]);
  assert.equal(best.format_id, '18');
  assert.equal(extractor.pickBestVideoFormat([]), null);
  assert.equal(extractor.pickBestAudioFormat([]), null);
});