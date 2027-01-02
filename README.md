# YAVD — Yet Another Video Downloader

[![Build & publish containers](https://github.com/krishnasai-sistla-get2know/yavd/actions/workflows/build-and-publish.yml/badge.svg)](https://github.com/krishnasai-sistla-get2know/yavd/actions/workflows/build-and-publish.yml)

A self-contained, fully local build of **YAVD** (Yet Another Video Downloader). It pairs the
original AngularJS frontend (`frontend/`) with a **local Node backend** (`backend/`) that replaces
the original remote backend, so browsing, live page rendering, video detection, preview,
and download all run on your own machine — no external services, no accounts.

**Live frontend (GitHub Pages):** <https://krishnasai-sistla-get2know.github.io/yavd/>

Published from `frontend/` by the `pages` job in `.github/workflows/build-and-publish.yml`
on pushes to `main` (the minified `.min.js`/`.min.css` companions are generated in CI,
same as `frontend/Containerfile`). The backend is **not** deployed there, so Fetch /
video detection / download will fail against the missing `/api/` and `/adonis-ws`
endpoints — use Docker or local below for the full app.

The app is split into two services, each with its own `Containerfile`, wired together by
`compose.yml`:

- **frontend** — nginx serving the static site and reverse-proxying `/api/`, `/adonis-ws`
  and the download pages to the backend, so everything is **same-origin** on
  **`http://localhost:8000`**.
- **backend** — Node.js: REST API, WebSocket stream, Playwright Chromium worker, ffmpeg muxing,
  extractor binary (yt-dlp, pinned 2026.12.12, installed in the image; download the standalone Linux binary
  for local dev).

## What it does

- **Browse a URL** in a headless Chromium session and watch the page live in the browser
  (server captures frames over a WebSocket and paints them to a canvas; you can click and
  type into the rendered page).
- **Detect videos** on the page (direct MP4/stream sources and HLS playlists), with size,
  duration, and thumbnail estimates. **Host pages** (watch pages, embeds,
  playlists, channels) are resolved by the extractor binary (`yt-dlp`) — the player uses a `blob:` `< video>` src
  and non-media responses (a non-standard content type / `.m4s` segments) that DOM/response sniffing
  can't see — and each entry is delivered with its best video-only + best audio-only format, muxed by ffmpeg.
- **Preview** a detected video (Range-capable passthrough).
- **Download** a detected video: the server muxes/copies it with `ffmpeg` and streams the
  result back as an attachment, with a live progress bar.

## Privacy guarantee — server-side no persistence, client-side localStorage

The no-persistence guarantee applies to the **server**. Your browser
keeps a small amount of state locally (see below) — that is a
client-side exception, not server storage.

**Server-side — nothing about your videos survives a restart:**

- The video registry is **in-memory only** — any leftover `videos.json` is deleted at startup.
- Muxed downloads are written to a temporary dir and **deleted the moment they are fully delivered** to your browser (undelivered files are swept after ~15 minutes; failed jobs leave no partial file).
- Under Docker the backend's data dir is **container-local scratch**, deliberately **not bind-mounted** to the host.
- User URLs are never written to logs — logs are structured JSON recording only hostnames and event names.

**Client-side — persists in your browser's `localStorage`:**

| Key | What it stores |
|---|---|
| `video_downloader:uid` | The server-issued session uid (needed to key API/WS calls) |
| `video_downloader:download` | The id of the video you last chose to download |
| `video_downloader:videos` | The detected-video list, so it can be restored on reload |

These keys stay in the browser until you clear them — the server does
not store them, and restarting the server does not clear them.
The session cookie itself is HttpOnly and expires with the session
lifetime.

**Clearing browser data:** in a browser, use the site's
"Clear site data" / "Clear browsing data" option (for example, Chrome:
Settings → Privacy and security → Site settings → clear the site's
data; Firefox: Settings → Privacy → Clear Data). Or open the browser
console on the origin and run `localStorage.clear()`. After clearing,
reload — a new server session is created on load.

This is a guarantee, not a preference: do not bind-mount the backend data dir or persist the registry without removing the startup wipes (`store.purge()` / `mux.purge()`).

## Quick start (Docker — recommended)

```bash
docker compose up --build
```

Then open **http://localhost:8000**, paste a page URL, and click **Fetch**.

Both containers run **unprivileged** (frontend: nginx user on port 8080; backend: the `node`
user) with `no-new-privileges` and all capabilities dropped, and the app is published on
**loopback only** (`127.0.0.1:8000`) — reachable from this machine, not from the LAN.

**No video persistence**: the video registry lives only in memory, muxed downloads are
deleted the moment they have been delivered to you, and everything is wiped at startup.
Nothing about your videos is written to the host (the backend's data dir is container-local
scratch space, not a bind mount).

## Quick start (local, without Docker)

Requirements:

- **Node.js** 22.14.0 — pinned exactly in `.nvmrc`, CI and the Containerfiles; `engines` in `package.json` declares the supported range `>=22.14.0 <23.0.0` (a newer 22.x patch is fine locally).
- **ffmpeg** and **ffprobe** on your `PATH` (used for download muxing).
- **Playwright Chromium** (installed automatically by `npm install` / `npx playwright install chromium`).

```bash
cd backend
npm install                 # installs ws + playwright
npx playwright install chromium   # if the browser isn't already cached
node server.js              # or: npm start
npm test                   # node:test suite (unit + HTTP/WS integration + fixture mux + browser smoke)
```

From the repo root, `npm run assets:build` / `npm run assets:check` generate
and verify the frontend assets, and `npm test` runs the frontend smoke tests
plus the backend suite.

The mux integration tests are **required, not skipped**: they fail when ffmpeg/ffprobe is
missing (CI installs it), so a dependency regression can never pass silently.

In this mode the backend serves the static frontend from `frontend/` itself, single port,
same as before. The `.min.js`/`.min.css` companions are not checked in (they are minified at
image build by `frontend/Containerfile`); in this mode the backend serves the readable
sources for those URLs automatically. Then open **http://localhost:8000**.

## Usage

1. Enter a URL in the box on the home page and submit.
2. A live rendering of the page appears; detected videos are listed in the sidebar with
   type / size / duration badges.
3. Click a video's thumbnail to download it. A progress page shows muxing status, then the
   browser saves the `.mp4`.

Detected videos and your session uid persist in your browser's `localStorage`
(`video_downloader:uid`, `video_downloader:download`, `video_downloader:videos`) — that's
client-side only; the uid itself is the server-issued session uid (see *Sessions &
authorization* below). The server keeps **no** record of them: the registry is in-memory and
is wiped on every restart. Clearing the browser's site data (see *Privacy guarantee*
above) removes the client-side copies.

## Configuration

| Variable | Default | Meaning |
|---|---|---|
| `PORT` | `8000` | Backend HTTP/WS listen port (`0` = ephemeral, used by tests) |
| `BIND_HOST` | `0.0.0.0` | Interface to bind — `0.0.0.0` inside the container (nginx reaches it over the compose network); set `127.0.0.1` for a loopback-only local run |
| `PUBLIC_ORIGIN` | `http://localhost:<PORT>` | Fallback origin for `/api/assign-worker` (which otherwise reports the **request's own origin** — Host / `X-Forwarded-Host` + `X-Forwarded-Proto` — so the WS URL always matches the page and the session cookie is sent), plus the cookie `Secure` flag and the WS Origin allowlist. `compose.yml` exposes `PUBLIC_ORIGIN=${PUBLIC_ORIGIN:-http://localhost:8000}`; set it for LAN/custom-port/https deploys |
| `STATIC_ROOT` | `../frontend` | Directory the backend serves statically (local dev only; unused in Docker) |
| `DATA_DIR` | `backend/data` | Scratch dir (registry is in-memory; any leftover `videos.json` is deleted at startup) |
| `DOWNLOADS_DIR` | `../data/downloads` | Where muxed output is written (temporary — deleted once delivered, wiped at startup) |
| `ALLOW_PRIVATE_URLS` | `0` | **Security**: SSRF guard blocks private/loopback/link-local/metadata targets everywhere — request time, every redirect hop, and at connect time through the egress proxy (full IPv6/NAT64 coverage). Set `1` only for local fixture testing — never in production |
| `EGRESS_PROXY` | `1` | Loopback-only CONNECT proxy that child processes (ffmpeg/ffprobe/yt-dlp/Chromium) egress through, so their connections are DNS-pinned and SSRF-checked at connect time |
| `SESSION_SECRET` | random per-process | HMAC key signing session cookies/tokens — set a stable value in production (otherwise sessions do not survive a restart) |
| `SESSION_COOKIE_NAME` | `yavd_session` | Name of the HttpOnly `SameSite=Strict` session cookie |
| `MAX_SESSIONS` | `10` | Browser session cap |
| `MAX_MUX_JOBS` | `3` | Concurrent ffmpeg jobs cap |
| `MAX_MUX_DURATION_SEC` / `MAX_MUX_BYTES` | `7200` / `2 GiB` | Per-download duration/size caps — enforced on the **actual** output (a size watchdog kills the job when the written file exceeds the cap), not just estimates |
| `MAX_STREAM_BYTES` | `2 GiB` | Cap on a single `/api/video-stream` passthrough response body |
| `MAX_BODY_BYTES` | `64 KiB` | Cap on API request bodies (stats / error reports) |
| `MAX_DETECTIONS` / `MAX_EXTRACTOR_ENTRIES` | `50` / `50` | Per-browser-session caps on generic detections and yt-dlp extractor entries (a channel page cannot register thousands of videos) |
| `MAX_PROBE_CACHE_ENTRIES` | `200` | LRU size cap for the probe cache |
| `SESSION_LIFETIME_MS` / `JOB_TIMEOUT_MS` | `30 min` | Session expiry / per-job timeout |
| `STORAGE_LIMIT_BYTES` | `50 GB` | Reported in `/api/storage` **and enforced**: mux jobs check the storage budget before starting |
| `CHROMIUM_SANDBOX` | `0` | Chromium's sandbox needs unprivileged user namespaces, which Docker's default seccomp profile blocks — set `1` together with `security_opt: seccomp:unconfined` only where the kernel allows it |
| `IGNORE_HTTPS_ERRORS` | `0` | **Security**: disables Chromium certificate validation — local-fixture escape hatch only |
| `HTTP_RATE_PER_MIN` / `MUX_RATE_PER_MIN` | `300` / `20` | Per-IP request rate limits |

### Sessions & authorization (mandatory)

Every video, mux, stream, stat, storage and WebSocket operation requires a **server-issued
session**: `POST /api/session` creates one (uid from `crypto.randomBytes`, HttpOnly
`SameSite=Strict` cookie), and the session's uid must match the uid in the path/WS topic.
There is no endpoint that issues credentials for an arbitrary uid. The frontend bootstraps
this on load (`GET /api/me` → reuse the cookie session, or `POST /api/session` on 401) and
only then connects the WebSocket — client-generated uids are never trusted. Tokens are
stateless (`uid.exp.sig`, HMAC-signed, valid for `SESSION_LIFETIME_MS`); the signing secret
is random per process by default, so previously issued tokens stop validating after a
restart — set `SESSION_SECRET` to a stable value if you want them to survive restarts.

### Origins / hardcoded localhost

The frontend no longer hardcodes `localhost:8000`: `index.html` derives
`WORKER_DOMAIN`, `WS_DOMAIN` and `CF_WORKER_DOMAIN` from `window.location`, and the WS URL
built by `disk.js` comes from `/api/assign-worker`, which reports the **request's own origin**
(Host / `X-Forwarded-Host` + `X-Forwarded-Proto`, falling back to `PUBLIC_ORIGIN`). That
matters because the session cookie lives on the origin the user actually accessed — if the WS
URL pointed at a different host (e.g. `PUBLIC_ORIGIN` while the user is on `127.0.0.1` or a
LAN IP), the handshake would carry no cookie and every JOIN would fail with "Sign in
required". Under Docker, nginx publishes the app on
**`127.0.0.1:8000`** (loopback-only; the container listens unprivileged on 8080) and proxies
all backend routes on the same origin, so the app works from any host/port. To change the
port, edit the `127.0.0.1:8000:8080` mapping in `compose.yml` and set `PUBLIC_ORIGIN`
accordingly (e.g. `PUBLIC_ORIGIN=http://<host>:<port> docker compose up`). The `?worker=`
URL override is disabled (`VF_ALLOW_WORKER_OVERRIDE = false`).

## Dependency lifecycle

- **Node:** exact pin 22.14.0 in `.nvmrc`, CI and Containerfiles;
  supported range `>=22.14.0 <23.0.0` in `engines`.
- **AngularJS 1.8.3:** end-of-life (final release, no security
  fixes). Documented exception: vendored, SRI-pinned, byte-identical
  to the pinned cdnjs build, with a migration plan — see
  `docs/dependency-lifecycle.md`.
- **Bootstrap 5.1.3 / nginx 1.27.4:** upgraded through Dependabot
  PRs gated by `assets:check`, image builds and Trivy scan.
- **Automated checks in CI:** `npm audit --audit-level=high`
  (backend + frontend) and Trivy container-image scanning
  (HIGH/CRITICAL, fixable) on pull requests. Dependabot covers
  GitHub Actions (full SHAs), npm and Containerfile base images.

## Project structure

```
compose.yml               # local deploy: frontend + backend (loopback-only publish)
.dockerignore             # keeps build contexts small (repo-root context for both images)
frontend/
  Containerfile           # unprivileged nginx image (USER nginx, port 8080)
  nginx.conf              # static serving + reverse proxy to backend (temp paths under /tmp)
  index.html              # the whole frontend (AngularJS)
  js/
    disk.js               # app core source (de-minified) — WS client, detection UI, download flow
    Ws.browser.js         # adonis-websocket client source (de-minified; vendored bundle)
    regenerator-runtime.min.js  # vendored polyfill — must load before Ws.browser.min.js
    disk.min.js           # minified companion — generated at image build (Containerfile), not in repo
    Ws.browser.min.js     # minified companion — generated at image build; what the pages load
    jquery/bootstrap/angular    # CDN-first (pinned + SRI) with local vendor/ fallback loader
  vendor/                 # jquery 3.7.1 / bootstrap 5.1.3 / angular 1.8.3 — byte-identical
                          # copies of the cdnjs builds (SRI-verified in CI)
  package.json            # build tools only: terser@5.46.1 + clean-css-cli@5.6.3 (locked)
  package-lock.json
  css/app.css             # monochrome design system (hand-authored, slim)
  css/app.min.css         # minified copy — generated at image build (Containerfile), not in repo; inlined into both pages' <head>
  css/icons.css           # Bootstrap Icons 1.13.1 subset — 4.2KB woff2 as a data: URI, inlined
  fonts/bootstrap-icons.woff2  # icon-font source for regenerating icons.css (not served)
  images/                 # logo.svg, hero.svg, logo.ico, blank.jpeg (thumbnail fallback)
package.json             # root scripts: assets:build, assets:check, test (smoke + backend)
scripts/
  build-assets.js         # single source of truth for minification + inline-CSS regeneration
  inline-css.js           # regenerates the inlined <style> blocks of both pages from
                          # css/icons.css + css/app.min.css (--check mode catches drift)
  frontend-smoke.test.js  # checked-in frontend smoke tests (loader, session, WS, download flow)
backend/
  Containerfile           # node + ffmpeg + Playwright Chromium image (USER node, yt-dlp verified at build)
  server.js               # HTTP server + routing (delegates WS/static to lib/)
  browserWorker.js        # Playwright sessions, frame pump, input, media detection
  mux.js                  # ffmpeg download/mux jobs with progress (size watchdog, storage budget)
  index.html              # download progress page (served at /download-hls, /download-mp4)
  lib/config.js          # central config + startup validation
  lib/urlSafety.js       # SSRF guard (IPv4/IPv6/NAT64/6to4/CGNAT coverage)
  lib/httpSafe.js        # safe fetch wrapper: redirect re-validation + DNS pinning + body caps
  lib/egressProxy.js     # loopback CONNECT proxy for ffmpeg/ffprobe/yt-dlp/Chromium egress
  lib/auth.js            # server-issued sessions (HttpOnly cookie) + Origin checks
  lib/storage.js         # downloads-dir usage accounting
  lib/logger.js          # structured JSON logging (hostnames only, never raw URLs)
  lib/static.js          # static frontend serving (local dev; short cache + ETag)
  lib/wsServer.js        # adonis-websocket protocol, session-required JOINs
  lib/media.js           # headSize/fetchImage/ffprobe probe cache (LRU)
  lib/store.js           # detected-video registry (in-memory Map, uid/id validated)
  lib/detect.js           # media classification + HLS parsing
  lib/stealth.js         # Playwright/Chromium automation-marker stripping
  test/                  # node:test suite (unit + HTTP/WS integration + fixture mux)
  fixtures/               # test media (clip.mp4, hls/clip.m3u8)
  package.json            # ws + playwright
.github/workflows/build-and-publish.yml  # CI: tests + npm audits, frontend gate (assets/syntax/SRI/smoke), Trivy scan, GHCR build/publish for both images + GitHub Pages publish
.github/dependabot.yml    # weekly updates for actions (SHAs), npm and Containerfile images
CONTRIBUTING.md          # contribution, asset and supply-chain rules
SECURITY.md              # security reporting and known limitations
docs/dependency-lifecycle.md  # EOL exception (AngularJS), upgrade process, review cadence
LICENSE                 # ISC
data/                     # runtime scratch (temporary muxed downloads) — gitignored
```

## API surface (same origin)

| Route | Method | Purpose |
|---|---|---|
| `/api/assign-worker` | GET | Returns the worker origin (plain text) clients use to build the WS URL — derived from the request's own Host / `X-Forwarded-Host` (+ `X-Forwarded-Proto`), falling back to `PUBLIC_ORIGIN`, so the WS handshake carries the session cookie on any access host |
| `/api/session` | GET/POST | Create a session: `{uid, token}` + HttpOnly `SameSite=Strict` cookie (uid is server-issued, `crypto.randomBytes`) |
| `/api/me` | GET | Session check → `{user:{uid}}` (401 when no valid session) |
| `/api/video/<uid>/<id>` | GET | Video record JSON `[session]` |
| `/api/video-stream/<uid>/<id>` | GET/HEAD | Range-capable media passthrough (preview) `[session]` |
| `/api/mux-proxy/<uid>/<id>` | GET/POST | Start a download/mux job (`?source_url=` optional) `[session]` |
| `/api/mux-stream/<uid>/<id>` | GET/HEAD | Serve the muxed file as an attachment `[session]` |
| `/api/storage` | GET | `{used_bytes, limit_bytes, used_percent, available_bytes}` `[session]` |
| `/api/stat/<uid>/<action>` | POST | Stats stub `[session]` |
| `/api/folders` | GET | Stubs `[session]` |
| `/api/error-report` | POST | Stub |
| `/api/health` | GET | `{ok, uptime_sec, sessions, browser, active_mux_jobs, storage}` |
| `/download-hls`, `/download-mp4` | GET | Download progress page |
| `/adonis-ws` | WS | adonis-websocket packet protocol (topics `browser:<uid>`, `download:<uid>`) — JOIN requires the session's uid to match the topic uid |

`[session]` = a server-issued session (HttpOnly cookie, `X-Session-Token` header or
`?token=`) whose uid must match the uid in the path — see `backend/lib/auth.js`. The old
`/api/session-token?uid=<uid>` endpoint (which issued tokens for **arbitrary** uids) is gone.

## Notes & troubleshooting

- **Downloads**: muxed files are written to `data/downloads/` and are **not** exposed over
  static HTTP — they're only reachable via `/api/mux-stream`. When the download starts, the
  browser may report an aborted navigation; that's expected (the response is an attachment).
- **No video persistence**: a muxed file is deleted immediately after it has been fully
  delivered to your browser; undelivered files are swept after ~15 minutes, failed jobs leave
  no partial file behind, and the downloads dir + video registry are wiped at every startup.
  Reloading the download page after the file was delivered simply re-runs the job.
- **Live rendering**: a static page stops streaming frames once idle (the canvas keeps the
  last frame). Sessions are kept ~30s after a client disconnects, then cleaned up.
- **Port in use**: change the `127.0.0.1:8000:8080` mapping in `compose.yml` and set
  `PUBLIC_ORIGIN` accordingly; the frontend adapts automatically.

## Development notes

See **`AGENTS.md`** for architecture details, load-order constraints, the WS frame
format, and the gotchas learned while building this (ffmpeg progress units,
regenerator-runtime ordering, attachment navigation, session cleanup).