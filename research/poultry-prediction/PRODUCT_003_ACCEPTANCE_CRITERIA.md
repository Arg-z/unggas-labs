# Product 003 Acceptance Criteria

**Status:** Owner-review draft  
**Principle:** Engineering completion, scientific validation and licensing eligibility are separate decisions. A green test suite is not a scientific claim.

## 1. Status model

| Status | Meaning |
|---|---|
| `ENGINEERING_COMPLETE` | Mandatory engineering criteria E1–E12 pass |
| `SCIENTIFIC_VALIDATION_INCOMPLETE` | Engineering complete but S criteria lack evidence |
| `PRODUCTION_ELIGIBLE` | E + S + L + R criteria pass and owner approves |
| `BLOCKED` | A mandatory criterion fails |

A missing dataset or unsupported species does not fail engineering by itself; it disables the affected capability with an explicit state.

## 2. Mandatory engineering criteria

| ID | Criterion | Evidence required |
|---|---|---|
| E1 | Canonical observation schema implemented and validated | Type tests + valid/invalid import fixtures |
| E2 | Dataset versions immutable; provenance and licence stored | Round-trip and versioning tests |
| E3 | Unit normalization and basis checks (as-fed/dry matter) | Unit fixtures; rejected incompatible FCR |
| E4 | Group means/repeated measures/synthetic data correctly classified | Import audit tests; no row expansion |
| E5 | Gompertz/logistic fitting deterministic within tolerance | Synthetic parameter-recovery tests |
| E6 | Nonconvergence, insufficient data, invalid parameters surfaced | Failure-state tests; no fallback |
| E7 | Model artifact versioned, hashed, reproducible | Registry schema tests; re-evaluation fixture |
| E8 | Prediction intervals only from supported methods | Interval-method tests; hidden when unsupported |
| E9 | Derived ADG/CFI/FCR/EGG_COUNT/EGG_MASS consistency | Analytical consistency tests |
| E10 | IndexedDB persistence, backup/restore, reload | Browser tests; simulated quota failure |
| E11 | Import/export security and size limits | CSV/JSON malicious-input tests |
| E12 | Mobile-first, bilingual, light/dark, keyboard/dialog behavior | Targeted browser checks; 320 px overflow test |

Engineering acceptance is granted when E1–E12 have retained evidence at the exact tested revision. It does not require a species-wide validated model.

## 3. Mandatory scientific criteria

| ID | Criterion | Evidence required |
|---|---|---|
| S1 | Equations and parameterizations match the approved specification | Code review + numerical fixtures |
| S2 | Parameters fitted per population; no cross-species/strain mixing | Artifact metadata; validation record |
| S3 | Validation uses group/time splits without leakage | Split logs; preprocessing-in-fold proof |
| S4 | Held-out performance reported with MAE/RMSE/bias/R² and coverage where applicable | Evaluation report |
| S5 | Applicability range and extrapolation warnings enforced | UI/state tests + model artifact ranges |
| S6 | Production eligibility requires independent/external validation and review | Review record; L3/L4 evidence |

S1–S2 can be satisfied with synthetic/user-fitted models. S3–S6 require licensed data. A model with only in-sample metrics is not scientifically accepted.

## 4. Mandatory licensing criteria

| ID | Criterion | Evidence |
|---|---|---|
| L1 | Every dataset has a recorded licence status and source | Dataset manifest |
| L2 | No restricted vendor/publication tables redistributed without permission | Licence review |
| L3 | Model artifact licence and dataset licences are distinct | Registry record |
| L4 | `LICENSE_UNRESOLVED` blocks production eligibility | Gate test |

## 5. Release infrastructure criteria

| ID | Criterion | Evidence |
|---|---|---|
| R1 | Isolated build does not touch Product 002 production | Build logs; path checks |
| R2 | Staging on isolated port with disposable profile | Route/asset checks |
| R3 | Backup/restore and rollback rehearsal | User-data preservation test |
| R4 | Security headers and CSP | Response inspection |
| R5 | No synthetic fixture markers in production output | Build scan |

## 6. Optional hardening (not mandatory)

