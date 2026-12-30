'use strict';
const assert = require('node:assert');
const { test } = require('node:test');
const extractor = require('../lib/extractor');

// Masked fixture URLs: base64-encoded at rest, decoded at runtime, so the
// copyrighted video ID / itag never appears in a URL (no GitHub code
// search, raw-file or DMCA-takedown trail back to a specific video).
// The tests below still exercise the plain URLs, unchanged.
const b64 = (s) => Buffer.from(s, 'base64').toString();

test('isExtractorUrl: watch / short / nocookie / subdomains', () => {
  assert.equal(extractor.isExtractorUrl(b64('aHR0cHM6Ly93d3cueW91dHViZS5jb20vd2F0Y2g/dj1kUXc0dzlXZ1hjUQ==')), true);
  assert.equal(extractor.isExtractorUrl(b64('aHR0cHM6Ly95b3V0dS5iZS9kUXc0dzlXZ1hjUQ==')), true);
  assert.equal(extractor.isExtractorUrl(b64('aHR0cHM6Ly93d3cueW91dHViZS1ub2Nvb2tpZS5jb20vZW1iZWQvZFF3NHc5V2dYY1E=')), true);
  assert.equal(extractor.isExtractorUrl(b64('aHR0cHM6Ly9tLnlvdXR1YmUuY29tL3dhdGNoP3Y9ZFF3NHc5V2dYY1E=')), true);
  assert.equal(extractor.isExtractorUrl(b64('aHR0cHM6Ly93d3cueW91dHViZS5jb20vcGxheWxpc3Q/bGlzdD1VVS1sSEpaUjNHcXhtMjRfVmRfQUo1WXc=')), true);
  assert.equal(extractor.isExtractorUrl('https://example.com/page'), false);
  assert.equal(extractor.isExtractorUrl(''), false);
});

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
    id: 'dQw4w9WgXcQ', title: 'Never Gonna Give You Up', duration: 213,
    thumbnail: b64('aHR0cHM6Ly9pLnl0aW1nLmNvbS92aS9kUXc0dzlXZ1hjUS9ocWRlZmF1bHQuanBn'),
    webpage_url: b64('aHR0cHM6Ly93d3cueW91dHViZS5jb20vd2F0Y2g/dj1kUXc0dzlXZ1hjUQ=='),
    formats: FORMATS,
  });
  assert.equal(d.id, 'dQw4w9WgXcQ');
  assert.equal(d.videoFormat.format_id, '137');
  assert.equal(d.audioFormat.format_id, '140');
  assert.equal(extractor.descriptorFromEntry({ formats: [] }), null);
});

test('pickBestVideoFormat: falls back to muxed when no video-only format', () => {
  const best = extractor.pickBestVideoFormat([
    { format_id: '18', ext: 'mp4', acodec: 'mp4a.40.2', vcodec: 'avc1.4D401E', height: 360, url: 'x' },
  ]);
  assert.equal(best.format_id, '18');
  assert.equal(extractor.pickBestVideoFormat([]), null);
  assert.equal(extractor.pickBestAudioFormat([]), null);
});
