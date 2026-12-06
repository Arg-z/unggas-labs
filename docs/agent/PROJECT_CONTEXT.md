# Project Context

Read this before touching code. It orients you in one screen; the authoritative detail lives in the
documents named at the end.

## What UnggasLabs is

A local-first poultry engineering platform for the Indonesian poultry industry. Every calculation,
optimization and prediction runs in the browser. There is no account, no database, no AI and no paid
API, and no farm data is uploaded. The interface is bilingual (English/Indonesian); scientific prose
is English only.

Production site: <https://unggaslabs.tech> (AWS Lightsail, `unggaslabs.service`).

## Products

| Product | Domain | Routes | Status |
|---|---|---|---|
| 001 | Poultry calculators — 40 calculators, 8 categories, 5 species | `/`, `/calculators`, `/methodology`, `/references` | Released `0.1.0` |
| 002 | Feed formulation — HiGHS WebAssembly linear programming in a Web Worker | `/feed-formulation/**` | Engineering accepted; scientific and licensing gates OPEN |
| 003 | Prediction and production forecasting — transparent statistical models, datasets, model registry, derived metrics, egg forecast | `/poultry-prediction/**` | `FINAL_QA_PASS` for engineering; FEATURE_FREEZE ACTIVE; **not production-eligible** |
| 004 | Not defined, **not authorized** | — | Do not implement |

Product boundaries are deliberate. Product 001 calculates, Product 002 optimizes, Product 003
predicts. Do not move a capability across a boundary because it is convenient.

## Stack

Next.js App Router 16, React 19, TypeScript strict, Tailwind CSS 4, KaTeX, Vitest, Playwright,
ESLint 9 with `eslint-config-next`. Solver: HiGHS 1.16 WebAssembly. Charts are local SVG — no
charting or ML dependency was added for Product 003.

## Repository layout

```
src/app/                  routes: home, calculators, feed-formulation, poultry-prediction, legal
src/components/           header, calculator form, directory, shared primitives
src/features/             feed-formulation/, prediction/ — feature-level UI and state
src/lib/                  calculations/, nutrition/, optimization/, prediction/, i18n, csv-safety
src/data/                 reference datasets, E2E fixtures
src/workers/              solver and prediction Web Workers
tests/                    Vitest unit, integration and numerical tests
e2e/                      Playwright browser suites
scripts/                  build and QA scripts (scripts/qa/ holds verification harnesses)
research/                 scientific reports, QA evidence, registers — the project's memory
docs/                     product documentation
docs/agent/               agent operating context (this folder)
```

## Where truth lives

Do not restate these documents. Cite them.

**Product 001**
- `docs/SRS.md`, `docs/ARCHITECTURE.md`, `docs/CALCULATOR_SPECIFICATION.md`
- `docs/SCIENTIFIC_METHODOLOGY.md`, `docs/SCIENTIFIC_REFERENCES.md`
- `docs/SECURITY_MODEL.md`, `docs/DESIGN_SYSTEM.md`, `docs/I18N.md`

**Product 002**
- `docs/feed-formulation/` — specification, mathematical model, optimization engine, data validation
- `docs/feed-formulation/PRODUCT_002_COMPLETION_REPORT.md` — status and known gaps
- `research/feed-formulation/final-qa/RELEASE_GATE_REGISTER.md` — gate status, including open gates
- `research/feed-formulation/final-qa/FINAL_QA_MASTER_REPORT.md`, `DEFECT_REGISTER.md`
- `research/feed-formulation/RELEASE_GATE_STATUS.json`, `LICENSE_REGISTER.json`, `SOURCE_MANIFEST.json`

**Product 003**
- `research/poultry-prediction/PRODUCT_003_CHARTER.md` — purpose, scope, non-goals
- `research/poultry-prediction/PRODUCT_003_SPECIFICATION.md`, `PRODUCT_003_ACCEPTANCE_CRITERIA.md`
- `research/poultry-prediction/SCIENTIFIC_METHODOLOGY.md`, `MODEL_VALIDATION_PROTOCOL.md`
- `research/poultry-prediction/DATASET_SCHEMA.md`, `MODEL_REGISTRY_SCHEMA.md`,
  `PREDICTION_TARGET_REGISTRY.md`, `SYSTEM_ARCHITECTURE.md`
- `research/poultry-prediction/TREE_RF_DISPOSITION.md` — why trees are deliberately absent
- `research/poultry-prediction/final-qa/PHASE_J_ACCEPTANCE.md` — **the acceptance register**
- `research/poultry-prediction/final-qa/PHASE_I_QA_REPORT.md`, `INSTABOX_FULL_3BROWSER.md`
- `research/poultry-prediction/final-qa/independent-verification.json` — numerical evidence
- `research/poultry-prediction/EXECUTION_CHECKPOINT.md` — chronological execution record

## Conventions that surprise newcomers

- A calculator is one registry entry, not a page. UI, search, sitemap and tests read the registry.
- Empty input is *missing*, never zero. Invalid values are rejected, not coerced.
- `compute` functions are pure and total; a thrown error becomes a controlled failure.
- Scientific text is versioned per entry and carries `verified` / `experimental` / `unverified`.
- Imported model artifacts without a review record are downgraded to `user_fitted` and can never
  claim production eligibility.
- Backup restore is intentionally non-merging and requires an empty prediction store.
- Model comparison ranking is deliberately blocked; see `PRODUCT_ROADMAP.md`.
