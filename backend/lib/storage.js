'use strict';

/**
 * Storage accounting for the temporary downloads directory.
 *
 * `usedBytes()` is a cached recursive scan (5s) of DOWNLOADS_DIR — the number
 * /api/storage reports and the number the mux jobs enforce against
 * STORAGE_LIMIT_BYTES. Nothing is persisted: files are deleted as soon as they
 * have been delivered (see mux.js).
 */

const fs = require('fs');
const path = require('path');
const config = require('./config');

const CACHE_MS = 5000;
let cache = { at: 0, bytes: 0 };

function scan(dir) {
  let total = 0;
  const walk = (d) => {
    let entries;
    try {
      entries = fs.readdirSync(d, { withFileTypes: true });
    } catch (_) {
      return;
    }
    for (const e of entries) {
      const p = path.join(d, e.name);
      if (e.isDirectory()) walk(p);
      else if (e.isFile()) {
        try {
          total += fs.statSync(p).size;
        } catch (_) {}
      }
    }
  };
  walk(dir);
  return total;
}

/** Cached bytes used under DOWNLOADS_DIR. */
function usedBytes() {
  const now = Date.now();
  if (now - cache.at < CACHE_MS) return cache.bytes;
  const bytes = scan(config.DOWNLOADS_DIR);
  cache = { at: now, bytes };
  return bytes;
}

/** Force the next usedBytes() call to rescan. */
function invalidate() {
  cache = { at: 0, bytes: 0 };
}

/** Bytes free on the filesystem holding DOWNLOADS_DIR (Infinity when unknown). */
function freeBytes(dir) {
  try {
    const s = fs.statfsSync(dir || config.DOWNLOADS_DIR);
    return s.bavail * s.bsize;
  } catch (_) {
    return Infinity; // statfs unavailable — fall back to the storage-limit check
  }
}

module.exports = { usedBytes, invalidate, freeBytes, CACHE_MS };
