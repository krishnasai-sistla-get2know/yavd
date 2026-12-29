'use strict';
// Stealth smoke: launch full Chromium with the blink flag + init script
// and assert the automation markers are gone. Skips when Playwright
// Chromium is not installed.
process.env.ALLOW_PRIVATE_URLS = '1';
const { test } = require('node:test');
const assert = require('node:assert');
const fs = require('fs');
const path = require('path');

function chromiumInstalled() {
  try {
    const root = process.env.PLAYWRIGHT_BROWSERS_PATH || path.join(require('os').homedir(), '.cache', 'ms-playwright');
    return fs.existsSync(root) && fs.readdirSync(root).some((d) => d.startsWith('chromium'));
  } catch (_) { return false; }
}

test('stealth markers: webdriver false, chrome/plugins present', { skip: !chromiumInstalled() }, async () => {
  const { chromium } = require('playwright');
  const stealth = require('../lib/stealth');
  const browser = await chromium.launch({ headless: true, channel: 'chromium', args: stealth.LAUNCH_ARGS });
  try {
    const page = await browser.newPage();
    await stealth.applyStealth(page);
    await page.goto('about:blank');
    const markers = await page.evaluate(() => ({
      webdriver: navigator.webdriver,
      chrome: typeof window.chrome !== 'undefined',
      plugins: navigator.plugins ? navigator.plugins.length : 0,
      languages: Array.from(navigator.languages),
      automationGlobals: Object.getOwnPropertyNames(window).filter((k) => /^(cdc_|__webdriver|__selenium|__playwright)/.test(k)),
    }));
    assert.equal(markers.webdriver, false);
    assert.equal(markers.chrome, true);
    assert.ok(markers.plugins > 0);
    assert.deepEqual(markers.languages, ['en-US', 'en']);
    assert.deepEqual(markers.automationGlobals, []);
  } finally {
    await browser.close();
  }
});
