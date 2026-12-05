# Scientific Validation Pipeline

Single entry point: `validateFormulation(input, catalogue, profile)`.

Validates identity, definition, unit, basis, species, verification, license, eligibility and completeness for every enabled constraint × selected ingredient.

Returns checks, normalized coefficients, warnings and structured errors. Draft tolerates unverified/license-unresolved data with warnings; production rejects them at coefficient and profile level. Missing values are never zero.

Worker messages are screened by `inspectWorkerPayload` before solving.
