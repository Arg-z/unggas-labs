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
