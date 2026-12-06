# C4 + register — Product 004, revision 29af60f

Date: 2026-12-06 (UTC). Host: InstaBox muse-2 only; live production never touched.
Register of every criterion with status + evidence path. QA records what was executed;
verdict finalisation belongs to the principal.

## A. Engineering criteria

| ID | Criterion (short) | Status | Evidence |
|----|-------------------|--------|----------|
| A1 | Pure typed testable functions per formula | PASS | dev-run-5 (typecheck/lint 0, 619/619 vitest); K7 §e: no network primitives in src/features/egg-quality, src/lib/egg-quality, src/app/egg-quality |
| A2 | Provenance per formula | PASS | e2e provenance assertions (e2e-run-2); K4 screenshots |
| A3 | Unit conversion rules | PASS | dev-run-5 vitest suite (619/619) incl. conversion layer |
| A4 | Missing-data handling | PASS | dev-run-5 unit tests; e2e blanks-stay-missing flow |
| A5 | Impossible vs unusual validation | PASS | dev-run-5 unit tests; e2e form tests |
| A6 | IndexedDB versioned schema, isolated | PASS | dev-run-5 schema/migration tests; e2e storage tests |
| A7 | CSV/JSON import-export with csv-safety | PASS | dev-run-5 unit tests incl. formula-injection corpus; e2e import tests |
| A8 | Observation-type contract | PASS | dev-run-5 unit tests; e2e aggregate-exclusion assertions |
| A9 | i18n en+id | PASS | i18n coverage tests; e2e locale-switch test (e2e-run-2) |
| A10 | Themes light/dark everywhere | PASS | e2e theme test; K4 visual sweep (both themes, all routes) |
| A11 | Responsive 320–1920 px, no horizontal scroll, tap targets ≥44 px | **PASS WITH OPEN DEFECT V1** | K5 overflow matrix 0 violations in-run; K4 defect V1: fresh 375 px load of a populated report overflows (+118 px, tables `min-w-[40rem]`); strict E2E matrix test added to e2e/egg-quality.spec.ts (typechecked, not yet run at a revision containing the D-1 fix) |
| A12 | Web Worker batch compute, progress + cancel | PASS | dev-run-5 worker unit tests; build+runtime worker verdict (dev-run-5 §worker, K6 cancellation outcomes) |
| A13 | Stats definitions vs hand-computed + NumPy references | PASS | numerical-verification{,-v2}.md (3126/3126 checks); dev-run-5 unit tests |
| A14 | Reproducible report contents | PASS | e2e report test (all sections + deterministic stamp); K4 report screenshots |
| A15 | Formula-stamped persistence + recompute-offer | PASS | dev-run-5 persistence tests |
| A16 | Purity/determinism (no Date.now/Math.random in compute) | PASS | dev-run-5 unit tests |

## B. Scientific-readiness criteria

| ID | Criterion | Status | Evidence |
|----|-----------|--------|----------|
| B1 | Numerical verification on InstaBox | PASS | numerical-verification{,-v2}.md (3126/3126 checks; rel 1e-9 / abs 1e-12) |
| B2 | Species gates | PASS | dev-run-5 unit tests; quail E2E added to e2e/egg-quality.spec.ts (typechecked; first run at the next revision — D-1 fix landing) |
| B3 | Registry–implementation parity | PASS | dev-run-5 parity script + unit tests |
| B4 | Estimate labelling | PASS | dev-run-5 unit + e2e label assertions |
| B5 | Limitations surfaced | PASS | e2e navigation + report-section assertions |
| B6 | Protocol fields recorded + flagged | PASS | dev-run-5 unit + e2e grouping tests |
| B7 | Scientific validation NOT claimed (negative) | PASS (as negative constraint) | copy review: no validated/certified/grade claims in value context (K4 screenshots, e2e copy assertions) |

## C. Licensing criteria

| ID | Criterion | Status | Evidence |
|----|-----------|--------|----------|
| C1 | No source text/table redistribution | PASS (QA scan only) | UI/report strings cite, do not reproduce; full licence review is the principal's (C4) |
| C2 | US Gov material public-domain + attributed | PASS | e2e/report attribution content checks |
| C3 | Attribution completeness | PASS | doi-resolution.md: 18/18 DOIs resolve (403s are publisher bot-blocks after successful redirect) |
| C4 | Redistribution-eligibility review | **NOT REVIEWED** (negative constraint — owner must order it) | — |

## D. Release-infrastructure criteria

| ID | Criterion | Status | Evidence |
|----|-----------|--------|----------|
| D1 | Cross-browser E2E (Chromium/Firefox/WebKit) | PASS | e2e-run-2: 323/324 final (1 webkit environment flake: `Emulation.setDeviceMetricsOverride: Failed to resize window`, documented; same test passed at the same revision earlier the same day) |
| D2 | Lighthouse desktop+mobile | PASS (with workspace caveat) | lighthouse.md: 100/100/96-92/100 on shipped routes; workspace 76/69 performance (client-state route, recorded as observed) |
| D3 | Security checks | PASS | security-qa.md (a)–(e): no secrets; headers byte-identical; offline local-first; 3 low/moderate transitive audit findings (uuid GHSA-w5hq-g745-h8pq, katex GHSA-238p-pmpm-9mq7, glob GHSA-c6wh-w8c3-cv3g) |
| D4 | Local-first guarantee | PASS | offline E2E (0 non-loopback requests attempted, 0 page errors); grep: no fetch/XHR/beacon in egg-quality sources |
| D5 | Accessibility basics | PASS WITH FINDINGS | accessibility.md: axe 0 violations on 5/6 routes both themes; report-route `landmark-unique` ×4 (A11) recorded; keyboard probe clean; label audit 0 missing |
| D6 | Build/bundle discipline | PASS | dev-run-5: typecheck 0, lint 0, build 0 warnings; worker chunk compiled (`.next/static/chunks/0w3lmc-nqa4f6.js`) |
| D7 | Rollback path; production untouched | PASS | staging-rollback.md: worktree build of e2017b6, swap verified both directions on 3200; live production untouched throughout |
