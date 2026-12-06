# Product 004 — Acceptance Criteria (Egg Quality Laboratory)

**Status:** LOCKED by the principal at Checkpoint A, 2026-12-06 — binding
**Version:** 1.0.0 (2026-12-06)
**Branch:** `mission-004-egg-quality-laboratory` (HEAD `579d857`)

These are the mandatory ENGINEERING acceptance criteria for Product 004, separated by dimension.
They are locked at Checkpoint A: **they will not be silently altered later.** Any change after
lock is an explicit, versioned decision by the principal, recorded here and in the execution
checkpoint. Adding a criterion is allowed; weakening or removing a MANDATORY criterion requires
owner approval.

Verdict conventions (inherited from `docs/agent/SCIENTIFIC_POLICY.md`): engineering acceptance,
numerical verification, scientific validation and licensing eligibility are **separate
verdicts**. Passing every criterion below grants **engineering acceptance only**.

Verification host: **InstaBox `muse-2` exclusively** (REST `instabox` CLI). The AWS dev host is
never used to run tests, builds or browsers.

---

## A. Engineering criteria

| ID | Criterion | Mand. | Verification method |
|---|---|---|---|
| **A1** | **Pure typed testable functions per formula.** Every registry formula (EQ-F-001…EQ-F-022, EQ-X-001/002 logic) is one pure, total, typed function in a dedicated Product 004 module namespace; no duplicate implementation of any Product 001 calculator exists (audited at charter §10); every function throws or returns a typed controlled failure on invalid input — never NaN/Infinity/undefined silently. | MANDATORY | Vitest unit tests per formula incl. failure-path tests; lint/typecheck pass; grep-level duplicate-scan of formula bodies vs `src/lib/calculations/` reviewed by the principal |
| **A2** | **Provenance per formula.** Each implemented function carries its registry id + version, reference ids, units and derivation class as structured metadata (not comments); the runtime can render formula provenance in the UI from this metadata alone. | MANDATORY | Unit test asserts metadata presence and registry id match for every implemented formula; UI provenance view E2E check |
| **A3** | **Unit conversion rules.** Inputs declare accepted units; conversion to canonical units (g, mm, cm³, cm², g/cm³, N) happens only at the input layer with recorded unit; no silent conversion in compute or storage; N/kgf conversion is documented 9.80665 and user-elected; mm³→cm³ explicit. | MANDATORY | Unit tests on the conversion layer incl. kg→g, cm→mm, kgf→N refusal-without-election; no raw SI mixups (fuzz on round-trips) |
| **A4** | **Missing-data handling.** Blank is missing, never zero; a derived value with a missing input is stored missing; exports and reports mark missing explicitly; no imputation anywhere; per-parameter n reflects non-missing counts. | MANDATORY | Unit tests: missing-propagation matrix per formula; integration test on a partially-filled observation; CSV export shows empty cells, not 0 |
| **A5** | **Validation: impossible vs unusual.** Impossible values are rejected with a typed error (W > L, yolk height > diameter, components > whole egg, negative mass/length, log-domain violations of HU, W_sub ≤ 0 in density); unusual values are accepted with a persistent warning; the two categories are distinct in code, UI and export. | MANDATORY | Unit tests per rule incl. boundary values; E2E form test showing warning-not-rejection for unusual, rejection for impossible |
| **A6** | **IndexedDB versioned schema, isolated.** Product 004 stores live in their own versioned IndexedDB database, name-spaced apart from Products 001–003 stores; schema version recorded; migrations forward-only; opening a Product 004 store never reads or writes Product 001–003 data and vice versa. | MANDATORY | Vitest (fake-indexeddb) schema/migration tests; integration test asserting store-name isolation; Playwright storage test across products |
| **A7** | **CSV/JSON import-export with csv-safety.** All CSV serialization uses `src/lib/csv-safety.ts` (formula-injection-safe); import maps headers, validates types/units, reports per-row errors without partial silent acceptance; JSON export is schema-versioned; protocol/species fields round-trip. | MANDATORY | Unit tests incl. formula-injection corpus (`=`, `+`, `-`, `@`, tab-prefixed cells); import error-report test; round-trip export→import fidelity test |
| **A8** | **Observation-type contract.** `individual` vs `aggregate` observation types enforced: aggregates cannot enter per-egg formula computation or per-egg statistics; synthetic fixtures labelled `synthetic` and excluded from evidence views. | MANDATORY | Unit tests on the contract; UI label checks in E2E |
| **A9** | **i18n id+en.** Every UI string in both locales (en/id); scientific prose (formula references, limitations text) English-only per project convention; locale switching without data loss. | MANDATORY | i18n coverage test (no missing keys in either locale); Playwright locale-switch test |
| **A10** | **Themes.** Light and dark themes across every screen incl. charts, warnings and report preview; no unthemed elements. | MANDATORY | Visual checks in Playwright (both themes) |
| **A11** | **Responsive 320–1920 px.** All views usable from 320 px to 1920 px: no horizontal scroll on inputs/tables/charts at 320 px, tap targets ≥ 44 px, tables reflow or scroll explicitly. | MANDATORY | Playwright viewport matrix (320, 375, 768, 1280, 1920) with overflow assertions |
| **A12** | **Web Worker batch computation.** Batch recompute of derived values for a series runs off the main thread in a Web Worker; UI stays interactive; deterministic results identical to the synchronous path; progress and cancel supported. | MANDATORY | Unit test of worker message protocol; Playwright test: no long-task blocking during a large batch recompute |
| **A13** | **Stats definitions.** Descriptive statistics implement documented definitions: n (non-missing), mean, SD (sample, n−1), median, min, max, CV % = SD/mean×100 (mean ≠ 0 guard); each statistic names its definition in the UI; no inferential statistics shipped. | MANDATORY | Unit tests against hand-computed and NumPy-derived reference values (InstaBox numerical harness) |
| **A14** | **Reproducible report contents.** A report contains and reproduces identically on regeneration: observation ids, raw measurements with units and protocol fields, derived values with formula id+version, species-scope warnings, storage context, statistics with n, generation timestamp, product version, and the standing scientific-status statement; report export is print-CSS clean. | MANDATORY | E2E: generate → modify nothing → regenerate → diff identical; export file contains all listed sections |
| **A15** | **Formula-stamped persistence.** Derived values stored with formulaId+formulaVersion; a registry version bump triggers recompute-offering (never silent overwrite of historical values). | MANDATORY | Unit/integration tests on persistence schema and recompute flow |
| **A16** | **Purity and determinism.** No `Date.now()`/`Math.random()` inside compute functions; same inputs produce bitwise-identical outputs across calls, locales and theme. | MANDATORY | Unit tests with repeated invocation and locale switching |

