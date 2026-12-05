# Custom Profile Schema

Top level: schemaVersion, registryVersion, id, name, description, species, strain, purpose, phase, ageMin/ageMax/ageUnit, basis, version, createdAt/updatedAt, notes, source {name,author,year,url,doi,table,limitations}, verificationStatus=USER_PROVIDED, licenseStatus=LICENSE_UNRESOLVED, productionEligible=false, constraints[].

Constraint: id, nutrientId, nutrientIdV2, unit, basis, min, max, target, hard, weight, sourceRef, notes.

JSON is the lossless interchange format. CSV/XLSX profile interchange is intentionally not claimed. Imported verification, licensing and production eligibility claims are discarded.
