# Scientific Methodology — Poultry Prediction Engine

**Status:** Owner-review draft  
**Scope:** Growth, body weight, feed intake, FCR, egg production and production forecasting  
**Rule:** No model or parameter set is valid outside the population and range for which it was fitted and validated.

## 1. Scientific position

Product 003 begins with interpretable, parametric models and statistical baselines. Predictive performance must be demonstrated on held-out data. A model that fits the training data well but has no independent validation is a candidate, not a validated predictor.

Three claims are kept separate:

1. **Numerical correctness** — the equation is implemented correctly.
2. **Statistical adequacy** — the model fits and generalizes within a defined population.
3. **Production eligibility** — the model has licensed data, independent validation and scientific review.

Passing (1) does not imply (2) or (3).

## 2. Growth-model candidates

### 2.1 Canonical parameterization rule

Each model has exactly one canonical parameterization in Product 003. Parameters from a different formulation must not be imported, compared or combined. The canonical forms below use:

- `W(t)`: predicted body weight at age `t`, in grams (g) or kilograms (kg), stated explicitly.
- `A`: asymptotic weight, same unit as `W`.
- `k`: rate constant, day⁻¹.
- `t`: age in days from hatch or from a declared origin.
- `t0` / `t_i`: location or inflection time in days, as defined per model.

A model artifact must declare the weight unit. Mixing g and kg is a validation error.

### 2.2 Gompertz

**Equation**

\[
W(t)=A\exp\left[-\exp\left(-k(t-t_i)\right)\right]
\]

**Parameters**

| Symbol | Meaning | Unit | Constraint |
|---|---|---|---|
| `A` | Asymptotic weight | g or kg | > 0 |
| `k` | Growth-rate constant | day⁻¹ | > 0 |
| `t_i` | Inflection time | day | within observed range for a validated fit |

**Properties.** Sigmoidal; inflection at `t_i`, where `W = A/e`. Asymmetric around the inflection, with faster early growth and a long approach to the asymptote. Frequently used for avian growth, but parameters are population-specific.

**Domain.** `t ≥ 0`; `A` bounded by biological plausibility; `k` positive. Do not extrapolate beyond the fitted age range without an explicit warning.

**Numerical notes.** Fit on the original scale; avoid log-transforming without bias correction. Use bounded least squares and multiple starting values. Report convergence and parameter standard errors.

### 2.3 Logistic

**Equation**

\[
W(t)=\frac{A}{1+\exp\left[-k(t-t_i)\right]}
\]

**Parameters**

| Symbol | Meaning | Unit | Constraint |
|---|---|---|---|
| `A` | Asymptotic weight | g or kg | > 0 |
| `k` | Growth-rate constant | day⁻¹ | > 0 |
| `t_i` | Inflection time | day | within observed range for a validated fit |

**Properties.** Symmetric sigmoid; inflection at `t_i`, where `W = A/2`. Often describes early growth with a more abrupt plateau than Gompertz. The symmetry is a strong assumption and must be checked against residuals.

**Domain and stability.** Same as Gompertz. Logistic fits can be sensitive to sparse points near the asymptote.

### 2.4 Richards

**Equation**

\[
W(t)=A\left[1+\nu\exp\left(-k(t-t_0)\right)\right]^{-1/\nu},
\qquad \nu>-1,\ \nu\ne 0
\]

**Parameters**

| Symbol | Meaning | Unit | Constraint |
|---|---|---|---|
| `A` | Asymptotic weight | g or kg | > 0 |
| `k` | Rate constant | day⁻¹ | > 0 |
| `t_0` | Inflection time | day | within observed range |
| `ν` | Shape parameter | dimensionless | > -1, ≠ 0; initial release restricts to > 0 |

**Properties.** Generalizes Gompertz; the limit `ν → 0` is the Gompertz curve. Inflection occurs at `t_0` with `W = A(1+ν)^(-1/ν)`. Flexible asymmetry, but four parameters require more informative data.