## B. Scientific-readiness criteria (readiness, not validation)

| ID | Criterion | Mand. | Verification method |
|---|---|---|---|
| **B1** | **Numerical verification on InstaBox.** Independent re-derivation (Python/NumPy harness per project convention) of every implemented formula against the app's outputs over the full domain grid, including edges and failure paths; 100% of checks pass; evidence recorded under `research/egg-quality/final-qa/`. | MANDATORY | InstaBox numerical harness run + evidence JSON; reviewed by principal |
| **B2** | **Species gates.** Unit tests assert USDA interpretation and weight-class labels can never be attached to non-chicken observations; outside-scope computations carry the permanent species warning in UI and reports. | MANDATORY | Unit tests (chicken gate); E2E with a quail observation |
| **B3** | **Registry–implementation parity.** Automated check: every APPROVED/RESTRICTED registry entry is implemented or explicitly absent with reason; no implemented formula outside the registry; constants in code match the registry exactly (constants extracted to one typed constants module). | MANDATORY | Parity script + unit tests comparing constants to a machine-readable registry export |
| **B4** | **Estimate labelling.** Empirical-estimate outputs (ESA, S=πDg², V geometric) are visibly labelled `estimate` with their class in UI, exports and reports. | MANDATORY | E2E label assertions |
| **B5** | **Limitations surfaced.** The standing limitations (`SCIENTIFIC_LIMITATIONS.md` §§1–5, 8–10 summaries) are reachable from every computed-value view and included in every report; no rating/threshold UI exists. | MANDATORY | E2E navigation assertions; report content check |
| **B6** | **Protocol fields.** Albumen-height point count, shell membrane state, thickness locations, strength orientation/instrument, density method are recorded where the corresponding value is stored; cross-protocol pooling in the statistics view is visibly flagged. | MANDATORY | Unit + E2E tests on protocol fields and grouping behaviour |
| **B7** | Scientific validation (external review against real flocks) — explicitly **out of scope** and NOT claimed; recorded as NOT ACHIEVED in all product copy. | MANDATORY (as a negative constraint) | Copy review; grep for prohibited claim terms ("validated", "certified", "grade: A") in a value context |

