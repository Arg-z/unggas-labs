# Prediction Target Registry — Product 003

**Status:** Owner-review draft  
**Purpose:** Canonical target identifiers, definitions, units, required inputs, method boundaries and evaluation metrics.

## 1. Registry rules

- A target identifier is immutable. A changed scientific definition creates a new target ID and version.
- A prediction is valid only for the species, strain, sex, phase and age range recorded in its model artifact.
- Derived targets must be mathematically consistent with their parent targets and intervals.
- No target is `production_eligible` merely because a model fits it.
- Missing required inputs produce an explicit unavailable state, not a default value.

## 2. Canonical targets

### 2.1 `BW` — Body weight

| Field | Definition |
|---|---|
| Scientific definition | Live body weight of an individual bird or the mean live weight of a defined flock at a stated age |
| Canonical unit | g (preferred); kg allowed if declared |
| Applicable domain | Age ≥ 0; species/strain/sex/phase-specific |
| Required inputs | Species, strain, sex, age, age unit, cohort/phase, feeding context |
| Applicable species | Broiler, layer, Japanese quail, indigenous chicken, duck |
| Initial methods | Gompertz/logistic growth curve; Richards conditional |
| Required data | Repeated weight observations across at least 8 distinct ages; cohort identifiers; measurement method |
| Limitations | Group means are not individual observations; extrapolation beyond fitted age is flagged |
| Metrics | MAE, RMSE, mean bias, R²; interval coverage if intervals are reported |
| Derived from | None |

### 2.2 `ADG` — Average daily gain

| Field | Definition |
|---|---|
| Scientific definition | Mean live-weight gain per bird per day over a stated interval |
| Canonical unit | g/bird/day |
| Formula | `(BW_end − BW_start) / (t_end − t_start)` using the same cohort and weight basis |
| Required inputs | Two compatible body-weight observations and interval endpoints |
| Applicable species | All supported species where BW is available |
| Initial methods | Derived from observed or predicted BW curve; not independently trained |
| Required data | BW observations at both endpoints; interval ≥ 1 day |
| Limitations | Cannot mix different cohorts, sexes or weight bases; predicted ADG inherits BW uncertainty |
| Metrics | MAE, RMSE, bias against observed interval gains |
| Derived from | `BW` |

### 2.3 `DFI` — Daily feed intake

| Field | Definition |
|---|---|
| Scientific definition | Mean feed consumed per bird per day over a stated interval |
| Canonical unit | g/bird/day (as-fed or dry matter, declared) |
| Applicable domain | Age/phase-specific; feed basis must match the dataset |
| Required inputs | Species, strain, sex, age, body weight, feed basis, feeding context, temperature context where available |
| Applicable species | Broiler, layer, quail, indigenous chicken, duck — data-gated |
| Initial methods | Linear regression on age and BW; nonlinear saturating baseline only after diagnostics |
| Required data | Repeated intake observations with denominators, feed basis and measurement method; ≥ 12 cohorts/periods for a validation claim |
| Limitations | Feeder loss, spillage and stocking density can dominate; no universal intake curve |
| Metrics | MAE, RMSE, mean bias, R²; interval coverage if supported |
| Derived from | None (primary observation target) |

### 2.4 `CFI` — Cumulative feed intake

| Field | Definition |
|---|---|
| Scientific definition | Total feed consumed per bird from a defined start age to the end age |
| Canonical unit | g/bird or kg/bird |
| Formula | Integral of DFI over the interval, or direct cumulative measurement |
| Required inputs | Compatible DFI observations/predictions and interval |
| Applicable species | Same as DFI |
| Initial methods | Derived by numerical integration of DFI; direct observations take precedence |
| Required data | DFI series or measured cumulative intake with matching interval |
| Limitations | Integration error accumulates; feed basis must not change mid-interval |
| Metrics | MAE, RMSE, bias against measured cumulative intake |
| Derived from | `DFI` |

### 2.5 `FCR` — Feed conversion ratio

| Field | Definition |
|---|---|
| Scientific definition | Feed consumed per unit of live-weight gain over the same interval |
| Canonical unit | g feed/g gain (dimensionless ratio; state as-fed or dry matter) |
| Formula | `CFI_[t1,t2] / (BW_t2 − BW_t1)` |
| Required inputs | Feed intake and body-weight gain over identical intervals and cohort |
| Applicable species | Broiler, layer, quail, indigenous chicken, duck — where both inputs exist |
| Initial methods | Derived; no independent ML model in the initial release |
| Required data | Measured or predicted feed and weight on a compatible basis; positive weight gain |
| Limitations | Invalid when gain ≤ 0; feed and weight intervals must match; mortality/culling affects flock-level interpretation |
| Metrics | MAE, RMSE, bias against observed FCR; interval coverage only with propagated uncertainty |
| Derived from | `CFI`, `BW` |

### 2.6 `EPR` — Egg production rate

