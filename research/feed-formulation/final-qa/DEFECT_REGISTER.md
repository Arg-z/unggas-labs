# Defect Register — Final QA

| ID | Severity | Defect | Revision | Status |
|---|---|---|---|---|
| FQ-01 | CRITICAL | Live production JS chunks return HTTP 500; process/disk artifact mismatch | live `e289c38` | OPEN — requires authorized recovery |
| FQ-02 | HIGH | XLSX import could not guarantee bounded pre-inflate decompression | `bfb11cf` | MITIGATED — import disabled; export retained |
| FQ-03 | MEDIUM | 768px desktop nav overflowed by 176px | QA tree | FIXED — desktop nav breakpoint moved to `lg` |
| FQ-04 | MEDIUM | 320px workspace select forced 296px inside a 246px field | QA tree | FIXED — full-width/min-w-0 controls |
| FQ-05 | LOW | Backup E2E seed opened IndexedDB v2 after app opened v3 | QA tree | FIXED — seed uses v3 and creates indexes |
| FQ-06 | LOW | KaTeX prototype-pollution advisory; uuid/glob moderate advisories | lockfile | OPEN — no high/critical; dependency review in Final QA |

No failures were removed or assertions weakened. E2E seed correction reflects the schema v3 migration.
