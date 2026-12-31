'use strict';
const { test } = require('node:test');
const assert = require('node:assert');
const detect = require('../lib/detect');

test('classifyMedia: HLS / DASH / stream / null', () => {
  assert.equal(detect.classifyMedia('https://x.test/a.m3u8', ''), 'hls');
  assert.equal(detect.classifyMedia('https://x.test/a', 'application/vnd.apple.mpegurl'), 'hls');
  assert.equal(detect.classifyMedia('https://x.test/a.mpd', ''), 'dash');
  assert.equal(detect.classifyMedia('https://x.test/a', 'application/dash+xml'), 'dash');
  assert.equal(detect.classifyMedia('https://x.test/a.mp4', ''), 'stream');
  assert.equal(detect.classifyMedia('https://x.test/a', 'video/mp4'), 'stream');
  assert.equal(detect.classifyMedia('https://x.test/page', 'text/html'), null);
});

test('classifyMedia: Host stream response (vnd.yt-ump) is a stream', () => {
  // Base64-masked URL (decoded at runtime): no itag / video id in source,
  // so no copyrighted-video trail in the fixture.
  const url = Buffer.from('aHR0cHM6Ly9ycjEtLS1zbi1hYmMuZ29vZ2xldmlkZW8uY29tL3ZpZGVvcGxheWJhY2s/aXRhZz0xMzc=', 'base64').toString();
  assert.equal(detect.classifyMedia(url, 'application/vnd.yt-ump'), 'stream');
});

test('isSegmentUrl filters TS/M4S/VTT segments', () => {
  assert.equal(detect.isSegmentUrl('https://x.test/seg000.ts'), true);
  assert.equal(detect.isSegmentUrl('https://x.test/seg.m4s'), true);
  assert.equal(detect.isSegmentUrl('https://x.test/clip.mp4'), false);
});

test('parseHlsPlaylist: media playlist duration + segments', () => {
  const body = '#EXTM3U\n#EXTINF:10.0\nseg000.ts\n#EXTINF:5.5\nseg001.ts\n';
  const out = detect.parseHlsPlaylist(body, 'https://x.test/hls/clip.m3u8');
  assert.equal(out.isMaster, false);
  assert.equal(out.duration, 15.5);
  assert.equal(out.segments, 2);
  assert.deepEqual(out.segmentUrls, ['https://x.test/hls/seg000.ts', 'https://x.test/hls/seg001.ts']);
});

test('parseHlsPlaylist: master picks highest bandwidth variant', () => {
  const body = '#EXTM3U\n#EXT-X-STREAM-INF:BANDWIDTH=500000,RESOLUTION=640x360\nlow.m3u8\n#EXT-X-STREAM-INF:BANDWIDTH=2000000,RESOLUTION=1280x720\nhigh.m3u8\n';
  const out = detect.parseHlsPlaylist(body, 'https://x.test/master.m3u8');
  assert.equal(out.isMaster, true);
  assert.equal(out.bestVariantUrl, 'https://x.test/high.m3u8');
  assert.equal(out.bandwidth, 2000000);
  assert.equal(out.quality, '1280x720');
});

test('titleFromUrl rejects script/document filenames', () => {
  assert.equal(detect.titleFromUrl('https://x.test/remote_control.php?x=1'), '');
  assert.equal(detect.titleFromUrl('https://x.test/clip.mp4'), 'clip.mp4');
});
