# IndexedDB Data Integrity Report — Sprint D.2

## Scope

Data-integrity verification for IndexedDB migration, failure, rollback and retry workflows on commit `eb57c42e8c90cc87f1b0d98e0b0c606cab586dae`.

Environment: Instabox `instabox-muse-2`, 4 vCPU, 7.8 GiB RAM, Chromium 1255, Firefox 1572, WebKit 2388.

## Directly verified under fault conditions

The partial-v1 recovery fixture deep-compares:

- Ingredient identity (`id`, name, category).
- Nutrient coefficients (`me`, `cp`, `lys`).
- Canonical nutrient definition metadata (`nutrientDefinitionsV2`).
- Legacy ambiguous ME remains **`energy_me_unspecified`**; no conversion to AMEn.
- Verification status remains `unverified`.
- License status remains `LICENSE_UNRESOLVED`.
- Production eligibility is not granted.
- Dataset/source provenance fields remain unchanged.
- Formulation identity, serialized input and result remain deep-equal.
- Existing records survive upgrade, blocked-upgrade recovery, concurrent access, aborted writes and retry.

## Transaction and migration integrity

| Workflow | Observed integrity result |
|---|---|
| Partial v1 → v2 upgrade | Existing formulation/ingredient preserved deep-equal; all missing stores created |
| Blocked upgrade | Blocker data intact; no deletion; recovery after close/reload |
| Concurrent tabs | Independent records readable/writable; closing one tab does not corrupt the other |
| Aborted write | Update rolled back; created record absent; later commit succeeded |
| Interrupted migration | Zero partial records; localStorage preserved; retry produced exactly one copy |
| Duplicate legacy IDs | Migration aborted before writes; no overwrite; localStorage preserved |
| Invalid legacy ingredient values | Migration aborted before writes; no partial records |
| Simulated QuotaExceededError | Save failed with visible error; later valid save succeeded; no false success |
| Migration idempotency | Repeated reload kept 1 formulation / 1 ingredient; no duplication |

## Scope distinction

- Profile records, saved formulation history and price history were not seeded in the partial-v1 fault fixture. Their persistence is covered by the existing profile/persistence/history/price regression suite, which passed in Firefox and WebKit and passed 54/55 in Chromium (one unrelated flaky import test).
- Fault injection is test-only and isolated to the browser realm. No production-policy bypass, debug route or public test hook was added.
- Native browser quota exhaustion was not reproduced. The QuotaExceededError result is explicitly **simulated**, not native.

## Result

Data preservation and rollback behavior passed the executed G08 fault matrix in Chromium, Firefox and WebKit. The remaining limitations are documented above and do not silently weaken scientific validation or production eligibility.

Evidence: `/var/tmp/ul-d2-evidence/targeted-{chromium,firefox,webkit}-8/`, `/var/tmp/ul-d2-evidence/regression-{chromium,firefox,webkit}/`, `/var/tmp/ul-d2-evidence/engineering/`.
