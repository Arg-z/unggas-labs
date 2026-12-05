# Data Import Security Report

JSON imports enforce size limits, schema versions, finite non-negative numbers, known nutrient IDs, array caps and forbidden `__proto__`/prototype/constructor keys; script content is rejected. Ingredient/profile/formulation imports normalize verification, licensing and production eligibility. Imported solver results are historical and untrusted.

Formula-cell XLSX and HTML-disguised CSV cases were covered in earlier import work; complete malicious corpus and partial-failure injection remain not exhaustive.
