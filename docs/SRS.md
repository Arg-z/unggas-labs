# Software requirements specification

## Purpose

Deliver a production-ready, publicly accessible poultry calculator platform at
`https://unggaslabs.tech` under the UnggasLabs brand.

## Functional requirements

| ID | Requirement | Acceptance |
|----|-------------|------------|
| F1 | 40 calculators in 8 categories | Registry length is 40; every category non-empty |
| F2 | Shared formulas implemented once | FCR one function; IP and EPEF call the same function |
| F3 | Every calculator documents method | Formula, description, purpose, inputs, units, interpretation, example, assumptions, limitations, references, species, version, status |
| F4 | Unit conversion | Each input converts to its dimension base unit before compute |
| F5 | Input validation | Blank, non-numeric, negative, non-finite, non-integer where required, out-of-range and impossible values rejected with a message |
| F6 | Client-side computation | No calculation input is sent to the server |
| F7 | Directory and search | Query filters by name, summary and category; recent calculators restored from localStorage |
| F8 | Favorites and history | Persisted in localStorage; removable |
| F9 | Theme | Light, dark and system preference, no hydration mismatch |
| F10 | Language | English and Indonesian UI, remembered by cookie |
| F11 | Pages | Home, directory, category, calculator, methodology, references, about, documentation, changelog, contact, privacy, terms, disclaimer, 404 |
| F12 | SEO | Per-page metadata, canonical, Open Graph, sitemap, robots, JSON-LD breadcrumb |
| F13 | Security | CSP and standard headers; no inline third-party script |

## Non-functional requirements

- TypeScript strict; no `any`.
- Build succeeds on Node 22 with pnpm.
- Unit tests cover registry invariants, validation and known values.
- No invented reference, DOI or benchmark.
- Scientific prose English; UI bilingual (documented deviation from a fully bilingual corpus).
- Accessibility: keyboard reachable, visible focus, labelled inputs, aria-live results.
- Performance: static rendering; no chart library loaded unless a calculator needs it.

## Out of scope

Database, authentication, farm records, AI, paid APIs, feed formulation, prediction, laboratory
module and business simulation. These are roadmap items, not commitments.
