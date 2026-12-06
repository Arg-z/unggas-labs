# Model Validation Protocol — Product 003

**Status:** Owner-review draft  
**Purpose:** Prevent leakage, separate fitting from validation, and define evidence required for a scientific claim.

## 1. Validation levels

| Level | Data | Permitted claim |
|---|---|---|
| L0 Numerical | Synthetic fixtures with known truth | Equation implemented correctly |
| L1 Training fit | Same data used to fit | Descriptive fit only; no predictive claim |
| L2 Internal validation | Held-out data within the same study/farm | Limited internal predictive performance |
| L3 Independent test | Separate study/flock/time | Independent predictive performance |
| L4 External validation | New population/environment not used in development | Production-eligibility review |

A model may be useful at L2 but is not production-eligible. L3/L4 claims must name the validation dataset versions.

## 2. Splitting rules

- Split by study, flock, treatment group or time block, not by individual row when rows are correlated.
- Repeated measurements of the same animal/flock stay in one fold.
- Temporal splits use a cutoff date; future data never enter training.
- Leave-one-flock-out or leave-one-study-out is preferred for multi-flock data.
- Random row-level splits are allowed only when observations are genuinely independent and the dataset documents that independence.
- If group structure is unknown, the dataset is not eligible for a validation claim.

## 3. Leakage controls

- Fit imputation, scaling, encoding and feature selection inside training folds only.
- Do not use future observations, post-treatment outcomes or target-derived features.
- Do not tune on the test set; hyperparameters are selected inside training/validation folds.
- Record every split assignment and random seed.
- Dataset versions used for training and validation must be immutable and cited in the model artifact.

## 4. Metrics

### 4.1 Primary metrics

- **MAE** — same unit as the target; primary absolute error.
- **RMSE** — same unit; penalizes large errors.
- **Mean bias** — mean(predicted − observed); detects systematic error.
- **R²** — only with a stated definition and an appropriate intercept; not a standalone criterion.

### 4.2 Conditional metrics

- **MAPE** — only for strictly positive targets; excluded when observed values can be zero; report its asymmetry limitation.
- **AIC/BIC** — only for models fitted to the same response and likelihood; not for arbitrary ML comparisons.
- **Prediction interval coverage** — empirical coverage with nominal level, sample size and interval method; report both coverage and average width.
- **Calibration slope/intercept** — for probabilistic or interval forecasts where supported.

### 4.3 Required reporting

For each model and split: n observations, n independent groups, target range, metric values, uncertainty, failures/exclusions and software version. Training metrics are labelled as training and never substituted for validation.

## 5. Model comparison

1. Define the baseline (mean or simple regression).
2. Compare candidate models on the same held-out groups.
3. Prefer the simpler model when performance is indistinguishable.
4. Report parameter identifiability; a flexible model with unstable parameters is not preferred.
5. Do not declare a universal best model across species, strains or environments.
6. Record model selection before seeing the independent test set where possible.

## 6. Uncertainty validation

- Asymptotic intervals: report parameter covariance, assumptions and coverage.
- Residual bootstrap: record resample count, seed and residual scheme.
- Conformal intervals: require a calibration set not used for fitting; report coverage and width.
- If coverage is not evaluated, the interval is labelled exploratory.
- Never present a fixed percentage band as a confidence or prediction interval.

## 7. Applicability and extrapolation

The model artifact records validated ranges for age, weight, feed intake, temperature and other predictors. A prediction outside any validated range returns `extrapolation`; it is displayed separately and cannot be used in a production claim. `out_of_distribution` is reserved for multivariate checks supported by the data.

## 8. Failure handling

| Condition | Result |
|---|---|
| Insufficient observations | `INSUFFICIENT_DATA`; no fit |
| Nonconvergence | `NONCONVERGENT`; diagnostics, no prediction |
| Parameters at bounds / singular Jacobian | `IDENTIFIABILITY_WARNING`; no production eligibility |
| Negative or zero gain for FCR | `INVALID_INTERVAL`; no FCR |
| Missing required input | `MISSING_INPUT`; no prediction |
| Unsupported species/target | `UNSUPPORTED`; no fallback model |
| Dataset licence unresolved | Local fit allowed; production eligibility blocked |

## 9. Scientific acceptance evidence

A production-eligible model requires:

1. licensed, verified dataset versions;
2. independent validation (L3 minimum) with group/time splits;
3. acceptable primary metrics and calibration/coverage where intervals are shown;
4. documented applicability range and limitations;
5. reproducible artifact and evaluation report;
6. named scientific review and approval;
7. no unresolved data-leakage or licensing issue.

Thresholds are set per target and species before validation, not after seeing results. The initial release does not invent universal thresholds; the acceptance register defines the evidence package and requires owner-approved target-specific thresholds before production eligibility.

## 10. Reporting template

```
Model: <id/version>        Target: <target_id>
Dataset: <id/version>      Species/strain/sex/phase:
Split: <strategy>          Groups: train/val/test
Baseline: <model>          Candidate: <model>
Metrics: MAE, RMSE, bias, R², coverage
Diagnostics: residuals, identifiability, convergence
Limitations: <range/species/data>
Decision: synthetic | user_fitted | internally_validated | externally_validated
Reviewer/date:
```

## 11. Independence from engineering tests

Unit tests prove equation implementation and numerical behavior. They do not prove biological validity. A green test suite can support L0 only. Scientific validation requires real, licensed observations and held-out evaluation.
