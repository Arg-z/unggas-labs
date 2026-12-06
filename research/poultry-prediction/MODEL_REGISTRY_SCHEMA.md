# Model Registry Schema — Product 003

**Status:** Owner-review draft  
**Purpose:** Versioned, reproducible artifact contract for fitted, published and validated models.

## 1. Registry rules

- A registered model artifact is immutable. Refitting creates a new `model_version`.
- Every artifact references an immutable `dataset_id` and `dataset_version`.
- Parameters, units, equation family and transformations are explicit.
- `production_eligible` is a separate review decision, not a runtime flag set by a successful fit.
- Synthetic, user-configured, published and validated models share one schema but have distinct statuses.
- No artifact may omit its applicability range or uncertainty method.

## 2. Required fields

| Field | Type | Required | Rules |
|---|---|---:|---|
| `model_id` | string | Yes | Stable ID; does not change across versions |
| `model_version` | string | Yes | Immutable version; new fit → new version |
| `artifact_schema_version` | string | Yes | Registry schema version |
| `created_at` | ISO 8601 | Yes | Creation timestamp |
| `model_family` | enum | Yes | `gompertz`, `logistic`, `richards`, `von_bertalanffy`, `brody`, `weibull`, `linear_regression`, `polynomial_regression`, `ridge`, `random_forest`, `gradient_boosting`, `xgboost`, `derived` |
| `model_class` | enum | Yes | `mathematical`, `statistical`, `ml`, `derived` |
| `prediction_target` | string | Yes | Registry target ID |
| `target_unit` | string | Yes | Canonical output unit |
| `equation` | string/object | Conditional | Required for mathematical models; exact canonical form |
| `algorithm` | string/object | Conditional | Required for statistical/ML artifacts |
| `parameters` | array | Yes | Empty only for derived models |
| `input_schema` | object | Yes | Required fields, types, units, ranges |
| `output_schema` | object | Yes | Prediction, interval, diagnostics |
| `species` | array | Yes | Supported species; not inferred from one another |
| `strain` | array/string | Recommended | Empty means “not validated for a named strain” |
| `sex` | enum/array | Recommended | `male`, `female`, `mixed`, `unknown` |
| `production_purpose` | enum | Recommended | `meat`, `eggs`, `dual_purpose` |
| `age_range_days` | [number, number] | Yes | Validated range; not the training range automatically |
| `input_ranges` | object | Yes | Validated ranges for each predictor |
| `training_dataset_id` | string | Yes | Immutable dataset identifier |
| `training_dataset_version` | string | Yes | Version used for the fit |
| `validation_dataset_ids` | array | Conditional | Required for validation claims |
| `preprocessing` | object | Conditional | Fitted transformations, scalers, encoders |
| `uncertainty_method` | enum | Yes | `none`, `asymptotic`, `residual_bootstrap`, `conformal`, `ensemble` |
| `evaluation` | object | Yes | Metrics, splits, sample sizes, report reference |
| `limitations` | array | Yes | Explicit scientific and data limitations |
| `references` | array | Yes | Bibliographic identifiers; licences |
| `license` | object | Yes | Model artifact licence; dataset licences are separate |
| `scientific_status` | enum | Yes | See section 3 |
| `production_eligible` | boolean | Yes | False unless reviewed |
| `review` | object | Conditional | Reviewer, date, scope, conflicts |
| `artifact_hash` | string | Yes | Hash of canonical artifact content |
| `software_version` | string | Yes | Product build/commit that created the artifact |

## 3. Scientific status and eligibility

| Status | Meaning | Production eligible |
|---|---|---|
| `synthetic_demo` | Engineering fixture; not a biological model | No |
| `user_configured` | User entered a published/assumed parameter set; not fitted here | No |
| `user_fitted` | Fitted to the user's dataset; no independent validation | No |
| `internally_validated` | Held-out validation within the same study/farm | No |
| `externally_validated` | Independent study/flock/time validation | Eligible for review |
| `production_eligible` | External validation + licence + scientific review approved | Yes |

`production_eligible` requires:

1. verified, licensed dataset versions;
2. independent validation with leakage-safe splits;
3. acceptable calibration/coverage where intervals are shown;
4. documented applicability range and limitations;
5. named scientific reviewer and approval date;
6. no unresolved restricted-data or licence issue.

Execution success, low training error, or a green test suite do not satisfy these conditions.

## 4. Parameter object

```json
{
  "name": "A",
  "value": 2500,
  "unit": "g",
  "standard_error": 35.2,
  "confidence_interval": [2430, 2570],
  "bound": [0, 10000],
  "at_boundary": false
}
```

Rules:

- `unit` is mandatory and must match the equation definition.
- Parameters from a different parameterization are rejected.
- `at_boundary`, non-finite covariance or a singular Jacobian sets `identifiability_warning`.
- Derived models have an empty `parameters` array and a `derivation` object instead.

