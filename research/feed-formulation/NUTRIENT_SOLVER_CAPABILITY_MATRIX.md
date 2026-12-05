# Nutrient Solver Capability Matrix — Registry V2

Generated from `src/lib/nutrition/registry-v2.ts` by `scripts/generate-nutrient-capability.mjs`.
Registry version 2.0.0. **116 definitions total.**

| Capability | Count |
|---|---|
| Total registry definitions | 116 |
| SUPPORTED optimization nutrients | 21 |
| REGISTRY_ONLY (documented, not selectable) | 95 |

> The solver supports **21 canonical nutrient slots**, not all 116 registry definitions. Distinct definitions such as AMEn, SID/AID amino acids, phytate phosphorus, vitamins and trace minerals remain registry-only. They are rejected explicitly by profile validation and interchange; they are never collapsed into a legacy slot or treated as zero.

## Supported definitions (21)

| Definition | Slot | Unit | Basis |
|---|---|---|---|
| energy_me_unspecified | me | kcal/kg | as_fed |
| lysine_total | lys | g/kg | as_fed |
| methionine_total | met | g/kg | as_fed |
| cystine_total | cys | g/kg | as_fed |
| methionine_cystine_total | mcy | g/kg | as_fed |
| threonine_total | thr | g/kg | as_fed |
| tryptophan_total | trp | g/kg | as_fed |
| arginine_total | arg | g/kg | as_fed |
| valine_total | val | g/kg | as_fed |
| isoleucine_total | ile | g/kg | as_fed |
| leucine_total | leu | g/kg | as_fed |
| histidine_total | his | g/kg | as_fed |
| phenylalanine_total | phe | g/kg | as_fed |
| phosphorus_total | p | g/kg | as_fed |
| phosphorus_available | avP | g/kg | as_fed |
| crude_protein | cp | g/kg | as_fed |
| crude_fat | fat | g/kg | as_fed |
| crude_fiber | cf | g/kg | as_fed |
| calcium_total | ca | g/kg | as_fed |
| sodium | na | g/kg | as_fed |
| chloride | cl | g/kg | as_fed |

## Registry-only definitions (95)

- **energy** (8): energy_gross, energy_digestible, energy_metabolizable, energy_ame, energy_amen, energy_tme, energy_tmen, energy_net
- **amino_acid** (63): lysine_aid, lysine_sid, lysine_tid, lysine_digestible_unspecified, methionine_aid, methionine_sid, methionine_tid, methionine_digestible_unspecified, cystine_aid, cystine_sid, cystine_tid, cystine_digestible_unspecified, methionine_cystine_aid, methionine_cystine_sid, methionine_cystine_tid, methionine_cystine_digestible_unspecified, threonine_aid, threonine_sid, threonine_tid, threonine_digestible_unspecified, tryptophan_aid, tryptophan_sid, tryptophan_tid, tryptophan_digestible_unspecified, arginine_aid, arginine_sid, arginine_tid, arginine_digestible_unspecified, valine_aid, valine_sid, valine_tid, valine_digestible_unspecified, isoleucine_aid, isoleucine_sid, isoleucine_tid, isoleucine_digestible_unspecified, leucine_aid, leucine_sid, leucine_tid, leucine_digestible_unspecified, histidine_aid, histidine_sid, histidine_tid, histidine_digestible_unspecified, phenylalanine_aid, phenylalanine_sid, phenylalanine_tid, phenylalanine_digestible_unspecified, glycine_total, glycine_aid, glycine_sid, glycine_tid, glycine_digestible_unspecified, serine_total, serine_aid, serine_sid, serine_tid, serine_digestible_unspecified, glycine_equivalent_total, glycine_equivalent_aid, glycine_equivalent_sid, glycine_equivalent_tid, glycine_equivalent_digestible_unspecified
- **phosphorus** (4): phosphorus_nonphytate, phosphorus_phytate, phosphorus_digestible, phosphorus_sid
- **proximate** (8): dry_matter, moisture, ether_extract, ash, ndf, adf, starch, sugars
- **mineral** (2): potassium, magnesium
- **fatty_acid** (1): linoleic_acid
- **trace_mineral** (5): iron, zinc, manganese, copper, selenium
- **vitamin** (4): vitamin_a, vitamin_d3, vitamin_e, choline

## Enforcement

- `legacyForV2()` accepts only the 21 canonical definitions; every other identifier returns `null`.
- `emptyConstraint()`, `parseProfileJson()` and custom-profile validation reject unsupported or duplicate slot definitions with an explicit error.
- Ingredient coefficients and result reporting use the same normalized coefficient map used by the LP model, so displayed values match the solved model.
- Soft-target rows are verified and reported as deviations; hard rows and cost-cap rows are verified against their bounds.
- Machine-readable data: `NUTRIENT_SOLVER_CAPABILITY_MATRIX.json`.
