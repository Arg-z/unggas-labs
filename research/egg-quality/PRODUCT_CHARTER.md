# Product 004 Charter — Egg Quality Laboratory

**Status:** Scientific foundation draft for principal review (Checkpoint A)
**Mission:** Master Mission 004 — Checkpoint A: Scientific foundation and product charter
**Branch:** `mission-004-egg-quality-laboratory` (HEAD `579d857` at time of writing)
**Owner authorization:** Checkpoint A foundation documents only. Product 004 implementation is NOT authorized until the principal locks the mandatory acceptance criteria.
**Date:** 2026-12-06
**Scientific author:** Scientific Engineer, UnggasLabs

## 1. Vision

Product 004 is a **local-first, no-code scientific laboratory for poultry egg quality**. A user
measures eggs with ordinary instruments (balance, calipers, micrometer, candling lamp, strength
gauge), records the raw measurements in the browser, and the product validates them, derives every
quality index from verified published formulas, computes honest statistics, visualizes them, and
produces a reproducible report. Nothing is uploaded. No account, no server, no AI, no paid API.

The product is a **measurement and computation instrument**, not an oracle. It states, for every
number it displays, which formula version produced it, from which raw measurements, on which
published definition, with which units, under which species scope, and with which limitations. A
derived index is never silently upgraded into a grade, a verdict or a recommendation.

## 2. Problem

Egg-quality practice runs on scattered spreadsheets and instrument printouts that:

- hide the exact equation variant behind each index (e.g. multiple Haugh-unit parameterizations);
- mix units (g/kg, mm/cm, N/kgf) without conversion discipline;
- apply chicken grading standards to quail, duck and goose eggs without evidence;
- average away missing data or coerce it to zero;
- cannot reproduce a report because the raw inputs and formula versions are not retained.

Product 001 calculates production metrics; Product 002 formulates feed; Product 003 fits
predictive models. None of them is an egg-quality laboratory, and none of the quality indices in
this charter's formula registry (`SCIENTIFIC_FORMULA_REGISTRY.md`) is implemented anywhere in the
existing codebase (verified against `src/lib/calculations/` — see §10). Product 004 addresses the
measurement-to-report workflow without duplicating Products 001–003.

## 3. Users

- poultry farm technical staff measuring egg samples on-farm;
- independent consultants and extension officers evaluating egg quality across flocks;
- researchers and students collecting individual-egg observations under a defined protocol;
- small integrators and hatcheries tracking shell and interior quality over time.

The initial product is single-user and browser-local, bilingual (English/Indonesian), light and
dark themed, responsive from 320 px to 1920 px.

## 4. Complete workflow

Raw measurements → validation → computation → statistics → visualization → reporting.

1. **Raw measurements.** The user enters per-egg measurements: external (weight, length, width,
   direct volume), interior (albumen and yolk weights, albumen height and dimensions, yolk height
   and diameter), shell (weight, thickness at locations, breaking strength), plus observation
   metadata (species, strain, flock age, date, storage conditions, protocol notes).
2. **Validation.** Each value is checked against unit rules, physical possibility bounds
   (e.g. component weights must sum to no more than the whole egg) and unusual-value warnings.
   Impossible values are rejected; unusual values pass with a visible warning. Missing values stay
   missing.
3. **Computation.** Verified formulas from `SCIENTIFIC_FORMULA_REGISTRY.md` derive the indices
   (shape index, surface area, volume, density, Haugh unit, albumen index, yolk index, component
   percentages, shell metrics) with formula IDs and versions recorded on the observation.
4. **Statistics.** Descriptive statistics (n, mean, SD, median, min/max, CV) per parameter and per
   group, with n counted from non-missing values only. No inferential statistics in the initial
   release (ANOVA, mixed models and post-hoc tests are reserved for Product 006).
5. **Visualization.** Local SVG charts per parameter and group comparison, as in Products 002–003.
   No charting dependency is added.
6. **Reporting.** A reproducible report (printable/exportable) containing: raw measurements,
   derived values with formula IDs and versions, protocol notes, statistics, the applicability and
   limitation statements, and the product version. Reports do not claim grades or certification.

## 5. Observation-type distinction

The product distinguishes two observation types, never mixed:

