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
