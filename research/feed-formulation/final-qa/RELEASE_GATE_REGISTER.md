# Release Gate Register — Product 002

Known gates from `RELEASE_GATE_STATUS.json` reconciled with this QA:
| Gate | Status | Evidence |
|---|---|---|
| G01 data provenance | FAIL | 0 production-eligible ingredients |
| G02 licensing | FAIL | 0 eligible records |
| G03 production eligibility | FAIL | enforced at 0/0 |
| G04 scientific review | FAIL | no expert sign-off |
| G07 backup/recovery | PARTIAL | Chromium 20/20; Firefox/WebKit NOT_RUN |
| G08 IndexedDB faults | PARTIAL | migration/rollback targeted only |
| G09 persistence | PARTIAL | unit + targeted browser |
| G10 import/export | PARTIAL | XLSX import disabled |
| G14 build | PASS | isolated build PASS |
| G17 mobile | PARTIAL | Chromium viewports + 3-browser smoke |
| G18 accessibility | PARTIAL | automated viewport only; manual NOT_RUN |
| G19 security headers | PASS | CSP etc. present |
| G20 scientific validation | PASS (engineering) | trust normalization tests |
| G21 import security | PASS (engineering) | URL/CSV/import tests; XLSX import disabled |
| G23 scientific release | FAIL | unresolved |
| G05, G06, G11–G13, G15, G16, G22, G24, G25 | NOT_RUN | no executable definition/evidence in repository |

Overall: **BLOCKED_NOT_READY**.
