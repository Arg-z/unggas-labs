# Changelog

All notable changes are recorded here. Calculator methodology is versioned per entry.

## [0.1.0] - 2026-12-05

### Added

- 40 calculators across 8 categories: growth and performance (7), egg production (6),
  feed and nutrition (7), hatchery and reproduction (6), mortality and population (4),
  housing and environment (5), water management (3), economics (2).
- Shared calculation engine: unit conversion to base units, validation, finite-result guard.
- One implementation for FCR and for the IP/EPEF pair, documented as regional naming conventions.
- Bilingual interface (English/Indonesian), light/dark/system theme, favorites and recent history.
- Per-calculator scientific description, formula (KaTeX), interpretation, worked example,
  assumptions, limitations, species, validation status, method version and references.
- Directory search, category pages, methodology, references, about, documentation, changelog,
  contact, privacy, terms, disclaimer, 404.
- SEO metadata, canonical URLs, Open Graph, sitemap, robots and JSON-LD breadcrumbs.
- Security headers and CSP; standalone build; Docker and systemd deployment paths.
- Vitest registry and engine tests; Playwright smoke tests.

## [0.2.0] - 2026-12-05

### Added

- Product 002: Feed Formulation Engine under `/feed-formulation`.
- HiGHS 1.16 WebAssembly LP solver (MIT) in a Web Worker.
- Least-cost and manual formulation, locked ingredients, stock caps, inclusion bounds.
- 18 reference ingredients with provenance and 12 NRC 1994 nutrient profiles.
- Independent result verification, infeasibility diagnostics and price sensitivity.
- Local saved formulas, comparison, JSON/CSV export, print report and custom ingredient CSV import.
- 111 Vitest tests including known optimum, infeasible model and data integrity.

### Known gaps

- Reference ingredient values are secondary transcriptions, not laboratory analyses.
- Target-nutrient and lexicographic modes, PDF/Excel exports and cloud sync are not implemented.
- No 100–500 ingredient performance benchmark or browser e2e run is claimed.

### Previous release

### Known gaps

- ECharts visualisations are not implemented; no chart is required by any current calculator.
- Lighthouse scores are not published until measured on production hardware.
- Playwright browser binaries are not installed in the build environment; e2e is configured, not run there.

## Mission 002-B — Custom nutrient profiles

- Added versioned USER_PROVIDED nutrient profile schema, validation, JSON import/export and IndexedDB CRUD.
- Added profile directory, editor, nutrient Registry V2 selector and workspace selection with stale-result invalidation.
- Production eligibility remains unchanged; custom profiles are never auto-promoted.

## Mission 002-C — Persistence, history, prices and interchange

- IndexedDB v2 upgrade, partial-schema repair, formulation/history/price repositories.
- Immutable history snapshots, restore-as-new-input, price history UI.
- Canonical ingredient/formulation JSON, backup/restore, import security normalization.
