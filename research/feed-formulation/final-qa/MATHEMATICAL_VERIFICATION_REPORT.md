# Mathematical Verification Report

Added `tests/mathematical-verification.test.ts` with analytical cases independent of the solver's own verification: least-cost 75/25 blend, 5% inclusion bound, hard target equality (210 g/kg), manual formulation, infeasible CP, batch scaling, minimum inclusions, impossible minimum totals. **8/8 PASS**.

Existing solver tests (least-cost, target, lexicographic, multi-objective, infeasibility) remain in the 203/203 unit suite. A separate solver-algorithm implementation was not available; SciPy cross-validation was not run. Sensitivity is scenario re-optimization, not LP ranging. 95 registry-only definitions remain explicitly unsupported.
