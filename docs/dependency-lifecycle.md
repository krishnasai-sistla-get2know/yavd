# Dependency lifecycle

This document records which dependencies are maintained, which are
end-of-life, and how updates are applied. It replaces ad-hoc
"upgrade when noticed" behaviour with a routine process.

## Runtime versions (one policy)

- Exact pin (reproducible): `.nvmrc`, CI `setup-node`, and both
  Containerfiles use **Node 22.14.0**.
- Supported range (local dev): `engines` in `package.json`
  (root, `backend/`, `frontend/`) declares `>=22.14.0 <23.0.0`.
  A newer 22.x patch is acceptable locally; a new major requires
  updating the pins, the lockfiles and this policy together.

## End-of-life exception: AngularJS 1.8.3

AngularJS 1.8.3 is the final release of AngularJS; it receives no
security fixes and is not maintained. The frontend still uses it
because `frontend/js/disk.js` is built on it.

Mitigations while it is used:

- The copy is vendored, SRI-pinned, and byte-identical to the
  pinned cdnjs build — no unpinned fetch, no transitive surprises.
- The vendored file is checked by `npm run assets:check` and by the
  browser smoke tests.
- Quarterly: check the AngularJS GitHub advisories and the
  `frontend/vendor/angular.min.js` hash; if an advisory affects the
  pinned file, treat it as a security fix (replace the vendor file
  and update the SRI hash in one PR, then run the gates).

Migration plan (not yet done): replace the AngularJS app in
`frontend/index.html` + `disk.js` with a framework-free or modern
framework implementation that preserves the session bootstrap, WS
protocol, detection and download flow. Do not add new features that
depend on AngularJS in the meantime; prefer plain JS/Bootstrap
markup for new UI.

## Routine upgrades

- **Bootstrap 5.1.3** (vendored): upgrade through a PR that updates
  `frontend/vendor/bootstrap.bundle.min.js`, the SRI hash in
  `frontend/index.html`, and any CSS in `frontend/css/app.css` that
  depended on the old version. `assets:check` + smoke tests gate it.
- **nginx 1.27.4-alpine** (frontend base image): Dependabot proposes
  digest bumps for `frontend/Containerfile`; merge after the
  frontend gate, image build and Trivy scan pass.
- **Node base images** (`backend/Containerfile`, `frontend/Containerfile`):
  Dependabot proposes digest bumps; merge after builds pass.
- **npm dependencies** (`backend/`, `frontend/`, root): Dependabot
  opens weekly PRs; `npm audit --audit-level=high` runs in CI.
- **GitHub Actions**: Dependabot proposes full-SHA bumps; merge
  after the gates pass.
- **yt-dlp**: pinned by version + SHA-256 in `backend/Containerfile`.
  Bump version and SHA together from the official `SHA2-256SUMS`.

## Automated checks

- `npm audit --audit-level=high` — backend and frontend, in the
  `test` job.
- Trivy container scan — both images, on pull requests.
- `npm run assets:check` — drift, syntax, SRI.

## Review cadence

- Weekly: Dependabot PRs (actions, npm, containers).
- Quarterly: AngularJS advisories, Bootstrap/nginx major releases,
  and a review of whether the AngularJS migration should start.
