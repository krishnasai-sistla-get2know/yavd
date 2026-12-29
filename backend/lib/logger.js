'use strict';

/**
 * Structured JSON logging. Never log raw user URLs — log hostnames
 * only, and only when needed. Every line is one JSON object:
 * {ts, level, event, ...fields}.
 */

function hostnameOf(url) {
  try { return new URL(String(url)).hostname; } catch (_) { return ''; }
}

function log(level, event, fields = {}) {
  const safe = {};
  for (const [k, v] of Object.entries(fields)) {
    if (k === 'url' || k === 'website' || k === 'website_url' || k === 'source_url') {
      safe[k] = hostnameOf(v);
    } else {
      safe[k] = v;
    }
  }
  // eslint-disable-next-line no-console
  console.log(JSON.stringify({ ts: new Date().toISOString(), level, event, ...safe }));
}

const info = (event, fields) => log('info', event, fields);
const error = (event, fields) => log('error', event, fields);

module.exports = { log, info, error, hostnameOf };