| Type | Content | Unit of analysis | Use |
|---|---|---|---|
| **Individual egg observation** | All measurements from ONE egg (one breakout, one shell) | The egg | The scientific unit. Only this type may enter formula computation and per-egg statistics. |
| **Aggregated research record** | Published means/SDs/counts from a study or lab-notebook summaries | The group | Reference and comparison context only. Never treated as n independent eggs; never merged into per-egg statistics. |

Aggregated records are entered deliberately as such, are labelled `aggregate`, and are excluded
from per-egg statistics by contract. Group means are not treated as independent individual
observations — the "data dignity" rule of Product 003 is inherited.

## 6. No external dataset is needed

**The product needs no external dataset to exist or to be useful.** All computation is
user-measured data in, indices out, by verified published formulas. Specifically:

- The owner's previous quail dataset **does not exist** and is not recoverable
  (`docs/agent/SCIENTIFIC_POLICY.md` §4). No part of this product depends on it, plans around it,
  or reconstructs it.
- **Synthetic fixtures** (generated demo eggs for engineering tests and UI demonstration) are
  engineering artifacts only. They are labelled `synthetic` at the data level, are excluded from
  scientific evidence, and are never presented as real observations in any report, chart,
  document or screenshot. A synthetic egg is not evidence of anything biological.
- Any real dataset supplied later by the owner or a partner enters through the normal licence and
  provenance review, as a new event — not as a restoration of anything.

## 7. Scope

Initial-release capability areas:

1. Individual-egg observation capture (all measured fields in
   `MEASUREMENT_PROTOCOLS.md`) with per-observation metadata.
2. Validation layer separating impossible from unusual values; missing data stays missing.
3. Deterministic computation of the APPROVED/RESTRICTED formulas in
   `SCIENTIFIC_FORMULA_REGISTRY.md`, with formula ID and version stamped on every derived value.
4. Species-aware interpretation: species is a first-class observation attribute; chicken-only
   classifications are hard-gated to chicken (`SPECIES_APPLICABILITY.md`).
5. Group descriptive statistics and comparison views.
6. Local SVG visualization.
7. Reproducible report generation.
8. CSV/JSON import and export with `csv-safety` (formula-injection-safe serialization).
9. IndexedDB local persistence, versioned, isolated from Products 001–003 stores.

Species metadata: chicken (layer/native), Japanese quail, duck, goose; other poultry may be
recorded but formulas carry validated scope only. Metadata support never implies that a formula
is validated for that species.

## 8. Non-goals

Product 004 will not:

- grade, certify or stamp eggs against any regulatory standard (USDA or otherwise); chicken grade
  thresholds are displayed as reference interpretation only, with their source and restrictions;
- auto-apply chicken grading to quail, duck or goose eggs — this is a hard scientific gate;
- invent thresholds, benchmarks or "good/poor" ratings for any species without a verified source;
- predict shelf life, detect fertility or embryo development, or replace candling judgement;
- provide yolk colorimetry (no fan/chart digitization), blood-spot imaging, machine vision or AI
  assessment;
- provide inferential statistics (ANOVA, mixed models, post-hoc) — reserved for Product 006;
- replace Product 001 calculators (production metrics) or Product 002/003 functionality;
- sync, upload or back up farm data to any server;
- present synthetic fixtures as real evidence.

## 9. Scientific principles

Inherited from `docs/SCIENTIFIC_METHODOLOGY.md` and the Product 003 charter, applied to
measurement:

1. **Provenance per value.** Every derived value records formula id, formula version and source
   measurement ids.
2. **Measured vs derived is explicit.** The UI never blurs a measured number into an estimated
   one (see the five derivation classes in `SCIENTIFIC_FORMULA_REGISTRY.md`).
3. **Units are canonical.** Storage units are fixed per dimension; input units convert before
   compute; intermediate values are never rounded; no result is coerced into a plausible range.
4. **Missing stays missing.** A blank field is missing, never zero; a derived value requiring a
   missing input is missing, not error-inflated.
5. **No universal thresholds.** No Excellent/Good/Poor rating without a verifiable, applicable
   benchmark; species- and strain-specific context is stated, not implied.
6. **Species honesty.** Chicken-derived empirical formulas are marked and gated; cross-species use
   is a stated assumption with a visible warning, never a silent default.
7. **Separability of statuses.** Engineering acceptance, numerical verification, scientific
   validation and licensing eligibility are separate verdicts (`docs/agent/SCIENTIFIC_POLICY.md`);
   this product can be engineering-accepted while scientifically restricted.
