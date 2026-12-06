# Product 004 — K2 Independent Numerical Verification

Date (UTC): 2026-12-06 ~10:00–10:25Z. Host: InstaBox `muse-2` only. Identity: verified (`instabox whoami` exit 0); identity details deliberately not recorded (security finding: no account identifiers in evidence).
Engine revision under verification: `c1e990f` (registry version 1.0.0; the requested `7609a71` is an ancestor of HEAD, confirmed with `git merge-base --is-ancestor`).

## Method

1. Engine dump produced on muse-2. The documented runner (`pnpm exec vite-node scripts/egg-quality/dump-engine-results.ts`) is **not available** (`vite-node` not installed; `vite` and `vitest` only). The dump was produced without touching the repo: a Node runner in `/tmp/run-dump.mjs` loaded the script through Vite's SSR module runner (`ssrLoadModule("/scripts/egg-quality/dump-engine-results.ts")`, inline alias `@/ → src/`) and called its exported `buildEngineDump()`. Exit 0; dump 676,995 bytes at `/tmp/eq-engine-dump.json`.
   - Dump contents: 596 formula records (20 formulaIds), 18 statistics series, 10 correlation cases.
   - Per-formulaId record counts: EQ-F-001 31, F-002 31, F-003 31, F-004 31, F-005 31, F-006 31, F-007 19, F-008 19, F-010 31, F-012 43, F-013 31, F-014 31, F-015 31, F-016 31, F-017 31, F-020 19, F-021 31, F-022 55, EQ-X-001 7, EQ-X-002 19.
   - Status distribution: ok 276, missing-input 69, domain-error 52, estimate 77, species-gated 91, skipped 24, interpretation 7.
2. Independent reference implementation: `research/egg-quality/final-qa/eq_reference.py` (executed from `/tmp/eq_reference.py` on muse-2), written from the equations in `research/egg-quality/SCIENTIFIC_FORMULA_REGISTRY.md` — not ported from the TypeScript. All 18 numeric formulas plus the two USDA interpretations, the summariseNumeric statistics (mean, median, sample/population variance, SD, SE, min/max/range, type-7 quantiles, IQR, CV% with sign preserved, Tukey 1.5×IQR outlier flags) and Pearson/Spearman (midrank ties, pairwise-complete) with numpy (`np.percentile method='linear'`) and scipy (`sps.spearmanr`) cross-checks. Interpreter: `/data/home/.venvs/scientific-qa/bin/python`.
3. Fixture data is **synthetic engineering fixture** (seeded grid + Mulberry32-seeded probe series from the dump script) — labelled as such; no real flock data involved.

## Tolerances (defined before comparison)

- Deterministic formulas: rel tol **1e-9**, abs tol **1e-12** for near-zero. (Same IEEE-754 double ops expected; 1e-9 allows a few ulp of libm divergence between JS `Math.*` and C libm.)
- Empirical estimates (EQ-F-003/004/008/022): same rel tol 1e-9.
- Stats vs numpy/scipy: rel tol 1e-9.
- Bitwise equality expected and checked for **EQ-F-020** (plain ordered sum of three doubles ÷ 3): achieved **16/16 bitwise**.
- Undefined results compared on `status` + `reason` (English `message` prose not counted as a numerical property).

## Result

**TOTALS: 2842 / 2842 checks PASSED, 0 failed.** Machine-readable: `numerical-verification.json` (same directory).

