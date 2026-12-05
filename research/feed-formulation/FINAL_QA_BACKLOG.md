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


## Final QA closure — 2026-12-06

- **Production recovery: PRODUCTION_RECOVERED.** Revision `e289c38`, BUILD_ID `pMlQl_heWgc38ooYYJCg9`, release `/home/ubuntu/releases/20261206-e289c38` via `/home/ubuntu/releases/current`. Public site 200; 79/79 referenced assets 200; hydration and calculator interactions pass; 0 console errors, 0 ENOENT.
- **Versioned release architecture** is active. Development/test builds never overwrite the active release; production is switched by the `current` symlink.
- **XLSX import is deferred by explicit owner authorization.** Supported initial scope: CSV import/export, JSON import/export, XLSX export, PDF export. The earlier "CSV/XLSX import PASS" statement is superseded; native XLSX import is not claimed.
- **ESLint correction:** `.next-prod/**` ignored in `a7a45ff`; typecheck, lint and 204 unit tests pass.
- **a5 correction:** legacy IndexedDB is seeded before application initialization; XLSX tests assert fail-closed behavior (`4250647`). Both migration tests pass.
- **Full Playwright inventory (Instabox muse-2, 1 worker, 0 retries):** 240/258 passed, 18 failed in 19.2 minutes. Failures cluster in JSON interchange/import and historical snapshot immutability; all failures retained as evidence. Engineering status: **FINAL_QA_FAIL**.
- **Not executed:** performance benchmarks, Lighthouse, full manual WCAG 2.2 AA review, physical devices, rollback rehearsal. These remain NOT_RUN.
- **Scientific/legal:** 0 eligible ingredients, 0 eligible profiles, 21 canonical solver definitions, 95 registry-only definitions. BLOCKED.
