# YAVD (yet another video downloader) — agent notes

Local full-stack app: the frontend (`frontend/index.html`, AngularJS) plus a **local Node backend** in `backend/`. Two services, each with its own `Containerfile`, wired by `compose.yml` in the repo root:

- **frontend** (nginx, published on host port **8000**): serves the static site AND reverse-proxies `/api/`, `/adonis-ws`, `/download-hls`, `/download-mp4` to the backend (`frontend/nginx.conf`). Same-origin on `http://localhost:8000` — no CORS, no `?worker=` pin.
- **backend** (node + ffmpeg + Playwright Chromium + yt-dlp 2026.12.12): internal port 8000, not published. In local dev (no Docker) it also serves the static frontend from `frontend/` itself (single process, single port). Detection is universal: every http(s) page is offered to `backend/lib/extractor.js` (`yt-dlp -j`, streamed one JSON per entry), which carries ~1900 site extractors and is updated independently — a new site needs no code change here. The page URL is tried through a candidate ladder (identity → strip a leading locale segment → rewrite an embed/player id to `/video/<id>` on the registrable host), stopping at the first that yields a descriptor; generic DOM/response detection (the `< video>` src is a `blob:` URL and responses are not plain media files) is suppressed while extraction runs and re-enabled if it delivers nothing. Each entry (single video, playlist or channel) delivers its best H.264 video-only + best m4a audio-only format, and `mux.js` merges the two with ffmpeg (`-map 0:v:0 -map 1:a:0 -shortest`).

Git repo exists (single `init` commit). `.gitignore` excludes `backend/node_modules/`, `backend/data/`, `data/` (runtime state). No build system, no test tooling in-repo (e2e harness lives in `/tmp/opencode`).

## Origins — the hardcoded-localhost fix

The frontend no longer hardcodes `localhost:8000`. The inline config block in `index.html` derives `WORKER_DOMAIN`, `WS_DOMAIN`, `CF_WORKER_DOMAIN` from `window.location` (scheme-aware for WS). The WS URL `disk.js` actually builds comes from `/api/assign-worker`, which returns the backend's `ORIGIN` = `PUBLIC_ORIGIN` env (default `http://localhost:<PORT>`). Under Docker, `compose.yml` sets `PUBLIC_ORIGIN=http://localhost:8000` — the frontend's published URL. If you change the published port, change `PUBLIC_ORIGIN` too. the download page (`backend/index.html`) uses relative `/js/...` paths and `adonis.Ws`'s default origin (`window.location.host`) — origin-independent.

## Entry points & load order (don't reorder without reason)

- `frontend/index.html` (single page, ~113KB — most of that is the inlined CSS + base64 icon font) is the whole frontend. Inline script at the top sets `history.scrollRestoration='manual'` + `scrollTo(0,0)` — intentional, don't remove.
- Script order at the bottom of `index.html` (all `defer`, which preserves execution order): cdnjs `jquery` → `bootstrap.bundle` → `angular` → `js/regenerator-runtime.min.js` → inline `collect` shim → `js/Ws.browser.min.js` → inline config-globals block → `js/disk.min.js` LAST. The three libraries are CDN (pinned version + SRI); `regenerator-runtime.min.js` is vendored, while `Ws.browser.min.js` and `disk.min.js` are **generated at image build** by `frontend/Containerfile` (pinned terser) and are not checked in.
- `disk.js` (source of `disk.min.js`) depends on the inline config globals and on `collect` + `adonis.Ws` being defined; it's last for a reason.
- `js/regenerator-runtime.min.js` must load **before** `Ws.browser.min.js` anywhere (Ws uses `regeneratorRuntime`). It replaced the old cdnjs babel-polyfill 6.26.0 — Ws.browser.js was the only consumer; `disk.min.js` uses native async/await. Same rule applies to `backend/index.html` — see Gotchas.

## Config globals (inline in index.html, consumed only by disk.js)

- `VF_ORIGIN`/`WORKER_DOMAIN`/`CF_WORKER_DOMAIN` = `window.location.origin`; `WS_DOMAIN` = ws(s):// + `window.location.host`. All same-origin under the nginx proxy.
- `VF_ALLOW_WORKER_OVERRIDE = false` — the `?worker=` URL override is disabled. The origin validation in `disk.js` was neutralized (wrapped in `if (false && …)`);.
- `VF_LOCALE_PREFIX = ''` (default deploy; only used if it matches `/^\/[a-z]{2}(-[a-z]{2})?$/`).
- `WS_DOMAIN` is defined but referenced by zero `js/*.js` files — don't assume it's live. Standalone `WORKER_DOMAIN` is also unreferenced by `disk.js` (it fetches the worker origin from `/api/assign-worker`); `CF_WORKER_DOMAIN` is only passed as a `cf_worker_origin` query param, which the local backend ignores.

