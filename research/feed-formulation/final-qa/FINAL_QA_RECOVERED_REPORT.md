# Product 002 — Recovered Final QA Report

**Reconstructed:** 2026-12-06 (Asia/Jakarta) · **Method:** read-only recovery from repository, Git, retained logs and execution artifacts. No application source modified, no test suite re-run, no deployment, restart or merge.
**Repository:** `/home/ubuntu/unggas-labs` · **Branch:** `mission-002d-backup-d3` · **HEAD:** `302ec9a`
**Production revision:** `e289c38` (separate from QA HEAD) · **Service:** `unggaslabs.service`

## Verdict

**Engineering Final QA: FINAL_QA_FAIL. Release readiness: BLOCKED_NOT_READY.**
Production is healthy on the recovered release. The QA branch is fully synchronized with GitHub but has 18 failing Playwright tests and unresolved scientific/licensing gates. Engineering acceptance is **not granted**. Product 003 is **not ready to start**.

---

## 1. GitHub synchronization — VERIFIED

- `HEAD` = `origin/mission-002d-backup-d3` = `302ec9a`; ahead/behind 0/0; working tree clean.
- `main`/`origin/main` = `185f8aa`; QA branch is 14 commits ahead, 70 files changed (+5,754 / −338).
- Remote `https://github.com/Arg-z/unggas-labs.git`; `git ls-remote` confirms `302ec9a` on the branch.
- Latest commits: `302ec9a` docs(QA closure) → `4250647` a5/e2e fix → `a7a45ff` lint ignore → `4355b90` XLSX disable + QA evidence → `bfb11cf` 320px overflow fix.
- No merge to `main`, no tag, no release from the QA branch.

## 2. Four previously failing a5 tests — PARTIALLY VERIFIED

- Retained Chromium log (`/var/tmp/qa-pw-chromium.log`, 02:37) shows the two IndexedDB migration tests failing before the fix; the log is truncated after test 10 of 86.
- `4250647` rewrote the a5 seed to open IndexedDB **before** app initialization (v3 schema/indexes) and aligned XLSX scope assertions.
- Post-fix evidence: last Playwright artifact (`test-results/results.json`, 03:00) records the failed-migration test as **passed**; the recovered 258-test Instabox log contains **no a5 failure**, and the migration test at `a5.spec.ts:195` passes on Firefox and WebKit.
- **Limitation:** the exact set of four tests is not named in any retained artifact. Two migration tests are directly evidenced; the two import-runtime tests are not among the 18 inventory failures, but their individual post-fix runs are not retained. Closure documents assert both migration tests pass.

## 3. TypeScript, ESLint, unit and integration — PASS (with one evidence gap)

- `pnpm typecheck` (`tsc --noEmit`): **PASS**, empty error log (`/var/tmp/ul-fq-typecheck.log`, `/var/tmp/qa-typecheck.log`).
- `pnpm lint`: **PASS** (`/var/tmp/ul-fq-lint.log`); `.next-prod/**` ignore added in `a7a45ff`.
- `pnpm test`: **203/203 PASS, 22 files** at 02:11 and 02:36 (`/var/tmp/ul-fq-unit.log`, `/var/tmp/qa-unit.log`).
- `tests/xlsx-import-disabled.test.ts` (1 new test) was added at 03:00; closure docs claim **204 unit tests**. No full 204-test log was retained — evidence is 203 logged + 1 new test.
- Integration is exercised through Vitest and Playwright; no separate integration suite exists.

## 4. Chromium, Firefox, WebKit regression — FAIL

Full inventory on Instabox **muse-2** (1 worker, 0 retries): **240/258 passed, 18 failed, 19.2 minutes**. 86 tests × 3 browsers.
The 18 failures are six scenarios failing in all three browsers:

1. Formulation JSON download/re-import (`formulation-roundtrip.spec.ts`).
2. Historical snapshot immutability after price/profile/constraint changes (`history-immutability.spec.ts`).
3. Ingredient JSON round-trip / trust normalization (`persistence.spec.ts`).
4. Formulation JSON import and backup/restore (`persistence.spec.ts`).
5. Profile edit/version/duplicate/delete (`profiles.spec.ts`).
6. Profile canonical JSON export/delete/re-import (`profiles.spec.ts`).

Observed symptoms include `toBeVisible()` failures, 1.5-minute timeouts, and Firefox `stored database is a higher version than the version requested` (test isolation/DB-version issue). Targeted runs do pass: Chromium backup 20/20, Chromium viewports 8/8, 3-browser migration/mobile smoke 3/3 each.

## 5. Product 001 and Product 002 regression — PARTIAL

