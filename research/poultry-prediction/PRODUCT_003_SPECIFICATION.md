# Product 003 Specification — Poultry Prediction Engine

**Status:** Owner-review draft  
**Depends on:** `PRODUCT_003_CHARTER.md`  
**Baseline:** `84d2bbd`  
**Branch:** `mission-003-poultry-prediction`

## 1. Product definition

Product 003 is a browser-local scientific workspace for fitting, evaluating, registering and applying prediction models to poultry observations. It produces predictions with an explicit model version, dataset provenance, validated input range and uncertainty statement.

The initial product is deliberately narrow: growth curves and body-weight prediction first, then data-gated feed-intake, FCR and egg-production forecasting. It is not a general ML platform and does not include a Python service.

## 2. Initial-release scope

### 2.1 Mandatory initial capabilities

| ID | Capability | Minimum defensible implementation | Availability |
|---|---|---|---|
| 003.01 | Body-weight prediction | Fit Gompertz or logistic curve to user observations; predict within fitted age range; show interval and applicability | Mandatory |
| 003.02 | Growth-curve modeling | Two candidate models, parameter estimates, standard errors, fit diagnostics, model comparison | Mandatory |
| 003.03 | Feed-intake prediction | User-fitted linear/nonlinear model on age and body weight; no default species-wide model | Mandatory capability, data-gated |
| 003.04 | FCR prediction | Derived from compatible feed-intake and weight-gain intervals; never independent of interval basis | Mandatory derived output |
| 003.05 | Egg-production forecasting | User-fitted longitudinal model for layers/quail/ducks; forecast 7–14 days; no universal curve | Mandatory capability, data-gated |
| 003.06 | Production-performance forecasting | Derive flock feed, weight, egg count and egg mass from the above; show consistency checks | Mandatory derived output |
| 003.07 | Model fitting and evaluation | Training/validation/test separation, metrics, residual diagnostics, reproducible artifact | Mandatory |
| 003.08 | Dataset management | Import CSV/JSON, schema validation, unit normalization, provenance, licence, audit, export | Mandatory |

“Data-gated” means the capability is present but unavailable until the user supplies sufficient observations and a model passes minimum engineering checks. It never falls back to invented parameters.

### 2.2 Initial-release constraints

- One active model per target/species/strain/sex cohort.
- Predictions only inside the validated age and input range unless the user explicitly requests extrapolation with a warning.
- Minimum observations: 8 distinct ages for a 3-parameter growth curve, 12 for a 4-parameter curve; fewer points produce an “insufficient data” state, not a fit.
- At least two independent flocks/studies for validation claims. One flock can generate a user-fitted model but not a scientifically validated one.
- No production-eligible model is shipped by default.
- All parameters, equations and units are visible in the UI and export.

## 3. Deferred capabilities

- Random forest, gradient boosting and XGBoost training in the browser.
- Deep learning, computer vision, LLM assistance.
- Multi-species universal parameters.
- Disease, mortality or medication prediction.
- Economic optimisation and least-cost integration (Product 002 boundary).
- Egg-quality laboratory workflows (Product 004 boundary).
- Research-toolkit features such as arbitrary dataset transformation pipelines (Product 006 boundary).
- Cloud sync, accounts and multi-user collaboration.
- Real-time sensor ingestion.
- Automated model deployment.

These are not rejected permanently; they require separate owner approval and evidence.

## 4. Species architecture

The data model carries species, breed/strain, sex, production purpose, phase, age and unit metadata for:

- broiler chicken;
- layer chicken;
- Japanese quail;
- indigenous chicken;
- domestic duck.

Species metadata support is not scientific validity. The capability matrix is:

| Species | BW/growth | Feed intake | FCR | Egg production | Production forecast |
|---|---|---|---|---|---|
| Broiler | Available after fit | Data-gated | Derived | Not applicable | Data-gated |
| Layer | Available after fit | Data-gated | Derived | Data-gated | Data-gated |
| Japanese quail | Available after fit | Data-gated | Derived | Data-gated | Data-gated |
| Indigenous chicken | Available after fit | Data-gated | Derived | Data-gated | Data-gated |
| Domestic duck | Available after fit | Data-gated | Derived | Data-gated | Data-gated |

A species/target pair with no validated model shows “No validated model for this species and target.” It does not borrow another species’ parameters silently.

## 5. User workflows

### 5.1 Dataset intake

1. Select or create a dataset.
2. Import CSV/JSON or enter observations manually.
3. Map columns to the canonical observation schema.
4. Validate units, ranges, duplicates and missing values.
5. Record source, study, flock, licence and verification status.
6. Review an audit summary; synthetic or group-mean data are labelled.
7. Commit the dataset version.

### 5.2 Growth fitting

1. Select species, strain, sex and cohort.
2. Select body-weight observations and age unit.
3. Choose Gompertz or logistic (Richards only when data support it).
4. Review parameter bounds and starting values; run fit in a Web Worker.
5. Inspect convergence, residual plots, parameter errors and fit metrics.
6. Compare models using validation performance, not training fit alone.
7. Save a model artifact with status `user_fitted`.

