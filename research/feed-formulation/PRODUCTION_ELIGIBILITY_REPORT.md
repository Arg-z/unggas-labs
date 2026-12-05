# Production Eligibility Report — Mission 002-A2

Date: 2026-12-05. Baseline commit: `fb70456`. Schema: Nutrient Registry V2.

## Outcome

- Eligible nutrient coefficients: **0**
- Eligible ingredients: **0**
- Eligible nutrient profiles: **0**
- Meaningful compatible formulation scenario: **not available**
- Actual optimization with eligible data: **not run**
- Production data gate: **blocked, unchanged**

## Gate status

| Gate | Status | Reason |
|---|---|---|
| G01 scientific provenance | FAIL | 402 records; per-value page/row provenance and licensing incomplete |
| G02 active ingredient data | FAIL | No coefficient satisfies V2 definition + verification + license |
| G03 active profile data | FAIL | NRC profiles historical; Ross uses SID/ME/available P and license unresolved |
| G04 meaningful verified dataset | FAIL | No licensed, basis-compatible ingredient/profile matrix |
| G23 dataset licensing | FAIL | 0 confirmed commercial/redistribution permissions; Feed Tables terms placeholder; Aviagen unresolved |

## Engine readiness

The compatibility engine correctly rejects ME/AMEn, AME/AMEn, total/SID, AID/SID, total/available P, missing dry matter, unverified data and unresolved/restricted licenses. It permits only physical unit and valid basis conversion.

## Why no formulation was run

Running the solver on legacy data would violate the coefficient-level policy. A successful LP result would not make the data legally or scientifically production-eligible.

## Unblock requirements

1. Obtain a licensed dataset with explicit commercial/redistribution permission, or written permission for the selected source values.
2. Add explicit SID/AMEn/available-P fields or adapt the model to consume V2 identifiers.
3. Capture per-nutrient provenance and purity for L-lysine, DL-methionine and L-threonine.
4. Resolve DCP hydration/availability identity.
5. Re-run coefficient eligibility, compatibility tests and an independent formulation test.
