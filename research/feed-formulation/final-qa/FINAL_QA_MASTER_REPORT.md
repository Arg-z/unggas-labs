# Final QA Master Report — Product 002

**QA candidate:** `bfb11cf` + Final QA fixes in this working tree (final commit recorded in Git).
**Date:** 2026-12-06. **Branch:** `mission-002d-backup-d3`.

## Status
| Area | Status |
|---|---|
| Source code | CODE_COMPLETE_WITH_DOCUMENTED_LIMITATIONS |
| Engineering Final QA | FINAL_QA_PARTIAL |
| Scientific / legal readiness | BLOCKED |
| Production release | BLOCKED |

## Executed on this host (2 vCPU, 1.9 GiB RAM; Instabox offline)
- `pnpm typecheck`: PASS.
- `pnpm lint`: PASS.
- `pnpm test`: 203/203 PASS, 22 files.
- Isolated normal production build (`NEXT_DIST_DIR=.next-prod`): PASS.
- Chromium backup integrity: 20/20 PASS.
- Chromium smoke + 8 viewport widths: 11/11 PASS.
- Firefox smoke: 3/3 PASS. WebKit smoke: 3/3 PASS.
- Staging (`next start`, port 3101): `/`, `/feed-formulation`, `/workspace`, `/data-management`, `/calculators` → 200.
- Production `.next/BUILD_ID` mtime unchanged during isolated builds.

## Critical finding
Production HTML references `/_next/static/chunks/*.js` that return **HTTP 500**. This is consistent with the known process/disk artifact mismatch (live process `e289c38`; `.next` overwritten by a test build). It is a live production defect and a release blocker. No production change was made.

## Blocked / not run
- Full Playwright inventory in three browsers (Instabox hosts offline).
- Lighthouse, formal benchmarks, real-device testing, full accessibility audit.
- Isolated rollback rehearsal.
- Scientific/licensing gates remain unresolved (0 eligible ingredients, 0 eligible profiles).

Evidence: this directory and `/var/tmp/ul-fq-*.log`.

## Final navigation fix and consolidated regression — 2026-12-06

- Root cause: after profile save/duplicate the app calls `router.push('/feed-formulation/nutrient-profiles')`; the test called `openProfile()` before that navigation committed and issued a competing `page.goto()` (`NS_BINDING_ABORTED`). Fixed by waiting for the list URL in `openProfile()` (`f6dba54`). No sleeps, retries, timeouts or assertions were relaxed.
- Targeted four specs: **30/30 PASS** across Chromium, Firefox and WebKit (Instabox muse-2, 1 worker, 0 retries).
- Full Playwright inventory: **258/258 PASS** — Chromium 86/86, Firefox 86/86, WebKit 86/86; exit 0 for all; 1 worker, 0 retries.
- `pnpm typecheck` PASS; `pnpm lint` PASS; `pnpm test` **204/204 PASS, 23 files** (203-vs-204 discrepancy resolved).
- Mathematics: 19/19 solver/mathematical tests PASS, including 8 independent analytical cases; 21 canonical definitions supported, 95 registry-only.
- Solver benchmark (10/25/50/100/250/500 ingredients): optimal, timing 124/4/6/9/17/29 ms; heap delta ≤1.7 MB.
- Lighthouse: mobile 83 performance / 96 accessibility / 96 best-practices / 100 SEO; desktop 96/96/96/100.
- Staging: isolated standalone build `qNG4jJV5t1gN9E7TJ5CJP`, routes 200, static assets 200. Rollback: previous release `e289c38` served `/` and `/feed-formulation` 200 on isolated port 3102; production untouched.
- Security: audit 1 low (KaTeX), 2 moderate (uuid/glob), 0 high/critical; CSP/security headers present; XLSX import remains fail-closed.
- Not measured: worker cancellation/memory/IndexedDB benchmarks, real devices, manual screen-reader/WCAG review, IndexedDB v3 downgrade user-data preservation. Rollback served but downgrade data preservation remains PARTIAL.
- Engineering status: **FINAL_QA_PARTIAL** — all confirmed defects fixed and full regression green; residual evidence gaps above prevent FINAL_QA_PASS. Scientific/licensing gates remain BLOCKED and separate.
