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

## Privacy guarantee — no persistence

YAVD is designed so **nothing about your videos survives a restart**:

- The video registry is **in-memory only** — any leftover `videos.json` is deleted at startup.
- Muxed downloads are written to a temporary dir and **deleted the moment they are fully delivered** to your browser (undelivered files are swept after ~15 minutes; failed jobs leave no partial file).
- Under Docker the backend's data dir is **container-local scratch**, deliberately **not bind-mounted** to the host.
- User URLs are never written to logs — logs are structured JSON recording only hostnames and event names.

This is a guarantee, not a preference: do not bind-mount the backend data dir or persist the registry without removing the startup wipes (`store.purge()` / `mux.purge()`).

## Quick start (Docker — recommended)

```bash
docker compose up --build
```

Then open **http://localhost:8000**, paste a page URL, and click **Fetch**.

**No video persistence**: the video registry lives only in memory, muxed downloads are
deleted the moment they have been delivered to you, and everything is wiped at startup.
Nothing about your videos is written to the host (the backend's data dir is container-local
scratch space, not a bind mount).

## Quick start (local, without Docker)

Requirements:

- **Node.js** 22.14.0 (pinned in `.nvmrc` and `backend/package.json` `engines`).
- **ffmpeg** and **ffprobe** on your `PATH` (used for download muxing).
- **Playwright Chromium** (installed automatically by `npm install` / `npx playwright install chromium`).

```bash
cd backend
npm install                 # installs ws + playwright
npx playwright install chromium   # if the browser isn't already cached
node server.js              # or: npm start
npm test                   # node:test suite (detect/store/urlSafety/auth/config, fixture mux, stealth smoke)
```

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

Detected videos and your client id persist in your browser's `localStorage`
(`video_downloader:uid`, `video_downloader:download`, `video_downloader:videos`) — that's
client-side only. The server keeps **no** record of them: the registry is in-memory and is
wiped on every restart.

## Configuration

| Variable | Default | Meaning |
|---|---|---|
| `PORT` | `8000` | Backend HTTP/WS listen port |
| `PUBLIC_ORIGIN` | `http://localhost:<PORT>` | Origin advertised to clients via `/api/assign-worker` (used to build the WS URL). Set to the **frontend's** public URL in `compose.yml` |
| `STATIC_ROOT` | `../frontend` | Directory the backend serves statically (local dev only; unused in Docker) |
| `DATA_DIR` | `backend/data` | Scratch dir (registry is in-memory; any leftover `videos.json` is deleted at startup) |
| `DOWNLOADS_DIR` | `../data/downloads` | Where muxed output is written (temporary — deleted once delivered, wiped at startup) |
| `ALLOW_PRIVATE_URLS` | `0` | **Security**: SSRF guard blocks private/loopback/link-local/metadata targets by default (including after DNS resolution). Set `1` only for local fixture testing — never in production |
| `SESSION_SECRET` | random per-process | HMAC key for optional session tokens (`/api/session-token`); set a stable value in production |
| `MAX_SESSIONS` | `10` | Browser session cap |
| `MAX_MUX_JOBS` | `3` | Concurrent ffmpeg jobs cap |
| `MAX_MUX_DURATION_SEC` / `MAX_MUX_BYTES` | `7200` / `2 GiB` | Per-download duration/size caps (enforced, not just reported) |
| `SESSION_LIFETIME_MS` / `JOB_TIMEOUT_MS` | `30 min` | Session expiry / per-job timeout |
| `STORAGE_LIMIT_BYTES` | `50 GB` | Reported in `/api/storage` and enforced via free-disk checks before muxing |
| `HTTP_RATE_PER_MIN` / `MUX_RATE_PER_MIN` | `300` / `20` | Per-IP request rate limits |

### Origins / hardcoded localhost

The frontend no longer hardcodes `localhost:8000`: `index.html` derives
`WORKER_DOMAIN`, `WS_DOMAIN` and `CF_WORKER_DOMAIN` from `window.location`, and the WS URL
built by `disk.js` comes from `/api/assign-worker`. Under Docker, nginx publishes the app on
port 8000 and proxies all backend routes on the same origin, so the app works from any
host/port (change the `8000:80` mapping in `compose.yml` if needed — just keep
`PUBLIC_ORIGIN` pointing at the published URL). The `?worker=` URL override is disabled
(`VF_ALLOW_WORKER_OVERRIDE = false`).

