# Product 002 — Code Completion Checklist

Baseline `main`: `185f8aa`. Branch: `mission-002d-backup-d3`.
Latest source commit at final completion pass: see Git history after `a46dc09`. Status: **CODE_COMPLETE_PENDING_FINAL_QA** (limitations disclosed below).

Legend: **DONE** = implemented; **VERIFIED** = focused automated check executed; **PARTIAL** = implemented with a documented limitation; **DEFERRED** = Final QA.

## Mathematical formulation
| Requirement | Status | Evidence |
|---|---|---|
| Least-cost, target, lexicographic, multi-objective, manual | DONE / VERIFIED | `src/lib/optimization/solver.ts`, `model.ts`; `tests/feed-solver.test.ts` |
| Hard/soft constraints, inclusion limits, objective weights, batch scaling | DONE | `model.ts`, `lp.ts` |
| Hard target-only equality | DONE / VERIFIED | `model.ts`; `tests/nutrient-capability.test.ts` |
| Infeasible handling, result verification, comparison | DONE | `solver.ts`, `verify.ts`, `comparison.tsx` |
| Worker cancellation and stale-result invalidation | DONE / VERIFIED | `use-optimizer.ts`, `request-gate.ts`; `tests/request-gate.test.ts` |
| Sensitivity analysis | PARTIAL / VERIFIED | Scenario re-optimization only; derived focus ingredients; no LP ranging. `sensitivity.ts`; `tests/sensitivity.test.ts` |

## Ingredients, profiles and history
| Requirement | Status | Evidence |
|---|---|---|
| Directory, custom CRUD, search, category/status filters, sorting | DONE / VERIFIED | `ingredient-manager.tsx`, `ingredient-filter.ts`; `tests/ingredient-filter.test.ts` |
| Custom ingredient editing, inclusion limits, source reference | DONE | `ingredient-manager.tsx` |
| Scientific nutrients, units/basis, provenance, verification/licence display | PARTIAL | Existing catalogue only; full scientific-metadata editor not added |
| Price history, historical application, trends | DONE | `price-history.tsx`, `price-application.ts` |
| Profile CRUD, duplication, constraints, import/export, version increment | DONE | `profile-manager.tsx`; imported version preserved |
| Immutable formulation/history snapshots, restore-as-new | DONE | `db.ts`, `history-view.tsx` |

## Data, backup and interchange
| Requirement | Status | Evidence |
|---|---|---|
| IndexedDB init/migration/connection recovery | DONE | `db.ts`; closed connections reset |
| Commit-awaited writes and atomic formulation save | DONE | `db.ts` |
| Backup export/validate/merge/replace, referential integrity, atomic rollback | DONE / VERIFIED (earlier revision) | `db.ts`, `backup-integrity.spec.ts`; rollback 9/9 across Chromium/Firefox/WebKit at `6dc91c4` |
| Trust normalization and dangling-reference rejection | DONE | `interchange.ts`, `db.ts` |
| Lossless JSON interchange | PARTIAL | Historical result verification/scientific fields intentionally dropped as untrusted |
| Preferences/metadata scope disclosure | DONE | `data-management.tsx` states exclusions; internal migration metadata never restored |

## Import/export security
| Requirement | Status | Evidence |
|---|---|---|
| Invalid schema, mandatory fields, duplicate headers/IDs, NaN/Infinity | DONE / VERIFIED | `interchange.ts`, `export.ts`; `tests/import-security.test.ts` |
| Formula injection (CSV/XLSX) | DONE | `=` `+` `-` `@` tab/CR escaped; XLSX text serialized literally |
| HTML/markup disguised as CSV | DONE | Rejected in `ingredient-manager.tsx` |
| XLSX decompression preflight | PARTIAL | Central-directory entry/size/ratio preflight before parse; declared sizes are untrusted, parser caps remain |
| Detect formulas in XLSX import, external links, partial import atomicity | DONE | Formula cells rejected; import state commits after DB save |
| Full CSV RFC-4180 parser and external-link URL allowlist | DEFERRED | Documented in Final QA backlog |

## Scientific engine
| Requirement | Status | Evidence |
|---|---|---|
| Canonical mapping, slot collision rejection, distinct definitions rejected | DONE / VERIFIED | `profiles.ts`; 21 selectable of 116 |
| Hard/soft/cost-cap verification, soft deviations | DONE / VERIFIED | `verify.ts` |
| Normalized coefficient reporting | DONE | `solver.ts` |
| Capability matrix | DONE | `NUTRIENT_SOLVER_CAPABILITY_MATRIX.{md,json}`: 21 SUPPORTED, 95 REGISTRY_ONLY |

