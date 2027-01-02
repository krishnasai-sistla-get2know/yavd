# Contributing

## Setup

```bash
docker compose up --build   # recommended
# or local:
cd backend && npm install
node server.js              # http://localhost:8000
```

Requirements: Node 22.14.0 (`.nvmrc`, CI and Containerfiles pin this
exact version; `engines` declares the supported range `>=22.14.0 <23.0.0`),
ffmpeg/ffprobe, and Playwright Chromium.

## Asset generation (single source of truth)

Do not hand-run terser/cleancss. Use the root scripts:

```bash
npm ci --prefix frontend      # pinned build tools
npm run assets:build         # minify JS/CSS + regenerate inline CSS
npm run assets:check         # drift, syntax and SRI verification
npm test                    # frontend smoke tests + backend suite
```

`scripts/build-assets.js` is used by both Containerfiles and CI, so
there is one command to maintain. After editing `frontend/js/*`,
`frontend/css/app.css` or a page's inline-CSS block, run
`npm run assets:build` and confirm `npm run assets:check` passes.

## Pull-request gates

Every PR must pass:

1. Backend tests (including ffmpeg-required mux tests — they fail, not
   skip, when ffmpeg is missing).
2. `npm audit --audit-level=high` (backend and frontend).
3. Frontend gate: `assets:build`, `assets:check`, smoke tests.
4. Both container image builds.
5. Trivy container scan (HIGH/CRITICAL, fixable).

## Supply-chain rules

- Pin GitHub Actions to full commit SHAs (add the version as a
  comment). Dependabot proposes SHA bumps.
- Pin container base images by digest (`FROM image:tag@sha256:...`).
  Dependabot proposes digest bumps.
- Bumping yt-dlp: update `YTDLP_VERSION` and `YTDLP_SHA256` in
  `backend/Containerfile` together. The SHA must be the `yt-dlp_linux`
  entry from the official `SHA2-256SUMS` for that version.
- Vendored libraries (`frontend/vendor/`) must stay byte-identical to
  the SRI-pinned cdnjs builds. Changing a version means updating the
  SRI hash in `frontend/index.html`, the vendor file, and the
  `assets:check` verification — in one PR.

## Dependency lifecycle

See `docs/dependency-lifecycle.md`. In short: AngularJS 1.8.3 is an
documented end-of-life exception, Bootstrap and nginx are upgraded
through Dependabot, and npm/container audits run in CI.

## Code notes

- `AGENTS.md` is the agent/architecture guide (load order, WS protocol,
  gotchas). `README.md` is setup and usage. Keep changes consistent
  with the surrounding code and update both when behaviour changes.
- Never commit generated files (`frontend/js/*.min.js`,
  `frontend/css/app.min.css`) — they are gitignored and generated at
  image build / by `assets:build`.
- Never commit runtime state (`backend/data/`, `data/`).
- The session file used to draft a review (`session-*.md`) is local
  scratch, not part of the repository.
