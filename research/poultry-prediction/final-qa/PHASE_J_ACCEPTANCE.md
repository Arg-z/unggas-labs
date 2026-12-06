# Product 003 — Phase J Acceptance Register

**Tested source:** `571b9a4`  
**Branch:** `mission-003-poultry-prediction`  
**Status:** `FINAL_QA_PARTIAL` — source complete, feature freeze active.

## Evidence executed

| Activity | Result |
|---|---|
| Instabox `muse-2` resources | 4 vCPU, 8 GiB RAM, Debian 13; verified |
| Unit/integration on Instabox | **239/239 PASS**, 28 files |
| TypeScript / ESLint on Instabox | PASS / PASS |
| Full Playwright inventory | **276/276 PASS**, one worker, zero retries, 14.9 min |
| Viewport suite | **24/24 PASS**, 320–1920 px, all three browsers |
| Focused Product 003 Chromium | **4/4 PASS** |
| Independent numerical | **72/72 PASS** (NumPy/SciPy) |
| E10 browser integrity | Backup 1 dataset + 1 model + 1 prediction; restore, reload, invalid rejection PASS |
| E12 targeted checks | Keyboard first Tab, dialog focus/escape restoration, reduced-motion media, dark theme, 390 px layout PASS |
| GUI visual QA | Headed Chromium on Xvnc :1; 15 screenshots captured and inspected |
| Lighthouse | 14 mobile/desktop route runs retained |
| Security headers | CSP, X-Frame-Options, nosniff, referrer, permissions, COOP PASS |
| Dependency audit | 0 critical/high, 2 moderate, 1 low |
| Production staging | Isolated `.next-prod` build; routes/assets/headers PASS; fixture scan empty |
| Performance | Partial measured suite retained |

## GUI limitation

No dedicated Computer Use tool was available in this environment. Visual inspection used the actual Xvnc graphical desktop (`:1`) with headed Chromium and screenshots, not a Computer Use API. Physical-device and manual screen-reader testing remain unavailable.

## Acceptance criteria

| ID | Status | Evidence / note |
|---|---|---|
| E1 schema | PASS | Contract and import tests. |
| E2 immutable versions | PASS | Version append/history tests. |
| E3 units/basis | PASS | Unit fixtures; FCR basis rejection. |
| E4 classification | PASS | Audit and import tests. |
| E5 growth | PASS | Gompertz/logistic parameter recovery + SciPy. |
| E6 failure states | PASS | Insufficient/nonconvergent paths. |
| E7 artifact version/hash | PASS | Hash verification and immutability. |
| E8 intervals | PASS | Covariance defect fixed; 72/72 numerical checks. |
| E9 derived consistency | PASS | ADG/DFI/CFI/FCR/egg analytical checks. |
| E10 persistence/backup | PASS | Browser backup/restore, reload, invalid rejection. |
| E11 import security | PASS | Limits, malicious input and prototype tests. |
| E12 mobile/bilingual/a11y | PASS* | Targeted keyboard/dialog/reduced-motion/dark/ID/mobile and Lighthouse; no physical device/screen reader. |
| E13–E16 | PASS | Feature/target, artifact, split and input contracts. |
| S1 | PARTIAL | Numerical implementation verified; formal scientific review is external. |
| S2–S6 | BLOCKED | No licensed population data or independent/external validation. |
| L1 | PASS | Licence/source stored. |
| L2 | NOT REVIEWED | Redistribution review absent. |
| L3 | PASS | Artifact and dataset licences are distinct. |
| L4 | PASS | Unresolved licence blocks production eligibility. |
| R1 | PASS | Isolated production build. |
| R2 | PARTIAL | Production routes/assets/headers verified; hydration and disposable-profile staging not separately proven. |
| R3 | NOT VERIFIED | No previous Product 003 build/disposable rollback rehearsal. |
| R4 | PASS | Security headers verified at runtime. |
| R5 | PASS | No fixture markers found in production build scan. |
| O1–O5 | DEFERRED | Optional hardening. |

## Model comparison disposition

Ranking is blocked in the UI. The artifact contract does not retain observation identifiers or split membership, so a common held-out dataset cannot be established. The page exposes individual reported metrics with an explicit “not a ranking” warning. This is a safe limitation, not a PASS for a mandatory common-holdout claim.

## Lighthouse highlights

- Home desktop: 100/96/96/100; mobile: 93/96/96/100.
- Calculators desktop: 100/98/96/100; mobile: 78/98/96/100.
- Prediction workspace desktop: 100/100/93/100; mobile: 95/100/93/100.
- Derived and egg routes: accessibility/SEO 100, desktop performance 100.
Raw reports: `lighthouse-reports.tgz`; summary: `lighthouse-summary.tsv`.

