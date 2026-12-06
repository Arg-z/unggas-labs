# Product 003 Charter — Poultry Prediction Engine

**Status:** Specification draft for owner review  
**Mission:** 003-A — Product initiation and scientific architecture  
**Branch:** `mission-003-poultry-prediction`  
**Baseline:** `84d2bbd` (Product 002 engineering baseline)  
**Owner authorization:** Product 003 initiation authorized; no production deployment authorized  
**Date:** 2026-12-06

## 1. Purpose

Product 003 is a scientific prediction and production-forecasting platform for poultry. It is intended to help a user fit, inspect, compare and apply transparent mathematical and statistical models to observed poultry data, and to forecast production outcomes with explicit uncertainty and applicability limits.

The product is not an LLM, chatbot, generative system or computer-vision product. It does not infer biological truth from text or images. Every displayed prediction must be traceable to a defined model, input data, parameter set, validated range and evaluation record.

## 2. Problem

Poultry production decisions often rely on vendor tables, single-point rules of thumb or spreadsheets that hide model assumptions. Product 001 calculates defined metrics. Product 002 optimizes feed formulas. Neither product provides a reproducible workflow for:

- fitting a growth curve to flock observations;
- predicting body weight or feed intake over a defined horizon;
- deriving FCR from compatible feed and weight intervals;
- comparing candidate models with proper validation;
- recording model provenance, limitations and uncertainty;
- distinguishing a synthetic demonstration from a scientifically validated model.

Product 003 addresses that gap without duplicating Product 001 or Product 002.

## 3. Users

Primary users:

- poultry farm technical staff and managers;
- independent nutritionists and production consultants;
- researchers and students with their own datasets;
- small integrators evaluating flock performance.

The initial product is single-user and browser-local. It does not require an account, cloud sync or multi-tenant collaboration.

## 4. Scope

Initial-release capability areas:

1. Body-weight prediction from fitted growth curves.
2. Growth-curve modeling and comparison.
3. Feed-intake prediction from user-fitted models, where data are sufficient.
4. FCR prediction derived from compatible feed-intake and weight-gain intervals.
5. Egg-production forecasting from user-fitted longitudinal models, where data are sufficient.
6. Production-performance forecasting derived from the above.
7. Model fitting, evaluation, uncertainty and registry.
8. Dataset management, validation and provenance.

Species metadata: broiler chicken, layer chicken, Japanese quail, indigenous chicken and domestic duck. Metadata support does not imply that a model is valid for a species.

## 5. Non-goals

Product 003 will not:

- diagnose disease, predict mortality or recommend medication;
- provide computer vision, image analysis or sexing;
- provide an LLM or natural-language assistant;
- replace Product 001 calculators or Product 002 feed formulation;
- manage egg-quality laboratory workflows (Product 004);
- provide a general research toolkit (Product 006);
- publish species-wide parameters without a licensed, validated source;
- grant production eligibility because a model runs successfully.

## 6. Scientific principles

1. **Traceability.** Every prediction names its model version, training dataset, parameter set, input schema and validated range.
2. **Separability.** Engineering completion, scientific validation and licensing eligibility are separate decisions.
3. **No universal model.** Parameters fitted to one species, strain, sex, feeding system or age range are not silently applied to another.
4. **No fabricated uncertainty.** Intervals are shown only when the method supports them.
5. **No leakage.** Preprocessing, feature selection and hyperparameter tuning are fitted inside training folds only.
6. **No false precision.** Display precision is bounded by data quality and validation evidence.
7. **Reproducibility.** A model artifact can be re-evaluated from its recorded dataset version and configuration.
8. **Data dignity.** Group means are not treated as independent individual observations; synthetic fixtures are labelled as synthetic.

## 7. Constraints

- Existing stack: Next.js, React, TypeScript, pnpm, IndexedDB, Web Workers.
- Development on AWS; heavy verification on Instabox muse-2; GitHub as synchronization bridge.
- Production release `e289c38` is isolated and must not be modified or restarted by this mission.
- No permanent Python backend in the initial release.
- No heavy ML runtime unless a demonstrated requirement and an approved model justify it.
- Mobile-first, offline-capable, bilingual (English/Indonesian), light and dark themes.
- Feature freeze applies during Final QA.

