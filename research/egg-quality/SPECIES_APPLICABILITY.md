# Product 004 — Species Applicability (Egg Quality Laboratory)

**Status:** Checkpoint A foundation — for principal review
**Version:** 1.0.0 (2026-12-06)
**Branch:** `mission-004-egg-quality-laboratory` (HEAD `579d857`)

Which formula or interpretation may be applied to which species, on the evidence actually read for
`SCIENTIFIC_FORMULA_REGISTRY.md`. Reference IDs point at the registry's source table (§3 there).

## 0. The hard rule

**Chicken grading standards must NOT be auto-applied to quail, duck, goose or any other species.**

The US standards state it themselves: "The United States standards for quality of individual shell
eggs contained in this subpart are applicable **only to eggs that are the product of the
domesticated chicken hen**" (`usda-ams-56` §56.200(a), read directly). The Haugh-unit grade
thresholds (AA ≥ 72 / A 60–<72 / B < 60) and the consumer weight classes (Jumbo…Peewee) are part
of those chicken-only standards. The product enforces this as a code-level species gate
(`EQ-X-001`, `EQ-X-002` are RESTRICTED to chicken), not as a suggestion.

Rationale beyond the regulation: empirical equations fitted on chicken eggs (Haugh-unit constants,
weight-based surface area) are scale- and shape-dependent. A 10 g quail egg is not a small chicken
egg; a 150 g goose egg is not a large one. Applying chicken-fitted coefficients to another
species produces numbers that look scientific and are not.

## 1. Applicability matrix

Legend: ✔ = computation approved on published evidence; ✔* = computation possible/published but
**interpretation not validated for the species** (display carries the warning); ✗ = not
approved; R = RESTRICTED (chicken-only reference).

| Formula / interpretation | Chicken | Japanese quail | Duck | Goose | Other poultry |
|---|---|---|---|---|---|
| EQ-F-001 shape index | ✔ | ✔ (`pashaei-2026`) | ✔ (`wang-2021`, `zhang-2026`) | ✔ (`wang-2021`) | ✔ (generic geometry; interpretation unvalidated) |
| EQ-F-002/003/004/005 Dg, S=πDg², V, sphericity | ✔ (`wang-2021`) | ✔* (ellipsoid eqs applied by `pashaei-2026`) | ✔ (`wang-2021`) | ✔ (`wang-2021`) | ✔* geometry only |
| EQ-F-006 density m/V | ✔ | ✔ | ✔ | ✔ | ✔ (definitional; plausibility bands are per-species) |
| EQ-F-007 Archimedes specific density | ✔ (`calil-2026`) | ✔* (flotation used by `pashaei-2026` is a different method) | ✔* | ✗ (no evidence read; goose eggs may not submerge under the same apparatus assumptions) | ✔* protocol only |
| EQ-F-008 ESA from weight (Carter/Hughes) | ✔ (`konca-2026`, `boenkum-2026`) | ✗ | ✗ | ✗ | ✗ |
| EQ-F-010 Haugh unit (computation) | ✔ | ✔ (`pashaei-2026`, citing Haugh 1937) | ✔ (`zhang-2026`) | ✗ (no HU evidence on goose eggs was read) | ✔* only with species-scope warning |
| EQ-X-001 USDA HU grade interpretation | **R** (chicken only) | ✗ | ✗ | ✗ | ✗ |
| EQ-X-002 USDA weight classes | **R** (chicken only) | ✗ | ✗ | ✗ | ✗ |
| EQ-F-012 albumen index | ✔ (standard practice) | ✔* (`samli-2026` applied to partridge; quail plausible but not read on quail) | ✔* (`zhang-2026` used height/HU; AI on ducks not read) | ✗ | ✔* with warning |
| EQ-F-013 yolk index | ✔ | ✔* | ✔ (`zhang-2026`) | ✗ | ✔* with warning |
| EQ-F-014/015/016 component %, Y:A ratio | ✔ | ✔ | ✔ | ✔ | ✔ (definitional) |
| EQ-F-017 albumen by difference | ✔ (`hacisalihoglu-2026`) | ✔ (definitional mass balance) | ✔ | ✔ | ✔ |
| EQ-F-020 mean shell thickness | ✔ (`konca-2026`) | ✔ (`pashaei-2026`) | ✔ (`zhang-2026`) | ✔ (`wang-2021`) | ✔ (protocol-labelled) |
| EQ-F-021 shell % | ✔ | ✔* | ✔ (`zhang-2026`) | ✔ (`wang-2021`) | ✔ |
| EQ-F-022 SWUSA | ✔ (`konca-2026`; chicken ESA input) | ✗ (inherits ESA restriction) | ✗ (unless geometric SA input elected and labelled) | ✗ | ✗ |