8. **Reproducibility.** A report can be regenerated identically from the stored observations and
   formula versions.

## 10. Relationship to existing code (no duplicate implementations)

Audited at Checkpoint A against `src/lib/calculations/` (Product 001 calculator registry:
`index.ts`, `engine.ts`, `egg-production.ts`, `growth.ts`, `nutrition.ts`,
`reproduction-population.ts`, `housing-water-economics.ts`):

- Product 001 contains **no egg-quality formula**. Its egg-related calculators are flock-level
  production metrics (HDP, HHP, egg mass, layer FCR, average egg weight, abnormal-egg percentage).
  None of the Product 004 candidates (shape index, surface area, volume, density, Haugh unit,
  albumen index, yolk index, component percentages, shell metrics) exists in the codebase.
- Therefore **no formula duplication arises**. Product 004 formulas live in their own module
  namespace; Product 001's registry and pages are untouched.
- Product 004 **reuses shared infrastructure only**: the `csv-safety` module
  (`src/lib/csv-safety.ts`), the unit-conversion pattern of `src/lib/calculations/engine.ts`
  (convert to a base unit per dimension before compute), the `ok`/`fail` outcome pattern, and the
  bilingual i18n and theming conventions. Reference records are reused from
  `src/data/references.ts` where the same source applies (`butcher-miles-2012` is reused for
  shell-quality context).

## 11. Governance

- The owner (via the principal) approves scope changes, acceptance criteria and any relaxation of
  a scientific restriction.
- The mandatory engineering acceptance criteria in `ACCEPTANCE_CRITERIA.md` are locked at
  Checkpoint A; they are not silently altered later. Any later change is an explicit, versioned
  decision by the principal recorded in this charter and the acceptance register.
- Scientific restrictions in this package (species gates, missing-data rule, no-invention rule)
  cannot be waived for convenience by any implementing agent; only by the owner.
- No production deployment, no `main` merge, no test execution on the AWS host; InstaBox `muse-2`
  is the exclusive test host.

## 12. Success criteria for Checkpoint A

- The six foundation documents exist under `research/egg-quality/` and are internally consistent.
- Every formula entry carries a real, checkable source; no fabricated reference, DOI, coefficient
  or threshold.
- Every candidate parameter is classified APPROVED / RESTRICTED / DEFERRED with reasons.
- Species applicability is explicit, and chicken grading is hard-gated to chicken.
- Mandatory acceptance criteria are finite, testable and marked with a verification method.
- The product depends on no external dataset, and synthetic fixtures are contractually
  engineering-only.

## 13. Principal risks

| Risk | Consequence | Control |
|---|---|---|
| Cross-species misuse (chicken grades on quail/duck/goose) | Scientifically wrong classification | Hard species gate; RESTRICTED status; UI warning |
| Formula-variant confusion (HU parameterizations, AI/YI conventions) | Numbers not comparable | Formula ID + version stamped per value; variant declared in the registry |
| Empirical equations treated as biology | False precision | Derivation classes; estimate label always visible |
| Instrument/protocol variation | Non-comparable series | Protocol recorded per observation; comparability notes in `MEASUREMENT_PROTOCOLS.md` |
| Missing data coerced | Distorted statistics | Missing-stays-missing contract; acceptance test |
| Synthetic data mistaken for evidence | Credibility loss | `synthetic` label; exclusion from evidence |
| Storage schema collision with Products 001–003 | Data corruption | Isolated, versioned IndexedDB stores; migration tests |
| Scope creep (inference, vision, grading) | Product drift | Non-goals §8; owner approval required |

## 14. Deliverables (Checkpoint A)

All in `research/egg-quality/`:

- `PRODUCT_CHARTER.md` (this file)
- `SCIENTIFIC_FORMULA_REGISTRY.md` — the core deliverable
- `MEASUREMENT_PROTOCOLS.md`
- `SPECIES_APPLICABILITY.md`
- `SCIENTIFIC_LIMITATIONS.md`
- `ACCEPTANCE_CRITERIA.md`

## 15. Approval

Checkpoint A output status: **FOUNDATION_READY_FOR_PRINCIPAL_REVIEW**.

No formula is claimed biologically validated. Numerical verification evidence does not yet exist;
it is produced on InstaBox at the verification checkpoints. Nothing here authorizes
implementation, testing on the AWS host, deployment, or a scientific-release claim.