## 8. Governance

- The owner approves scope changes, acceptance criteria and production eligibility rules.
- Engineering acceptance may be granted while scientific release remains blocked.
- A model may be `production_eligible` only after independent validation and licensing review.
- Any change to an equation parameterization is a scientific change, not a cosmetic refactor.
- Any new species/model combination requires its own validation record.

## 9. Success criteria

Mission 003-A is successful when:

- the ten specification documents exist and are internally consistent;
- the initial-release scope and deferred scope are explicit;
- growth-model equations and parameterizations are unambiguous;
- the dataset and model contracts are implementable;
- validation and acceptance criteria are finite and testable;
- no scientific parameter table is fabricated or redistributed;
- the branch is committed and pushed without touching production or `main`.

Product success (later missions) requires usable prediction workflows, reproducible model fitting, honest uncertainty, mobile usability and a validated model registry. It does not require a species-wide model in the first release.

## 10. Principal risks

| Risk | Consequence | Control |
|---|---|---|
| No suitable licensed datasets | Models remain synthetic or user-fitted; production eligibility blocked | Data-gated availability; explicit empty states |
| Overgeneralized parameters | Wrong predictions for another strain/species | Species/strain/range metadata; applicability warnings |
| Leakage in validation | Inflated accuracy claims | Group/time splitting; preprocessing inside folds |
| False confidence from synthetic fits | Scientific credibility loss | Separate model statuses; no production eligibility |
| Scope expansion into LLM/vision | Architectural and ethical drift | Non-goals; owner approval required |
| Heavy browser computation | Mobile failure | Web Worker, size limits, progressive loading |
| Restricted vendor tables | Legal exposure | Licence review; no redistribution without permission |

## 11. Deliverables

The authoritative documents are in `research/poultry-prediction/`:

- `PRODUCT_003_SPECIFICATION.md`
- `SCIENTIFIC_METHODOLOGY.md`
- `PREDICTION_TARGET_REGISTRY.md`
- `DATASET_SCHEMA.md`
- `MODEL_REGISTRY_SCHEMA.md`
- `SYSTEM_ARCHITECTURE.md`
- `MODEL_VALIDATION_PROTOCOL.md`
- `PRODUCT_003_IMPLEMENTATION_ROADMAP.md`
- `PRODUCT_003_ACCEPTANCE_CRITERIA.md`

This charter is the governing scope statement. Where documents conflict, the charter and the acceptance criteria take precedence until the owner resolves the conflict.

## 12. Approval

Mission 003-A output status: **SPECIFICATION_READY_FOR_OWNER_REVIEW**.

No model is claimed valid. No production model is trained. No deployment is authorized.

## Mission 003-B scope revision — no-code ML foundation

- Product 003 is a **No-Code Scientific Modeling & Machine Learning Platform**. Basic supervised regression is in the initial scope: mean baseline, simple/multiple linear regression, ridge regression and bounded exploratory polynomial regression. Decision trees and random forest remain conditional feasibility candidates; gradient boosting, XGBoost, deep learning, LLMs and computer vision remain deferred.
- Implemented dataset foundation: strict observation/dataset contracts, target registry, ML feature/target/split/preprocessing contracts, CSV/JSON import with mapping, dataset audit, descriptive statistics, immutable IndexedDB versions, model-artifact contracts, dataset directory/import/detail UI, bilingual and dark-mode UI.
- Local-first and browser-only storage; no upload, telemetry, Python service or ML framework installed. User imports are normalized to `unverified` and `LICENSE_UNRESOLVED`; synthetic data is labelled and excluded from scientific evidence.
- Focused verification: typecheck and ESLint pass; 10 prediction-foundation unit tests pass. A Chromium import smoke test was written but could not complete because port 3100 was occupied by a stale server and the run was terminated. Full regression is reserved for feature freeze.
- Acceptance additions E13–E16 cover feature/target configuration, leakage-safe preprocessing, reproducible supervised artifacts and prediction-time input validation. Scientific validation and licensing remain separate.