- Product 001: `a5.spec.ts` “every calculator link resolves and sample pages render” passes in targeted runs; full Product 001 regression was **not isolated**.
- Product 002: full inventory has the 18 failures above; targeted backup, viewport and migration coverage passes.

## 6. Independent mathematical verification — PARTIAL / PASS (analytical)

- 8/8 analytical tests pass (`tests/mathematical-verification.test.ts`): 75/25 blend, 5% bound, hard 210 g/kg target, manual formulation, infeasible CP, batch scaling, minimum inclusions, impossible totals.
- Independent vertex/simplex checks in `/var/tmp/ul-fq-cont/math-verification.json` matched the app on 3 LPs: costs 1.25, 1.05, 1.275.
- **Not done:** separate solver implementation or SciPy cross-validation; sensitivity is scenario re-optimization, not LP ranging. 21 canonical definitions supported, 95 registry-only rejected.

## 7. Database integrity — PARTIAL

- v3 indexes created (formulations.name, history.formulationId, ingredients.name, profiles.name, prices.ingredientId/date).
- v2→v3 migration preserving records: PASS in Chromium, Firefox and WebKit smoke.
- Chromium backup integrity 20/20 PASS (merge/replace, conflicts, dangling refs, invalid backups, sync/async rollback, reload persistence).
- **Not run:** full backup suite in Firefox/WebKit, quota-recovery matrix on final revision; fault injection is simulated, not real quota exhaustion. History immutability failed in the full inventory.

## 8. Mobile and accessibility — PARTIAL

- Chromium 8 viewports (320→1920) × 5 pages: 8/8 tests, 40 page checks, no page-level horizontal overflow.
- 320/390 workspace smoke passes on Chromium, Firefox, WebKit.
- Fixed: 768px nav overflow (breakpoint moved to `lg`), 320px select/field overflow.
- **Not run:** manual screen-reader audit, WCAG 2.2 AA review, contrast measurement, real devices, reduced motion, full dark-mode/i18n matrix, Lighthouse accessibility.

## 9. Performance benchmarks — NOT_RUN

No formal solver scalability, memory, bundle, database or Lighthouse numbers exist; conducting them on the production host while Instabox was offline was rejected. Implemented but unmeasured: single worker/request gate, cancellation cleanup, lazy PDF/XLSX, v3 indexes, catalogue cache. **No performance claims.**

## 10. Security advisory disposition — PARTIAL

- Headers verified: CSP (wasm-unsafe-eval, worker-src), frame-ancestors none, DENY, nosniff, referrer and permissions policies.
- Source-URL validation 3/3; CSV/import-security tests pass; trust/licence claims normalized.
- XLSX import disabled and fails closed (`parseIngredientXlsx`); XLSX export retained. Residual decompression risk mitigated by removal, not solved.
- `pnpm audit`: 1 low (KaTeX prototype pollution), 2 moderate (uuid transitive, glob tooling); **no high/critical**. Formal penetration test NOT_RUN.

## 11. Staging and rollback — STAGING PASS / ROLLBACK NOT_RUN

- Isolated production build on `127.0.0.1:3101`; `/`, `/feed-formulation`, `/workspace`, `/data-management`, `/calculators` return 200.
- No production secrets, synthetic fixtures disabled. Rollback rehearsal between two schema-compatible builds **NOT_RUN**; IndexedDB v3 downgrade implications unverified.
- QA did not deploy or restart production. The 02:47 recovery was a separate authorized production recovery.

## 12. Release gates G01–G25 (post-closure)

| Gate | Status | Evidence |
|---|---|---|
| G01 provenance | FAIL | 0 eligible records |
| G02 ingredient eligibility | FAIL | enforced at 0 |
| G03 profile eligibility | FAIL | enforced at 0 |
| G04 dataset verification | FAIL | no licensed verified matrix |
| G05 independent math | PARTIAL | 3 analytical LPs matched |
| G06 result verification | PARTIAL | app verification + partial independent check |
| G07 custom profiles | PARTIAL | CRUD evidence; not all flows re-run |
| G08 IndexedDB migration | PARTIAL | migration tests pass; fault matrix partial |
| G09 history | FAIL | immutability tests failed in full run |
| G10 price history | PARTIAL | targeted tests only |
| G11 Chromium | PARTIAL | full inventory has failures |
| G12 Firefox | PARTIAL | full inventory has failures |
| G13 WebKit | PARTIAL | full inventory has failures |
| G14 E2E | FAIL | 18/258 failed |
| G15 performance | NOT_RUN | no benchmark executed |
| G16 Lighthouse | NOT_RUN | not executed |
| G17 approved import/export | PARTIAL | CSV/JSON/export; XLSX import deferred |
| G18 Product 001 regression | PARTIAL | route coverage only |
| G19 TypeScript/ESLint | PASS | 0 errors |
| G20 unit/integration | PASS | 203/203 logged (204 claimed) |
| G21 production build | PASS | isolated build |
| G22 security | PARTIAL | XLSX fail-closed; advisories residual |
| G23 licensing | FAIL | 0 permissions |
| G24 staging | PARTIAL | isolated candidate validated |
| G25 rollback | NOT_RUN | rehearsal not executed |

