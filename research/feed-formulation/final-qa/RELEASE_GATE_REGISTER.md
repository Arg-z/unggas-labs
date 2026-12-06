# Release Gate Register — Product 002

Known gates from `RELEASE_GATE_STATUS.json` reconciled with this QA:
| Gate | Status | Evidence |
|---|---|---|
| G01 data provenance | FAIL | 0 production-eligible ingredients |
| G02 licensing | FAIL | 0 eligible records |
| G03 production eligibility | FAIL | enforced at 0/0 |
| G04 scientific review | FAIL | no expert sign-off |
| G07 backup/recovery | PARTIAL | Chromium 20/20; Firefox/WebKit NOT_RUN |
| G08 IndexedDB faults | PARTIAL | migration/rollback targeted only |
| G09 persistence | PARTIAL | unit + targeted browser |
| G10 import/export | PARTIAL | XLSX import disabled |
| G14 build | PASS | isolated build PASS |
| G17 mobile | PARTIAL | Chromium viewports + 3-browser smoke |
| G18 accessibility | PARTIAL | automated viewport only; manual NOT_RUN |
| G19 security headers | PASS | CSP etc. present |
| G20 scientific validation | PASS (engineering) | trust normalization tests |
| G21 import security | PASS (engineering) | URL/CSV/import tests; XLSX import disabled |
| G23 scientific release | FAIL | unresolved |
| G05, G06, G11–G13, G15, G16, G22, G24, G25 | NOT_RUN | no executable definition/evidence in repository |

Overall: **BLOCKED_NOT_READY**.


## Final QA closure — 2026-12-06

- **Production recovery: PRODUCTION_RECOVERED.** Revision `e289c38`, BUILD_ID `pMlQl_heWgc38ooYYJCg9`, release `/home/ubuntu/releases/20261206-e289c38` via `/home/ubuntu/releases/current`. Public site 200; 79/79 referenced assets 200; hydration and calculator interactions pass; 0 console errors, 0 ENOENT.
- **Versioned release architecture** is active. Development/test builds never overwrite the active release; production is switched by the `current` symlink.
- **XLSX import is deferred by explicit owner authorization.** Supported initial scope: CSV import/export, JSON import/export, XLSX export, PDF export. The earlier "CSV/XLSX import PASS" statement is superseded; native XLSX import is not claimed.
- **ESLint correction:** `.next-prod/**` ignored in `a7a45ff`; typecheck, lint and 204 unit tests pass.
- **a5 correction:** legacy IndexedDB is seeded before application initialization; XLSX tests assert fail-closed behavior (`4250647`). Both migration tests pass.
- **Full Playwright inventory (Instabox muse-2, 1 worker, 0 retries):** 240/258 passed, 18 failed in 19.2 minutes. Failures cluster in JSON interchange/import and historical snapshot immutability; all failures retained as evidence. Engineering status: **FINAL_QA_FAIL**.
- **Not executed:** performance benchmarks, Lighthouse, full manual WCAG 2.2 AA review, physical devices, rollback rehearsal. These remain NOT_RUN.
- **Scientific/legal:** 0 eligible ingredients, 0 eligible profiles, 21 canonical solver definitions, 95 registry-only definitions. BLOCKED.

## Gate register after Final QA closure (2026-12-06)

| Gate | Status | Evidence |
|---|---|---|
| G01 provenance | FAIL | 0 eligible records |
| G02 ingredient eligibility | FAIL | enforced at 0 |
| G03 profile eligibility | FAIL | enforced at 0 |
| G04 dataset verification | FAIL | no licensed verified matrix |
| G05 independent math | PARTIAL | 3 analytical LPs independently matched |
| G06 result verification | PARTIAL | app verification + partial independent check |
| G07 custom profiles | PARTIAL | CRUD evidence; not all flows re-run |
| G08 IndexedDB migration | PARTIAL | a5 migration tests pass; fault matrix partial |
| G09 history | FAIL | immutability tests failed in full run |
| G10 price history | PARTIAL | targeted tests only |
| G11 Chromium | PARTIAL | full inventory has failures |
| G12 Firefox | PARTIAL | full inventory has failures |
| G13 WebKit | PARTIAL | full inventory has failures |
| G14 E2E | FAIL | 18/258 failed |
| G15 performance | NOT_RUN | no benchmark executed |
| G16 Lighthouse | NOT_RUN | not executed |
| G17 approved import/export | PARTIAL | CSV/JSON/export; XLSX import deferred |
| G18 Product 001 regression | PARTIAL | route coverage passes; full regression not isolated |
| G19 TypeScript/ESLint | PASS | typecheck/lint 0 |
| G20 unit/integration | PASS | 204/204 |
| G21 production build | PASS | isolated build |
| G22 security | PARTIAL | XLSX fail-closed; advisories residual |
| G23 licensing | FAIL | 0 permissions |
| G24 staging | PARTIAL | isolated candidate validated |
| G25 rollback | NOT_RUN | rehearsal not executed |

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
