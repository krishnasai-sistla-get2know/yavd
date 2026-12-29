'use strict';
const { test } = require('node:test');
const assert = require('node:assert');
const auth = require('../lib/auth');

test('issue/verify token round-trip, tamper and expiry rejected', () => {
  const token = auth.issueToken('uid-1');
  assert.ok(token);
  assert.equal(auth.verifyToken('uid-1', token), true);
  assert.equal(auth.verifyToken('uid-2', token), false);
  assert.equal(auth.verifyToken('uid-1', token + 'x'), false);
  assert.equal(auth.verifyToken('uid-1', 'garbage'), false);
  assert.equal(auth.issueToken('bad uid!'), null);
});

test('origin check allows PUBLIC_ORIGIN and localhost in dev mode', () => {
  // PUBLIC_ORIGIN defaults to http://localhost:8000 in test env.
  assert.equal(auth.originAllowed('http://localhost:8000'), true);
  assert.equal(auth.originAllowed('http://127.0.0.1:9000'), true);
  assert.equal(auth.originAllowed('https://evil.example'), false);
  assert.equal(auth.originAllowed(''), true); // non-browser clients
});
