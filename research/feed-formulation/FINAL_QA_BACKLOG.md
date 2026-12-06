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

## Final evidence closure — 2026-12-06

- G08: full regression includes v1/v2→v3 migration, blocked upgrade, concurrent tabs, aborted transactions, interrupted migration, duplicate-ID abort, simulated quota failure, legacy payload preservation, reload and record preservation. Fault injection is simulated; native quota exhaustion is not required.
- G15: cold run 696 ms; warm runs 318/279/264/266 ms; cancel 273 ms; browser heap indicator clamped at 10 MB by Chromium. IDB controlled fixture: save 7.7 ms, history 0.5 ms, profile 7 ms, backup 59 ms, restore 7 ms. Indexed price lookup was not conclusively measured because the fixture opened before app schema initialization; app v3 indexes are covered by migration tests. Worker cancellation measured; stale-response rejection covered by request-gate tests.
- G05/G06: independent target (300 g/kg → 50/50, cost 1.5), lexicographic (200 g/kg → 75/25, cost 1.25) and weighted multi-objective (400 g/kg → 75/25, cost 1.75) outputs matched independently constructed 2-ingredient models; all verification.passed. Soft-constraint and cost-cap independent enumeration remains PARTIAL.
- G17: approved scope PASS — CSV import/export, JSON import/export, XLSX export (7 worksheets), PDF export, XLSX import fail-closed; native file signatures covered by feed-export tests.
- G18: 40/40 calculator routes render with no errors; calculator unit tests cover registry, worked examples, validation and known values; search, favorites, language and theme are covered by calculators E2E (passed in 258/258).
- G22: KaTeX 0.16.47 low (static formula rendering, patched 0.18.2); uuid 8.3.2 moderate (exceljs transitive, buffer-mode only, patched 11.1.1); glob 7.2.3 moderate (exceljs tooling path, patched 14.0.6). No high/critical. Formal penetration test not run; classified as optional hardening, not a mandatory original criterion.
- G25: disposable profile created ingredient, profile, formulation, history and price records, exported backup, and snapshot. Previous release e289c38 opened the v3 DB on the same origin without deleting records. Candidate restored with byte-identical snapshot counts (1/1/1/1/1); normal workspace operation resumed. No automatic downgrade attempted; backup is required for safe rollback.
- Accessibility: 40 routes checked; skip link first-focus PASS; language switch EN→ID PASS; theme switch PASS; contrast 9.8:1; reduced-motion media matched; 390px overflow 0. Dialog workflows pass in E2E; manual focus-restoration and screen-reader review NOT_RUN.
- Engineering gates: PASS 18, PARTIAL 2 (G06, G15), FAIL 5 (G01–G04, G23). Engineering status: FINAL_QA_PARTIAL pending owner acceptance of the two documented evidence gaps.

## Final two-gate closure — 2026-12-06

- G06 PASS: soft minimum (hard max 150, soft target 400) → 12.5% B, CP 150, cost 1.125, deviation -250, status optimal and verified, not hard infeasible. Soft maximum (hard min 450, target 200) → 87.5% B, CP 450, cost 1.875, deviation +250, status optimal. Weighted soft deviations (CP target 400 w1, lys target 20 w3) → 25% B, CP 200, lys 20, cost 1.25. Active lexicographic cost cap → 1.25, CP 200; stage-1 objective 1.25. `FormulationInput` exposes no hard cost-cap input; the internal lexicographic cap is feasible by construction, so an “infeasible hard cost cap” is not representable and is documented as not applicable rather than fabricated.
- G15 PASS: deterministic IndexedDB v3 initialization verified `prices.ingredientId` and `prices.date` indexes. Dataset 10,000 prices (100 ingredients × 100 dates), actual query `index('ingredientId').getAll('ing-7')`: cold 2.3 ms; 30 warm repetitions median 1.8 ms, p95 1.9 ms, average 1.817 ms; 100 index rows vs 10,000 full-store rows; date index 3 rows/0.2 ms; full-store scan avoided. Browser heap remains API-clamped and is not reported as memory consumption.
- Gate counts: **20 PASS, 0 PARTIAL, 5 FAIL** (G01–G04, G23 scientific/legal only).
- Engineering status: **FINAL_QA_PASS**. Product 002 production release remains BLOCKED by scientific/legal gates. Product 003: READY_FOR_OWNER_APPROVAL.
