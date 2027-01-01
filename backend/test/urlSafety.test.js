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

test('isPrivateIp covers the rest of the reserved IPv4 space', () => {
  for (const ip of [
    '0.0.0.0', '100.64.1.1', '100.127.255.255', '169.254.10.10', '192.0.0.1',
    '192.0.2.1', '192.88.99.1', '198.18.0.1', '198.19.255.1', '198.51.100.1',
    '203.0.113.1', '224.0.0.1', '239.255.255.255', '240.0.0.1', '255.255.255.255',
  ]) assert.equal(urlSafety.isPrivateIp(ip), true, ip);
  for (const ip of ['8.8.8.8', '1.1.1.1', '172.15.0.1', '172.32.0.1', '192.169.1.1']) {
    assert.equal(urlSafety.isPrivateIp(ip), false, ip);
  }
});

test('isPrivateIp unwraps IPv4-embedded IPv6 forms', () => {
  // ::ffff:127.0.0.1 and ::127.0.0.1 (IPv4-compatible)
  assert.equal(urlSafety.isPrivateIp('::ffff:127.0.0.1'), true);
  assert.equal(urlSafety.isPrivateIp('::127.0.0.1'), true);
  // NAT64 64:ff9b::/96 and 6to4 2002::/16 wrapping a loopback address
  assert.equal(urlSafety.isPrivateIp('64:ff9b::7f00:1'), true);
  assert.equal(urlSafety.isPrivateIp('64:ff9b::127.0.0.1'), true);
  assert.equal(urlSafety.isPrivateIp('2002:7f00:0001::1'), true);
  // Public embedded addresses stay public.
  assert.equal(urlSafety.isPrivateIp('::ffff:8.8.8.8'), false);
  assert.equal(urlSafety.isPrivateIp('64:ff9b::8.8.8.8'), false);
});

test('isPrivateIp covers IPv6 specials', () => {
  for (const ip of [
    '::', '::1', '0000:0000:0000:0000:0000:0000:0000:0001', 'fe80::1', 'fd12:3456::1',
    'fc00::1', 'ff02::1', '2001:db8::1', '0100::1', '3ffe::1', '2001:20::1',
  ]) assert.equal(urlSafety.isPrivateIp(ip), true, ip);
  assert.equal(urlSafety.isPrivateIp('2001:4860:4860::8888'), false);
  assert.equal(urlSafety.isPrivateIp('not-an-ip'), true, 'unknown form is unsafe');
});

test('host blocklist covers alternate IP notations and local suffixes', () => {
  for (const h of [
    'localhost', 'LOCALHOST', 'sub.local', 'foo.internal', 'x.localdomain', 'x.home.arpa',
    '0x7f000001', '127.1', '0177.0.0.1', '2130706433', '[::1]', '169.254.169.254',
  ]) assert.equal(urlSafety.isPrivateHost(h), true, h);
  for (const h of ['example.com', 'cdn.example.net', '8.8.8.8']) {
    assert.equal(urlSafety.isPrivateHost(h), false, h);
  }
});

test('checkUrl rejects non-http(s) and credentialed URLs', () => {
  assert.equal(urlSafety.checkUrl('file:///etc/passwd').ok, false);
  assert.equal(urlSafety.checkUrl('javascript:alert(1)').ok, false);
  assert.equal(urlSafety.checkUrl('http://user:pass@example.com/').ok, false);
  assert.equal(urlSafety.checkUrl('not a url').ok, false);
  assert.equal(urlSafety.checkUrl('https://example.com/a.mp4').ok, true);
});
