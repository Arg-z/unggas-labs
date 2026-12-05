# Nutrient Compatibility Matrix

Code: `src/lib/nutrition/compatibility.ts`. Tests: `tests/nutrient-registry-v2.test.ts`.

## Status matrix

| Status | Meaning | Compatible |
|---|---|---|
| `COMPATIBLE` | Same V2 id, unit, basis, trusted verification, open license, species match | Yes |
| `UNIT_CONVERSION_REQUIRED` | Same definition; physical unit conversion is valid | Yes, with conversion |
| `BASIS_CONVERSION_REQUIRED` | Same definition; dry matter is available | Yes, with conversion |
| `SCIENTIFIC_DEFINITION_MISMATCH` | Different nutrient definition/system (ME vs AMEn, total vs SID, total vs available P) | No |
| `MISSING_CONVERSION_DATA` | Basis conversion requested without valid dry matter | No |
| `MISSING_NUTRIENT_DATA` | Null/missing value | No |
| `SPECIES_MISMATCH` | Coefficient/requirement does not apply to the formulation species | No |
| `UNVERIFIED_DATA` | Verification status is not trusted for production | No |
| `LICENSE_RESTRICTED` | Non-commercial, permission-required or redistribution-restricted | No |
| `LICENSE_UNRESOLVED` | License status not established | No |

## Mandatory checks, in order

1. Nutrient id identity.
2. Registry definition lookup.
3. Missing value.
4. Species applicability.
5. Unit dimension and physical conversion.
6. Basis conversion and dry matter availability.
7. Verification status.
8. License status.

A unit or basis conversion is allowed only after definition identity matches. The engine never substitutes one nutrient system for another.

## Coefficient-level production eligibility

`coefficientEligibility()` requires:

- finite value;
- source id and source URL;
- ingredient identity;
- analytical method or definition source;
- `VERIFIED_PRIMARY` or `VERIFIED_REFERENCE_TABLE`;
- `OPEN_COMMERCIAL`, `PUBLIC_DOMAIN_CONFIRMED`, or `ATTRIBUTION_REQUIRED`;
- no unspecified nitrogen-correction basis.

A numerically matching value alone is insufficient. `USER_PROVIDED` data is labeled but not independently verified and is not production-eligible by this policy.

## Verified mismatch cases

- ME vs AMEn → `SCIENTIFIC_DEFINITION_MISMATCH`.
- AME vs AMEn → mismatch.
- Total lysine vs SID lysine → mismatch.
- AID vs SID lysine → mismatch.
- Digestible unspecified vs SID → mismatch.
- Total phosphorus vs available phosphorus → mismatch.
- kcal/kg ↔ MJ/kg for the same energy id → `UNIT_CONVERSION_REQUIRED`.
- As-fed ↔ dry matter with valid dry matter → `BASIS_CONVERSION_REQUIRED`.
