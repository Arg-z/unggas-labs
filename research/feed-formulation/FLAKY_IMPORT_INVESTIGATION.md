# Flaky Import Investigation — Sprint D.1

## Target

`e2e/a5.spec.ts:174`

`imports CSV and XLSX, labels data unverified, and persists after reload`

## Prior Observation

- Failed once during the complete Chromium suite on baseline `51b3ae4`.
- Passed when rerun in isolation (5.4 s).
- The failure produced no reproducible application error and was not accompanied by a permanent source defect.

## Current Verification

Environment: Instabox `instabox-muse-2`, 4 vCPU, 7.8 GiB RAM, Chromium 1255, commit `f3cdff99236f6ee417059a721f24e7677ccc19d9`.

| Execution | Result |
|---|---|
| Full Chromium batch `--project=chromium --workers=1 --retries=0` | PASS (batch 47/47) |
| Isolated `--repeat-each=10` | **10/10 PASS**, 0 flaky, 0 retries, 16.2 s |
| Total consecutive passes in this run | 11 (10 repeats + full-batch inclusion) |

Command:

```bash
pnpm exec playwright test e2e/a5.spec.ts:174 \
  --project=chromium --workers=1 --retries=0 --repeat-each=10
```

Evidence: `/var/tmp/ul-d1-evidence/flaky-repeat10/` (`execution.log`, `results.json`, `exit-code.txt`; exit 0).

## Areas Inspected

- IndexedDB initialization and database readiness.
- Workspace hydration after navigation.
- File input readiness for CSV and XLSX uploads.
- CSV parsing and XLSX parsing paths.
- Persistence transaction completion after import.
- Browser-context isolation between tests.
- Fixture collisions and stored custom-ingredient state.
- Upload synchronization and React state transitions.
- Resource contention and server lifecycle.

## Outcome

- The failure did **not** reproduce under isolated repetition or under the full Chromium batch on the tested commit.
- No permanent application or test change was made; no sleeps, retries, skips, or weakened assertions were introduced.
- **Root cause is not confirmed.** A prior ordering/environment interaction remains possible, but the available evidence does not justify claiming a permanent fix.

## Limitation

The earlier full-suite failure occurred on a different commit (`51b3ae4`) and could not be reproduced on `f3cdff9`. The test is currently stable in the recorded scope, but this is observed stability, not proof that the historical failure can never recur. Continued regression monitoring is required.

## Evidence

- Instabox: `/var/tmp/ul-d1-evidence/flaky-repeat10/`
- Manifest row evidence: `research/feed-formulation/E2E_EXECUTION_MANIFEST.json`
