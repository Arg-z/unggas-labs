# System Architecture — Product 003

**Status:** Owner-review draft  
**Constraint:** Lightweight, browser-local, mobile-first, no permanent Python backend.

## 1. Architectural principles

1. Predictions run locally; scientific fitting may be heavy but never blocks the UI thread.
2. Model artifacts are portable JSON, not opaque binaries.
3. IndexedDB is the source of truth for datasets, models and saved predictions.
4. Python is an offline scientific reference, not a runtime dependency.
5. No LLM, TensorFlow, PyTorch or XGBoost in the initial release.
6. Every prediction is reproducible from a model version, dataset version and input.
7. Product 001 and Product 002 functionality is not modified.

## 2. Stack

| Layer | Choice | Reason |
|---|---|---|
| Web framework | Next.js + React + TypeScript | Existing platform, SSR/static routes, typed contracts |
| Package manager | pnpm | Existing repository convention |
| Local persistence | IndexedDB | Offline, large enough for observations/model artifacts |
| Compute | Web Workers | Fitting/inference off the main thread |
| Charts | Existing SVG/canvas component patterns | Lightweight, controlled rendering, no heavy chart dependency |
| Styling | Existing Tailwind/design tokens | Brand consistency, responsive/dark mode |
| Scientific reference | Python: NumPy, Pandas, SciPy, scikit-learn | Offline fitting, independent checks, experiments |
| Sync | GitHub | Source and specification bridge |
| Heavy QA | Instabox muse-2 | Cross-browser and performance verification |

## 3. Components

```
app/(prediction routes)
  └─ PredictionWorkspace
      ├─ ContextStep        species/strain/sex/phase
      ├─ TargetStep         target registry
      ├─ DatasetStep        dataset + observations
      ├─ ModelStep          family/config/status
      ├─ ResultsStep        prediction/interval/warnings
      ├─ DiagnosticsStep    residuals/comparison/metrics
      └─ MetadataStep       equation/parameters/licence

lib/prediction
  ├─ targets.ts             registry and consistency rules
  ├─ models/                Gompertz, logistic, Richards
  ├─ fitting/               nonlinear least squares, diagnostics
  ├─ metrics/               MAE/RMSE/bias/R²/coverage
  ├─ uncertainty/           covariance/bootstrap
  ├─ registry/              artifact validation/versioning
  └─ validation/            split and leakage guards

workers/
  ├─ fit.worker.ts          fitting, model comparison
  └─ predict.worker.ts      batched inference (if needed)

features/prediction
  ├─ dataset-manager
  ├─ model-registry-view
  ├─ prediction-history
  └─ import-export
```

## 4. Data storage

IndexedDB database `unggaslabs-prediction`, versioned separately from Product 002.

Stores:

| Store | Key | Contents |
|---|---|---|
| `datasets` | `id` | Metadata, version, licence, audit |
| `observations` | `id` | Canonical observation rows; index by dataset, target, flock, age |
| `models` | `modelId:version` | Immutable model artifacts |
| `evaluations` | `id` | Validation reports linked to model/dataset |
| `predictions` | `id` | Saved prediction sessions |
| `preferences` | `key` | Locale, theme, recent selections |
| `metadata` | `key` | Schema version |

Rules:

- Dataset and model writes are transactional.
- A dataset version is immutable; edits create a new version.
- Deleting a dataset requires a confirmation dialog; models referencing it become `dataset_missing` and cannot predict.
- Import/export is JSON/CSV with explicit schema versions.
- Storage quota failure is surfaced; no silent fallback to localStorage.

## 5. Browser-local versus backend computation

| Option | Scientific correctness | Mobile performance | Maintenance | Decision |
|---|---|---|---|---|
| Browser-only fitting/inference | Good for 3–5 parameter curves | Acceptable in Worker; large fits may be slow | Lowest | **Initial choice** |
| Python backend for all fitting | Strong reference ecosystem | Requires network/server | High | Rejected initially |
| Hybrid: browser inference, offline Python fitting/validation | Strong | Good | Moderate | **Selected for development/validation** |

Implementation: browser fits small growth curves in a Worker; Python scripts reproduce fits independently for verification and model development. No server is deployed. If later evidence shows browser fitting is inadequate for approved datasets, a separately authorized service can be evaluated.

## 6. Fitting engine

