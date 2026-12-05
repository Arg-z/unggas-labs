# Production Data Policy V2

## Principle

Scientific validity and legal eligibility are separate gates. Both must pass for each coefficient and each requirement record. Whole-ingredient labels are not sufficient.

## Mandatory conditions

A nutrient coefficient or requirement is production-eligible only when:

1. Numerical value is present and finite.
2. Nutrient Registry V2 definition is exact.
3. Ingredient identity and processing are known.
4. Nutrient basis is explicit and compatible.
5. Unit conversion is physically valid.
6. Required dry matter or digestibility data exist.
7. Verification is `VERIFIED_PRIMARY` or `VERIFIED_REFERENCE_TABLE`.
8. License permits commercial use and required attribution/redistribution.
9. Source id, URL, table/page/row provenance exist.
10. Species applicability matches the formulation.

## Gate behavior

- Missing data is never treated as zero.
- ME, AME, AMEn, TME and NE are not interchangeable.
- Total, AID, SID, TID and unspecified digestible amino acids are not interchangeable.
- Total, available, non-phytate, phytate and digestible phosphorus are not interchangeable.
- A unit or basis conversion cannot change nutrient identity.
- A coefficient that fails one active check blocks the model; unrelated nutrients are not globally blocked unless policy requires it.
- `USER_PROVIDED` is labeled and may be used only in a separately authorized workflow; it is not independently verified.

## Current outcome

No application coefficient or profile satisfies the full policy. Production mode must remain blocked. Mathematical feasibility is not biological safety and does not override data eligibility.
