# Scientific methodology

## Formula classes

**Definitional.** A direct consequence of a definition. FCR = feed / gain; hen-day production =
eggs / live hens. The arithmetic is not disputed, although the measurement protocol is.

**Empirical.** An index fitted to industry practice. Performance Index and EPEF combine livability,
weight, FCR and age. They are useful for comparing flocks measured the same way, not biological
laws, and the coefficients differ by region.

**Technical estimate.** A planning approximation such as ventilation airflow per kilogram of live
weight. The user supplies the rate; the result requires engineering verification.

**Strain standard.** A value published for a named strain and age. Never transferred across
species or strains.

## Validation status

| Status | Meaning |
|--------|---------|
| verified | Equation follows a published definition; references traceable |
| experimental | Conventional/empirical; usable with context, not validated biology |
| unverified | Primary source could not be confirmed; none currently shipped |

## Shared equations

FCR (broiler) and feed conversion per kilogram of eggs (layer) reuse the same division where the
numerator and denominator share units. Performance Index and EPEF are the same expression under
two regional names; the code calls one function from both entries.

## Units and rounding

Inputs convert to a single base unit per dimension before compute. Intermediate results are never
rounded. Display uses the precision declared by each output. No result is coerced to a "good" range.

## Rejected inputs

Blank fields, non-numeric text, negatives, non-finite values, fractional whole-number fields,
out-of-range values and impossible counts (fertile > set, dead > initial) produce an explicit error.
`evaluate` also rejects any non-finite declared output.

## What is deliberately absent

- No Excellent/Good/Poor rating without a verifiable benchmark.
- No universal recommendation independent of climate, strain, housing and market.
- No invented citation, DOI, page or standard value.
- No cross-species parameter transfer without stating it.
- No claim that a correct calculation is the right decision basis.

## Reviewing a method

1. Identify the primary definition or standard.
2. Record the exact equation and variable meanings.
3. List assumptions and failure modes.
4. Set the class and status honestly.
5. Add a worked example that can be checked by hand.
6. Cite only sources that were read.
