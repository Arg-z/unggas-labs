# IndexedDB Recovery Report — Sprint D.2

## Status

- Sprint D.2: **COMPLETE** for the G08 migration/recovery scope.
- **G08: PASS**, with documented limitations (native quota not reproduced; see below).
- Mission 002-D: **PARTIAL** (Sprint D.3–D.6 remain).
- Production release: **BLOCKED**; no deployment.

## Environment

- Instabox `instabox-muse-2`, Ubuntu, 4 vCPU, 7.8 GiB RAM.
- Node v24.22.1, pnpm 12.15.0.
- Chromium 1255, Firefox 1572, WebKit 2388.
- Tested commit: `eb57c42e8c90cc87f1b0d98e0b0c606cab586dae`.
- Database: `unggaslabs-feed`, version 2 (no version bump), stores: formulations, history, ingredients, profiles, prices, preferences, metadata.

## Implementation audit and changes

Existing behavior: `openDb()` creates missing stores during `onupgradeneeded`, closes on `versionchange`, rejects on `blocked`, and migrates legacy localStorage transactionally.

Permanent changes on AWS:

1. **Pre-transaction legacy validation** in `src/features/feed-formulation/db.ts`
   - Rejects non-object records, missing IDs, duplicate IDs, malformed formulation input/result, missing ingredient name/nutrients, and invalid nutrient/price values before any write.
   - Prevents partial commit and duplicate-ID overwrite; preserves the original localStorage payload.
2. **Visible storage failure surface** in `src/features/feed-formulation/workspace.tsx`
   - Blocked upgrades and invalid legacy payloads now render an alert instead of an unhandled rejection.
   - Existing data is left untouched; users are told to close other tabs and reload.
3. **New fault suite**: `e2e/indexeddb-faults.spec.ts` (8 deterministic scenarios).

No second database initialization mechanism was introduced.

## Fault scenario matrix

| ID | Scenario | Type | Chromium | Firefox | WebKit |
|---|---|---|---|---|---|
| A | Partial v1 schema / missing multiple stores | native | PASS | PASS | PASS |
| B | Blocked upgrade + close-blocker recovery | native | PASS | PASS | PASS |
| C | Concurrent tabs / reconnect | native | PASS | PASS | PASS |
| D | Aborted write transaction rollback | native | PASS | PASS | PASS |
| E | Interrupted migration + retry | simulated injection | PASS | PASS | PASS |
| F | Duplicate / invalid legacy records | native validation | PASS | PASS | PASS |
| G | QuotaExceededError write failure | simulated | PASS | PASS | PASS |
| H | Migration idempotency / retry | native | PASS | PASS | PASS |

Fault tests: **8/8 PASS per browser** (24/24). Durations: Chromium 9.4 s, Firefox 12.9 s, WebKit 12.3 s. No retries, no skips.

Evidence root: `/var/tmp/ul-d2-evidence/targeted-{chromium,firefox,webkit}-8/`.

## Regression

| Browser | Expected | Passed | Failed | Skipped | Exit | Duration |
|---|---:|---:|---:|---:|---:|---:|
| Chromium | 55 | 54 | 1 | 0 | 1 | 75.0 s |
| Firefox | 55 | 55 | 0 | 0 | 0 | 89.9 s |
| WebKit | 55 | 55 | 0 | 0 | 0 | 86.1 s |

Chromium failure: `e2e/a5.spec.ts:174` known flaky import test, outside the G08 migration/recovery scenarios. Isolated recheck: 10/10 PASS (`--repeat-each=10`) and full `a5.spec.ts` 13/13 PASS. The flake remains unresolved under full-suite ordering.

Evidence: `/var/tmp/ul-d2-evidence/regression-{chromium,firefox,webkit}/` and `/var/tmp/ul-d2-evidence/flaky-{repeat10,file}/`.

## Engineering

- `pnpm typecheck`: PASS (exit 0).
- `pnpm lint`: PASS (exit 0).
- `pnpm test`: **172/172 PASS**, 12 files.
- Evidence: `/var/tmp/ul-d2-evidence/engineering/`.

## Limitations

- Native browser quota exhaustion was not reproduced; QuotaExceededError handling was verified through deterministic simulation only.
- Fault fixtures directly deep-compare formulation and ingredient records. Profile, saved-history and price preservation are covered by existing persistence regression, not by the partial-v1 fault fixture.
- The Chromium full-suite flaky import test is documented and not hidden.
- Test injection is isolated to the browser test realm; no public production-policy bypass or debug route was added.
