# Nutrient Registry V2

Schema version: **2.0.0**. Code: `src/lib/nutrition/registry-v2.ts`.

## Definition count

| Category | Definitions |
|---|---:|
| Energy systems | 9 |
| Amino acid systems | 75 |
| Phosphorus systems | 6 |
| Proximate analysis | 11 |
| Minerals / fatty acid | 11 |
| Vitamins | 4 |
| **Total** | **116** |

Every definition carries: id, scientific name, display name, category, dimension, canonical unit, basis, biological definition, analytical method (where applicable), species applicability, compatibility group, system, and schema version.

## Energy systems

`energy_gross`, `energy_digestible`, `energy_metabolizable`, `energy_me_unspecified`, `energy_ame`, `energy_amen`, `energy_tme`, `energy_tmen`, `energy_net`.

`energy_me_unspecified` exists for legacy/source values that say "ME" without stating nitrogen correction. It must not be treated as AMEn. kcal/kg ↔ MJ/kg is a physical conversion only; it does not change the energy system.

## Amino acid systems

15 amino acid bases × 5 systems:

- `*_total`
- `*_aid`
- `*_sid`
- `*_tid`
- `*_digestible_unspecified`

Bases: lysine, methionine, cystine, methionine + cystine, threonine, tryptophan, arginine, valine, isoleucine, leucine, histidine, phenylalanine, glycine, serine, glycine equivalent.

No total → digestible conversion exists. AID, SID and unspecified digestible values are not interchangeable. Aviagen Ross 2022 explicitly publishes SID amino acids.

## Phosphorus systems

`phosphorus_total`, `phosphorus_available`, `phosphorus_nonphytate`, `phosphorus_phytate`, `phosphorus_digestible`, `phosphorus_sid`.

Total, available, non-phytate and digestible phosphorus are distinct. Aviagen Ross 2022 uses the classical available-phosphorus system (reference inorganic source 100%, plant sources 33%). It is not non-phytate phosphorus or SID phosphorus.

## Proximate and minerals

Dry matter, moisture, crude protein, crude fat, ether extract, crude fibre, ash, NDF, ADF, starch, sugars; calcium, sodium, potassium, chloride, magnesium, linoleic acid, Fe, Zn, Mn, Cu, Se; vitamins A, D3, E and choline.

## Units and basis

Canonical units are kcal/kg for energy, g/kg for mass fractions, and mg/kg for trace minerals. Physical unit conversion is limited to one dimension. Basis conversion requires a valid dry-matter value from the same ingredient; missing dry matter is an error, never zero.

## Non-goals

Registry V2 does not claim that all definitions are populated in the production dataset, nor that any source is legally reusable. Production eligibility is decided separately at coefficient level.
