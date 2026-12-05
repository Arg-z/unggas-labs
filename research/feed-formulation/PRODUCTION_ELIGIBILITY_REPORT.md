# Production Eligibility Report — Mission 002-A

Date: 2026-12-05. Baseline commit: `776caa0`.

## Result
- Production-eligible ingredients: **0**
- Production-eligible nutrient profiles: **0**
- Meaningful verified production formulation: **not possible with current evidence**
- Production data gate: **unchanged and blocking**, as required

## Gate status
- G01 scientific provenance: **FAIL** — individual values partly mapped to reference tables, but per-nutrient page/row provenance and licensing are incomplete.
- G02 active ingredient data: **FAIL** — all application ingredients remain non-verified; reference-table values conflict with existing values and license is unresolved.
- G03 active profile data: **FAIL** — NRC 1994 profiles are historical; Ross 308 uses digestible amino acids and cannot be mixed with the app's total amino acid model.
- G04 meaningful verified dataset: **FAIL** — no licensed, basis-compatible verified ingredient/profile combination.
- G23 dataset licensing: **FAIL** — Feed Tables terms page is placeholder; Aviagen redistribution permission unresolved.

## Why no dataset update was made
A numeric extraction is not sufficient to overwrite production data. The source basis (AMEn vs ME; digestible vs total amino acids), license, and per-nutrient provenance must be resolved first. Updating only some values would create a mixed-source vector and violate the mission rules.

## Unblock requirements
1. Obtain written redistribution/commercial-use permission or use a compatibly licensed dataset.
2. Add explicit digestible amino acid fields or obtain total amino acid tables.
3. Harmonise ME/AMEn and total/available phosphorus definitions.
4. Capture per-nutrient page/table/row/column identifiers.
5. Re-run the production gate and an independent formulation test after data adoption.