- O1: formal penetration test;
- O2: physical iOS/Android device matrix;
- O3: manual screen-reader/WCAG audit;
- O4: ML comparison (ridge/RF/GBM/XGBoost) after data audit;
- O5: additional species/strain models after validation.

Optional items may be documented as deferred. They cannot be presented as passed.

## 7. Missing data and unsupported species

- No licensed data for a target → capability state `DATA_UNAVAILABLE`; no default model.
- Insufficient observations → `INSUFFICIENT_DATA`; no fit.
- Unsupported species/target → `UNSUPPORTED`; no parameter borrowing.
- A user may fit a model to their own data; status is `user_fitted`, never `production_eligible`.
- Synthetic fixtures are allowed for engineering tests only; they are excluded from S3–S6 evidence.

## 8. Threshold policy

This register does not invent universal accuracy thresholds. Before a model can be promoted, the owner and scientific reviewer must approve target-, species- and use-specific thresholds. The evidence package must include:

- metric definitions and split strategy;
- point estimates and uncertainty;
- interval coverage and width where intervals are shown;
- applicability range;
- known failure modes.

Thresholds may not be changed after seeing the independent test results without recording the change and its justification.

## 9. Acceptance sequence

1. Engineering review (E1–E12).
2. Scientific review (S1–S6) for the specific population.
3. Licensing review (L1–L4).
4. Release infrastructure review (R1–R5).
5. Owner production decision.

A failure at any mandatory step blocks production eligibility, not necessarily local use.

## 10. Definition of done for the initial release

The initial release is engineering-complete when the core workflow (dataset intake → growth fit → BW/ADG prediction → diagnostics → export) passes E1–E12 and data-gated feed/egg capabilities fail safely when data are absent. It is not required to ship a production-eligible biological model.

## 11. Change control

- Acceptance criteria changes require owner approval and a recorded reason.
- Adding a mandatory criterion during Final QA is prohibited unless a confirmed safety/security defect requires it.
- Removing a criterion requires explicit owner approval.
- Scientific scope changes (new species, new target, new equation) require a new validation plan.

## 12. Mission 003-A exit

Mission 003-A exits with:

- ten documents present and consistent;
- branch committed and pushed;
- status `SPECIFICATION_READY_FOR_OWNER_REVIEW`;
- no engine implementation, model training, deployment or scientific validation claim.

## Mission 003-B scope revision — no-code ML foundation

- Product 003 is a **No-Code Scientific Modeling & Machine Learning Platform**. Basic supervised regression is in the initial scope: mean baseline, simple/multiple linear regression, ridge regression and bounded exploratory polynomial regression. Decision trees and random forest remain conditional feasibility candidates; gradient boosting, XGBoost, deep learning, LLMs and computer vision remain deferred.
- Implemented dataset foundation: strict observation/dataset contracts, target registry, ML feature/target/split/preprocessing contracts, CSV/JSON import with mapping, dataset audit, descriptive statistics, immutable IndexedDB versions, model-artifact contracts, dataset directory/import/detail UI, bilingual and dark-mode UI.
- Local-first and browser-only storage; no upload, telemetry, Python service or ML framework installed. User imports are normalized to `unverified` and `LICENSE_UNRESOLVED`; synthetic data is labelled and excluded from scientific evidence.
- Focused verification: typecheck and ESLint pass; 10 prediction-foundation unit tests pass. A Chromium import smoke test passes (1/1, 19.9s): CSV mapping, import, audit, dataset detail and reload. Full cross-browser regression is reserved for feature freeze.
- ### Mission 003-B acceptance additions

| ID | Criterion | Evidence |
|---|---|---|
| E13 | Explicit feature/target selection with identifier and target-leakage rejection | `trainingConfigSchema` + prediction-foundation tests |
| E14 | Reproducible supervised artifact contract with immutable version/hash | `modelArtifactSchema`; registry tests/typecheck |
| E15 | Leakage-safe split and preprocessing metadata (group/temporal) | `trainingConfigSchema` refinements + tests |
| E16 | Prediction-time required-input and unit validation | observation/target unit contracts + tests |

Engineering completion for 003-B is limited to the dataset foundation and these contracts; model training is not claimed. Scientific validation and licensing remain separate.