**Status.** Documented and conditionally supported; not enabled by default. Requires at least 12 distinct ages, adequate spread around the inflection and a converged, identifiable fit. Near `ν = 0`, use the Gompertz limit rather than dividing by a near-zero shape parameter.

### 2.5 Von Bertalanffy

**Equation**

\[
W(t)=A\left(1-e^{-k(t-t_0)}\right)^3
\]

**Parameters:** `A` (asymptotic weight), `k` (day⁻¹), `t_0` (age at zero weight, day). Requires `t ≥ t_0` for non-negative predictions.

**Properties.** Mechanistic growth interpretation; no free shape parameter; may fit slower-growing birds but imposes a fixed cubic form. **Status:** documented, not in the initial release; candidate for indigenous/slow-growing populations after comparative validation.

### 2.6 Brody

**Equation**

\[
W(t)=A\left(1-b e^{-kt}\right)
\]

**Parameters:** `A` (asymptote), `b` (dimensionless, > 0), `k` (day⁻¹). Monomolecular; no inflection point; approaches the asymptote monotonically.

**Properties.** Useful as a simple asymptotic baseline, but lacks a sigmoid phase and may fit early growth poorly. **Status:** documented, not in the initial release.

### 2.7 Weibull

**Equation**

\[
W(t)=A\left[1-\exp\left(-\left(\frac{t}{\lambda}\right)^k\right)\right],
\qquad t\ge 0
\]

**Parameters:** `A` (asymptote), `λ` (scale, day), `k` (shape, dimensionless). Empirical cumulative-growth form; `k > 1` produces a sigmoid.

**Properties.** Flexible empirical curve but weaker direct biological interpretation than Gompertz/logistic. **Status:** documented, not in the initial release.

### 2.8 Model selection for the initial release

| Model | Parameters | Initial release | Rationale |
|---|---:|---|---|
| Gompertz | 3 | Yes | Interpretable avian growth; modest data requirement |
| Logistic | 3 | Yes | Symmetric alternative; useful comparison |
| Richards | 4 | Conditional | More flexibility, higher data/identifiability burden |
| Von Bertalanffy | 3 | Deferred | Fixed cubic form; needs comparative evidence |
| Brody | 3 | Deferred | No inflection; limited early-growth shape |
| Weibull | 3 | Deferred | Empirical; less biological interpretability |

No model is declared universally best. Selection is by held-out performance, residual structure, identifiability and applicability.

## 3. Parameter estimation

### 3.1 Method

- Weighted nonlinear least squares on the original weight scale.
- Bounded parameters with biologically plausible limits.
- Multi-start initialization (at least 5 starts) to reduce local-minimum risk.
- Convergence tolerance and maximum iterations recorded in the artifact.
- Parameter covariance estimated from the Jacobian at the optimum.
- If the Jacobian is ill-conditioned or parameters hit bounds, the fit is flagged `identifiability_warning`; it cannot become production-eligible.
- Log transformation is not used by default. If used, a bias correction and explicit reporting are required.

### 3.2 Minimum data rules

| Model | Minimum distinct ages | Minimum cohorts for validation |
|---|---:|---:|
| Gompertz/logistic | 8 | 1 for user fit; 2 for validation claim |
| Richards | 12 | 2 for validation claim |

Insufficient data produces `INSUFFICIENT_DATA`; the application does not fit a default curve.

### 3.3 Reference implementation

Python `scipy.optimize.least_squares` (trust-region reflective) is the independent reference for fitting. The browser implementation must reproduce the reference on synthetic fixtures within a documented numerical tolerance. Agreement with the reference is a numerical check, not external scientific validation.

## 4. Feed intake and FCR

### 4.1 Feed intake

Initial models:

- linear regression of daily feed intake on age and body weight;
- nonlinear saturating or polynomial baseline only when residual diagnostics justify it;
- no default species-wide intake curve.

Required data: repeated flock or individual intake observations with age, body weight, feed basis, temperature context where available, and measurement method. Group means must carry sample size and cannot be treated as independent individuals.

