# Defect Register — Mission 002-A6

| Test | Browser | Class | Cause | Fix | Evidence |
|---|---|---|---|---|---|
| runtime FCR / smoke FCR | all | TEST_HARNESS_DEFECT | selector assumed input nested in label; WebKit result timing | example-values path + visible label filter + blur | 3 browsers pass |
| calculator route coverage | Chromium/Firefox/WebKit | BROWSER_COMPATIBILITY_DEFECT + TEST_HARNESS_DEFECT | sampled pages had no `input`; WebKit reported Next RSC prefetch access-control messages | assert rendered heading/main; isolate known RSC-prefetch messages; route HTTP checks remain | 75/75 pass |
| IndexedDB migration (2 tests) | all | TEST_HARNESS_DEFECT | test opened/seeded IndexedDB before application schema initialization | wait for rendered ingredient selection before DB work; remove `test.fixme` | migration tests pass |
| WebKit CSV/XLSX import | WebKit | TEST_HARNESS_DEFECT | prior run raced workspace hydration | current suite passes with readiness waits | WebKit import PASS |

No application defect was found in scientific validation or solver execution. No test was removed to improve pass rate; one duplicate conditional runtime test was replaced by the stronger A5 scientific matrix.
