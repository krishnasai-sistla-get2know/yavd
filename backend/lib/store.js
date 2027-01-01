'use strict';

/**
 * In-memory video registry (no persistence).
 *
 * Detected videos are keyed by (uid, id) and live only for the lifetime of the
 * process — nothing about the user's videos is ever written to disk. purge()
 * removes a videos.json left behind by an earlier build so no user data
 * survives a restart.
 *
 * The registry is a Map of Maps, never a plain object: with `{}` a crafted uid
 * such as "__proto__" resolves through Object.prototype, so `db[uid] = {}`
 * would re-parent the registry and `db[uid][id] = video` would write onto the
 * prototype chain instead of an own bucket. Map.get() has no prototype chain,
 * so an unknown uid/id is simply undefined and prototype pollution is
 * impossible by construction. UIDs/IDs are still validated against UID_RE /
 * ID_RE at every boundary (HTTP routes, WS topics, mux jobs) so a bogus key
 * never reaches the registry at all.
 */

const fs = require('fs');
const path = require('path');
const config = require('./config');

const DATA_DIR = config.DATA_DIR;
const DB_FILE = path.join(DATA_DIR, 'videos.json');

const UID_RE = /^[A-Za-z0-9_-]{1,64}$/;
const ID_RE = /^[A-Za-z0-9_-]{1,64}$/;

/** uid -> Map<id, video> */
let db = new Map();

function isValidUid(uid) {
  return UID_RE.test(String(uid === null || uid === undefined ? '' : uid));
}

function isValidId(id) {
  return ID_RE.test(String(id === null || id === undefined ? '' : id));
}

/** Drop the in-memory registry and delete any persisted registry file. */
function purge() {
  db = new Map();
  try {
    fs.unlinkSync(DB_FILE);
  } catch (_) {}
}

function register(uid, video) {
  if (!isValidUid(uid) || !video || !isValidId(video.id)) return null;
  let bucket = db.get(String(uid));
  if (!bucket) {
    bucket = new Map();
    db.set(String(uid), bucket);
  }
  bucket.set(String(video.id), video);
  return video;
}

function get(uid, id) {
  if (!isValidUid(uid) || !isValidId(id)) return null;
  const bucket = db.get(String(uid));
  if (!bucket) return null;
  const video = bucket.get(String(id));
  return video === undefined ? null : video;
}

function hasAny(uid) {
  if (!isValidUid(uid)) return false;
  const bucket = db.get(String(uid));
  return !!bucket && bucket.size > 0;
}

/** Every registered video id for a uid ('' when the uid is unknown). */
function ids(uid) {
  if (!isValidUid(uid)) return [];
  const bucket = db.get(String(uid));
  return bucket ? [...bucket.keys()] : [];
}

function markDemuxed(uid, id, extra) {
  const v = get(uid, id);
  if (!v) return null;
  v.demuxed = true;
  v.muxedAt = Date.now();
  if (extra) Object.assign(v, extra);
  return v;
}

module.exports = {
  register,
  get,
  hasAny,
  ids,
  markDemuxed,
  purge,
  isValidUid,
  isValidId,
  UID_RE,
  ID_RE,
  DATA_DIR,
};