## frontend/ — custom vs vendored

- Custom (edit these): `index.html` (markup + inline config block), `css/app.css` (design-system source), `js/disk.js` and `js/Ws.browser.js` (readable sources — the pages serve their `.min` companions, generated at image build).
- CDN (not vendored): jquery 3.7.1, bootstrap 5.1.3, angular 1.8.3 — all from cdnjs, version-pinned + SRI (byte-identical to the formerly vendored copies). `collect.min.js` was replaced by a tiny inline `collect` shim: `disk.js` only ever calls `collect(arr).firstWhere("id", v)` (strict equality, first match, null if none). babel-polyfill 6.26.0 was removed; the vendored `js/regenerator-runtime.min.js` covers the only polyfill `Ws.browser.js` needs.
- **Minified companions are generated at image build, not checked in**: `frontend/Containerfile` generates `js/disk.min.js` (from `disk.js`) and `js/Ws.browser.min.js` (from `Ws.browser.js`) with pinned terser (`terser@5.46.1 --compress --mangle`), and `css/app.min.css` (from `app.css`) with pinned clean-css (`clean-css-cli@5.6.3 -O2`) — all byte-identical to the previously committed copies. The pages load the two JS companions by URL; `app.min.css`'s contents are inlined into both pages' `<head>` (see css/ & fonts/ below). Local dev (`node server.js`) has no min files: `backend/lib/static.js` falls back to serving the readable source for any missing `*.min.js` / `*.min.css`. After editing a source, regenerate the min file and verify by comparing output against the previous version.
- `js/disk.js` is the app core, now de-minified/readable (~4,300 lines; line 1 is build marker `/*! video_fetch 2026-12-22 */`). It was rewritten by terser beautify (no compress/mangle) with section banners only — no features added or removed, minified identifiers preserved. Still treat as generated: verify any edit by re-minifying and comparing against the previous version.
- **Orphaned** (present on disk, no longer referenced by `index.html`): `js/extension-handoff.js`, `js/story-player.js` (banners only — already hand-written/readable; code unchanged). Don't wire them back up; they were intentionally dropped along with the extension handoff, story player, blog, and Cloudflare email-protection. `js/email-decode.min.js` was deleted (Cloudflare `/cdn-cgi` email-decode script, site-specific and unreferenced).
- `frontend/nginx.conf` — the reverse proxy config. If you add a new backend route outside `/api/` and the download pages, add a matching `location` block here.

## Backend — `backend/` (local Node)

`backend/server.js`, listens on `PORT` (default `8000`). Under Docker it only handles API/WS/download routes (nginx serves static). In local dev it also serves static files from `STATIC_ROOT` (default `../frontend`), blocking `/backend`, `/data`, and dotfiles (so muxed downloads are NOT exposed over HTTP — only via `/api/mux-stream`).

Modules:
- `backend/server.js` — HTTP + WS protocol + routing + static + storage scan.
- `backend/browserWorker.js` — Playwright Chromium worker: per-uid browser sessions, frame pump, input forwarding, media detection. Launches with `--no-sandbox` (needed in containers as root).
- `backend/lib/stealth.js` — stealth patching (see "Stealth / anti-bot bypass" below).
- `backend/mux.js` — ffmpeg download/mux jobs with progress events.
- `backend/lib/store.js` — detected-video registry, **in-memory only** (no persistence; `purge()` deletes any leftover `videos.json` from an earlier build).
- `backend/lib/detect.js` — media classification + HLS playlist parsing.
- `backend/index.html` — vanilla-JS download-progress page served at `/download-hls` and `/download-mp4`.
- `backend/fixtures/` — test media (`clip.mp4`, `hls/clip.m3u8`) used by the e2e harness.

