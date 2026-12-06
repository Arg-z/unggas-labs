# Product 003 Implementation Roadmap

**Status:** Owner-review draft  
**Principle:** Each phase has a finite exit criterion. Scientific validation is not implied by a completed engineering phase.

## Phase 003-A — Initiation and scientific architecture (this mission)

Deliverables:

- branch `mission-003-poultry-prediction` from `84d2bbd`;
- ten specification documents;
- canonical target, dataset and model contracts;
- validation and acceptance registers;
- owner-review pack.

Exit: `SPECIFICATION_READY_FOR_OWNER_REVIEW`. No engine implementation, model training or deployment.

## Phase 003-B — Contracts and dataset foundation

Scope:

- TypeScript types for observation, dataset, target and model-artifact schemas;
- schema validators and unit-normalization rules;
- IndexedDB `ungaslabs-prediction` v1 stores/indexes;
- CSV/JSON import with size/schema/security limits;
- dataset audit summary and immutable versioning;
- dataset manager UI (mobile-first) and i18n keys;
- synthetic fixtures clearly labelled `is_synthetic`.

Exit criteria:

- valid/invalid imports covered by unit tests;
- group means, repeated measures and synthetic data cannot be misclassified;
- dataset export round-trips without loss;
- no Product 001/002 source behavior changes.

Dependencies: owner acceptance of `DATASET_SCHEMA.md`.

## Phase 003-C — Growth fitting and model registry

Scope:

- Gompertz and logistic fitting in a Web Worker;
- bounded multi-start nonlinear least squares;
- parameter covariance and identifiability warnings;
- model artifact registration, versioning and hash;
- fit diagnostics (residuals, observed vs fitted, convergence);
- model comparison using training/validation separation.

Exit criteria:

- parameter recovery on synthetic fixtures within documented tolerance;
- independent Python/SciPy reference agreement;
- nonconvergence and insufficient-data states surfaced;
- no model becomes `production_eligible` automatically;
- browser fitting remains responsive at 320 px.

Dependencies: 003-B.

## Phase 003-D — Body-weight prediction and uncertainty

Scope:

- prediction workspace for `BW` and `ADG`;
- extrapolation state and validated-range display;
- asymptotic and residual-bootstrap intervals where supported;
- saved prediction history and export;
- charts distinguishing observed, fitted, future and interval.

Exit criteria:

- interval coverage measured on synthetic/held-out fixtures;
- no interval shown without a supported method;
- derived ADG uses matching BW endpoints;
- mobile and keyboard flows pass targeted checks.

Dependencies: 003-C.

## Phase 003-E — Feed intake and FCR

Scope:

- user-fitted DFI baseline (linear; nonlinear only with diagnostics);
- cumulative intake integration;
- FCR derivation with interval/basis checks;
- data-gated availability when intake observations are insufficient.

Exit criteria:

- FCR invalid when gain ≤ 0 or intervals/bases mismatch;
- CFI integration tested against analytical fixtures;
- no default species-wide intake curve;
- model artifacts record feed basis.

Dependencies: 003-D; licensed intake data for validation.

## Phase 003-F — Egg production and production forecasting

Scope:

- user-fitted longitudinal EPR model (layer/quail/indigenous/duck; not broiler);
- 7–14 day forecast with uncertainty only if supported;
- egg count and egg mass derivation;
- flock-level production forecast and consistency checks.

Exit criteria:

- hen-day vs hen-housed denominators cannot be mixed;
- forecast horizon warning outside validated range;
- egg mass uses same-period egg weight;
- species-specific availability is enforced.

Dependencies: 003-E; licensed longitudinal data for validation.

## Phase 003-G — Validation, model comparison and optional ML

Scope:

- leave-one-flock/study-out validation;
- metrics and interval coverage reports;
- baseline comparison;
- optional ridge/RF/GBM experiment only after data audit and owner approval;
- external validation workflow and reviewer sign-off.

Exit criteria:

- leakage-safe splits demonstrated;
- independent test report reproducible;
- model status reflects validation level;
- ML is not added if it does not beat a simpler baseline meaningfully.

Dependencies: 003-C–003-F and licensed datasets.

## Phase 003-H — Hardening, Final QA and engineering acceptance

Scope:

- feature freeze;
- focused numerical, security, persistence and mobile verification;
- consolidated cross-browser regression;
- isolated production build and staging;
- rollback/backup rehearsal;
- scientific/licensing release review kept separate.

Exit criteria:

- engineering acceptance register satisfied;
- no unexplained test failures;
- production release remains separately blocked until scientific/licensing gates pass;
- owner authorization for deployment.

## Cross-phase controls

- Product 002 production release is never used as a test target.
- Development and QA builds use isolated Next.js output directories.
- Each phase adds compact evidence to `research/poultry-prediction/evidence/`.
- Scope changes require owner approval; no optional feature is inserted during Final QA.
- Dataset availability is a gate, not a reason to fabricate data.

## Initial-release recommendation

Ship 003-B–003-D as the mandatory core (dataset foundation, growth fitting, BW/ADG prediction). Enable 003-E and 003-F only when their data and validation evidence exist. Do not delay the core for optional ML or species-wide models.

## Readiness for Mission 003-B

Ready when:

- owner approves the initial scope and equations;
- target/dataset/model schemas are accepted;
- no unresolved conflict exists between the charter and acceptance criteria;
- the branch is committed and pushed.

Mission 003-B should start with contracts and dataset validation, not model training.

## Mission 003-B scope revision — no-code ML foundation

- Product 003 is a **No-Code Scientific Modeling & Machine Learning Platform**. Basic supervised regression is in the initial scope: mean baseline, simple/multiple linear regression, ridge regression and bounded exploratory polynomial regression. Decision trees and random forest remain conditional feasibility candidates; gradient boosting, XGBoost, deep learning, LLMs and computer vision remain deferred.
- Implemented dataset foundation: strict observation/dataset contracts, target registry, ML feature/target/split/preprocessing contracts, CSV/JSON import with mapping, dataset audit, descriptive statistics, immutable IndexedDB versions, model-artifact contracts, dataset directory/import/detail UI, bilingual and dark-mode UI.
- Local-first and browser-only storage; no upload, telemetry, Python service or ML framework installed. User imports are normalized to `unverified` and `LICENSE_UNRESOLVED`; synthetic data is labelled and excluded from scientific evidence.
- Focused verification: typecheck and ESLint pass; 10 prediction-foundation unit tests pass. A Chromium import smoke test was written but could not complete because port 3100 was occupied by a stale server and the run was terminated. Full regression is reserved for feature freeze.
- Acceptance additions E13–E16 cover feature/target configuration, leakage-safe preprocessing, reproducible supervised artifacts and prediction-time input validation. Scientific validation and licensing remain separate.
