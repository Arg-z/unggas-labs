# dev-run 5 — Product 004, branch mission-004-egg-quality-laboratory @ 618f8b8

Date: 2026-12-06 (UTC). Host: InstaBox muse-2 (identity verified via bare
`instabox whoami >/dev/null && echo ok` — account identity not recorded, per policy).
All execution on muse-2 only; AWS Lightsail untouched.

## Sync

```
instabox exec muse-2 -- 'cd /data/home/unggas-labs && git fetch origin && git checkout mission-004-egg-quality-laboratory && git merge --ff-only origin/mission-004-egg-quality-laboratory'
```

- HEAD after ff-only merge: **618f8b8** ("fix(egg-quality): construct the batch worker with the literal new Worker pattern in the client module"). Previous sync point: 987d8bb.
- Disk free: ~6.8 G.

## Task B — dev-run 5 layers (serial background jobs)

| Layer     | Job id     | Exit code | Observed result |
|-----------|------------|-----------|-----------------|
| typecheck | `9b0e61d2` | 0         | clean           |
| lint      | `afccd482` | 0         | clean (dev-run-4's 3 lint errors fixed in 618f8b8) |
| test      | `518ed114` | 0         | **619/619 passed, 50 files** (244 regression + 375 egg-quality) |
| build     | `0276f13f` | 0         | production build, 0 warnings |

Commands: `cd /data/home/unggas-labs && pnpm {typecheck,lint,test,build}`, each via
`instabox exec muse-2 --background -- '...'`, waited with `instabox jobs wait muse-2 <id>`.

## Worker verification (two ways)

**(a) Build inspection — PASS.** After `pnpm build` (job 0276f13f):
- `grep -l runBatchJob .next/static/chunks/*.js` → compiled worker logic in
  **`.next/static/chunks/0w3lmc-nqa4f6.js`** (module 35633).
- Client chunk `.next/static/chunks/0lkggwb8jj-q0.js` constructs the worker through the
  bundler runtime helper from the literal `new Worker(new URL(...))` in
  `src/features/egg-quality/batch-compute.ts`.
- The raw `.ts` media asset still exists beside the compiled chunk — allowed; the compiled
  chunk is what the runtime loads.

**(b) Runtime probe — PASS, REAL WORKER.** Job `ff952f6d`:
`NEXT_DIST_DIR=.next-dev pnpm exec next start -H 127.0.0.1 -p 3300`, headed Chromium on
`DISPLAY=:1`, batch panel driven through the UI. Observed page text:
`Computed in a Web Worker · 17 derived rows`. The fallback badge is absent.
Screenshots: `/data/home/eq419-visual-evidence/worker-check/batch-panel.png` and
`batch-panel-section.png` (on muse-2; not copied into the repo).
Server stopped afterwards (job exited 143 via SIGTERM — clean stop).

## Task C — K3 E2E re-run pointer

Full Playwright suite (chromium/firefox/webkit, workers 1, retries 0) re-run at 618f8b8
after the e2e spec locator fixes; two runs this session:
- diagnostic run job `6e0be030`, final run job `88fa8f37` — see `e2e-run-2.md`.

## Verdict

At 618f8b8: typecheck 0, lint 0, vitest 619/619, build clean; the egg-quality batch
computation runs on a real Web Worker (build + runtime evidence). E2E results tracked in
e2e-run-2.md.
