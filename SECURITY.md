# Security

## Reporting a vulnerability

Report security issues privately rather than in a public issue:

- Open a GitHub Security Advisory for this repository, or contact the
  maintainer through GitHub.
- Include the affected route, container, or dependency, reproduction
  steps, and the impact (for example SSRF, session bypass, or a
  persisted download).

Do not include private URLs, cookies, or session tokens in the report.
The maintainer aims to acknowledge within a few days and to fix
confirmed issues before any public disclosure.

## What is protected

- **Sessions:** every video, mux, stream, stat, storage and WebSocket
  operation requires a server-issued session whose uid matches the
  path/topic uid. Uids are minted with `crypto.randomBytes` and stored
  in an HttpOnly `SameSite=Strict` cookie. There is no endpoint that
  issues credentials for an arbitrary uid.
- **SSRF:** `backend/lib/urlSafety.js` and `backend/lib/httpSafe.js`
  validate every URL, every redirect hop, and DNS pinning at connect
  time, including IPv6, NAT64, 6to4, CGNAT and TEST-NET ranges. Child
  processes (ffmpeg, ffprobe, yt-dlp, Chromium) egress through the
  loopback-only `backend/lib/egressProxy.js`.
- **Supply chain:** GitHub Actions are pinned to full commit SHAs,
  container base images to digests, and the yt-dlp binary is verified
  against a pinned SHA-256 transcribed from the official
  `SHA2-256SUMS` (cross-checked at build time). Dependabot proposes
  updates; they are merged only after the PR gates pass.
- **Persistence:** the server-side registry is in-memory and muxed
  downloads are temporary and deleted once delivered. Client-side
  `localStorage` keys (`video_downloader:uid`, `video_downloader:download`,
  `video_downloader:videos`) are the exception — see the privacy
  section in `README.md` for how to clear them.

## Known limitations

- The default deployment runs Chromium with `--no-sandbox`
  (`CHROMIUM_SANDBOX=0`), because Docker's default seccomp profile
  blocks the user namespaces its sandbox needs. Set `CHROMIUM_SANDBOX=1`
  with `security_opt: seccomp:unconfined` where the kernel allows it.
  The default loopback-only publication reduces exposure but does not
  eliminate this risk.
- AngularJS 1.8.3 is end-of-life and receives no security fixes.
  See `docs/dependency-lifecycle.md` for the documented exception and
  the migration plan. Vendored copies are SRI-pinned and
  byte-identical to the pinned cdnjs builds.

## Security checks in CI

- `npm audit --audit-level=high` for backend and frontend dependencies.
- Trivy scan of both container images on pull requests (HIGH/CRITICAL,
  fixable findings only).
- Backend test suite (session authorization, SSRF, WS JOIN, mux caps).
- Frontend gate (asset generation, inline-CSS drift, syntax, SRI,
  smoke tests).
