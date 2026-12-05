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

### Known gaps

- ECharts visualisations are not implemented; no chart is required by any current calculator.
- Lighthouse scores are not published until measured on production hardware.
- Playwright browser binaries are not installed in the build environment; e2e is configured, not run there.
