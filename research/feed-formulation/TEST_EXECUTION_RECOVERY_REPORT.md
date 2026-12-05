# Test Execution Recovery Report — Sprint D.1

## Status

- Sprint D.1: **COMPLETE** (reliable execution and recoverable evidence achieved).
- Mission 002-D: **PARTIAL** (other functional gates remain outside this sprint).
- Production release: **BLOCKED**.
- Production deployment: **not performed**.

## Environment

| Item | Value |
|---|---|
| AWS | Ubuntu, ~1.9 GiB RAM, live `unggaslabs.service` active, `unggaslabs.tech` HTTP 200 |
| Instabox | `instabox-muse-2`, Ubuntu, 4 vCPU, ~7.8 GiB RAM |
| Node / pnpm | v24.22.1 / 12.15.0 |
| Browsers | Chromium 1255, Firefox 1572, WebKit 2388 |
| Tested commit | `f3cdff99236f6ee417059a721f24e7677ccc19d9` |
| Test date | 2026-12-05 UTC |
| Repository | `/var/tmp/ul-test-20261205` on Instabox |

## Storage

- `/` 16 GB, 6.8 GB used, **8.1 GB available** (46%).
- `/data` 20 GB, 19.7 GB used, **289 MB available** (99%).
- Root inodes: 11% used.
- Test clone and artifacts are on `/` (`/var/tmp`), browser binaries on `/data`.
- No storage exhaustion was observed during smoke, full batches, or repeat runs.
- No destructive cleanup was performed; `/data` remains at 99%.

## Infrastructure Diagnosis

- An orphan `pnpm exec next start -H 127.0.0.1 -p 3106` process (PID 261601, child 261618) from an earlier run was found and terminated.
- Port 3100 had no listener before the bounded batches.
- No Playwright processes remained before execution.
- Available RAM before execution: ~6.3 GiB.
- `ulimit -n`: 1024; no file-descriptor failure observed.
- **Root cause of the earlier opaque full-suite hang was not conclusively established.** Evidence points to background-job/process handling rather than a test failure: every test passes in bounded foreground batches on the same commit.
- The orphan on port 3106 was unrelated to port 3100 but removed to eliminate ambiguity.

## Execution Strategy

- Bounded foreground batches, one browser per run.
- `--workers=1 --retries=0`.
- `timeout --signal=TERM --kill-after=30s 540` per batch.
- Unique evidence directory per batch: start time, commit, status, command, execution log, exit code, end time, JSON report, HTML report.
- Playwright `webServer` built and started the isolated E2E server (`NEXT_PUBLIC_E2E_FIXTURES=1`) successfully for every batch.
- No stale test server was reused; no live production service was used.

## Results

| Browser | Expected | Executed | Passed | Failed | Skipped | Flaky | Exit | Duration |
|---|---:|---:|---:|---:|---:|---:|---:|---:|
| Chromium | 47 | 47 | 47 | 0 | 0 | 0 | 0 | 53.8 s |
| Firefox | 47 | 47 | 47 | 0 | 0 | 0 | 0 | 85.1 s |
| WebKit | 47 | 47 | 47 | 0 | 0 | 0 | 0 | 76.8 s |
| **Total** | **141** | **141** | **141** | **0** | **0** | **0** | **0** | — |

Controlled smoke (`e2e/smoke.spec.ts:3`): 1/1 PASS in each browser.

Flaky import test (`e2e/a5.spec.ts:174`, Chromium, `--repeat-each=10`): **10/10 PASS**, 0 flaky, 0 retries, 16.2 s.

## Reconciliation

- Inventory: **141 tests in 9 files**, 47 per browser.
- `E2E_EXECUTION_MANIFEST.json` contains 141 per-test rows: 47 Chromium, 47 Firefox, 47 WebKit.
- All rows: same commit `f3cdff9…`, status `passed`, retry `0`.
- No duplicate or missing rows; no cross-commit mixing.
- 0 failed, 0 skipped, 0 flaky, 0 retries.

## Evidence Paths

Instabox:

- `/var/tmp/ul-d1-evidence/inventory.log`
- `/var/tmp/ul-d1-evidence/smoke-{chromium,firefox,webkit}/`
- `/var/tmp/ul-d1-evidence/full-{chromium,firefox,webkit}/`
- `/var/tmp/ul-d1-evidence/flaky-repeat10/`

AWS:

- `research/feed-formulation/E2E_EXECUTION_MANIFEST.json`
- `research/feed-formulation/TEST_EXECUTION_RECOVERY_REPORT.md`
- `research/feed-formulation/FLAKY_IMPORT_INVESTIGATION.md`

Each batch directory contains `start.txt`, `end.txt`, `commit.txt`, `command.txt`, `execution.log`, `exit-code.txt`, `results.json`, and `html/`.

## Limitations

- The earlier opaque background job never produced a log/exit file; its exact failure mode remains unconfirmed.
- `/data` is at 99%; large builds must continue to use `/var/tmp` on `/`.
- Clipboard write permission in Playwright is Chromium-only; Firefox/WebKit limitation is documented in the E2E test.
- Full-suite reliability is established through independent per-browser batches, not one combined 141-test invocation. Coverage is complete and reconciled on the same commit.
