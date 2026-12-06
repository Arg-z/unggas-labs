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