### 4.2 FCR

FCR is derived, not an independently trained target in the initial release:

\[
\mathrm{FCR}_{[t_1,t_2]}=
\frac{\text{feed intake over }[t_1,t_2]}
{\text{body-weight gain over }[t_1,t_2]}
\]

Rules:

- Both quantities use the same interval and the same as-fed or dry-matter basis.
- Weight gain must be positive; zero or negative gain is invalid for FCR.
- Feed intake must be measured or predicted on a compatible basis.
- Uncertainty is propagated only when both inputs have supported uncertainty; otherwise FCR is shown as a point estimate with a warning.
- FCR is not compared across populations with different feeding regimes without explicit context.

## 5. Egg production and production forecasting

### 5.1 Egg production

Initial approach: user-fitted longitudinal model on flock-level hen-day production, with candidate families selected after data audit. The specification does not impose a species-wide curve. Minimum requirements:

- at least 12 weekly observations spanning production phases;
- flock-level denominators (hens alive and in production) recorded;
- age and phase metadata;
- no mixing of hen-day and hen-housed rates without conversion.

Forecast horizon is limited to 7–14 days in the initial release. Longer horizons require validation.

### 5.2 Production performance

Production outputs are derived from compatible components:

- egg count = hen-day rate × hens;
- egg mass = egg count × egg weight;
- feed per egg or feed per egg mass only when feed and egg intervals align;
- flock weight and feed forecasts must use the same cohort.

Derived outputs display their source model versions and consistency checks.

## 6. Statistical and machine-learning strategy

### 6.1 Baselines first

1. Mean/intercept-only baseline.
2. Linear regression.
3. Polynomial regression only for exploration; extrapolation is prohibited outside the observed range.
4. Nonlinear regression for growth/intake curves.
5. Ridge regression when predictors are correlated or numerous.

### 6.2 Machine learning

Random forest, gradient boosting and XGBoost are evaluated only after:

- a licensed dataset with enough independent groups;
- a documented baseline that ML must beat on held-out data;
- leakage-safe group/time splitting;
- a clear interpretability and maintenance justification.

No deep learning is introduced without a demonstrated requirement. XGBoost is not installed in the initial release.

### 6.3 Preprocessing

All imputation, scaling, encoding and feature selection are fitted inside training folds only. Preprocessing parameters are stored in the model artifact.

## 7. Uncertainty and applicability

Allowed uncertainty methods:

- asymptotic parameter covariance propagated to predictions;
- residual bootstrap;
- prediction intervals from a validated error model;
- conformal intervals only when a calibration set supports them.

Not allowed: fixed ± percentages presented as confidence intervals, invented interval widths, or intervals from a model whose residuals violate the method assumptions.

Applicability state machine:

| State | Display | Prediction allowed |
|---|---|---|
| `in_range` | Point + interval if supported | Yes |
| `extrapolation` | Dashed curve + warning | Yes, explicitly labelled |
| `insufficient_data` | Explanation | No |
| `invalid_parameters` | Error | No |
| `nonconvergent` | Error + diagnostics | No |
| `out_of_distribution` | Warning | Only with explicit acknowledgement |
| `unsupported_species` | Explanation | No |

## 8. Validation summary

Detailed procedure is in `MODEL_VALIDATION_PROTOCOL.md`. Core rules:

- training/internal validation/independent test are distinct;
- splitting respects study, flock, treatment group and time;
- repeated observations are not randomly split across folds;
- metrics include MAE, RMSE, R², mean bias and interval coverage where applicable;
- MAPE is used only for strictly positive targets and reported with its limitations;
- AIC/BIC compare models fitted to the same response and likelihood;
- external validation is required for production eligibility, not for a user-fitted exploratory model.

## 9. Scientific references

These references support the mathematical forms and general methodology. Poultry-specific parameter values are not redistributed here.