| Field | Definition |
|---|---|
| Scientific definition | Eggs produced per hen per day, using a declared denominator (hen-day or hen-housed) |
| Canonical unit | eggs/hen/day or % (state denominator) |
| Applicable domain | Laying phase; species/strain-specific |
| Required inputs | Species, strain, flock, age, hens alive/in production, egg count, period length |
| Applicable species | Layer, Japanese quail, indigenous chicken, duck — data-gated; not broiler |
| Initial methods | User-fitted longitudinal model; no universal curve |
| Required data | ≥ 12 weekly flock observations spanning production phases; consistent denominator |
| Limitations | Hen-day and hen-housed rates are not interchangeable; molting and lighting context matter |
| Metrics | MAE, RMSE, bias, R²; interval coverage where supported |
| Derived from | None (primary observation target) |

### 2.7 `EGG_COUNT` — Egg count

| Field | Definition |
|---|---|
| Scientific definition | Number of eggs produced by a defined flock over a stated period |
| Canonical unit | eggs/day or eggs/period |
| Formula | `EPR × hens` for the same denominator and period |
| Required inputs | EPR, denominator, period |
| Applicable species | Same as EPR |
| Initial methods | Derived |
| Required data | EPR and flock denominator |
| Limitations | Must not mix hen-day and hen-housed denominators |
| Metrics | MAE, RMSE, bias against observed counts |
| Derived from | `EPR` |

### 2.8 `EGG_MASS` — Egg mass

| Field | Definition |
|---|---|
| Scientific definition | Total egg mass produced per hen per day or per flock per day |
| Canonical unit | g/hen/day or kg/flock/day |
| Formula | `EPR × mean egg weight` |
| Required inputs | EPR, mean egg weight with unit and sample basis |
| Applicable species | Same as EPR |
| Initial methods | Derived; egg weight may be observed or predicted by a separate validated model |
| Required data | Egg count/rate and egg weight from the same period and flock |
| Limitations | Mean egg weight must come from a representative sample; do not mix egg-size categories |
| Metrics | MAE, RMSE, bias against measured egg mass |
| Derived from | `EPR`, egg weight |

## 3. Consistency rules

1. `ADG` must use the same BW endpoints and weight basis as its parent.
2. `FCR` must use feed and gain over the same interval; no overlapping or shifted windows.
3. `CFI` must integrate the same `DFI` basis and interval.
4. `EGG_COUNT` and `EGG_MASS` must use the same flock denominator as `EPR`.
5. Derived outputs display the parent model IDs and versions.
6. If a parent prediction is unavailable, the derived target is unavailable; no silent substitution.

## 4. Minimum data and availability

| Target | Minimum for user fit | Minimum for validation claim | Initial availability |
|---|---|---|---|
| BW | 8 distinct ages, 1 cohort | 2 independent cohorts/studies | Mandatory |
| ADG | 2 BW observations | Independent interval observations | Derived |
| DFI | 12 periods/cohorts | 2 independent studies | Data-gated |
| CFI | DFI series | Independent cumulative measurements | Derived |
| FCR | Compatible feed and gain | Independent FCR observations | Derived |
| EPR | 12 weekly observations | 2 independent flocks/studies | Data-gated |
| EGG_COUNT | EPR + denominator | Independent counts | Derived |
| EGG_MASS | EPR + egg weight | Independent egg-mass measurements | Derived |

These are engineering minimums for a fit, not proof of scientific validity.

## 5. Evaluation metrics

- **MAE:** primary absolute error, same unit as target.
- **RMSE:** penalizes large errors; report with MAE.
- **Mean bias:** systematic over/underprediction.
- **R²:** only with an intercept-appropriate definition; not a standalone acceptance criterion.
- **MAPE:** only for strictly positive targets; excluded when observed values can be zero.
- **Interval coverage:** empirical coverage of prediction intervals, with nominal level and sample size.
- **AIC/BIC:** only for models fitted to the same response and likelihood; not for comparing arbitrary ML models.

## 6. Prohibited targets in the initial release

No mortality, disease, medication, welfare-risk or economic-optimization prediction is registered. Those require separate data, methodology, ethical review and owner authorization.

## Mission 003-B scope revision — no-code ML foundation

- Product 003 is a **No-Code Scientific Modeling & Machine Learning Platform**. Basic supervised regression is in the initial scope: mean baseline, simple/multiple linear regression, ridge regression and bounded exploratory polynomial regression. Decision trees and random forest remain conditional feasibility candidates; gradient boosting, XGBoost, deep learning, LLMs and computer vision remain deferred.
- Implemented dataset foundation: strict observation/dataset contracts, target registry, ML feature/target/split/preprocessing contracts, CSV/JSON import with mapping, dataset audit, descriptive statistics, immutable IndexedDB versions, model-artifact contracts, dataset directory/import/detail UI, bilingual and dark-mode UI.
- Local-first and browser-only storage; no upload, telemetry, Python service or ML framework installed. User imports are normalized to `unverified` and `LICENSE_UNRESOLVED`; synthetic data is labelled and excluded from scientific evidence.
- Focused verification: typecheck and ESLint pass; 10 prediction-foundation unit tests pass. A Chromium import smoke test was written but could not complete because port 3100 was occupied by a stale server and the run was terminated. Full regression is reserved for feature freeze.
- Acceptance additions E13–E16 cover feature/target configuration, leakage-safe preprocessing, reproducible supervised artifacts and prediction-time input validation. Scientific validation and licensing remain separate.