- Bounded nonlinear least squares, multi-start.
- Maximum iterations, tolerance and starting values recorded.
- Numerical failure returns an explicit error; no default parameters.
- Worker messages are request/response with cancellation support; stale responses are rejected by request ID.
- Fitting is limited by observation count and dataset size; the UI reports progress and can cancel.
- The same fixture must produce the same result within tolerance across Chromium, Firefox and WebKit.

## 7. Prediction and uncertainty

- Point prediction is computed from the model equation and parameter values.
- Interval methods are model-specific and explicitly selected.
- Asymptotic intervals use the parameter covariance; if covariance is unavailable, the interval is hidden.
- Bootstrap intervals store the number of resamples and seed.
- Extrapolation is a labelled state, not a separate model.
- No interval is shown for derived targets unless parent uncertainty is available and propagation is implemented.

## 8. Security and privacy

- Local-first; no account, upload or telemetry in the initial release.
- CSP and security headers follow the existing platform.
- CSV/JSON import is size-limited, schema-validated and rejects prototype-pollution keys, formula injection and malformed units.
- Source URLs are http/https only; no credentials/control characters.
- Model artifacts are data, never executable code.
- Export files include no hidden credentials or absolute local paths.
- No third-party analytics.

## 9. Performance and mobile

- Fitting runs in a Worker; the main thread remains responsive.
- Initial bundle contains only the fitting/prediction modules; report export and heavy charts are lazy-loaded.
- Datasets are paginated/virtualized; charts downsample large series.
- Target: usable at 320 px width; no page-level horizontal overflow.
- IndexedDB indexes: observations by dataset/target/age/flock; models by target/species/status.
- No performance threshold is invented; measurements are recorded against a defined dataset and device.

## 10. Observability and reproducibility

Each prediction record contains:

- application version/commit;
- model ID/version/hash;
- dataset ID/version;
- input values and units;
- prediction, interval and applicability state;
- timestamp;
- evaluation report ID.

No hidden server call is required to reproduce a prediction.

## 11. Deployment boundary

Product 003 development builds use isolated Next.js output (`.next-*`) and must never overwrite the Product 002 production release. Staging uses a separate port and disposable browser profiles. Production deployment requires separate owner authorization and release gates.

## 12. Architecture decisions

| ADR | Decision | Consequence |
|---|---|---|
| ADR-001 | Browser-local inference | Offline, low cost; limited heavy-model support |
| ADR-002 | Python offline only | Reproducible science without backend maintenance |
| ADR-003 | IndexedDB versioned stores | Local durability; migration testing required |
| ADR-004 | JSON model artifacts | Portable/auditable; no opaque model binaries |
| ADR-005 | Gompertz/logistic first | Interpretable, modest data; Richards conditional |
| ADR-006 | No LLM/vision | Scope control and scientific defensibility |
| ADR-007 | Separate engineering/scientific status | Prevents “runs = valid” conflation |

## 13. Reuse boundaries

Reuse from Product 002: design system, dialog/accessibility patterns, import-security utilities, IndexedDB migration discipline, release-build isolation, QA evidence patterns.

Do not reuse: feed formulation solver, ingredient eligibility policy, scientific trust rules for feed ingredients, or Product 002 production gates as a substitute for prediction-model validation.

## Mission 003-B scope revision — no-code ML foundation

- Product 003 is a **No-Code Scientific Modeling & Machine Learning Platform**. Basic supervised regression is in the initial scope: mean baseline, simple/multiple linear regression, ridge regression and bounded exploratory polynomial regression. Decision trees and random forest remain conditional feasibility candidates; gradient boosting, XGBoost, deep learning, LLMs and computer vision remain deferred.
- Implemented dataset foundation: strict observation/dataset contracts, target registry, ML feature/target/split/preprocessing contracts, CSV/JSON import with mapping, dataset audit, descriptive statistics, immutable IndexedDB versions, model-artifact contracts, dataset directory/import/detail UI, bilingual and dark-mode UI.
- Local-first and browser-only storage; no upload, telemetry, Python service or ML framework installed. User imports are normalized to `unverified` and `LICENSE_UNRESOLVED`; synthetic data is labelled and excluded from scientific evidence.
- Focused verification: typecheck and ESLint pass; 10 prediction-foundation unit tests pass. A Chromium import smoke test was written but could not complete because port 3100 was occupied by a stale server and the run was terminated. Full regression is reserved for feature freeze.
- Acceptance additions E13–E16 cover feature/target configuration, leakage-safe preprocessing, reproducible supervised artifacts and prediction-time input validation. Scientific validation and licensing remain separate.
