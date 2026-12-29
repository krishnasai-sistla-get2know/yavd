'use strict';
process.env.ALLOW_PRIVATE_URLS = '0'; // guard must be ON for these assertions
const { test } = require('node:test');
const assert = require('node:assert');
const urlSafety = require('../lib/urlSafety');

test('blocks private/loopback/link-local/metadata hosts', () => {
  for (const u of [
    'http://127.0.0.1:8000/x', 'http://localhost/x', 'http://10.0.0.1/x',
    'http://192.168.1.1/x', 'http://172.16.0.5/x', 'http://169.254.169.254/latest/meta-data',
    'http://[::1]/x', 'https://metadata.google.internal/x', 'http://2130706433/x',
    'ftp://example.com/x', 'http://user:pass@example.com/x',
  ]) assert.equal(urlSafety.isPublicUrl(u), false, u);
});

test('allows public http/https hosts', () => {
  assert.equal(urlSafety.isPublicUrl('https://example.com/video.mp4'), true);
  assert.equal(urlSafety.isPublicUrl('https://8.8.8.8/x'), true);
});

test('isPrivateIp covers IPv4 ranges', () => {
  assert.equal(urlSafety.isPrivateIp('127.0.0.1'), true);
  assert.equal(urlSafety.isPrivateIp('10.1.2.3'), true);
  assert.equal(urlSafety.isPrivateIp('172.31.255.255'), true);
  assert.equal(urlSafety.isPrivateIp('172.32.0.1'), false);
  assert.equal(urlSafety.isPrivateIp('8.8.8.8'), false);
  assert.equal(urlSafety.isPrivateIp('::1'), true);
  assert.equal(urlSafety.isPrivateIp('fe80::1'), true);
});