## Project structure

```
compose.yml               # local deploy: frontend + backend
frontend/
  Containerfile           # nginx image
  nginx.conf              # static serving + reverse proxy to backend
  index.html              # the whole frontend (AngularJS)
  js/
    disk.js               # app core source (de-minified) — WS client, detection UI, download flow
    Ws.browser.js         # adonis-websocket client source (de-minified; vendored bundle)
    regenerator-runtime.min.js  # vendored polyfill — must load before Ws.browser.min.js
    disk.min.js           # minified companion — generated at image build (Containerfile), not in repo
    Ws.browser.min.js     # minified companion — generated at image build; what the pages load
    jquery/bootstrap/angular    # cdnjs, pinned + SRI (no vendored copies)
    collect                        # tiny inline shim (firstWhere only)
  css/app.css             # monochrome design system (hand-authored, slim)
  css/app.min.css         # minified copy — generated at image build (Containerfile), not in repo; inlined into both pages' <head>
  css/icons.css           # Bootstrap Icons 1.13.1 subset — 4.2KB woff2 as a data: URI, inlined
  fonts/bootstrap-icons.woff2  # icon-font source for regenerating icons.css (not served)
  images/                 # logo.svg, hero.svg, logo.ico, blank.jpeg (thumbnail fallback)
backend/
  Containerfile           # node + ffmpeg + Playwright Chromium image
  server.js               # HTTP server + routing (delegates WS/static to lib/)
  browserWorker.js        # Playwright sessions, frame pump, input, media detection
  mux.js                  # ffmpeg download/mux jobs with progress
  index.html              # download progress page (served at /download-hls, /download-mp4)
  lib/config.js          # central config + startup validation
  lib/urlSafety.js       # SSRF guard (sync + DNS-resolved checks)
  lib/auth.js            # HMAC session tokens + WS Origin checks
  lib/logger.js          # structured JSON logging (hostnames only, never raw URLs)
  lib/static.js          # static frontend serving (local dev)
  lib/wsServer.js        # adonis-websocket protocol, single-owner session claims
  lib/media.js           # headSize/fetchImage/ffprobe probe cache
  lib/store.js            # detected-video registry (in-memory)
  lib/detect.js           # media classification + HLS parsing
  lib/stealth.js         # Playwright/Chromium automation-marker stripping
  test/                  # node:test suite
  fixtures/               # test media (clip.mp4, hls/clip.m3u8)
  package.json            # ws + playwright
.github/workflows/build-and-publish.yml  # CI: tests + GHCR build/publish for both images + GitHub Pages publish (frontend only)
data/                     # runtime scratch (temporary muxed downloads) — gitignored
```

## API surface (same origin)

| Route | Method | Purpose |
|---|---|---|
| `/api/assign-worker` | GET | Returns the worker origin (plain text) clients use to build the WS URL |
| `/api/video/<uid>/<id>` | GET | Video record JSON |
| `/api/video-stream/<uid>/<id>` | GET/HEAD | Range-capable media passthrough (preview) |
| `/api/mux-proxy/<uid>/<id>` | GET/POST | Start a download/mux job (`?source_url=` optional) |
| `/api/mux-stream/<uid>/<id>` | GET/HEAD | Serve the muxed file as an attachment |
| `/api/storage` | GET | `{used_bytes, limit_bytes, used_percent, available_bytes}` |
| `/api/stat/<uid>/<action>` | POST | Stats stub |
| `/api/folders`, `/api/me` | GET | Stubs |
| `/api/error-report` | POST | Stub |
| `/api/health` | GET | `{ok, uptime_sec, sessions, browser, active_mux_jobs, storage}` |
| `/api/session-token?uid=<uid>` | GET | Optional HMAC session token for the uid (future clients) |
| `/download-hls`, `/download-mp4` | GET | Download progress page |
| `/adonis-ws` | WS | adonis-websocket packet protocol (topics `browser:<uid>`, `download:<uid>`) |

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
- **Port in use**: change the `8000:80` mapping in `compose.yml` and `PUBLIC_ORIGIN`
  accordingly; the frontend adapts automatically.

## Development notes

See **`AGENTS.md`** for architecture details, load-order constraints, the WS frame
format, and the gotchas learned while building this (ffmpeg progress units,
regenerator-runtime ordering, attachment navigation, session cleanup).