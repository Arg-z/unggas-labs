# Product 002 — Code Completion Checklist

Baseline `main`: `185f8aa`. Branch: `mission-002d-backup-d3`.
Latest source commit at checklist time: `309fe50`. Status: **PARTIAL_CODE_COMPLETION**.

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

## Remaining implementation before feature freeze
1. Replace native confirm/prompt dialogs with accessible dialog focus management.
2. Responsive chart sizing with readable labels.
3. Full scientific-metadata editor for custom ingredients.
4. Explicit URL allowlist for imported source links.
5. IndexedDB indexes for name/ingredient/date queries.
6. RFC-4180 CSV parser and reported ignored-column warnings.
7. Profile revision retention (beyond current version counter).