## Mobile and performance
| Requirement | Status | Evidence |
|---|---|---|
| 16px mobile inputs, decimal input modes, 44px primary targets | DONE | `ui.tsx` |
| Action-row overflow, wrapped controls | DONE | `workspace.tsx` |
| Locally scrolling tables, sticky first column, scoped headers | DONE | `workspace.tsx` |
| Dark-mode warning variants | DONE | `workspace.tsx` |
| Accessible dialogs/focus management, responsive charts, mobile nav | PARTIAL / DEFERRED | Native dialogs and fixed chart viewBox remain |
| Single active worker, request gate, unmount cleanup | DONE / VERIFIED | `use-optimizer.ts`, `request-gate.ts` |
| Lazy PDF/XLSX loading | DONE | `workspace.tsx` dynamic imports |
| DB indexes and removal of full-store scans | DEFERRED | Final QA/performance backlog |

## Scientific and production restrictions
- Registry definitions: **116**. Solver-supported canonical definitions: **21**. Registry-only: **95**.
- AMEn is not converted to unspecified ME; SID/AID is not converted to total amino acids; distinct phosphorus systems are not converted to available P.
- Production-eligible ingredients: **0**. Production-eligible reference profiles: **0**.
- No scientific data was fabricated and the production gate was not relaxed.

## Completed in the final pass
1. Accessible native `<dialog>` confirmations and rename prompt with focus restore.
2. Responsive price chart with ResizeObserver and textual summary.
3. Custom-ingredient scientific metadata: source URL, analytical method, canonical definitions, explicit unsupported-definition note.
4. Central source-URL validation (http/https, no credentials/control characters).
5. IndexedDB v3 indexes (formulation name, history formulationId, ingredient name, price ingredientId/date) and indexed price lookup.
6. RFC-4180 CSV parser with BOM, quotes, embedded newlines, structural limits and ignored-column warnings.
7. Profile revision retention with bounded immutable snapshots.
8. Production artifact isolation via `NEXT_DIST_DIR`; test builds use `.next-dev`.

## Remaining limitations (not missing source code)
- XLSX actual pre-inflation decompression is not bounded client-side; metadata preflight plus 2 MB/20 MB/200:1/entry/ZIP64/encryption checks and parser caps restrict the path. Documented for Final QA.
- 95 registry-only nutrient definitions are not solver variables; 21 canonical definitions are supported.
- Full viewport, real-device, accessibility, cross-browser, mathematical validation and performance benchmarks remain Final QA.
- Production recovery is documented but not executed without owner authorization.


## Final QA closure — 2026-12-06

- **Production recovery: PRODUCTION_RECOVERED.** Revision `e289c38`, BUILD_ID `pMlQl_heWgc38ooYYJCg9`, release `/home/ubuntu/releases/20261206-e289c38` via `/home/ubuntu/releases/current`. Public site 200; 79/79 referenced assets 200; hydration and calculator interactions pass; 0 console errors, 0 ENOENT.
- **Versioned release architecture** is active. Development/test builds never overwrite the active release; production is switched by the `current` symlink.
- **XLSX import is deferred by explicit owner authorization.** Supported initial scope: CSV import/export, JSON import/export, XLSX export, PDF export. The earlier "CSV/XLSX import PASS" statement is superseded; native XLSX import is not claimed.
- **ESLint correction:** `.next-prod/**` ignored in `a7a45ff`; typecheck, lint and 204 unit tests pass.
- **a5 correction:** legacy IndexedDB is seeded before application initialization; XLSX tests assert fail-closed behavior (`4250647`). Both migration tests pass.
- **Full Playwright inventory (Instabox muse-2, 1 worker, 0 retries):** 240/258 passed, 18 failed in 19.2 minutes. Failures cluster in JSON interchange/import and historical snapshot immutability; all failures retained as evidence. Engineering status: **FINAL_QA_FAIL**.
- **Not executed:** performance benchmarks, Lighthouse, full manual WCAG 2.2 AA review, physical devices, rollback rehearsal. These remain NOT_RUN.
- **Scientific/legal:** 0 eligible ingredients, 0 eligible profiles, 21 canonical solver definitions, 95 registry-only definitions. BLOCKED.
