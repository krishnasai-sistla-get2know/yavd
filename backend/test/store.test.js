'use strict';
const { test } = require('node:test');
const assert = require('node:assert');
const store = require('../lib/store');

test('store register/get round-trip and invalid uid/id rejection', () => {
  store.purge();
  assert.equal(store.register('bad uid!', { id: 'v1' }), null);
  assert.equal(store.register('uid-1', { id: 'v1', url: 'https://x.test/a.mp4' }).id, 'v1');
  assert.equal(store.get('uid-1', 'v1').url, 'https://x.test/a.mp4');
  assert.equal(store.get('uid-1', 'nope'), null);
  assert.equal(store.get('uid-1', 'bad id!'), null);
  assert.equal(store.hasAny('uid-1'), true);
  assert.equal(store.hasAny('other'), false);
});

test('markDemuxed flags the record', () => {
  store.register('uid-2', { id: 'v2' });
  const v = store.markDemuxed('uid-2', 'v2', { muxed_size: 42 });
  assert.equal(v.demuxed, true);
  assert.equal(v.muxed_size, 42);
});

test('purge clears the registry', () => {
  store.register('uid-3', { id: 'v3' });
  store.purge();
  assert.equal(store.get('uid-3', 'v3'), null);
});
