'use strict';

/**
 * Stealth patching for the Playwright Chromium worker.
 *
 * Goal: make the headless browser look like a real Chrome window to the
 * target site's anti-bot / fingerprint checks (Cloudflare, DataDome,
 * video sites, ...), instead of an obvious automation harness.
 *
 * Launch-side (see browserWorker.getBrowser):
 *   - `channel: 'chromium'` selects the full Chromium binary in Playwright's
 *     "new headless" mode instead of the headless-shell build. The shell
 *     lacks `window.chrome`, `navigator.plugins`, `pdfViewerEnabled` and a
 *     realistic `outerWidth/Height`; the full binary restores all of them.
 *   - `--disable-blink-features=AutomationControlled` (capital A — the flag
 *     is case-sensitive) disables Blink's AutomationControlled feature, which
 *     is what makes `navigator.webdriver === true` under CDP / remote
 *     debugging. With it, `navigator.webdriver` reads `false`.
 *
 * Page-side (STEALTH_INIT_SCRIPT, registered with page.addInitScript BEFORE
 * goto, so it runs before any page script):
 *   - `navigator.webdriver` -> false (belt & suspenders if the flag is
 *     ignored by some Chromium build).
 *   - `window.chrome` defined if missing (headless-shell fallback).
 *   - `navigator.plugins` faked (PDF viewer) if the list is empty.
 *   - `navigator.languages` -> ['en-US', 'en'] (real browsers report the
 *     bare 'en' fallback too; a lone 'en-US' looks automated).
 *   - `__webdriver_*` / `cdc_*` / `__selenium_*` / `__playwright` globals
 *     deleted — the CDP / Selenium markers left by automation harnesses.
 *
 * What this does NOT hide: CDP `Runtime.evaluate` / `Input.dispatch*` calls
 * made after load (our frame pump screenshots and input forwarding). The
 * strictest detectors can still spot those (isTrusted === false). Perfect
 * stealth would need a headed browser under Xvfb; the JS-level markers
 * above are what the common anti-bot checks actually test.
 */

// Launch args that must be passed to chromium.launch(). The blink flag is
// the important one; the rest are harmless realism defaults.
const LAUNCH_ARGS = ['--disable-blink-features=AutomationControlled'];

// Injected before any page script via page.addInitScript(). Must be a
// self-contained function expression — no closures over Node values.
const STEALTH_INIT_SCRIPT = `(() => {
  'use strict';
  try {
    Object.defineProperty(window.navigator, 'webdriver', { get: () => false });
  } catch (e) {}
  try {
    if (!window.chrome) {
      window.chrome = {
        app: {
          isInstalled: () => false,
          getDetails: () => {},
          getIsInstalled: () => false,
          installState: {},
          RunningState: {},
          installState: 0,
          RunningState: 0,
        },
        csi: () => ({}),
        loadTimes: () => ({}),
      };
    }
  } catch (e) {}
  try {
    if (!window.navigator.plugins || window.navigator.plugins.length === 0) {
      const plugin = {
        name: 'PDF Viewer',
        description: 'Portable Document Format',
        filename: 'internal-pdf-viewer',
        length: 2,
        0: { type: 'application/pdf' },
        1: { type: 'text/pdf' },
      };
      Object.defineProperty(window.navigator, 'plugins', { get: () => [plugin] });
    }
  } catch (e) {}
  try {
    Object.defineProperty(window.navigator, 'languages', { get: () => ['en-US', 'en'] });
  } catch (e) {}
  // CDP / Selenium / Playwright globals left by automation harnesses.
  const automationGlobals = [
    '__webdriver_evaluate', '__webdriver_script_fn', '__webdriver_script_fn_async',
    '__webdriver_script', '__webdriver_start', '__webdriver_stop', '__webdriver_request',
    '__webdriver_wait', '__webdriver_id', '__webdriver_cache', '__webdriver_onload',
    '__webdriver_at', '__webdriver_addon', '__webdriver_ready', '__webdriver_client',
    '__webdriver_element', '__webdriver_context',
    '__selenium_uniqueness', '__selenium_is_real',
    '__webdriver', '__playwright', '__pw',
  ];
  for (const key of automationGlobals) {
    try { delete window[key]; } catch (e) {}
  }
  try {
    for (const key of Object.getOwnPropertyNames(window)) {
      if (/^(cdc_|__webdriver|__selenium|__playwright)/.test(key)) {
        try { delete window[key]; } catch (e) {}
      }
    }
  } catch (e) {}
})()`;

/** Register the stealth init script on a page. Call BEFORE page.goto(). */
function applyStealth(page) {
  return page.addInitScript(STEALTH_INIT_SCRIPT);
}

module.exports = { LAUNCH_ARGS, STEALTH_INIT_SCRIPT, applyStealth };
