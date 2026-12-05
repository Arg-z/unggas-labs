# IndexedDB Migration Verification Report — Sprint D.2

## Scope

Verified migration and recovery behavior for `unggaslabs-feed` version 2 on commit `eb57c42e8c90cc87f1b0d98e0b0c606cab586dae`.

Environment: Instabox `instabox-muse-2`, 4 vCPU, 7.8 GiB RAM, Node v24.22.1, pnpm 12.15.0, Chromium 1255, Firefox 1572, WebKit 2388.

## Verified workflows

### Partial v1 schema recovery

Seeded a v1 database with only `formulations` and `ingredients`, populated with a valid formulation and a custom ingredient containing `scientific.nutrientDefinitionsV2.me = energy_me_unspecified`.

Observed on app launch:

- Upgrade to v2 created `history`, `profiles`, `prices`, `preferences`, and `metadata`.
- Existing formulation and ingredient were preserved and deep-equal to the seeded records.
- Scientific metadata, verification status, license status, nutrient values and the unspecified ME definition remained unchanged.
- Subsequent application reads worked.

Result: **PASS in Chromium, Firefox, WebKit**.

### Blocked upgrade

A second tab held a native v1 connection open. The workspace open request was blocked and surfaced as an alert. The blocker's count remained 1. Closing the blocker and reloading allowed the v2 upgrade to complete and the seeded formulation to survive.

Result: **PASS in all three browsers**.

### Interrupted migration

Injected a `DOMException` into `IDBObjectStore.put` for the formulations store during a legacy migration. The migration failed with an observable alert, committed zero records, and left the original `ul-ff-saved` localStorage payload intact. Clearing the flag and reloading retried successfully; a second reload did not duplicate records (1 formulation, 1 ingredient).

Result: **PASS in all three browsers**.

### Invalid and duplicate legacy records

- Duplicate formulation IDs abort before writes; DB remains empty; localStorage is preserved.
- Invalid ingredient nutrient values abort before writes; no partial ingredient/formulation records.
- Existing invalid-JSON coverage remains in `e2e/a5.spec.ts`.

Result: **PASS in all three browsers**.

### Idempotency

Existing migration tests verify a second reload does not duplicate records. The interrupted-migration retry test adds an explicit failure → retry → reload sequence with stable counts and deep-equal records.

Result: **PASS in all three browsers**.

## Test commands

```bash
pnpm exec playwright test e2e/indexeddb-faults.spec.ts \
  --project=<chromium|firefox|webkit> --workers=1 --retries=0
```

Each batch was bounded by `timeout --signal=TERM --kill-after=30s 540`, with start/end timestamps, commit, command, execution log, exit code, JSON report and HTML report stored in `/var/tmp/ul-d2-evidence/targeted-<browser>-8/`.

## Regression note

Full regression on the same commit:

- Chromium 54/55 (one known flaky import test, `a5.spec.ts:174`).
- Firefox 55/55.
- WebKit 55/55.

The flaky test is outside the migration/recovery scenario set. Isolated `--repeat-each=10` was 10/10 PASS and full `a5.spec.ts` was 13/13 PASS. It remains an unresolved full-suite ordering/resource flake, documented rather than hidden.

## Limitations

- Migration transaction interruption was simulated through test-only browser fault injection, not a native browser failure.
- Native storage quota exhaustion was not reproduced; see the recovery report for the simulated QuotaExceededError result.
- No database version bump or destructive migration was introduced.
