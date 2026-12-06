# Dataset Schema — Product 003

**Status:** Owner-review draft  
**Purpose:** Canonical observation contract, validation rules, provenance, licensing and intake/audit procedure.

## 1. Design rules

- One observation row represents one stated unit of evidence, not an implicit individual animal.
- Group means carry a sample size and are never expanded into synthetic individual rows.
- Units are explicit and normalized at intake; the original value and unit are retained.
- Missing values are not imputed silently. Imputation, if used later, is a model step recorded in the artifact.
- Synthetic engineering fixtures are labelled and excluded from scientific validation.
- Dataset versions are immutable. Corrections create a new version with a reason and parent version.

## 2. Canonical observation fields

| Field | Type | Required | Rules |
|---|---|---:|---|
| `observation_id` | string | Yes | Stable UUID or namespaced ID; unique within dataset version |
| `dataset_id` | string | Yes | Immutable dataset identifier |
| `dataset_version` | string | Yes | Semantic or monotonic version |
| `source_id` | string | Yes | Source record; links to licence/provenance |
| `study_id` | string | Conditional | Required for research/published data; groups observations |
| `flock_id` | string | Conditional | Required for farm/flock data |
| `animal_id` | string | Conditional | Required for individual-animal observations |
| `species` | enum | Yes | `broiler`, `layer`, `japanese_quail`, `indigenous_chicken`, `duck` |
| `breed_or_strain` | string | Recommended | Free text; controlled vocabulary preferred |
| `sex` | enum | Recommended | `male`, `female`, `mixed`, `unknown` |
| `production_purpose` | enum | Recommended | `meat`, `eggs`, `dual_purpose`, `unknown` |
| `production_phase` | enum | Recommended | `starter`, `grower`, `finisher`, `layer`, `breeder`, `unknown` |
| `age_value` | number | Yes | Non-negative |
| `age_unit` | enum | Yes | `day`, `week`; normalized to days internally |
| `observation_date` | date | Recommended | ISO 8601; required for temporal splitting |
| `target_id` | enum | Yes | Registry ID, e.g. `BW`, `DFI`, `EPR`, `EGG_MASS` |
| `observed_value` | number | Yes | Finite; may be zero only where biologically valid |
| `measurement_unit` | string | Yes | Canonical or convertible unit; original retained |
| `sample_size` | integer | Conditional | Required for means; ≥ 1 |
| `observation_type` | enum | Yes | See section 3 |
| `treatment_group` | string | Optional | Required when treatments are compared |
| `feeding_context` | string | Recommended | Feed form, feeding programme, basis |
| `environment_context` | object | Optional | Temperature, housing, lighting; no free-form claims |
| `verification_status` | enum | Yes | `verified`, `secondary`, `unverified`, `synthetic` |
| `license_status` | enum | Yes | See section 5 |
| `source_url` | string | Optional | Valid http/https; no credentials or control characters |
| `source_citation` | string | Recommended | Bibliographic or owner record |
| `notes` | string | Optional | Short; no hidden data substitutions |
| `parent_observation_id` | string | Conditional | Required for derived observations |
| `derivation_method` | string | Conditional | Required for derived observations |
| `is_synthetic` | boolean | Yes | True only for engineering fixtures |

## 3. Observation types

| Type | Meaning | Independence rule |
|---|---|---|
| `individual` | Measurement on one identified animal | Can be treated as individual if sampling supports it |
| `flock_mean` | Mean of a defined flock | Carries `sample_size`; not expanded |
| `treatment_mean` | Mean of a treatment group | Group-level; treatment is a clustering factor |
| `published_summary` | Mean/SD/N from a publication | Must not be treated as raw individual data |
| `repeated_measure` | Same unit measured over time | Grouped by animal/flock; temporal split |
| `synthetic_fixture` | Engineering-only generated data | Excluded from scientific evidence |

## 4. Unit and value rules