### 5.3 Prediction

1. Select a saved model.
2. Enter prediction inputs (age, cohort attributes).
3. Set a horizon inside or outside the validated range.
4. Review the predicted value, interval (if supported) and applicability warnings.
5. Export the prediction with model ID, version, dataset ID and timestamp.

### 5.4 Evaluation and comparison

1. Select training/validation split strategy.
2. Fit candidates inside the training folds.
3. Evaluate on held-out data.
4. Compare MAE, RMSE, bias, R² and interval coverage where applicable.
5. Record the evaluation report in the model artifact.

## 6. Data and model lifecycle

```
raw intake → validated dataset version → training split → fitted candidate
→ internal validation → independent test → model registry entry
→ optional external validation → production eligibility review
```

A model artifact is immutable once registered. A refit creates a new version. Dataset versions are immutable; corrections create a new version with a reason.

## 7. UX specification

The workspace is a single mobile-first flow, not a dashboard:

1. **Context** — species, strain, sex, purpose, phase.
2. **Target** — body weight, growth curve, feed intake, FCR, egg production or production forecast.
3. **Data** — dataset selection and observation preview.
4. **Model** — model family, configuration, fit action.
5. **Results** — predicted values, intervals, applicability warnings.
6. **Diagnostics** — residuals, observed vs fitted, model comparison.
7. **Metadata** — equation, parameters, units, dataset, validation status, licence.
8. **Actions** — save model, export report, save prediction history.

UI rules:

- Charts visually distinguish observed points, fitted curve, future prediction and uncertainty band by shape and label, not colour alone.
- Synthetic data carries a persistent “SYNTHETIC — NOT MEASURED” badge.
- Extrapolation is shown with a warning and a dashed segment.
- No prediction is displayed without its model status.
- Empty states explain which data are missing and why the capability is unavailable.
- English and Indonesian; light and dark themes; keyboard and screen-reader semantics; no page-level horizontal overflow at 320 px.

## 8. Architecture summary

- Next.js/React/TypeScript UI, pnpm, IndexedDB for datasets/models/predictions, Web Workers for fitting and inference.
- Model artifacts are JSON with versioned schema, parameters, units, dataset references, validation results and licence metadata.
- Python (NumPy/Pandas/SciPy/scikit-learn) is used offline for reference fitting, independent verification and experiments; no permanent Python backend.
- CSV/JSON import/export; XLSX/PDF report export may reuse Product 002 utilities only if licence and dependency boundaries are respected.
- No LLM, TensorFlow, PyTorch or XGBoost dependency in the initial release.

## 9. Scientific and release status

Product 003 engineering completion is independent of scientific release eligibility. The initial release may ship with user-fitted models and synthetic engineering fixtures, but no model is `production_eligible` until it has independent validation and a licence review.

Scientific release requires:

- licensed, provenance-recorded datasets;
- species/strain-specific parameter estimates;
- independent test performance;
- documented applicability range;
- uncertainty validation;
- expert sign-off where required.

## 10. Non-functional requirements

- Deterministic numerical results for the same inputs and model version.
- No silent data mutation; all writes are transactional.
- Model fitting failure is surfaced, not replaced by a default.
- Import limits and schema validation prevent malformed data.
- Offline operation after first load; no account required.
- Reproducible export includes model, dataset version, configuration and software version.
- Mobile-first performance: fitting runs off the main thread; large datasets are paginated.

## 11. Out of scope for Mission 003-A

No engine implementation, no production model training, no dataset fabrication, no Python service, no deployment. This mission delivers the specification and architecture only.

## Mission 003-B scope revision — no-code ML foundation

- Product 003 is a **No-Code Scientific Modeling & Machine Learning Platform**. Basic supervised regression is in the initial scope: mean baseline, simple/multiple linear regression, ridge regression and bounded exploratory polynomial regression. Decision trees and random forest remain conditional feasibility candidates; gradient boosting, XGBoost, deep learning, LLMs and computer vision remain deferred.
- Implemented dataset foundation: strict observation/dataset contracts, target registry, ML feature/target/split/preprocessing contracts, CSV/JSON import with mapping, dataset audit, descriptive statistics, immutable IndexedDB versions, model-artifact contracts, dataset directory/import/detail UI, bilingual and dark-mode UI.
- Local-first and browser-only storage; no upload, telemetry, Python service or ML framework installed. User imports are normalized to `unverified` and `LICENSE_UNRESOLVED`; synthetic data is labelled and excluded from scientific evidence.
- Focused verification: typecheck and ESLint pass; 10 prediction-foundation unit tests pass. A Chromium import smoke test was written but could not complete because port 3100 was occupied by a stale server and the run was terminated. Full regression is reserved for feature freeze.
- Acceptance additions E13–E16 cover feature/target configuration, leakage-safe preprocessing, reproducible supervised artifacts and prediction-time input validation. Scientific validation and licensing remain separate.