## 5. Evaluation object

```json
{
  "split_strategy": "leave-one-flock-out",
  "training_groups": 4,
  "validation_groups": 1,
  "metrics": {
    "mae": 42.1,
    "rmse": 58.7,
    "r2": 0.94,
    "mean_bias": -3.2,
    "interval_coverage": 0.93
  },
  "nominal_interval": 0.95,
  "report_id": "eval-2026-001",
  "independent": true
}
```

`r2`, `mape` and `interval_coverage` are omitted when not mathematically supported. Training metrics are stored separately from validation metrics.

## 6. Example artifact (synthetic, not biological)

```json
{
  "model_id": "demo-gompertz-bw",
  "model_version": "0.1.0-synthetic",
  "artifact_schema_version": "1.0.0",
  "created_at": "2026-12-06T00:00:00Z",
  "model_family": "gompertz",
  "model_class": "mathematical",
  "prediction_target": "BW",
  "target_unit": "g",
  "equation": "W(t)=A*exp(-exp(-k*(t-t_i)))",
  "parameters": [
    {"name": "A", "value": 2400, "unit": "g", "standard_error": null, "at_boundary": false},
    {"name": "k", "value": 0.045, "unit": "day^-1", "standard_error": null, "at_boundary": false},
    {"name": "t_i", "value": 35, "unit": "day", "standard_error": null, "at_boundary": false}
  ],
  "input_schema": {"fields": ["age_days"], "ranges": {"age_days": [0, 56]}},
  "output_schema": {"fields": ["body_weight_g", "interval"]},
  "species": ["broiler"],
  "strain": ["synthetic"],
  "sex": ["mixed"],
  "production_purpose": "meat",
  "age_range_days": [0, 56],
  "input_ranges": {"age_days": [0, 56]},
  "training_dataset_id": "ds-synthetic-demo",
  "training_dataset_version": "1.0.0",
  "validation_dataset_ids": [],
  "uncertainty_method": "none",
  "evaluation": {"split_strategy": "none", "metrics": {}, "independent": false},
  "limitations": ["Synthetic parameters; no biological validity."],
  "references": [],
  "license": {"artifact": "MIT", "datasets": ["PUBLIC_DOMAIN_CONFIRMED"]},
  "scientific_status": "synthetic_demo",
  "production_eligible": false,
  "artifact_hash": "sha256:example-not-a-real-hash",
  "software_version": "84d2bbd"
}
```

The example is deliberately non-biological and must never be presented as a validated model.

## 7. Registry operations

- `register`: validate schema, compute hash, store immutable artifact.
- `supersede`: link a new version; old version remains readable and reproducible.
- `evaluate`: re-run against a recorded dataset version; results are appended, not overwritten.
- `promote`: owner/reviewer action with evidence references; never automatic.
- `revoke`: mark a model ineligible with reason and date; preserve history.
- `export`: canonical JSON plus human-readable report.

## 8. Versioning and reproducibility

- `model_id` is stable; `model_version` changes on any parameter, equation, preprocessing, dataset or software change affecting predictions.
- The artifact stores the software commit, fitting configuration and random seeds (if any).
- Re-evaluation must use the recorded dataset version; using a newer dataset creates a new evaluation, not a silent replacement.
- Hash mismatch makes the artifact invalid.

## 9. Licensing

Model code licence, dataset licence and reference-table licence are separate. A permissively licensed implementation does not grant rights to proprietary parameter tables. Any published-reference model must record the permission basis; otherwise it remains `user_configured` and non-eligible.

## Mission 003-B scope revision — no-code ML foundation

- Product 003 is a **No-Code Scientific Modeling & Machine Learning Platform**. Basic supervised regression is in the initial scope: mean baseline, simple/multiple linear regression, ridge regression and bounded exploratory polynomial regression. Decision trees and random forest remain conditional feasibility candidates; gradient boosting, XGBoost, deep learning, LLMs and computer vision remain deferred.
- Implemented dataset foundation: strict observation/dataset contracts, target registry, ML feature/target/split/preprocessing contracts, CSV/JSON import with mapping, dataset audit, descriptive statistics, immutable IndexedDB versions, model-artifact contracts, dataset directory/import/detail UI, bilingual and dark-mode UI.
- Local-first and browser-only storage; no upload, telemetry, Python service or ML framework installed. User imports are normalized to `unverified` and `LICENSE_UNRESOLVED`; synthetic data is labelled and excluded from scientific evidence.
- Focused verification: typecheck and ESLint pass; 10 prediction-foundation unit tests pass. A Chromium import smoke test was written but could not complete because port 3100 was occupied by a stale server and the run was terminated. Full regression is reserved for feature freeze.
- Acceptance additions E13–E16 cover feature/target configuration, leakage-safe preprocessing, reproducible supervised artifacts and prediction-time input validation. Scientific validation and licensing remain separate.