## C. Licensing criteria

| ID | Criterion | Mand. | Verification method |
|---|---|---|---|
| **C1** | **No source text/table redistribution.** Product copy cites but does not reproduce protected text; equations, unit facts and thresholds implemented as facts with citation, never as copied passages; CC BY-NC-ND and paywalled sources are cited only; no bulk copy of any table. | MANDATORY | Licence review by principal against the registry source table; source-scan of UI/report strings |
| **C2** | **US Government material handled as public domain but always attributed** (AMS 56, AH 75), with the standard name and effective date shown. | MANDATORY | E2E/report content check |
| **C3** | **Attribution completeness.** Every formula view shows full bibliographic attribution (authors, year, journal, DOI/URL) for its sources; attributions match `SCIENTIFIC_FORMULA_REGISTRY.md` §3 exactly; no invented DOIs (all DOIs resolve). | MANDATORY | Automated DOI-resolution check (InstaBox, network-permitted step) + principal review |
| **C4** | A formal redistribution-eligibility review (like Product 003 L2) is recorded as **NOT REVIEWED** until the owner orders it; the product makes no redistribution claims meanwhile. | MANDATORY (as a negative constraint) | Status recorded in the acceptance register |

## D. Release-infrastructure criteria

| ID | Criterion | Mand. | Verification method |
|---|---|---|---|
| **D1** | **Cross-browser E2E (Playwright) on InstaBox:** Chromium, Firefox and WebKit suites pass: capture → validate → compute → stats → chart → report flow, import/export, both locales, both themes. | MANDATORY | Playwright 3-browser run evidence on InstaBox `muse-2`; recorded under `research/egg-quality/final-qa/` |
| **D2** | **Lighthouse** on the main product views (desktop + mobile): Performance ≥ 90, Accessibility ≥ 95, Best Practices ≥ 95, SEO ≥ 90; no new heavy dependencies. | MANDATORY | Lighthouse CI evidence (InstaBox) |
| **D3** | **Security checks:** no secrets in repo; no `dangerouslySetInnerHTML` on user data; CSV injection guarded (A7); `Content-Security-Policy` unchanged or stricter; no network calls from the product surfaces (local-first verified: offline E2E passes with network stubbed). | MANDATORY | Security checklist run + offline E2E + secret-scan |
| **D4** | **Local-first guarantee:** all features work offline (IndexedDB only); no telemetry, no upload, no account; manifest-checked. | MANDATORY | Offline E2E; network-call assertion |
| **D5** | **Accessibility basics:** keyboard-navigable forms, visible focus, labelled inputs, contrast ≥ WCAG AA in both themes; screen-reader labels on all measurement fields. | MANDATORY | Playwright axe-core checks both themes |
| **D6** | **Build and bundle discipline:** typecheck, lint and build pass on InstaBox; no build warnings introduced; worker chunk separated. | MANDATORY | CI evidence |
| **D7** | Rollback: production (`unggaslabs.tech`) untouched by this mission; deployment (if ever authorized) has a documented rollback path; no deployment is part of these criteria. | MANDATORY (as a negative constraint) | Deployment diff check: none exists |

## E. Optional criteria (nice, not blocking)

| ID | Criterion | Mand. | Verification method |
|---|---|---|---|
| **O1** | Shell thickness uniformity (1/CV of multi-point thickness, `wang-2021` concept) as an optional derived field. | OPTIONAL | Unit tests if implemented |
| **O2** | Report PDF export (print-to-PDF path documented and tested). | OPTIONAL | E2E print emulation |
| **O3** | Comparison of geometric vs measured volume with divergence warning. | OPTIONAL | Unit + E2E |
| **O4** | Egg weight oz/dozen reference display for chicken (derivation shown). | OPTIONAL | Unit test |
| **O5** | Data entry keyboard shortcuts for rapid lab capture. | OPTIONAL | E2E |
| **O6** | Print stylesheet polish for lab notebooks. | OPTIONAL | Visual review |

Optional criteria never gate release and never relax a mandatory one.

## F. Lock statement

Locked 2026-12-06: proposed by the Scientific Engineer at Checkpoint A, **confirmed and locked by
the principal** on branch `mission-004-egg-quality-laboratory`. Mandatory criteria: A1–A16,
B1–B7, C1–C4, D1–D7. Optional: O1–O6. Verification evidence lives under
`research/egg-quality/final-qa/` when produced, on InstaBox `muse-2` only.