1. Gompertz, B. (1825). On the nature of the function expressive of the law of human mortality. *Philosophical Transactions of the Royal Society of London*, 115, 513–583. DOI: 10.1098/rstl.1825.0026.
2. Winsor, C. P. (1932). The Gompertz curve as a growth curve. *Proceedings of the National Academy of Sciences*, 18(1), 1–8. DOI: 10.1073/pnas.18.1.1.
3. Verhulst, P.-F. (1838). Notice sur la loi que la population suit dans son accroissement. *Correspondance Mathématique et Physique*, 10, 113–121. (Public-domain historical source.)
4. Richards, F. J. (1959). A flexible growth function for empirical use. *Journal of Experimental Botany*, 10(2), 290–301. DOI: 10.1093/jxb/10.2.290.
5. von Bertalanffy, L. (1957). Quantitative laws in metabolism and growth. *The Quarterly Review of Biology*, 32(3), 217–231. DOI: 10.1086/401873.
6. Brody, S. (1945). *Bioenergetics and Growth*. Reinhold Publishing. (Book; no DOI asserted.)
7. Weibull, W. (1951). A statistical distribution function of wide applicability. *Journal of Applied Mechanics*, 18, 293–297. DOI: 10.1115/1.4010337.
8. Burnham, K. P., & Anderson, D. R. (2002). *Model Selection and Multimodel Inference* (2nd ed.). Springer. DOI: 10.1007/b97636.
9. Hyndman, R. J., & Koehler, A. B. (2006). Another look at measures of forecast accuracy. *International Journal of Forecasting*, 22(4), 679–688. DOI: 10.1016/j.ijforecast.2006.03.001.
10. Hyndman, R. J., & Athanasopoulos, G. (2021). *Forecasting: Principles and Practice* (3rd ed.). OTexts. https://otexts.com/fpp3/
11. Virtanen, P., et al. (2020). SciPy 1.0. *Nature Methods*, 17, 261–272. DOI: 10.1038/s41592-019-0686-2.
12. Pedregosa, F., et al. (2011). Scikit-learn: Machine learning in Python. *Journal of Machine Learning Research*, 12, 2825–2830. https://jmlr.org/papers/v12/pedregosa11a.html
13. National Research Council (1994). *Nutrient Requirements of Poultry* (9th rev. ed.). National Academies Press. DOI: 10.17226/2114. (Copyrighted reference; tables are not redistributed.)

### Licensing distinction

- Items 1–7, 9–12 are cited for mathematical/statistical method; use is bibliographic.
- Item 8 and 13 are copyrighted books; only bibliographic citation is made, no table reproduction.
- Item 10 is an open online textbook; follow its attribution terms.
- Breeder/vendor performance objectives (for example, proprietary strain guides) are not reproduced. Any future parameter import requires written permission and a licence record.

## Mission 003-B scope revision — no-code ML foundation

- Product 003 is a **No-Code Scientific Modeling & Machine Learning Platform**. Basic supervised regression is in the initial scope: mean baseline, simple/multiple linear regression, ridge regression and bounded exploratory polynomial regression. Decision trees and random forest remain conditional feasibility candidates; gradient boosting, XGBoost, deep learning, LLMs and computer vision remain deferred.
- Implemented dataset foundation: strict observation/dataset contracts, target registry, ML feature/target/split/preprocessing contracts, CSV/JSON import with mapping, dataset audit, descriptive statistics, immutable IndexedDB versions, model-artifact contracts, dataset directory/import/detail UI, bilingual and dark-mode UI.
- Local-first and browser-only storage; no upload, telemetry, Python service or ML framework installed. User imports are normalized to `unverified` and `LICENSE_UNRESOLVED`; synthetic data is labelled and excluded from scientific evidence.
- Focused verification: typecheck and ESLint pass; 10 prediction-foundation unit tests pass. A Chromium import smoke test was written but could not complete because port 3100 was occupied by a stale server and the run was terminated. Full regression is reserved for feature freeze.
- Acceptance additions E13–E16 cover feature/target configuration, leakage-safe preprocessing, reproducible supervised artifacts and prediction-time input validation. Scientific validation and licensing remain separate.
