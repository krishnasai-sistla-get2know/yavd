#!/usr/bin/env node
'use strict';

/**
 * scripts/inline-css.js — regenerate the inlined <style> block of the HTML
 * pages from the CSS sources.
 *
 * Both pages inline css/icons.css + the generated css/app.min.css between
 * marker comments so first paint makes no extra CSS/font requests. The block
 * between the markers is generated — never hand-edited. Edit the sources in
 * frontend/css/ and regenerate.
 *
 * Usage:
 *   node scripts/inline-css.js              # regenerate the default pages
 *   node scripts/inline-css.js --check      # exit 1 if checked-in blocks
 *                                            # have drifted from the sources
 *   node scripts/inline-css.js page.html …  # regenerate specific pages
 *
 * Sources (repo-root relative): frontend/css/icons.css and
 * frontend/css/app.min.css. app.min.css is NOT checked in — it is generated
 * at image build (clean-css-cli -O2 frontend/css/app.css). Regenerate it
 * locally before running this script:
 *   npx clean-css-cli@5.6.3 -O2 frontend/css/app.css -o frontend/css/app.min.css
 */

const fs = require('fs');
const path = require('path');

const ROOT = path.join(__dirname, '..');
const ICONS_SRC = path.join(ROOT, 'frontend', 'css', 'icons.css');
const APPMIN_SRC = path.join(ROOT, 'frontend', 'css', 'app.min.css');
const DEFAULT_PAGES = [
    path.join(ROOT, 'frontend', 'index.html'),
    path.join(ROOT, 'backend', 'index.html'),
];

const BEGIN_RE = /^\/\* INLINE_CSS:BEGIN \*\/$/;
const END_RE = /^\/\* INLINE_CSS:END \*\/$/;

function fail(msg) {
    console.error('inline-css: ' + msg);
    process.exit(1);
}

function buildBlock() {
    for (const src of [ICONS_SRC, APPMIN_SRC]) {
        if (!fs.existsSync(src)) {
            fail('missing source ' + path.relative(ROOT, src) +
                ' — app.min.css is generated, not checked in: ' +
                'npx clean-css-cli@5.6.3 -O2 frontend/css/app.css -o frontend/css/app.min.css');
        }
    }
    const icons = fs.readFileSync(ICONS_SRC, 'utf8').replace(/\s+$/, '');
    const app = fs.readFileSync(APPMIN_SRC, 'utf8').replace(/\s+$/, '');
    // The block lives between the two marker LINES; joining the lines between
    // them with "\n" must reproduce this string exactly (no trailing newline —
    // the newline before the END marker comes from the line join).
    return icons + '\n' + app;
}

function processPage(file, block, check) {
    const rel = path.relative(ROOT, file);
    if (!fs.existsSync(file)) fail('page not found: ' + rel);
    const text = fs.readFileSync(file, 'utf8');
    const lines = text.split('\n');
    const begins = lines.reduce((n, l) => n + (BEGIN_RE.test(l) ? 1 : 0), 0);
    if (begins !== 1) fail(rel + ': expected exactly one INLINE_CSS:BEGIN marker, found ' + begins);
    const beginIdx = lines.findIndex((l) => BEGIN_RE.test(l));
    const endIdx = lines.findIndex((l, i) => i > beginIdx && END_RE.test(l));
    if (endIdx === -1) fail(rel + ': no INLINE_CSS:END marker after the BEGIN marker');
    const current = lines.slice(beginIdx + 1, endIdx).join('\n');
    if (check) {
        if (current !== block) {
            console.error('inline-css: DRIFT — ' + rel + ' inline block does not match ' +
                'frontend/css/icons.css + frontend/css/app.min.css. Regenerate: node scripts/inline-css.js');
            return false;
        }
        console.log('inline-css: ok — ' + rel);
        return true;
    }
    if (current === block) {
        console.log('inline-css: unchanged — ' + rel);
        return true;
    }
    const out = lines.slice(0, beginIdx + 1)
        .concat(block.split('\n'))
        .concat(lines.slice(endIdx));
    fs.writeFileSync(file, out.join('\n'));
    console.log('inline-css: regenerated — ' + rel);
    return true;
}

function main(argv) {
    const args = argv.slice(2);
    const check = args.includes('--check');
    const pages = args.filter((a) => a !== '--check');
    const block = buildBlock();
    let ok = true;
    const targets = pages.length ? pages : DEFAULT_PAGES;
    for (const p of targets) {
        ok = processPage(path.resolve(ROOT, p), block, check) && ok;
    }
    if (!ok) process.exit(check ? 1 : 1);
}

main(process.argv);