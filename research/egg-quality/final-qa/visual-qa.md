# K4 — GUI visual QA (Product 004, revision 29af60f)

Date: 2026-12-06 (UTC). Host: InstaBox muse-2; isolated production build of 29af60f
served by `next start -H 127.0.0.1 -p 3200` (loopback only, never live production).
Driver: headed Chromium on DISPLAY=:1 (Xvnc), disposable browser context, Playwright
1.65.2. Probe script: `/data/home/eq419-visual-evidence/k4-visual.mjs`; run log
`k4-run.log`, machine results `k4/k4-results.json`. All data synthetic
(SYNTHETIC FIXTURE labels); fixed clock 2026-06-15T08:30Z for stable stamps.

Not performed (honest scope statement): physical-device testing and manual screen-reader
testing. This was desktop-browser emulation only.

## Seeded workspace (via real UI flows)

Project `SYNTHETIC FIXTURE — K4 visual project`; flock + treatment; sample
`SYN-SAMPLE-A (synthetic fixture)` with a full base-egg observation (SI = 78.9474 %,
HU = 89.4133, shell % = 10); sample `SYN-SAMPLE-B (no flock)` with a partial observation
(blank stays missing); batch compute through the real Web Worker
(`Computed in a Web Worker · 26 derived rows`, rows saved); import preview with the
formula-injection + negative rows in the rejected state. Report route reached through
the workspace `Report` link: `/egg-quality/projects/<id>/report`.

## What was inspected — 39 screenshots in `/data/home/eq419-visual-evidence/k4/`

- Desktop 1920×1080, full matrix: routes × {light, dark} × {en, id}:
  `1920-{overview,projects,workspace,report,backup,limitations}-{light,dark}-{en,id}.png`
  (24 shots; report = `/egg-quality/projects/<id>/report`).
- Mobile 375×812, en: overview / workspace / backup in light+dark, plus the report page
  (`375-report-light-en.png`) (7 shots).
- Mobile 320×568, en: overview / workspace in light+dark (4 shots).
- States (3 shots): `state-empty-workspace-light-en.png` (fresh project, empty panels),
  `state-notfound-light-en.png` (nonexistent project id), `state-import-rejected-light-en.png`
  (import panel with formula-injection and negative-weight rows reported per row).

Every screenshot step recorded a page-overflow measurement (documentElement scrollWidth
vs innerWidth); all recorded values are in `k4/k4-results.json`.

## Defects found

**V1 (open, product-side): report page horizontal overflow at mobile width.**
`375-report-light-en.png` measured scrollWidth 493 px vs 375 px viewport. A follow-up
probe (`k4-followup.mjs`) on a fresh 375×812 context against a populated report found
`document.documentElement.scrollWidth = 493` (and element rects reaching right = 674):
the report's measurement tables carry `min-w-[40rem]` / `min-w-[32rem]` classes that push
the page wider than the viewport instead of scrolling inside their own container. The
existing E2E overflow test does not cover the report route (it checks overview,
/projects and the workspace only), so this was never caught. Reproducible: fresh context,
375 px, report route with ≥1 observation. Note: the same page measured 0 overflow when
the viewport was resized after load at 1280 (K5 matrix) — the overflow is reproducible
on fresh mobile-sized loads of a populated report. A new E2E test covering the report
route at five widths has been added to `e2e/egg-quality.spec.ts` and is expected red
until the layout is fixed.

**Minor observation (not a failure):** one console 404 resource event was captured on
`/egg-quality/projects` during the sweep. It was not reproducible on a clean load of that
route in a follow-up probe (0 requests failed). Recorded in `k4/k4-results.json`
(consoleIssues). Benign; origin not identified.

Everything else inspected (both themes, both locales, all routes, empty / not-found /
rejected-import states) showed no layout breakage, no unreadable text, and no missing
content in the screenshots.
