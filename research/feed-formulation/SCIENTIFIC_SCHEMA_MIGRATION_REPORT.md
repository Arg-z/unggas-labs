# Scientific Schema Migration Report

Date: 2026-12-05. Baseline commit: `fb70456`. Generated artifact: `NUTRIENT_SCHEMA_MIGRATION.json`.

## Result

| Metric | Count |
|---|---:|
| Records examined | 402 |
| Ingredient nutrient records | 270 |
| Profile constraint records | 132 |
| Successfully mapped | 372 |
| Ambiguous | 30 |
| Unmapped | 0 |
| Requiring source review | 402 |
| Requiring conversion data | 0 |
| Production-eligible | 0 |

## Mapping rules

- `cp` → `crude_protein`
- `fat` → `crude_fat`
- `cf` → `crude_fiber`
- `ca` → `calcium_total`
- `p` → `phosphorus_total`
- `avP` → `phosphorus_available`
- `na` → `sodium`
- `cl` → `chloride`
- `lys`, `met`, `cys`, `mcy`, `thr`, `trp`, and other legacy amino acids → `*_total`
- `me` → `energy_me_unspecified` with status **AMBIGUOUS**

## Why 30 records are ambiguous

All 18 ingredient `me` values and all 12 profile `me` constraints lack a stated nitrogen-correction basis. They are preserved as `energy_me_unspecified`, not converted to AMEn. This is a scientific-definition ambiguity, not a missing number.

## Audit guarantees

- Every original id, value, unit, source reference and profile min/max/target is preserved.
- No record is promoted to production eligibility.
- Energy ambiguity is explicit.
- No total amino acid is converted to digestible amino acid.
- No app dataset value was silently overwritten.

## Aviagen Ross 308 2022

`ROSS_308_2022_V2_PROFILE.json` maps 50 extracted records:

- Energy → `energy_me_unspecified` (document says ME, WPSA assays; nitrogen correction not stated).
- Amino acids → `*_sid` (document explicitly says Standardized Ileal Digestibility).
- Calcium → `calcium_total`.
- Phosphorus → `phosphorus_available` (classical availability system).
- Sodium/chloride → ranges.

The profile remains production-ineligible because Aviagen redistribution permission is unresolved and the application still stores legacy total amino acids for formulation.
