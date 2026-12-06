# Product 004 — K2 Independent Numerical Verification, v2 (extended grids)

Date (UTC): 2026-12-06 ~12:05Z. Host: InstaBox `muse-2` only. Identity: verified (bare check; no account identifiers recorded). Engine revision: `987d8bb` (registry version 1.0.0). Predecessor: `numerical-verification.md` (run at `c1e990f`).

## What changed since v1

- The dump script's grids were extended (fix round 2): 668 formula records (was 596). Per-formulaId counts: EQ-F-001/002/003/004/005/006/013/014/015/016/021 31 each, EQ-F-007/008/020 19 each, **EQ-F-010 67 (was 31)**, **EQ-F-012 79 (was 43)**, **EQ-F-017 43 (was 31)**, EQ-F-022 55, EQ-X-001 7, EQ-X-002 19. Statuses: ok 388, missing-input 73, domain-error 6 (was 52 — the 3-point-protocol contradiction is gone because the dump now records real located readings `albumenHeightReadings: [7.8, 8, 8.2]` for the 3-point cases), estimate 77, species-gated 91, skipped 24, interpretation 9. Statistics 18 series, correlations 10 cases (unchanged counts; the correlation record shape gained `reason`/`refusalCode`/`keysSeen` and dropped `rowsTotal`).
- The dump was produced with the same Node + Vite SSR loader as v1 (`/tmp/run-dump.mjs` calling `buildEngineDump()`; `pnpm exec vite-node` is still unavailable at this revision). Exit 0; 745,161 bytes at `/tmp/eq-engine-dump.json`.

## Tolerances (declared before comparison, unchanged)

- Deterministic formulas and empirical estimates: rel tol **1e-9**, abs tol **1e-12**.
- Statistics vs numpy/scipy: rel tol **1e-9**. Quantiles: numpy `percentile(method='linear')` (type 7); Spearman cross-checked with `scipy.stats.spearmanr`.
- Bitwise equality expected and checked for EQ-F-020: achieved **16/16 bitwise**.
- Undefined results compared on `status` + `reason`.

## Reference implementation updates (harness-side only; no product code touched)

`eq_reference.py` (updated in this directory) gained: readings-based albumen-height resolution (`albumenHeightReadings` for 3-point cases), the 1-vs-3-point protocol contradiction rules, and a dict-spread-order fix so the correlation `reason` is compared truthfully. The 11 first-pass mismatches were all harness contract drift (3-point cases now carry real readings; correlation records now always carry `reason`), not engine defects.

## Result

**TOTALS: 3126 / 3126 checks PASSED, 0 failed.** Machine-readable: `numerical-verification-v2.json`.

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
| EQ-F-010 HU | 268 | 268 | **54 (was 1)** | 0 | 0 | 0 |
| EQ-F-012 AI | 316 | 316 | **60 (was 1)** | 0 | 0 | 0 |
| EQ-F-013 YI | 124 | 124 | 18 | 0 | 0 | 0 |
| EQ-F-014 albumen % | 124 | 124 | 25 | 0 | 0 | 0 |
| EQ-F-015 yolk % | 124 | 124 | 25 | 0 | 0 | 0 |
| EQ-F-016 Y:A | 124 | 124 | 25 | 0 | 0 | 0 |
| EQ-F-017 albumen by difference | 172 | 172 | 34 | 0 | 0 | 0 |
| EQ-F-020 mean thickness | 76 | 76 | 16 | 0 | **16/16 bitwise** | 0 |
| EQ-F-021 shell % | 124 | 124 | 25 | 0 | 0 | 0 |
| EQ-F-022 SWUSA | 220 | 220 | 19 | 0 | 0 | 0 |
| EQ-X-001 HU band | 22 | 22 | labels/statuses | — | — | 0 |
| EQ-X-002 weight class | 64 | 64 | labels/statuses | — | — | 0 |
| Statistics | 398 | 398 | incl. numpy cross-checks | 4.64e-16 | 0 | 0 |
| Correlations | 74 | 74 | incl. scipy spearman cross-checks | 0 | 0 | 0 |

Coverage: full ladder grids + per-field missing cases + cross-field impossibilities + protocol variants (1-point, 3-point with real readings, contradictory) + species gates incl. elected + skipped + empty/single/constant/ties series + zero-mean CV + Tukey flags. Fixture data: synthetic engineering fixture (labelled).

## Verdict

K2 v2 PASS: 3126/3126 independent checks agree within tolerance; max relative deviation 4.64e-16 (≈1 ulp); EQ-F-020 bitwise. The v1 coverage gap is closed: EQ-F-010 and EQ-F-012 are now numerically verified over 54 and 60 grid points respectively. No product-code defect was found by the independent reference at this revision.