| Formula | Checks | Passed | Numeric value checks | Max rel dev | Bitwise | Mismatches |
|---|---|---|---|---|---|---|
| EQ-F-001 SI | 124 | 124 | 22 | 0 | 0 | 0 |
| EQ-F-002 Dg | 124 | 124 | 25 | 1.2e-16 | 0 | 0 |
| EQ-F-003 S=π·Dg² | 124 | 124 | 25 | 3.9e-16 | 0 | 0 |
| EQ-F-004 V=(π/6)LW² | 124 | 124 | 25 | 0 | 0 | 0 |
| EQ-F-005 Φ | 124 | 124 | 22 | 0 | 0 | 0 |
| EQ-F-006 ρ=m/V | 124 | 124 | 25 | 0 | 0 | 0 |
| EQ-F-007 Archimedes | 76 | 76 | 12 | 0 | 0 | 0 |
| EQ-F-008 ESA | 76 | 76 | 8 | 0 | 0 | 0 |
| EQ-F-010 HU | 124 | 124 | 1 | 0 | 0 | 0 |
| EQ-F-012 AI | 172 | 172 | 1 | 0 | 0 | 0 |
| EQ-F-013 YI | 124 | 124 | 18 | 0 | 0 | 0 |
| EQ-F-014 albumen % | 124 | 124 | 25 | 0 | 0 | 0 |
| EQ-F-015 yolk % | 124 | 124 | 25 | 0 | 0 | 0 |
| EQ-F-016 Y:A | 124 | 124 | 25 | 0 | 0 | 0 |
| EQ-F-017 albumen by diff | 172 | 172 | 34 | 0 | 0 | 0 |
| EQ-F-020 mean thickness | 76 | 76 | 16 | 0 | **16/16 bitwise** | 0 |
| EQ-F-021 shell % | 124 | 124 | 25 | 0 | 0 | 0 |
| EQ-F-022 SWUSA | 220 | 220 | 19 | 0 | 0 | 0 |
| EQ-X-001 HU band | 26 | 26 | 0 (labels/statuses) | — | — | 0 |
| EQ-X-002 weight class | 64 | 64 | 0 (labels/statuses) | — | — | 0 |
| Statistics | 398 | 398 | 390 (incl. numpy cross-checks) | 4.64e-16 | 0 | 0 |
| Correlations | 74 | 74 | incl. scipy spearman cross-checks | 0 | 0 | 0 |

Coverage includes the full grid edges and failure paths: ladder extremes, per-field missing-input cases, cross-field impossibilities (W>L, Dg>L), protocol contradictions (3-point protocol with 1 reading), log-domain, species gates (approved / outside-validated-scope / blocked / chicken-reference hard gate, with and without election), skipped cases, empty/single/constant/ties statistical series, zero-mean CV, and outlier fences.

Max absolute deviation observed: ≤ 4.64e-16 relative (≈1–2 ulp) across all numeric checks; no mismatch.

## Harness bring-up notes (transparency)

Five initial mismatches were **harness-side corrections**, not engine bugs; no product code was read into the numbers or changed:
1. libm `cbrt` 1-ulp divergence flipped the strict `Dg ≤ L` comparison on the perfect cube 45·45² — fixed with a Newton-refined cube root in the reference.
2. The batch contract resolves the albumen-height protocol (3-point with 1 reading → domain error) before other missing inputs; reference order aligned.
3. The dump's interpretation-branch records omit `albumenHeightPoints` (dump-script recording gap; its own vitest smoke test fails on this too); the reference recovers it from the caseId contract.
4. Standard error is defined for the sample basis only (population basis → `undefined`/`not-applicable`).
5. EQ-X-001/EQ-X-002 are chicken-reference with a **hard** species gate — election never overrides; reference gate aligned.

## Known independent issues observed in the dump (reported to developer, not fixed)

- `EQ-F-010/EQ-F-012` under the default 3-point protocol with a single located reading are `domain-error` (protocol-reading-count) for every grid case — the grid's default protocol contradicts its single-reading records; EQ-X-001 is therefore `missing-input` on `:base` (its vitest smoke test expects `interpretation`).
- The dump payload contains the literal string `undefined` somewhere in `records`/`interpretations` (dump-script vitest test `carries no NaN, Infinity or undefined` fails).
- EQ-F-010/EQ-F-012 have only ONE numeric verification point each in the dump (the single-point-albumen case). Both should get more numeric coverage (e.g. record the height as 3 readings under the 3-point protocol) — their equations are verified but on a single grid point.

## Verdict

K2 PASS: all 2842 independent checks agree within tolerance (max rel dev 4.64e-16; EQ-F-020 bitwise); numerical correctness of the implemented equations, statistics and correlations is confirmed against an independent numpy/scipy reference on the synthetic engineering fixture. The dump-script issues above are reporting/coverage defects, not arithmetic defects.
