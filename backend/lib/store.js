'use strict';

/**
 * In-memory video registry (no persistence).
 *
 * Detected videos are keyed by (uid, id) and live only for the lifetime of the
 * process — nothing about the user's videos is ever written to disk. purge()
 * removes a videos.json left behind by an earlier build so no user data
 * survives a restart.
 */

const fs = require('fs');
const path = require('path');
const config = require('./config');

const DATA_DIR = config.DATA_DIR;
const DB_FILE = path.join(DATA_DIR, 'videos.json');

const UID_RE = /^[A-Za-z0-9_-]{1,64}$/;
const ID_RE = /^[A-Za-z0-9_-]{1,64}$/;

let db = {};

/** Drop the in-memory registry and delete any persisted registry file. */
function purge() {
  db = {};
  try {
    fs.unlinkSync(DB_FILE);
  } catch (_) {}
}

function register(uid, video) {
  if (!UID_RE.test(String(uid)) || !video || !ID_RE.test(String(video.id))) return null;
  if (!db[uid]) db[uid] = {};
  db[uid][video.id] = video;
  return video;
}

function get(uid, id) {
  if (!UID_RE.test(String(uid)) || !ID_RE.test(String(id))) return null;
  const bucket = db[uid];
  return (bucket && bucket[id]) || null;
}

function hasAny(uid) {
  if (!UID_RE.test(String(uid))) return false;
  const bucket = db[uid];
  return !!bucket && Object.keys(bucket).length > 0;
}

function markDemuxed(uid, id, extra) {
  const v = get(uid, id);
  if (!v) return null;
  v.demuxed = true;
  v.muxedAt = Date.now();
  if (extra) Object.assign(v, extra);
  return v;
}

module.exports = { register, get, hasAny, markDemuxed, purge, UID_RE, ID_RE, DATA_DIR };