### HTTP routes
- `GET /api/assign-worker` → plain text `PUBLIC_ORIGIN` (the worker origin clients use to build the WS URL).
- `GET /api/video/<uid>/<id>` → video record JSON.
- `POST /api/stat/<uid>/<action>` → stat stub (`{status:"ok"}`).
- `GET /api/storage` → `{status:"ok",data:{used_bytes,limit_bytes,used_percent,available_bytes}}`; `used_bytes` is a 5s-cached scan of `$DOWNLOADS_DIR`. Limit is 50GB.
- `GET /api/folders` → `{status:"ok",data:[]}`; `GET /api/me` → `{status:"ok",data:{user}}`; `POST /api/error-report` → `{status:"ok"}` (stubs).
- `GET/HEAD /api/video-stream/<uid>/<id>` → passthrough media (Range-capable) or HLS hint page.
- `GET/POST /api/mux-proxy/<uid>/<id>` → start ffmpeg job; returns `{ok:true,status,pct}`. Optional `?source_url=` override.
- `GET/HEAD /api/mux-stream/<uid>/<id>` → serve the muxed file as `Content-Disposition: attachment`.
- `GET /api/health` → `{ok:true,sessions}` (also the compose healthcheck).
- `GET /download-hls`, `/download-mp4` → the download progress page.

### WS protocol (`/adonis-ws`, adonis-websocket packet shapes)
Packet types: `0`=OPEN (`{clientInterval}`), `1`=JOIN, `2`=LEAVE, `3`=JOIN_ACK, `5`=LEAVE_ACK, `7`=EVENT (`{topic,event,data}`), `9`=PONG. Client subscribes to `browser:<uid>` (live page) and `download:<uid>` (mux progress). `ws.subscribe()` before `connect()` works — JOIN packets flush on open. nginx proxies the upgrade with a `map` on `$http_upgrade` and 3600s timeouts.
- Binary frames are sent over the WS as binary messages with an 8-byte header: `byte0=86, byte1=1, bytes2-3=width(u16LE), bytes4-5=height(u16LE), bytes6-7=0, bytes8..=JPEG`. Viewport is exactly 1280×720 so client input coords map 1:1.
- Frame pump: server drives capture (`PUMP_MS=250`); re-captures when dirty/animating/stale (`IDLE_STALE_MS=2000`, `ANIM_REFRESH_MS=800`). A static page stops sending frames after it goes idle — the client canvas holds the last frame.
- Client only emits `nextFrame` after drawing a frame; server does NOT wait for the client to pump.

### Download / mux flow
`downloadVideo(video)` in disk.js sets `localStorage['video_downloader:download']=id` and navigates to `/download-mp4` (or `/download-hls`). `index.html` reads `video_downloader:uid`/`video_downloader:download`, subscribes `download:<uid>`, calls `/api/mux-proxy/<uid>/<id>?source_url=…`, handles `progress`/`done`/`error`, then redirects to `/api/mux-stream/<uid>/<id>` (attachment). Muxing is `ffmpeg -c copy` (+ `-bsf:a aac_adtstoasc` only for m3u8/ts sources) `-movflags +faststart`; each input gets its own `-user_agent` + `-headers` (page Referer, plus a bounded `Range: bytes=0-<size-1>` only when a headers-only probe saw the server reject ffmpeg's default open-ended range — some CDNs 403 it, while others misbehave on an explicit range end even though they accept open ranges, so the override is never sent unconditionally; playlists are excluded because their segment requests inherit the same headers); progress via `-progress pipe:1` + ffprobe duration. Output: `$DOWNLOADS_DIR/<uid>_<id>.mp4` — **temporary**: deleted via `mux.markDelivered()` as soon as it has been fully streamed to the client (hooked into `streamFileWithRange`'s `finish` event in server.js).

### Data layout & env vars
- `DATA_DIR` (default `backend/data`) — scratch dir only; the registry is in-memory and any leftover `videos.json` is deleted at startup (`store.purge()`).
- `DOWNLOADS_DIR` (default `backend/../data/downloads`) — temporary muxed output (`mux.js`). This is what `/api/storage` scans.
- **No-persistence policy**: nothing about user videos survives a restart. `server.js` calls `store.purge()` + `mux.purge()` at startup (wipes the downloads dir), `mux.markDelivered()` deletes each file right after full delivery, `fail()` removes partial output, and `mux.startSweep()` expires undelivered files after ~15 min. Under Docker, `/app/data` is deliberately **not** bind-mounted to the host — it's container-local scratch. If you change this, keep the wipe-on-startup guarantee.
- There is intentionally **no** `backend/data/downloads/`; it was removed as an orphan.

## Stealth / anti-bot bypass (host sites' anti-bot protection)

The worker browser must look like a real Chrome window to the target site
(video sites, Cloudflare, DataDome, ...), not an automation harness. A plain
headless Playwright Chromium fails every fingerprint check:

