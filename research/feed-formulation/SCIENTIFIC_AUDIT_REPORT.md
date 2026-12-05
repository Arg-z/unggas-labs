# Scientific Audit Report — Mission 002-A

Date: 2026-12-05. Baseline commit: `776caa0`.

## API execution
- Tavily: HTTP 401, failed. Key not exposed.
- Firecrawl primary: HTTP 402, failed.
- Firecrawl backup 2: HTTP 402, failed.
- Firecrawl backup 3: HTTP 200; searches and scrapes succeeded.
- No API key was written to repository files, logs, reports, or screenshots.

## Dataset inventory
- Ingredients: 18
- Ingredient nutrient records: 270
- Profiles: 12
- Profile constraint records: 132
- Total records: 402
- Evidence file: `dataset-inventory.json`.

## Actual sources inspected
1. Aviagen Ross Broiler Nutrition Specifications 2022 (PDF, 200). Extracted starter/grower/finisher energy, CP, Ca, available P, Na, Cl and digestible amino acid tables.
2. INRAE-CIRAD-AFZ Feed Tables: maize, soybean meal 48, limestone, dicalcium phosphate dihydrate, soybean oil, sodium chloride, L-lysine HCl, DL-methionine. Values table, as-fed column.
3. Feed Tables terms page: HTTP 200 but contains placeholder lorem ipsum; no license terms.

Searches also discovered Cobb500 2022 PDF and Hy-Line Brown PDF, but they were not scraped or used as evidence.

## Records audited
- Audited records: 123
- VERIFIED_REFERENCE_TABLE: 103
- VERIFIED_PRIMARY: 0
- CONFLICTING_SOURCE: 20
- Unverified application records: 279
- Corrected application values: 0

No value was marked VERIFIED_PRIMARY. Feed Tables is a compilation, not a primary laboratory dataset. Aviagen is the issuing organization for its specifications, but the digestible amino acid basis conflicts with the application's total amino acid fields.

## Critical findings
- Ross 308 publishes **digestible** lysine, methionine, M+C and threonine. The application stores **total** amino acids. Mixing them would overstate available amino acids. No Ross profile was added.
- Feed Tables reports AMEn broiler, not generic ME. The app field is generic ME; values were not overwritten.
- Available phosphorus differs substantially from total phosphorus. Existing DCP avP 180 g/kg versus reference 133 g/kg is a material discrepancy.
- Existing maize and soybean meal vectors differ from Feed Tables in energy, CP and several minerals.
- Feed Tables license page is placeholder text. Redistribution and commercial-use permission are unresolved.
- L-lysine HCl and DL-methionine pure nutrient rows were not captured; only DM, CP, gross energy and minerals were verified.
- L-threonine scrape was rate-limited (HTTP 429).

## Production eligibility
No ingredient or profile is production-eligible. Production mode remains correctly blocked. The scientific blocker is not a code defect; it is unresolved provenance and licensing at the individual-value level.

## Files
- `dataset-inventory.json`
- `source-manifest.json`
- `ingredient-verification.json`
- `profile-verification.json`
- `discrepancy-report.json`
- `license-register.json`
- `research-log.json`
- `SCIENTIFIC_AUDIT_REPORT.md`
- `PRODUCTION_ELIGIBILITY_REPORT.md`
