# K8 — Lighthouse (Product 004, revision 29af60f)

Date: 2026-12-06 (UTC). Host: InstaBox muse-2 (4 vCPU, 7 GB RAM). Target: isolated prod
build on `127.0.0.1:3200` (loopback only). Runner: `npx lighthouse` (fetched on muse-2;
no repo dependency added), Chrome = Playwright Chromium 1255
(`CHROME_PATH=/data/home/.cache/ms-playwright/chromium-1255/chrome-linux64/chrome`),
`--chrome-flags="--headless=new --no-sandbox"`, DISPLAY :1.

| Route | Preset | Performance | Accessibility | Best practices | SEO |
|-------|--------|-------------|---------------|----------------|-----|
| /egg-quality | desktop | **100** | 100 | 96 | 100 |
| /egg-quality | mobile | **100** | 100 | 96 | 100 |
| /egg-quality/projects | desktop | **100** | 100 | 92 | 100 |
| /egg-quality/projects | mobile | **100** | 100 | 92 | 100 |
| /egg-quality/projects/<id> (workspace) | desktop | **76** | 100 | 92 | 100 |
| /egg-quality/projects/<id> (workspace) | mobile | **69** | 100 | 92 | 100 |

## Notes, recorded honestly

- The workspace runs used the persistent profile holding seeded IDB state (a workspace
  route needs per-browser IndexedDB data; LH's default isolated profile sees none).
  The workspace Performance score (76 desktop / 69 mobile) reflects the client-side
  hydration/render of the workspace shell in LH's synthetic environment.
- Scores are observed values, not targets; nothing was tuned to chase 100.
- The reports also carry an `agentic-browsing` category (52–100) in this Lighthouse
  version; raw values are in the JSON files. Not interpreted by QA.