## Performance (Instabox, 1,000 observations)

- CSV import: median 16.5 ms / p95 37.3 ms.
- Audit: 2.3 ms / 4.2 ms.
- Multiple linear fit: 1.9 ms / 3.5 ms.
- 1,000 predictions: 1.3 ms / 3.4 ms.
- 500-row batch: 3.7 ms / 4.9 ms.
- Model serialization: 0.002 ms / 0.085 ms.
- Not measured: worker init/cancel, repeated IndexedDB, backup/restore timings.

## Remaining executable tasks

1. Verify R2 hydration/disposable-profile staging and R3 rollback/user-data preservation with a previous build.
2. Add repeated browser benchmarks for worker initialization/cancellation, IndexedDB and backup/restore.
3. Resolve or formally accept the documented dependency advisories and CSV formula-injection review.
4. Either implement a defensible common-holdout evaluation or keep comparison ranking blocked under the approved limitation.
5. Confirm S1 review attribution and L2 licence disposition.

**Engineering recommendation:** `FINAL_QA_PARTIAL`. Scientific and licensing release remains blocked independently. No production deploy, restart, `main` merge or Product 004 work was performed.

## Closure update — R2/R3 and final status

- **R2 PASS:** isolated `.next-prod` at `571b9a4`, disposable persistent profile, CSP/headers, JS/CSS 200, hydrated search, dataset import, training, prediction, save/reload persistence, fixture isolation.
- **R3 PASS:** previous build `2aea930` served on the same isolated origin (`3200`) with the same disposable profile. Product 001 favorite/theme, Product 002 formulation/history/preferences and Product 003 dataset (1), observations (32), model (1), prediction history (1) survived unchanged. Candidate restored and re-verified. No downgrade was forced.
- **Security:** headers/CSP pass. Audit: 2 moderate (`uuid` via exceljs; `glob` via exceljs) and 1 low (`katex`); no high/critical. Production reachability is limited to export/static formula paths; no upgrade performed.
- **CSV export review:** dataset export is JSON; prediction-history CSV is derived from fixed metadata/JSON input. Batch CSV does not neutralize formula-leading string feature values; this remains a residual security risk.
- **Performance:** numeric suite retained. Browser worker/IndexedDB/backup benchmark did not complete because the Train control became disabled during repeated runs; no fabricated result.
- **Status:** `FINAL_QA_PARTIAL`. R2/R3 closed; performance benchmark completion and CSV formula-injection mitigation remain mandatory before engineering PASS.

## FINAL CLOSURE — source `796f2f9` (supersedes earlier partial status)

**Status: `FINAL_QA_PASS` for engineering acceptance.** Production release remains blocked by scientific and licensing gates.

- R2 PASS: isolated production staging, disposable persistent profile, CSP/headers, assets, hydration, import/train/predict/save/reload, fixture isolation.
- R3 PASS: previous `2aea930` on the same isolated origin; Product 001/002/003 records and DB versions preserved; candidate restored and re-verified.
- CSV security: centralized `escapeCsvCell`; formula-leading strings neutralized, numeric values preserved, quoting/escaping retained; applied to batch, history, egg, feed-formulation and optimization CSV paths.
- CSV verification: `tests/csv-safety.test.ts` plus full unit suite **244/244 PASS**; affected browser regression **33/33 PASS** across Chromium/Firefox/WebKit at `796f2f9`; production build PASS.
- Performance: 10,000-observation browser run completed (cold 536.6 ms; warm 481.8 ms median/504.0 ms p95; cancel 154.8/247.5 ms n=3; app reads 111/129.8 ms; history 0.7/1.0 ms; model store/retrieve 1.1/1.2 ms; backup serialization 101/116.7 ms; 1k writes 36.4/54.2 ms; restore 40.6/75.5 ms). No errors.
- Security: CSP/headers PASS; advisories 0 critical/high, 2 moderate (`uuid`/`glob` via `exceljs`) and 1 low (`katex`) documented as accepted residual risk; no upgrades.
- Model comparison: ranking remains blocked; no common holdout identifiers/split membership. This is a safe product limitation, not an unearned PASS.
- E1–E16 and R1–R5: PASS for engineering/release infrastructure. S1 numerical evidence retained; S2–S6 blocked by missing licensed population data/external scientific review. L1/L3/L4 pass in code; L2 redistribution review remains a licensing gate. O1–O5 deferred.
- No deploy, restart, `main` merge or Product 004 work.