- Canonical units: BW/ADG/DFI/CFI in g or kg with explicit basis; FCR dimensionless with feed basis; EPR in eggs/hen/day or % with denominator; egg mass in g/hen/day.
- Temperature: °C; age: days internally; weeks converted exactly (×7).
- As-fed versus dry-matter basis is mandatory for feed and FCR. Conversion requires a measured dry-matter value; it is not assumed.
- Values must be finite; negative weights, negative feed intake and negative egg counts are invalid.
- FCR requires positive weight gain and positive feed intake over the same interval.
- Percentages must declare the denominator (hen-day vs hen-housed).
- Duplicate rows are rejected by `observation_id` and by a normalized content hash.

## 5. Licence and verification status

`license_status` values:

- `OPEN_COMMERCIAL`
- `OPEN_NONCOMMERCIAL`
- `ATTRIBUTION_REQUIRED`
- `PERMISSION_REQUIRED`
- `REDISTRIBUTION_RESTRICTED`
- `PUBLIC_DOMAIN_CONFIRMED`
- `LICENSE_UNRESOLVED`

`verification_status` values:

- `verified` — source and values checked against the primary record;
- `secondary` — transcribed from a secondary source;
- `unverified` — user-provided or not checked;
- `synthetic` — engineering fixture.

Production-eligible models may use only datasets with an allowed licence and verified provenance. `LICENSE_UNRESOLVED` blocks production eligibility, not local user fitting.

## 6. Example observation (synthetic)

```json
{
  "observation_id": "obs-syn-0001",
  "dataset_id": "ds-synthetic-demo",
  "dataset_version": "1.0.0",
  "source_id": "engineering-fixture",
  "study_id": null,
  "flock_id": "flock-demo",
  "animal_id": null,
  "species": "broiler",
  "breed_or_strain": "synthetic",
  "sex": "mixed",
  "production_purpose": "meat",
  "production_phase": "grower",
  "age_value": 21,
  "age_unit": "day",
  "observation_date": null,
  "target_id": "BW",
  "observed_value": 950,
  "measurement_unit": "g",
  "sample_size": 20,
  "observation_type": "synthetic_fixture",
  "treatment_group": null,
  "feeding_context": "synthetic",
  "environment_context": null,
  "verification_status": "synthetic",
  "license_status": "PUBLIC_DOMAIN_CONFIRMED",
  "source_url": null,
  "source_citation": "Generated for numerical testing; not a biological observation.",
  "notes": "Synthetic fixture. Must not be used for scientific validation.",
  "parent_observation_id": null,
  "derivation_method": null,
  "is_synthetic": true
}
```

## 7. Dataset intake and audit procedure

1. **Intake manifest** — source, owner, licence, intended targets, species, date range, collection method.
2. **Licence review** — record allowed use, redistribution and attribution; unresolved licence blocks production eligibility.
3. **Schema validation** — required fields, enums, types, units, ranges, duplicate IDs.
4. **Unit normalization** — convert to canonical units; retain originals; reject incompatible bases.
5. **Observation-type review** — group means, repeated measures and published summaries are tagged correctly.
6. **Provenance review** — source URL/citation, study/flock identifiers, sample size.
7. **Missing-data audit** — count and pattern; no automatic imputation in intake.
8. **Outlier review** — flag, do not delete silently; record decision.
9. **Leakage audit** — identify study/flock/time groups before any split.
10. **Freeze** — create immutable dataset version with a content hash and audit report.

## 8. Export contract

Exports include dataset ID/version, schema version, licence, provenance, audit status and all original units. CSV export is RFC 4180-compliant. JSON export is canonical and versioned. Synthetic rows retain `is_synthetic: true`.

## 9. Prohibited practices

- Expanding a group mean into multiple individual rows.
- Treating repeated measurements as independent across folds.
- Filling missing weights, feed or egg counts with assumed values.
- Mixing as-fed and dry-matter feed data.
- Using unlicensed vendor tables without permission.
- Presenting synthetic fixtures as measured data.
