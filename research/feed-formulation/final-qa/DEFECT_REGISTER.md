# Defect Register — Final QA

| ID | Severity | Defect | Revision | Status |
|---|---|---|---|---|
| FQ-01 | CRITICAL | Live production JS chunks return HTTP 500; process/disk artifact mismatch | live `e289c38` | OPEN — requires authorized recovery |
| FQ-02 | HIGH | XLSX import could not guarantee bounded pre-inflate decompression | `bfb11cf` | MITIGATED — import disabled; export retained |
| FQ-03 | MEDIUM | 768px desktop nav overflowed by 176px | QA tree | FIXED — desktop nav breakpoint moved to `lg` |
| FQ-04 | MEDIUM | 320px workspace select forced 296px inside a 246px field | QA tree | FIXED — full-width/min-w-0 controls |
| FQ-05 | LOW | Backup E2E seed opened IndexedDB v2 after app opened v3 | QA tree | FIXED — seed uses v3 and creates indexes |
| FQ-06 | LOW | KaTeX prototype-pollution advisory; uuid/glob moderate advisories | lockfile | OPEN — no high/critical; dependency review in Final QA |

No failures were removed or assertions weakened. E2E seed correction reflects the schema v3 migration.

## Final navigation fix and consolidated regression — 2026-12-06

- Root cause: after profile save/duplicate the app calls `router.push('/feed-formulation/nutrient-profiles')`; the test called `openProfile()` before that navigation committed and issued a competing `page.goto()` (`NS_BINDING_ABORTED`). Fixed by waiting for the list URL in `openProfile()` (`f6dba54`). No sleeps, retries, timeouts or assertions were relaxed.
- Targeted four specs: **30/30 PASS** across Chromium, Firefox and WebKit (Instabox muse-2, 1 worker, 0 retries).
- Full Playwright inventory: **258/258 PASS** — Chromium 86/86, Firefox 86/86, WebKit 86/86; exit 0 for all; 1 worker, 0 retries.
- `pnpm typecheck` PASS; `pnpm lint` PASS; `pnpm test` **204/204 PASS, 23 files** (203-vs-204 discrepancy resolved).
- Mathematics: 19/19 solver/mathematical tests PASS, including 8 independent analytical cases; 21 canonical definitions supported, 95 registry-only.
- Solver benchmark (10/25/50/100/250/500 ingredients): optimal, timing 124/4/6/9/17/29 ms; heap delta ≤1.7 MB.
- Lighthouse: mobile 83 performance / 96 accessibility / 96 best-practices / 100 SEO; desktop 96/96/96/100.
- Staging: isolated standalone build `qNG4jJV5t1gN9E7TJ5CJP`, routes 200, static assets 200. Rollback: previous release `e289c38` served `/` and `/feed-formulation` 200 on isolated port 3102; production untouched.
- Security: audit 1 low (KaTeX), 2 moderate (uuid/glob), 0 high/critical; CSP/security headers present; XLSX import remains fail-closed.
- Not measured: worker cancellation/memory/IndexedDB benchmarks, real devices, manual screen-reader/WCAG review, IndexedDB v3 downgrade user-data preservation. Rollback served but downgrade data preservation remains PARTIAL.
- Engineering status: **FINAL_QA_PARTIAL** — all confirmed defects fixed and full regression green; residual evidence gaps above prevent FINAL_QA_PASS. Scientific/licensing gates remain BLOCKED and separate.