- `channel: 'chromium'` (full Chromium in Playwright's "new headless" mode,
  not the headless-shell build) restores `window.chrome`,
  `navigator.plugins` (5 PDF viewers) and `pdfViewerEnabled`; the shell has
  none of them. Falls back to the headless shell if only that is installed.
- `--disable-blink-features=AutomationControlled` (capital `A` — case
  sensitive; lowercase does nothing) disables Blink's AutomationControlled
  feature, which is what makes `navigator.webdriver === true` under CDP.
  With it, `navigator.webdriver` reads `false`.
- `lib/stealth.js`'s init script (registered with `page.addInitScript`
  **before** `goto()`, so it runs before any page script) pins
  `navigator.webdriver` to `false`, defines `window.chrome` if missing,
  fakes `navigator.plugins` if empty, sets `navigator.languages` to
  `['en-US', 'en']`, and deletes `__webdriver_*` / `cdc_*` /
  `__selenium_*` / `__playwright` globals.

The UA is already non-headless (`newContext` userAgent), so `HeadlessChrome`
never appears. What is **not** hidden: CDP `Runtime.evaluate` / `Input.dispatch*`
calls after load (frame-pump screenshots + input forwarding) — the strictest
detectors can still spot `isTrusted === false`. Perfect stealth would need a
headed browser under Xvfb; the JS-level markers above are what the common
anti-bot checks actually test.

