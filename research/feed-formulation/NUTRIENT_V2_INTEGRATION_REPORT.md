# Nutrient V2 Integration Report

Baseline `6423e87`. Registry V2 (`src/lib/nutrition/registry-v2.ts`) is now consumed by the formulation pipeline, not only unit tests.

- Pipeline: `src/lib/nutrition/validation-v2.ts`.
- Called by `buildModel`, `solveFormulation` (all modes), manual formulation, and worker requests.
- Model coefficients use normalized values from the pipeline.
- Production gate uses `coefficientEligibility` and profile eligibility.
- Structured errors flow into `SolveResult.scientific` and independent verification.

Legacy mappings remain documented: ME is `energy_me_unspecified`, amino acids are total, avP is available P. No silent substitution.
