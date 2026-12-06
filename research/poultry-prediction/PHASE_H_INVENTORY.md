# Phase H — Functional Inventory and Hardening

**Date:** 2026-12-06  
**Status:** source-level inventory complete; Phase I browser/Lighthouse/benchmark evidence still required.

## Functional inventory

| Workflow | Route / module | Status |
| --- | --- | --- |
| Dataset import, audit, immutable versions | `/poultry-prediction/datasets`, `dataset-version-append.tsx` | Implemented |
| Train, predict, diagnostics, batch prediction | `/poultry-prediction/workspace` | Implemented |
| Model registry, import, integrity verification | `/poultry-prediction/models`, `artifact.ts` | Implemented |
| DFI/CFI and FCR | `/poultry-prediction/derived` | Implemented |
| Egg production and 7–14 day forecast | `/poultry-prediction/egg-production` | Implemented |
| Prediction history | `/poultry-prediction/history` | Implemented |
| Model comparison | `/poultry-prediction/compare` | Implemented for reported held-out metrics; common-holdout recomputation is not claimed |
| Atomic backup/restore | `/poultry-prediction/backup` | Implemented for an empty target store |
| Prediction history persistence | IndexedDB | Implemented |

## Clean-code and safety checks

- No new charting or ML dependency was added; charts are local SVG.
- Batch input is capped at 500 rows; model import is capped at 2 MB; backup is capped at 25 MB.
- JSON imports reject prototype-pollution keys before parsing into contracts.
- Imported model claims without a review record are downgraded to `user_fitted` and cannot remain production-eligible.
- Tree/RF/Richards requests are explicitly rejected; see `TREE_RF_DISPOSITION.md`.
- Growth predictions and mean baselines report no uncertainty interval.
- Forecast uses a rolling-origin tail backtest; short series fall back to a mean baseline.
- Restore requires an empty prediction store and runs in one IndexedDB transaction.
- No production deploy, restart, `main` merge or Python backend was introduced.

## Mobile and performance notes

- New workspaces use single-column layouts below `sm` and scrollable data tables.
- Batch and forecast tables are bounded; charts are responsive SVG.
- Local-only storage avoids uploads and network round trips.
- Formal mobile, Lighthouse, benchmark, accessibility and staging evidence remains Phase I work.

## Known functional boundaries

- Model comparison ranks only artifacts that share target and unit; it does not recompute a new common holdout.
- Backup restore is intentionally non-merging.
- Prediction history re-run appends a new record; it never mutates the original.
- Egg forecasting is operational and short-horizon only, not a validated production model.
