# Scientific Policy

Scientific accuracy outranks feature count. A wrong number is a defect, not a preference.

## 1. Five statuses that are never merged

These are separate verdicts about separate things. Collapsing any two of them is the most common and
most damaging error an agent can make here.

| Status | Question | Who decides | Current position |
|---|---|---|---|
| **Engineering acceptance** | Does the code do what the specification says, provably? | This project, from executed evidence | Product 003 `FINAL_QA_PASS`; Product 002 engineering accepted |
| **Numerical verification** | Do the app's computed numbers match an independent re-derivation? | This project, from NumPy/SciPy evidence | Product 003 72/72 checks; Product 002 19/19 solver/mathematical tests |
| **Scientific validation** | Is the model biologically and statistically valid for real flocks? | External, qualified review against licensed data | **Not achieved.** Product 002 G04 FAIL; Product 003 S1 PARTIAL, S2–S6 BLOCKED |
| **Licensing eligibility** | May this data or artifact be redistributed? | Licence review | **Not achieved.** Product 002 G02 FAIL; Product 003 L2 NOT REVIEWED |
| **Production eligibility** | May this record be presented as production-grade? | The data gate, mechanically | **Zero eligible records.** 0 ingredients, 0 profiles |

A passing engineering gate does not imply any of the other four. Product 003 is
`FINAL_QA_PASS` *for engineering* and simultaneously **not production-eligible** and not
scientifically validated. Say both parts, every time.

## 2. What numerical verification is not

Re-deriving the app's arithmetic in NumPy and SciPy proves the implementation matches the stated
statistics. It says nothing about whether the model is appropriate for poultry, whether the data
represent a real population, or whether a forecast should be trusted on a farm.

Never write "scientifically validated" when you mean "numerically verified".

## 3. Active release blockers

### Product 002 — feed formulation

From `research/feed-formulation/final-qa/RELEASE_GATE_REGISTER.md`:

| Gate | Status |
|---|---|
| G01 data provenance | **FAIL** — 0 production-eligible ingredients |
| G02 licensing | **FAIL** — 0 eligible records |
| G03 production eligibility | **FAIL** — enforced at 0/0 |
| G04 scientific review | **FAIL** — no expert sign-off |
| G23 scientific release | **FAIL** — unresolved |

Reference ingredient and nutrient values are **secondary transcriptions**, not laboratory analyses.
The production data gate blocks them by design. Do not lift that gate to make a demo work.

### Product 003 — prediction

From `research/poultry-prediction/final-qa/PHASE_J_ACCEPTANCE.md`:

| Gate | Status |
|---|---|
| S1 numerical implementation | PARTIAL — verified numerically; formal scientific review is external |
| S2–S6 | **BLOCKED** — no licensed population data, no independent/external validation |
| L1 licence/source stored | PASS |
| L2 redistribution review | **NOT REVIEWED** |
| L4 unresolved licence blocks production eligibility | PASS (the block is enforced) |

Model comparison ranking is **deliberately blocked**: artifacts do not retain observation identifiers
or split membership, so a common held-out set cannot be established. This is a safe product
limitation, not an unearned pass. Do not "fix" it by presenting incomparable metrics as a ranking.

Trees and random forests are **deliberately absent** — see
`research/poultry-prediction/TREE_RF_DISPOSITION.md`. `decision_tree`, `random_forest` and `richards`
are reserved names that the trainer rejects explicitly. A reserved registry name is not a claim of
support.

## 4. The quail dataset

The owner's previous quail dataset is **no longer available**. It must not be assumed recoverable,
and no product may depend on it.

Consequences, all binding:

- Do not plan, prototype or market around that dataset.
- Do not reconstruct it from memory, fragments or summaries, and do not invent representative rows
  to stand in for it.
- Product 004 must not depend on it in any form.
- If an owner supplies a dataset later, it enters through the normal licence and provenance review;
  its availability is a new event, not a restoration.

## 5. Prohibited, without exception

- Inventing a reference, DOI, page number, standard value, dataset, sample size or benchmark.
- Presenting a synthetic or demonstration dataset as real observations.
- Reporting a validation result for work that was not executed.
- Filling a missing scientific citation with a plausible-looking one.
- Claiming production eligibility for a record whose provenance or licence is unresolved.
- Presenting Product 001 `experimental` calculators as validated biology.

Every calculator carries a `validationStatus`:

- **verified** — follows a published definition with traceable references;
- **experimental** — industry or empirical convention, useful for comparison, not validated biology;
- **unverified** — primary source could not be confirmed. No calculator currently sits here.

The interface states the formula, variables, units, worked example, assumptions, limitations,
validation status and references for each entry. Keep it that way.

## 6. Where scientific truth is recorded

Do not restate these; extend them only with evidence.

- Product 001: `docs/SCIENTIFIC_METHODOLOGY.md`, `docs/SCIENTIFIC_REFERENCES.md`,
  `docs/CALCULATOR_SPECIFICATION.md`, `src/data/references.ts`
- Product 002: `docs/feed-formulation/MATHEMATICAL_MODEL.md`,
  `research/feed-formulation/SCIENTIFIC_AUDIT_REPORT.md`,
  `research/feed-formulation/SCIENTIFIC_DISCREPANCY_REPORT.md`,
  `research/feed-formulation/SOURCE_MANIFEST.json`,
  `research/feed-formulation/LICENSE_REGISTER.json`,
  `research/feed-formulation/RELEASE_GATE_STATUS.json`
- Product 003: `research/poultry-prediction/SCIENTIFIC_METHODOLOGY.md`,
  `research/poultry-prediction/MODEL_VALIDATION_PROTOCOL.md`,
  `research/poultry-prediction/PREDICTION_TARGET_REGISTRY.md`,
  `research/poultry-prediction/final-qa/independent-verification.json`,
  `research/poultry-prediction/final-qa/PHASE_J_ACCEPTANCE.md`

## 7. If the owner asks to unblock a scientific gate

State what is actually missing, once, plainly — which gate, which evidence, who can sign it. Then
carry out the work that is authorized. Do not fabricate a sign-off, do not downgrade the gate to
avoid the conversation, and do not silently reinterpret a `BLOCKED` gate as `PASS`.
