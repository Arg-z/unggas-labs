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
