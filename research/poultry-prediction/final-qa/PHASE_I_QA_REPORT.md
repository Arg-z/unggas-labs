# Product 003 — Phase I Final QA Report

**Candidate source:** `a58d379` (baseline source `2aea930`; `a58d379` adds the confirmed baseline-leakage fix and QA evidence)  
**Branch:** `mission-003-poultry-prediction`  
**Status:** `FINAL_QA_PARTIAL` — source complete, feature freeze active; mandatory QA evidence is incomplete.

## Evidence executed

| Check | Command | Result |
|---|---|---|
| TypeScript | `pnpm typecheck` | PASS |
| ESLint | `pnpm lint` | PASS |
| Unit/integration | `pnpm test` | **239/239 PASS, 28 files** |
| Isolated build | `NEXT_DIST_DIR=.next-prod pnpm build` | PASS |
| Focused Product 003 Chromium E2E | `pnpm exec playwright test e2e/product003-final-qa.spec.ts --project=chromium` | **4/4 PASS** |
| Independent numerical | `python3 scripts/qa/reference_verify.py` | **70/72 checks PASS**, 2 failures |
| Existing core workflow E2E | `e2e/prediction-workspace.spec.ts` | 1/1 PASS (prior checkpoint, Chromium) |

Raw evidence is in `research/poultry-prediction/final-qa/app-outputs.json` and `independent-verification.json`.

## Independent numerical verification

Python 3 / NumPy / SciPy references were compared against actual TypeScript application outputs.

- PASS: mean baseline; simple, multiple, ridge and polynomial regression; training-only preprocessing; train/validation/test MAE, MSE, RMSE, R², bias, MAPE; Gompertz; logistic; ADG, DFI, CFI, FCR; hen-day/hen-housed rates; egg count and egg mass; rolling-origin forecast and backtest; baseline fallback; split/group isolation.
- **FAIL (confirmed blocker):** linear prediction-interval bounds. The application returned `661.0679–672.4123`; independent covariance-plus-residual computation returned `659.9138–673.5665`. The interval must be investigated and corrected or its method downgraded consistently.
- Confirmed and fixed defect: baseline fallback used the full-series mean, leaking held-out values. `a58d379` changes it to the pre-holdout mean; the focused test now asserts this.
- Rounded Student-t table values explain small forecast-interval differences; the independent check uses `1e-6` tolerance and all forecast points pass.

## Leakage and integrity

- Group split IDs are disjoint; train/validation/test flock groups do not overlap.
- Target-value leakage is rejected by the training contract; prediction-time features are validated against declared capabilities.
- Preprocessing statistics are fitted from training rows only.
- Immutable dataset versioning, duplicate-ID rejection, artifact hash verification and import trust normalization are covered by focused tests.
- Baseline leakage defect found and fixed; no other leakage defect was proven.

## Not executed — mandatory blockers

- Complete Playwright inventory across Chromium, Firefox and WebKit at `a58d379` was **not run**. Only the four new focused Product 003 tests were run in Chromium.
- Lighthouse desktop/mobile, formal performance benchmark suite, dependency-advisory disposition, security headers/CSP runtime inspection, staging route/asset/hydration checks and rollback rehearsal were **not run**.
- The focused browser run used one worker and zero retries; it is not a substitute for the full inventory.
- No production deploy, restart, `main` merge or Python backend was introduced.

## Acceptance register (summary)

| Area | Status | Notes |
|---|---|---|
| E1 schema | PASS | Strict schema/import tests. |
| E2 immutable versions | PASS | Version append/history tests. |
| E3 units/basis | PASS | Unit fixtures and FCR rejection tests. |
| E4 classification | PASS | Audit and import tests. |
| E5 growth fitting | PASS | Parameter recovery + SciPy reference. |
| E6 failure states | PASS | Insufficient/nonconvergent paths. |
| E7 artifact version/hash | PASS | Hash verification and immutability. |
| E8 intervals | **FAIL** | Linear prediction interval mismatch. |
| E9 derived consistency | PASS | Analytical Python checks. |
| E10 persistence/backup | **NOT VERIFIED** | Source exists; full browser/rollback evidence absent. |
| E11 import security | PASS | Malicious/oversize fixtures and limits. |
| E12 mobile/bilingual/a11y | **PARTIAL** | Targeted Chromium only. |
| E13–E16 | PASS | Feature/target, artifact, split, input contracts. |
| S1 | PARTIAL | Numerical fixtures pass; S1 review remains. |
| S2–S5 | BLOCKED | No licensed population data/external validation. |
| S6 | BLOCKED | No independent review or external validation. |
| L1/L3/L4 | PASS (code) | Licence stored; unresolved licence gates eligibility. |
| L2 | NOT REVIEWED | Redistribution review absent. |
| R1 | PASS | Isolated build. |
| R2–R5 | NOT VERIFIED | Staging/rollback/headers/synthetic scan absent. |
| O1–O5 | DEFERRED | Optional hardening. |

## Recommendation

`FINAL_QA_PARTIAL`. Do not claim `FINAL_QA_PASS`, engineering acceptance or production eligibility. Scientific release remains blocked by the missing licensed data, independent scientific validation and approvals.

**Exact next executable actions:** (1) resolve the E8 interval defect; (2) run the complete Playwright inventory on Chromium/Firefox/WebKit at the resulting revision with one worker, zero retries, preserving logs/JSON/traces; (3) run Lighthouse, performance, security, staging and rollback checks; (4) reconcile the full acceptance register and issue Phase J.

## Superseding evidence — 571b9a4

- Full Playwright Chromium/Firefox/WebKit inventory: **276/276 PASS** (14.9 min, one worker, zero retries).
- 18 px homepage overflow fixed at the header breakpoint; viewport suite 24/24 PASS.
- E8 interval defect corrected in `models.ts`; independent NumPy/SciPy verification now **72/72 PASS** (interval difference <1e-3 from the 3-decimal t table).
- Baseline leakage correction: baseline forecasts now use only the pre-holdout mean; focused test passes.
- Model comparison ranking is blocked because artifact split membership cannot establish a common held-out set.
- Still not executed: Lighthouse, performance benchmark suite, runtime security/advisory review, staging/rollback, full accessibility matrix, and Product 003 backup/restore browser evidence.
