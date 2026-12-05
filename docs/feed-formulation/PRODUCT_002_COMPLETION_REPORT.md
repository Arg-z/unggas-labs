# Product 002 Completion Report

Date: 2026-12-05. Status: implementation hardened; release gate NOT passed.

## Verified in this pass
- Baseline: 111 tests, lint, typecheck and build passed before changes.
- Advanced modes: target, lexicographic and multi-objective with hard-constraint preservation.
- Native PDF and XLSX export; XLSX has the seven required worksheets.
- XLSX/CSV ingredient import with size limits, header checks and formula-cell rejection.
- Data policy: production mode rejects any ingredient not marked verified.
- CSP updated for WebAssembly and Web Workers.
- Current suite: 117 tests passing; typecheck, lint and production build pass.

## Not completed / release blockers
- Scientific ingredient and requirement values remain secondary transcriptions. Production data gate therefore blocks them. Primary-source verification report not completed.
- IndexedDB migration, formulation history, price history and custom nutrient profiles are not implemented.
- Playwright browser binaries and cross-browser runtime tests were not run.
- Performance benchmark for 10-500 ingredients was not run.
- Lighthouse/Core Web Vitals not measured.
- Staging deployment and production release were not performed; no deployment authorization.
- Target/lexicographic/multi-objective have unit tests but no browser E2E.
- No claim is made that mathematical, scientific or production readiness gates are fully satisfied.

## Rollback
No production deployment was made. Existing production remains unchanged; rollback is therefore not required for this pass.


## Final QA closure — 2026-12-06

- **Production recovery: PRODUCTION_RECOVERED.** Revision `e289c38`, BUILD_ID `pMlQl_heWgc38ooYYJCg9`, release `/home/ubuntu/releases/20261206-e289c38` via `/home/ubuntu/releases/current`. Public site 200; 79/79 referenced assets 200; hydration and calculator interactions pass; 0 console errors, 0 ENOENT.
- **Versioned release architecture** is active. Development/test builds never overwrite the active release; production is switched by the `current` symlink.
- **XLSX import is deferred by explicit owner authorization.** Supported initial scope: CSV import/export, JSON import/export, XLSX export, PDF export. The earlier "CSV/XLSX import PASS" statement is superseded; native XLSX import is not claimed.
- **ESLint correction:** `.next-prod/**` ignored in `a7a45ff`; typecheck, lint and 204 unit tests pass.
- **a5 correction:** legacy IndexedDB is seeded before application initialization; XLSX tests assert fail-closed behavior (`4250647`). Both migration tests pass.
- **Full Playwright inventory (Instabox muse-2, 1 worker, 0 retries):** 240/258 passed, 18 failed in 19.2 minutes. Failures cluster in JSON interchange/import and historical snapshot immutability; all failures retained as evidence. Engineering status: **FINAL_QA_FAIL**.
- **Not executed:** performance benchmarks, Lighthouse, full manual WCAG 2.2 AA review, physical devices, rollback rehearsal. These remain NOT_RUN.
- **Scientific/legal:** 0 eligible ingredients, 0 eligible profiles, 21 canonical solver definitions, 95 registry-only definitions. BLOCKED.