✔* means: **the number can be computed, and the product says so, but it must be labelled
"outside validated scope for this species"**. It is never graded, rated or benchmarked.

## 2. Per-species notes

### Chicken (layer, native)
- The only species with a regulatory grading framework read for this product (USDA). Grade
  interpretation and weight classes remain RESTRICTED reference displays (not certifications).
- All registry formulas have chicken evidence: HU constants (`samli-2026` statement;
  `usda-ah75` origin; `zhang-2026` application), Carter/Hughes ESA (`konca-2026`, `boenkum-2026`),
  geometry (`wang-2021` Hy-Line Brown), density (`calil-2026` Lohmann LSL Lite breeders),
  storage behaviour (`bermudez-2026`).
- Caveat: "chicken" is not one population. Strain and flock-age context moves every value
  (`wang-2021` found breed-level variation even within a species; `zhang-2026` established
  breed-specific reference ranges for SPF ducks vs chickens).

### Japanese quail
- Verified applications: HU computed "according to the method described by Haugh (1937)"
  (`pashaei-2026`, tripod micrometer); ellipsoid geometry equations applied to quail eggs
  (`pashaei-2026`, citing Altuntaş & Şekeroğlu 2008 and Narushin 2005); shell strength/thickness
  protocols; saline flotation specific gravity.
- **Explicit warning state:** quail HU values are published and usable within-quail for
  comparison, but no quail HU norm or threshold was verified — and **USDA thresholds do not
  transfer**. The quail paper's own tabulated geometry values show internal unit inconsistencies
  (surface area and diameter values inconsistent with 10 g eggs), which this registry does not
  reuse as evidence of anything except that the methods exist.
- The owner's previous quail dataset does not exist; nothing here assumes it.

### Duck
- Verified applications: HU (same 7.57/1.7 parameterization) with **species-specific reference
  ranges established by the authors for three SPF duck breeds**, noting ducks scored
  systematically higher than SPF chickens (`zhang-2026`); shape index, shell ratio/thickness,
  albumen/yolk weights and ratios (`zhang-2026`); geometry incl. S=πDg², V, sphericity on Shaoxing
  and Jinding ducks (`wang-2021`); blunt-end loading strength orientation for duck eggs
  (`wang-2021`); hatchery context (`wangy-2026`).
- Explicit warning state: duck-specific ranges exist per-breed in single studies only; no
  universal duck thresholds. USDA thresholds do not transfer.

### Goose
- Verified applications: geometry (Dg, S, V, sphericity) and shell variables on Taihu and Zhedong
  White geese (`wang-2021`); horizontal maximum-width loading for strength (instrument geometry
  forces a different orientation — numbers not comparable to vertical-loading series);
  species-specific incubation context (`wangy-2026`: goose eggs are larger, thicker-shelled,
  lower conductance, longer incubation).
- ✗ No HU, albumen index or yolk index evidence on goose eggs was read. Interior indices for
  goose default to "computed with warning" only if the user elects; the species gate shows
  "outside validated scope".

### Other poultry (turkey, pigeon, partridge, etc.)
- The product records species as free metadata; formulas marked ✔* (generic geometry,
  definitional ratios) compute with the outside-validated-scope warning. Verified example of a
  non-core species in the sources: chukar partridge received the standard index battery
  (`samli-2026`) — evidence that the *formulas* are applied beyond chicken in peer-reviewed
  practice, not that species-specific norms exist.
- No USDA or other grading framework may be attached.

## 3. Rules the implementation must enforce

1. **Species is a required observation attribute.** No computation without it.
2. **Grade/class interpretations are chicken-gated in code** (unit tests assert that a quail
   observation can never receive a USDA grade/weight-class label).
3. **Outside-scope computations** (✔*) display a permanent warning chip naming the species and
   the formula's validated scope; reports reproduce the same warning text.
4. **Cross-species comparisons** are allowed only as raw-value comparisons with the scope warning;
   no cross-species threshold, benchmark or "normal range" is built in.
5. **Adding a species threshold** (e.g. a published quail HU norm) requires a new registry entry
   with a read source, a version bump, and owner approval — it is a scientific change, not a
   content edit.

**Nothing in this document is a claim of scientific validation for any species.** It records
which computations have published evidence of application, and which interpretations are
forbidden outside the species they were made for.
