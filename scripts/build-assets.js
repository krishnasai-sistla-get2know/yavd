#!/usr/bin/env node
'use strict';
/**
 * scripts/build-assets.js — single source of truth for frontend asset generation.
 *
 * The minification commands used to be duplicated between
 * frontend/Containerfile, backend/Containerfile and the Pages job in CI.
 * Everything now goes through this script so a command cannot drift in one
 * place and silently diverge in another.
 *
 * Modes:
 *   node scripts/build-assets.js --all       # JS + CSS minification + inline-CSS
 *                                           # regeneration for both pages
 *   node scripts/build-assets.js --frontend  # same as --all (frontend Containerfile)
 *   node scripts/build-assets.js --backend   # CSS minification + inline-CSS
 *                                           # regeneration for backend/index.html only
 *   node scripts/build-assets.js --check     # generate app.min.css (if missing
 *                                           # or stale), then verify inline-CSS
 *                                           # drift, syntax-check first-party JS
 *                                           # and verify vendored SRI hashes
 *
 * Tool resolution: the pinned terser / clean-css-cli binaries are looked up
 * in frontend/node_modules/.bin (repo-root layout) and then in
 * node_modules/.bin (Containerfile stage layout, where frontend/package.json
 * is copied to the stage root). Install them first with:
 *   npm ci --prefix frontend        (repo root)
 *   npm ci                         (Containerfile stage root)
 */
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');
const { spawnSync } = require('child_process');

const ROOT = path.join(__dirname, '..');

function fail(msg) {
  console.error('build-assets: ' + msg);
  process.exit(1);
}

function findBin(name) {
  const candidates = [
    path.join(ROOT, 'frontend', 'node_modules', '.bin', name),
    path.join(ROOT, 'node_modules', '.bin', name),
  ];
  for (const candidate of candidates) {
    if (fs.existsSync(candidate)) return candidate;
  }
  fail('missing ' + name + ' — install the pinned build tools first (npm ci --prefix frontend, or npm ci in a Containerfile stage root)');
}

function run(cmd, args, opts = {}) {
  const result = spawnSync(cmd, args, { cwd: ROOT, stdio: 'inherit', ...opts });
  if (result.error) fail('failed to run ' + cmd + ': ' + result.error.message);
  if (result.status !== 0) fail(cmd + ' ' + args.join(' ') + ' exited with status ' + result.status);
}

function generateAppMinCss() {
  run(findBin('cleancss'), ['-O2', 'frontend/css/app.css', '-o', 'frontend/css/app.min.css']);
}

function generateJsMin() {
  run(findBin('terser'), ['frontend/js/disk.js', '--compress', '--mangle', '-o', 'frontend/js/disk.min.js']);
  run(findBin('terser'), ['frontend/js/Ws.browser.js', '--compress', '--mangle', '-o', 'frontend/js/Ws.browser.min.js']);
}

function regenerateInlineCss(pages) {
  run(process.execPath, [path.join(ROOT, 'scripts', 'inline-css.js'), ...pages]);
}

function buildAll() {
  generateJsMin();
  generateAppMinCss();
  regenerateInlineCss(['frontend/index.html', 'backend/index.html']);
}

function buildBackend() {
  generateAppMinCss();
  regenerateInlineCss(['backend/index.html']);
}

function syntaxCheck() {
  // First-party JS only: hand-written sources and this repo's scripts.
  // Generated *.min.js files are checked indirectly by re-minifying them in
  // --all; vendor/ files are third-party and verified by SRI instead.
  const files = [
    'frontend/js/disk.js',
    'frontend/js/Ws.browser.js',
    'frontend/js/extension-handoff.js',
    'frontend/js/story-player.js',
    'scripts/build-assets.js',
    'scripts/inline-css.js',
    'scripts/frontend-smoke.test.js',
  ];
  for (const rel of files) {
    const file = path.join(ROOT, rel);
    if (!fs.existsSync(file)) fail('syntax-check: missing ' + rel);
    run(process.execPath, ['--check', file]);
  }
  console.log('build-assets: syntax ok — ' + files.length + ' first-party JS files');
}

function verifySri() {
  // Parse the pinned integrity hashes from index.html (CDN-first loader)
  // and verify the vendored fallbacks are byte-identical to them.
  const html = fs.readFileSync(path.join(ROOT, 'frontend', 'index.html'), 'utf8');
  // The chained loader keeps CDN URL, SRI hash and vendored fallback in one
  // LIBS entry per library (see frontend/index.html).
  const entries = [];
  const pattern = /\{\s*cdn: '[^']+'[\s\S]*?sri: '(sha384-[A-Za-z0-9+/=]+)'[\s\S]*?local: 'vendor\/([^']+)'/g;
  let match;
  while ((match = pattern.exec(html)) !== null) {
    entries.push({ file: match[2], expected: match[1] });
  }
  if (!entries.length) fail('SRI check: no LIBS entries with SRI hashes found in frontend/index.html');
  for (const { file, expected } of entries) {
    const vendorPath = path.join(ROOT, 'frontend', 'vendor', file);
    if (!fs.existsSync(vendorPath)) fail('SRI check: missing vendored fallback frontend/vendor/' + file);
    const actual = 'sha384-' + crypto.createHash('sha384').update(fs.readFileSync(vendorPath)).digest('base64');
    if (actual !== expected) {
      fail('SRI check: frontend/vendor/' + file + ' does not match its pinned hash (' + actual + ' != ' + expected + ')');
    }
    console.log('build-assets: SRI ok — frontend/vendor/' + file);
  }
}

function check() {
  // app.min.css is gitignored and generated, so regenerate it before
  // checking drift — the inline blocks are then compared against the
  // current sources, not a stale generated copy.
  generateAppMinCss();
  run(process.execPath, [path.join(ROOT, 'scripts', 'inline-css.js'), '--check']);
  syntaxCheck();
  verifySri();
}

function main(argv) {
  const args = argv.slice(2);
  if (args.includes('--all') || args.includes('--frontend')) buildAll();
  else if (args.includes('--backend')) buildBackend();
  else if (args.includes('--check')) check();
  else if (args.includes('--help') || args.includes('-h')) {
    console.log('Usage: node scripts/build-assets.js --all | --frontend | --backend | --check');
  } else {
    fail('unknown arguments: ' + args.join(' ') + ' (use --all, --frontend, --backend or --check)');
  }
}

main(process.argv);
