# Product 004 — Dev Test Run 4 (InstaBox muse-2)

Date (UTC): 2026-12-06 12:01–12:06Z (static + unit + build; E2E and K2 v2 in e2e-run-1.md / numerical-verification-v2.md). Host: InstaBox `muse-2`. Identity: **verified** (bare `instabox whoami >/dev/null` check; no account identifiers recorded — security note from dev-run-3 applies). All execution on muse-2; nothing on AWS. Previous: dev-run-3.md (c1e990f).

## Sync

```bash
cd /data/home/unggas-labs && git fetch origin && git checkout mission-004-egg-quality-laboratory && git merge --ff-only origin/mission-004-egg-quality-laboratory
```

Fast-forward `c1e990f..987d8bb` — "feat(egg-quality): export UI wiring, e2e suite, fix round 2 (dev-run-3 defects)"; 23 files, +2890/−122. Contains the e2e/egg-quality.spec.ts suite and the updated dump script. Disk free: `/data` 7.1G of 20G (65%).

## Layer results (serial background jobs)

| Layer     | Command (on muse-2, cwd /data/home/unggas-labs) | Job ID   | Exit code | Result |
|-----------|--------------------------------------------------|----------|-----------|--------|
| typecheck | `pnpm typecheck` (tsc --noEmit)                  | 0d1ca099 | 0         | clean |
| lint      | `pnpm lint` (eslint .)                           | cb6d5cb4 | **0**     | clean — dev-run-3's 3 unused-import errors fixed |
| test      | `pnpm test` (vitest run, v5.1.2)                 | f2501ae1 | **0**     | **Test Files 50 passed (50); Tests 619 passed (619)**, 3.90s; 0 failures |
| build     | `pnpm build` (next build)                        | 6a30f1e4 | **0**     | Compiled successfully in 1222ms; 44/44 static pages; **0 warnings** |

dev-run-3's 7 vitest failures are all fixed at `987d8bb` (dump-script, export, import-store, import-transaction, stats — 0 FAIL lines in the run). Suite composition: 244 Product 001–003 regression + 375 Product 004 cases = 619, all green.

## K2 numerical re-run (summary; full detail in numerical-verification-v2.md)

- `pnpm exec vite-node` still unavailable at this revision; dump produced with the same Node + Vite SSR loader (exit 0, 745,161 bytes, **668 formula records** — EQ-F-010 grid 31→67, EQ-F-012 43→79, EQ-F-017 31→43; the 3-point protocol now carries real located readings, domain-errors down 52→6).
- Independent Python reference (`research/egg-quality/final-qa/eq_reference.py`, updated for the new dump schema — harness-side only): **3126 / 3126 checks PASSED, 0 failed**; max rel deviation 4.64e-16; EQ-F-020 bitwise-identical 16/16. Tolerances pre-declared: rel 1e-9 / abs 1e-12; stats vs numpy/scipy rel 1e-9.
- The v1 coverage gap is closed: EQ-F-010 numerically verified on 54 points (was 1), EQ-F-012 on 60 (was 1).

## K3 browser E2E (summary; full detail in e2e-run-1.md)

- `pnpm test:e2e` (playwright test, 3 projects, workers 1, retries 0), job `29bf3a3c`, 14.6 min: **285 passed / 39 unexpected** (36 failed + 3 timed out), exit 1.
- Per project (identical): chromium 95/12/1, firefox 95/12/1, webkit 95/12/1 (passed/failed/timedOut).
- **All Product 001–003 suites green on all three browsers.** All 39 unexpected results are in `e2e/egg-quality.spec.ts` and are **spec-side locator defects** (strict-mode violations from non-exact cell names in the QA-authored helpers; one wrong-locale aria-label in the locale test) — recorded verbatim in e2e-run-1.md; no product defect surfaced through them, and QA did not modify the spec this session (write scope `research/egg-quality/final-qa/**` only).
- **Web Worker verdict:** the K3 batch assertion never executed (setup failure), but build-level inspection and a one-off Chromium probe against the same build show the worker asset is still a raw `.ts` media file served as `video/mp2t` with no compiled worker chunk anywhere in `.next/static/chunks`; `new Worker(url, { type: "module" })` fails immediately (`onerror`). The batch panel therefore reports the **fallback** ("The Web Worker was unavailable, so the synchronous engine ran."), never "Computed in a Web Worker." A12 remains undelivered in the production build at `987d8bb` despite the 7609a71 "worker bundling" fix commit.

## Failures

No typecheck/lint/unit/build failures. E2E: 39 unexpected, all spec-side — verbatim in e2e-run-1.md. Nothing fixed by QA; no product, test or config file modified.

## Hygiene

All jobs exited (typecheck/lint/test/build/e2e + the temporary probe server job `02c01a01`, killed → `exited(143)`). Post-run `ss -tlnp`: **no listeners on 3000/3100/3200/3300**; 0 browser processes. No credentials read or printed. Evidence written only under `research/egg-quality/final-qa/`: dev-run-4.md, numerical-verification-v2.{md,json}, e2e-run-1.md, updated eq_reference.py. Nothing committed.

## Verdict

Static + unit + build fully GREEN at `987d8bb` (typecheck 0, lint 0, tests 619/619, build 0 warnings); K2 numerical verification PASS (3126/3126, extended grids); K3 E2E: Product 001–003 regression green on 3 browsers, Product 004 suite blocked by its own locator defects (39 unexpected, spec fixes named), and the Web Worker batch path is confirmed UNDELIVERED in the production build (fallback badge, not the real worker).
