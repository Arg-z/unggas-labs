# Browser Runtime Report — Mission 002-A4

Environment: Ubuntu 24.04.5, Node v22.23.4, pnpm 12.26.0, 1.9 GiB RAM, 31 GB free. Playwright 1.65.2; Chromium, Firefox and WebKit installed with `playwright install --with-deps`.

Production build passed. `next start` on 127.0.0.1:3100 returned HTTP 200 for `/`, `/calculators`, `/calculators/feed-conversion-ratio` and `/feed-formulation/workspace`. CSP header present. No uncaught page errors on the audited routes.

E2E: 39 passed, 0 failed, 0 skipped (13 tests × 3 projects, 2.5 min). Evidence: `test-results/html`, `test-results/results.json`, `/tmp/a4-e2e3.log` on the server.
