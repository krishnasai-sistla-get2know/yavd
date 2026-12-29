'use strict';
const { test } = require('node:test');
const assert = require('node:assert');
const config = require('../lib/config');

test('config defaults are sane and frozen', () => {
  assert.ok(Number.isInteger(config.PORT) && config.PORT > 0);
  assert.ok(config.maxSessions >= 1);
  assert.ok(config.maxMuxJobs >= 1);
  assert.ok(config.storageLimitBytes > 0);
  assert.equal(Object.isFrozen(config), true);
});
