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
