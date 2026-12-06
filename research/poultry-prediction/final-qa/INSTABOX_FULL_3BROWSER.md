# Instabox Full Three-Browser Run

**Revision:** `d61560c`  
**VM:** instabox `muse-2` (4 vCPU, 8 GiB)  
**Command:** `npx playwright test --workers=1 --retries=0 --reporter=list`  
**Browser projects:** Chromium, Firefox, WebKit

## Focused Product 003 run

`e2e/product003-final-qa.spec.ts` — **12/12 PASS** across the three browsers (4 tests × 3). Duration 24.2s. Log: `/data/home/p3-final-qa-3browser.log`.

## Full inventory

- **273 passed**
- **3 failed**
- Duration: **7.1 minutes**
- Exit status: non-zero (3 failures)
- Log: `/data/home/p3-full-3browser.log`
- Failure traces: `/data/home/unggas-p3/test-results/product002-viewports-pages-aa0e2-in-the-viewport-at-1024x768-<project>/`

All three failures are the same assertion:

`e2e/product002-viewports.spec.ts:22` — “pages stay within the viewport at 1024x768”, path `/`:

```
Expected overflow <= 1
Received 18
```

The failure reproduced identically in Chromium, Firefox and WebKit. This is a confirmed 18 px horizontal overflow on the product home page at 1024 px; it must be corrected before Phase I can pass. The focused Product 003 workflow run does not establish full-inventory acceptance.

No production deploy, restart, `main` merge or Python backend was performed.

## Correction rerun — 571b9a4

Root cause: at the `lg` breakpoint the full navigation and right controls exceeded the 1024 px header container by 18 px. `src/components/site-header.tsx` now shows the full nav only at `xl` and the menu below it. No global overflow clipping was added.

- Viewport spec, all three browsers: **24/24 PASS**.
- Full Playwright inventory: **276/276 PASS**, one worker, zero retries, 14.9 min.
- Log: `/data/home/p3-full-3browser-571b9a4.log`.
- Product 003 focused: 12/12 PASS.
