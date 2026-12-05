# Cross-Browser Verification Report

| Suite | Chromium | Firefox | WebKit |
|---|---|---|---|
| Backup integrity (full file) | 20/20 PASS | NOT_RUN | NOT_RUN |
| DB v2→v3 migration + 320/390 overflow smoke | 3/3 PASS | 3/3 PASS | 3/3 PASS |
| 8 viewport widths × 5 pages | 8/8 PASS (40 page checks) | NOT_RUN | NOT_RUN |
| Full Playwright inventory | NOT_RUN | NOT_RUN | NOT_RUN |

Instabox hosts were offline (`instabox-abx` last seen 8d, `instabox-anu` 26d); full three-browser execution was therefore not possible. One Chromium test-isolation defect (seed opened IndexedDB v2 after the app opened v3) and one 768px navigation overflow were corrected before the passing runs. No failures are hidden.