**Overall: BLOCKED_NOT_READY.** Note: an earlier register used different G-numbers (G07 backup, G09 persistence, etc.); this table is the latest post-closure mapping.

## 13. Production health — VERIFIED HEALTHY

- `unggaslabs.service` active/running since **2026-12-06 02:47:46 WIB**; PID 253352; `WorkingDirectory=/home/ubuntu/releases/current`; listening `127.0.0.1:3000`.
- Release `/home/ubuntu/releases/20261206-e289c38` ← `current`; revision `e289c38`; BUILD_ID `pMlQl_heWgc38ooYYJCg9`; RELEASE.json validated by `recovery-preflight.json`.
- Public checks: `/`, `/calculators`, `/feed-formulation`, `/feed-formulation/workspace`, `/feed-formulation/ingredients`, `/references` = 200; sampled `/_next/static/chunks/*.js` = 200.
- Earlier critical defect (chunks HTTP 500) is **resolved by recovery**; `post-recovery.json` records 79/79 assets 200, hydration/calculator interactions pass, 0 console errors/ENOENT.

## 14. Remaining defects and blockers

| ID | Severity | Defect | Status |
|---|---|---|---|
| FQ-01 | CRITICAL | Live chunks HTTP 500 (process/disk mismatch) | **RESOLVED by recovery**; register text stale |
| FQ-02 | HIGH | XLSX pre-inflate decompression unbounded | MITIGATED (import disabled; export retained) |
| FQ-03 | MEDIUM | 768px desktop nav overflow 176px | FIXED |
| FQ-04 | MEDIUM | 320px workspace select 296px in 246px field | FIXED |
| FQ-05 | LOW | Backup seed opened IndexedDB v2 after app opened v3 | FIXED |
| FQ-06 | LOW | KaTeX low; uuid/glob moderate advisories | OPEN — no high/critical |
| FQ-07 | HIGH | 18 E2E failures: JSON interchange/import + history immutability (6 scenarios × 3 browsers) | OPEN |
| FQ-08 | INFO | 204-unit claim vs 203 logged full suite | EVIDENCE GAP |

Scientific/legal blockers: 0 production-eligible ingredients, 0 eligible profiles, no expert scientific sign-off, no dataset licence matrix.

## 15. Engineering acceptance — NOT ACCEPTED

Source is code-complete with documented limitations, but the release candidate fails Final QA because 18 E2E tests fail and G09/G14/G23 are FAIL. Targeted suites that passed do not override the full-inventory result. **FINAL_QA_FAIL.**

## 16. Product 003 development readiness — NOT READY

No Product 003 charter, specification, dataset or test artifacts exist in the repository. Prerequisites before starting: close the 18 E2E failures, resolve scientific/licensing gates (G01–G04, G23), complete performance/Lighthouse/accessibility/rollback evidence, and obtain engineering acceptance of Product 002.

---

## Verified vs missing evidence

**Verified from retained artifacts:** Git sync; typecheck/lint; 203/203 unit; production build; recovery and production health; 20/20 Chromium backup; 8/8 Chromium viewports; 3-browser migration/mobile smoke; 8/8 math tests; 3 LP cross-checks; 240/258 inventory totals; the 18 failing scenarios; staging 200s; headers; audit counts.

**Missing / not retained:** full 204-unit log; raw Instabox Playwright report with per-test traces (only `/tmp/qa/full.log` summary and failure names recovered); Firefox/WebKit full backup suite; Lighthouse and all performance numbers; manual WCAG/screen-reader/contrast; real-device tests; rollback rehearsal; formal penetration test; scientific sign-off and licences; independent solver/SciPy validation.

## Recovery integrity

No source file was modified; only this report was added. No tests were re-run. Production was not restarted, deployed or merged. Instabox muse-2 was resumed solely to read existing `/tmp/qa/full.log` and `/data/home/unggas-labs/test-results`, then returned to `suspended` state. Conflicting/stale documents were reconciled in favour of the latest closure commit (`302ec9a`) and retained execution artifacts, with discrepancies stated rather than hidden.
