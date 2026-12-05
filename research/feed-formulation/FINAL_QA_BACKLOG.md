# Final QA Backlog — Product 002

Deferred verification only. These items are **not** claimed as passed.

## Engineering
- [ ] Full TypeScript, ESLint and unit suite on the release candidate (current: typecheck, lint, 186/186 unit PASS at `309fe50`).
- [ ] Complete Playwright inventory in Chromium, Firefox and WebKit.
- [ ] Re-run the full backup suite and retain 17 previously passing scenarios plus rollback cases.
- [ ] Investigate `e2e/a5.spec.ts:174` Chromium import flake.
- [ ] Product 001 full regression and shared-component compatibility.

## Functional and data
- [ ] IndexedDB fault matrix and backup rollback on the final revision.
- [ ] Full invalid-backup corpus and import-security corpus (CSV/XLSX/JSON).
- [ ] Historical immutability, price history, JSON round-trips, profile round-trips.
- [ ] Verify profile revision retention and historical snapshot reproducibility.
- [ ] Verify all four reports and exports against a known formulation.

## Mobile and accessibility
- [ ] 320/360/390/430/768/1024/1280/1920 viewport verification.
- [ ] Keyboard navigation, focus management, dialog focus trap, screen-reader table semantics.
- [ ] Dark mode and Indonesian/English expansion checks.
- [ ] Real-device iPhone/Android checks; charts resizing; safe-area/virtual keyboard.

## Scientific and mathematical
- [ ] Independent solver comparison (SciPy HiGHS or another implementation) and analytical cases.
- [ ] Constraint compliance, objective accuracy, numerical tolerances, infeasibility diagnosis.
- [ ] Confirm 95 registry-only definitions remain rejected and documented.
- [ ] Confirm no AMEn/ME, SID/total AA or phosphorus-system conversion occurs.
- [ ] Scientific data and licence review; production eligibility stays 0/0 until evidence exists.

## Performance and security
- [ ] Lighthouse, bundle analysis, memory profiling, worker/solver scalability.
- [ ] Database index migration and query benchmarks.
- [ ] Security audit and dependency audit.
- [ ] Verify XLSX actual decompression bound; current implementation restricts via metadata, size, ratio, entry, ZIP64/encryption and parser caps.
- [ ] Verify source-URL validation across all editors/imports.
- [ ] Production build guard, synthetic fixture exclusion, isolated runtime smoke, rollback procedure.

## Final QA update (2026-12-06)
- Executed: typecheck, lint, 203 unit tests, isolated build, Chromium backup 20/20, Chromium viewports 8/8, 3-browser DB/mobile smoke.
- Open critical: live production chunks return 500 due artifact mismatch; authorized recovery required.
- Open: full three-browser inventory, Lighthouse/benchmarks, real-device/accessibility, rollback rehearsal, scientific/licensing gates.
- XLSX import is disabled pending bounded decompression; export remains.
