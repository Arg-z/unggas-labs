# Product Roadmap and Authorization State

Authorization is the axis of this document, not ambition. A product can be fully specified and still
be unauthorized.

## Product 001 — Poultry Calculators

**Released `0.1.0`.** 40 calculators, 8 categories, 5 species, bilingual UI, pure client-side engine,
KaTeX formulae, per-entry references and validation status, security headers, SEO.

Deliberately deferred at release — see `docs/ROADMAP.md`: charting where it changes interpretation,
additional strain standards with provenance, PDF/CSV export of a calculation sheet, an accessibility
and performance audit on production hardware, Indonesian scientific prose under review.

Out of scope by design: accounts, farm databases, AI recommendations, paid APIs, disease diagnosis
and business simulation.

## Product 002 — Feed Formulation Engine

**Engineering: accepted.** Least-cost and manual formulation with a HiGHS 1.16 WebAssembly LP solver
in a Web Worker, locked ingredients, stock caps, inclusion bounds, infeasibility diagnostics, price
sensitivity, saved formulas, JSON/CSV export, PDF/XLSX export. Final navigation defect closed at
`f6dba54`; full inventory 258/258 across three browsers; 204 unit tests.

**Scientific and licensing: blocked.** G01, G02, G03, G04 and G23 are `FAIL`. Reference data are
secondary transcriptions and the production data gate refuses them. XLSX *import* is deferred by
explicit owner authorization; the supported import scope is CSV and JSON.

Authoritative status: `docs/feed-formulation/PRODUCT_002_COMPLETION_REPORT.md`,
`research/feed-formulation/final-qa/RELEASE_GATE_REGISTER.md`.

## Product 003 — Prediction and Production Forecasting

**Engineering: `FINAL_QA_PASS`.** Source `796f2f9`, evidence `7e233c4`, branch
`mission-003-poultry-prediction`. Feature freeze active.

Delivered: immutable dataset versioning with audit and hash verification; model families for mean
baseline, linear, ridge, polynomial and Gompertz/logistic growth; training, prediction,
diagnostics and bounded batch prediction; a model registry with import, integrity verification and
`user_fitted` downgrade; derived DFI/CFI/FCR; egg production with a 7–14 day rolling-origin
forecast; prediction history; atomic non-merging backup/restore; comparison that reports metrics
without ranking.

Deliberately absent, with a written decision in
`research/poultry-prediction/TREE_RF_DISPOSITION.md`: `decision_tree`, `random_forest`, `richards`.

Deliberately limited, and to stay limited unless a new decision is recorded:

- comparison **ranking stays blocked** — no common held-out set can be established;
- backup restore is non-merging and requires an empty store;
- forecast is short-horizon and operational, not a validated production model;
- growth predictions and mean baselines report no uncertainty interval.

**Not production-eligible.** Scientific validation (S2–S6) and the L2 redistribution review are open.
See `docs/agent/SCIENTIFIC_POLICY.md`.

## Product 004 — Not authorized

Product 004 implementation is **NOT AUTHORIZED**. No scope, specification, charter, branch, route or
module exists in this repository, and none may be created speculatively.

Binding constraints for whatever Product 004 becomes:

1. It must not depend on the owner's previous quail dataset, which is no longer available.
2. It must not reopen Product 003 feature work; that product is frozen and accepted.
3. It inherits the scientific policy: no invented references, datasets or validation evidence.
4. Its scope and authorization come from the owner in the live conversation, in writing, before any
   implementation.

## Standing product boundaries

| Boundary | Rule |
|---|---|
| 001 / 002 | Calculators calculate; the formulation engine optimizes. Do not grow the calculator registry into optimization. |
| 002 / 003 | Formulation optimizes feed; prediction fits models to observations. Prediction does not emit a recommended formula. |
| All / cloud | Local-first is a product property, not an implementation detail. No account, no upload, no server-side farm data. |
| All / AI | No generative model, chatbot or LLM in the product surface. Product 003's charter states this explicitly. |

## What "next" means

The next move is a **new mission**, authorized by the owner, on its own branch, from the accepted
baseline. Until that authorization exists, the correct work is infrastructure, documentation,
evidence integrity and defect closure within the freeze — not new capability.
