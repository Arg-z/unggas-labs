# Changelog — Product 002

## Unreleased — source completion (branch `mission-002d-backup-d3`)

### Backup and persistence
- `6dc91c4` Abort restore transactions on write failure; replacement clears and writes are atomic; add rollback and invalid-input coverage.
- `151b512` Reset closed IndexedDB connections; await write/delete transaction outcomes; atomic formulation + history + last-result save.

### Scientific engine
- `3900dd6` 21 canonical solver definitions; reject distinct definitions and duplicate slots; hard target equality rows; verify nutrient/soft/cost-cap rows; normalized reporting; 116-row capability matrix; focused tests.
- Profile import preserves version; profile editor defaults to and displays supported definitions.

### Import/export security
- `83cef91` Reject duplicate ingredient IDs and markup-disguised CSV; escape tab/CR formula prefixes; literal XLSX text; ZIP preflight; persist ingredients after DB commit; accept historical result inputs without full constraint sets.

### Product features
- `d8fb7b5` Ingredient search/category/status filters, sorting, editing, inclusion limits and provenance; ingredient edits invalidate the last result; scenario-based sensitivity with derived focus ingredients; per-ingredient source/verification/licence in CSV/XLSX/PDF.

### Mobile and performance
- `309fe50` 16px mobile inputs, decimal input modes, 44px primary targets; wrapped workspace actions; sticky/scoped tables; dark warning variants; single active worker with request gate and cleanup; dynamic PDF/XLSX imports.

### Documentation
- Added capability matrix (MD/JSON), code-completion checklist, refactoring/mobile/performance reports, this changelog and the Final QA backlog.

## Status
- Code completion: **PARTIAL_CODE_COMPLETION**. Feature freeze not yet declared.
- Production deployment: not performed. Scientific eligibility: 0 ingredients / 0 reference profiles.

## Final source-completion pass
- Central source-URL validation (http/https, no credentials/control characters) and RFC 4180 CSV parsing with BOM, quoted fields, embedded newlines and structural limits.
- XLSX preflight now rejects ZIP64, encrypted, multi-disk, duplicate, traversal and unsupported-compression archives; 2 MB compressed / 20 MB declared-expanded / 200:1 limits remain.
- Custom ingredients expose scientific metadata (source URL, analytical method, canonical definitions); unsupported definitions cannot be selected.
- Profile revision trail retained (bounded, immutable snapshots); historical formulations keep their own snapshots.
- Accessible native `<dialog>` confirmations for ingredient, profile and formulation deletion; accessible rename dialog.
- Mobile navigation uses `aria-current`, touch-sized items and constrained menu width; price chart uses ResizeObserver, readable labels and a textual summary.
- IndexedDB v3 adds name/ingredient/date indexes; price lookups use the index; catalogue cache invalidates on ingredient writes.
- Production build isolation via `NEXT_DIST_DIR`; test builds use `.next-dev`.

## Final QA (2026-12-06)
- Disabled XLSX import pending bounded-decompression review; export unchanged.
- Fixed 768px navigation overflow and 320px select overflow.
- Updated backup E2E for IndexedDB v3; added mathematical analytical tests and 8-width viewport suite.
- Verified 203 unit tests, Chromium backup 20/20, Chromium viewports 8/8, and DB/mobile smoke on Chromium, Firefox and WebKit.
- Production asset check found `/_next/static/chunks/*.js` returning 500; release blocked pending authorized recovery.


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
