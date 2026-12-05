# Code Quality and Refactoring Report — Product 002

Scope: changes made during source-code completion, not a whole-repository audit.

## Refactored modules

- `src/lib/nutrition/profiles.ts`
  - Replaced heuristic V2-to-legacy mapping (prefix matching and base stripping) with an explicit canonical table derived from `LEGACY_NUTRIENT_MAP`.
  - Added duplicate-slot rejection in validation and `toRequirementProfile`.
  - Preserved imported profile versions instead of forcing version 1.
  - Rationale: eliminate silent collapse of distinct scientific definitions.

- `src/lib/optimization/model.ts`, `verify.ts`, `solver.ts`
  - Hard target-only constraints now produce an equality row.
  - Verification covers nutrient, soft and cost-cap rows; soft deviations are separate from hard infeasibility.
  - Result nutrient rows use the normalized coefficient map used by the LP model.
  - Rationale: the displayed report must match the model that was solved.

- `src/lib/nutrition/interchange.ts`
  - Duplicate ingredient IDs rejected within one payload.
  - Historical result inputs without a complete constraint set are accepted without weakening formulation-input validation.

- `src/lib/optimization/export.ts`
  - Added ZIP central-directory preflight before XLSX inflation.
  - Added literal-text serialization for user-controlled XLSX strings.
  - Added per-ingredient source, verification and licence columns.

- `src/features/feed-formulation/ingredient-manager.tsx`
  - Extracted pure filtering/sorting into `ingredient-filter.ts`.
  - Added edit workflow, inclusion limits, source field, status/licence display.
  - DB save precedes UI state update; ingredient edits clear the stale last result.

- `src/features/feed-formulation/use-optimizer.ts`
  - Replaced per-request workers with one active worker guarded by `RequestGate`.
  - Terminates on new request, cancel and unmount; ignores late responses.

- `src/features/feed-formulation/workspace.tsx`
  - Dynamic import for PDF/XLSX exporters.
  - Mobile action wrapping, sticky first columns, scoped headers, dark warning variants.
  - Input invalidation now cancels in-flight work.

## Type safety and validation
- Added `softDeviations` to `VerificationReport`; updated the manual-result constructor and test fixtures.
- Extended `CompositionRow` with optional provenance fields; existing fixtures remain valid.
- Runtime validation remains at external boundaries (JSON, CSV, XLSX, IndexedDB restore).

## Dependencies
- No dependencies added, removed or upgraded. pnpm lockfile unchanged.
- No new services, languages, frameworks or storage engines.

## Not done
- No repository-wide `any` removal campaign; changes were limited to affected modules.
- Component decomposition of the 500-line workspace remains partial.
- `prices`/`formulations` reads still use full-store scans.

## Verification
- `pnpm typecheck`: PASS.
- `pnpm lint`: PASS.
- `pnpm test`: **186/186 tests, 17 files PASS**.