## Gotchas (learned the hard way)
- **This repo is a SHA-256 object-format git repo** (`extensions.objectformat=sha256`, 64-hex IDs). `actions/checkout@v4` fails on it with `fatal: couldn't find remote ref <64-char-id>` (it inits an SHA-1 workspace). The workflow must use `actions/checkout@v6`+, which inits SHA-256 workspaces for SHA-256 repos. Don't downgrade checkout to v4 or earlier.
- **Compose build files**: the repo uses `Containerfile`, not `Dockerfile` — `compose.yml` must set `build.dockerfile: Containerfile` for each service (it failed with "open Dockerfile: no such file or directory" otherwise).
- **ffmpeg progress units**: ffmpeg emits `out_time_us` (microseconds) and, in some builds, a mislabelled `out_time_ms` that ALSO carries microseconds. `mux.js` prefers `out_time_us` and divides by `1e6`. Don't "fix" it back to `/1000` — that produced `11:05:20` elapsed for a 40s clip.
- **ffmpeg per-input options**: `-user_agent`/`-headers` placed before an `-i` apply to THAT input only — repeat them for every input (a single global `-user_agent` leaves the audio input bare). Range handling is probe-driven: some CDNs 403 ffmpeg's default open-ended `Range: bytes=0-`, but other servers misbehave on an explicit range end even when they accept open ranges — so `mux.js` probes each input before muxing (`probeSize`: 1-byte range GET for the exact size; `probeOpenRange`: headers-only open-range GET) and sends a bounded `Range` only when the open range was rejected and the size is known. Playlist inputs (HLS/DASH) are excluded — their segment requests inherit the same headers, so a range sized to the playlist would truncate every segment.
- **`index.html` needs `js/regenerator-runtime.min.js` before `Ws.browser.min.js`**, or `adonis.Ws` is undefined (`regeneratorRuntime is not defined`) and the download page silently fails. The old cdnjs babel-polyfill 6.26.0 was replaced by this vendored file (only Ws needs regenerator).
- **Angular is bootstrapped explicitly, not via `ng-app`** — `frontend/index.html`'s `<body>` carries `ng-cloak` + `ng-controller="RootController"` but NO `ng-app`; `frontend/js/disk.js` ends with `if (!angular.element(document.body).injector()) { angular.bootstrap(document.body, ["app"]); }`. Reason: every page script is `defer`, so Angular's auto-bootstrap (jQuery.ready → angularInit) can fire before `disk.js` registers module `app` — in the wild that threw `[$injector:modulerr]` on the first load and left the page ng-cloaked (blank). If you re-add `ng-app`, the auto-bootstrap collides with the explicit one (`btstrpd`) — keep exactly one bootstrap path.
- **The backend container has no frontend files** — `/app` in `yavd-backend-1` contains only `backend/` contents (no `css/`, `js/`, `fonts/`, `images/`). Under Docker every same-origin static request is served by the frontend container's nginx, so `/js/*.min.js` etc. work; but never assume the backend container can serve a frontend asset by itself. The icon font being a data: URI inside the inlined CSS (see css/ & fonts/) makes the download page's icons independent of which container serves the page. Don't re-add URL-referenced fonts/CSS to `backend/index.html`.
- **Lighthouse simulated FCP is bimodal** (~0.8s vs ~2.0s, score 94–100) on the same page with identical settings. It's inherent simulation variance: a deferred script's `EvaluateScript` racing the observed-FCP cutoff determines whether it enters the Lantern graph (verified by dumping the simulation graph via `@paulirish/trace_engine`). Observed FCP is ~200–350ms in all runs. Don't chase the ~2.0s runs as a regression.
- **`unused-javascript` cannot fully pass** — `disk.min.js` (~40KB, 96.5% unused) and `angular.min.js` (~28KB, 51% unused) are flagged; Angular can't be subsetted and disk.js is one file. Documented limitation, not a regression.
- **Attachment navigation**: when the download page redirects to `/api/mux-stream`, the browser fires the request and aborts the navigation (`net::ERR_ABORTED`) because of `Content-Disposition: attachment`. That's correct — the download starts; don't treat the aborted navigation as a bug. In Playwright, track it via `page.on('request')`, not `waitForURL`.
- **Session cleanup**: browser sessions are kept `SESSION_GRACE_MS=30000` after the WS disconnects, then reaped. `sessions` in `/api/health` may be non-zero briefly after clients disconnect — that's the grace window, not a leak.
- **Downloads aren't statically served** — they're only reachable via `/api/mux-stream` (nginx proxies it; the backend's static handler blocks `/data`).
- **No navigation-approval flow**: the server never emits `navigationApprovalRequired`; popup handling is via `context.on('page')` after `newPage()` with an identity check.
- **Backend image size**: the backend Containerfile installs ffmpeg + `npx playwright install --with-deps chromium` (~1GB+ image). First build is slow; layer order (deps → browsers → source) keeps rebuilds fast.

## css/ & fonts/
- `frontend/css/app.css` (~41KB) is the hand-authored monochrome design system: design tokens (`--ink-*` grayscale palette), the Bootstrap subset actually used, and all `vf-*`/`vfq-*` app classes for `frontend/index.html` + `backend/index.html`. It replaced the old bundled `disk.css` (450KB, which bundled unused Font Awesome + full Bootstrap). `frontend/css/app.min.css` (~30KB) is its generated minified copy (`clean-css-cli@5.6.3 -O2`) — **not checked in**; it's generated at image build by `frontend/Containerfile`. Edit `app.css`, then regenerate `app.min.css` locally (same command as the image build) to refresh the inlined `<style>` block of both pages.
- **Both stylesheets are inlined into `<head>` of both pages** — the `<style>` block is the contents of `css/icons.css` + `css/app.min.css` concatenated, so first paint has zero render-blocking CSS requests (Lighthouse render-blocking insight passes). The inline block is generated from the source files; keep the sources in `css/` and regenerate after edits. The CSP `style-src 'unsafe-inline'` covers the inline styles.
- Bootstrap Icons 1.13.1: local subset `frontend/css/icons.css` (~9KB) — an `@font-face` with a 4.2KB woff2 embedded as a **data: URI** and `font-display: swap`. Pages make **zero font requests**: icons are available at first paint, the network dependency tree stays flat (the dependency-tree insight passes deterministically — data: URLs are skipped by construction), and the download page works in the backend container too (see Gotchas). Regeneration recipe is in the `icons.css` header comment (pyftsubset → base64 embed). `frontend/fonts/bootstrap-icons.woff2` is kept only as the regeneration source — `frontend/Containerfile` still copies `fonts/`, but no served page references the font by URL. The former cdnjs bootstrap-icons `<link>` is gone from both pages.
- CSP: `frontend/nginx.conf` has `font-src 'self' data: https://cdnjs.cloudflare.com` (3 copies — main, `/download-*` and static location blocks). Keep all three in sync; `data:` is required for the embedded font.
- Font Awesome was removed entirely — no `fa*` classes are used anywhere.

## Running

Docker (recommended):
```bash
docker compose up --build
# open http://localhost:8000
```

Local dev (no Docker):
```bash
cd backend && npm install   # first time only (playwright, ws)
node server.js              # or: npm start
# open http://localhost:8000
```

Requires `ffmpeg`/`ffprobe` on PATH (for muxing) and a Playwright Chromium build (`backend/node_modules` + browser cache) for local dev. Docker builds handle both automatically. See `README.md` for details.