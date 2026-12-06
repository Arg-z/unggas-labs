# Product 004 — E2E Run 1 (K3, Playwright, 3 browsers, InstaBox muse-2)

Date (UTC): 2026-12-06 12:06–12:21Z (run duration 14.6 min). Host: InstaBox `muse-2`. Identity: verified (bare check; no account identifiers recorded). Revision: `987d8bb`.

## Command and job

```bash
pnpm test:e2e   # = playwright test; config: testDir ./e2e, 3 projects chromium/firefox/webkit,
                # workers 1, retries 0, baseURL http://127.0.0.1:3100,
                # webServer: NEXT_DIST_DIR=.next-dev NEXT_PUBLIC_E2E_FIXTURES=1 pnpm build && next start -p 3100
```

Job ID: `29bf3a3c` (instabox exec --background; process exit code of `pnpm test:e2e` = **1**, recorded via `E2E_EXIT_CODE:1` in the job output). Playwright 1.65.2; browser engines chromium-1255, firefox-1572, webkit-2388 from `~/.cache/ms-playwright`.

## Totals (from test-results/results.json, written by the configured JSON reporter)

`{"expected": 285, "unexpected": 39, "flaky": 0, "skipped": 0, "duration": 878109ms}` — 324 tests total.

| Project  | Passed | Failed | Timed out | Skipped |
|----------|--------|--------|-----------|---------|
| chromium | 95     | 12     | 1         | 0       |
| firefox  | 95     | 12     | 1         | 0       |
| webkit   | 95     | 12     | 1         | 0       |

Identical across browsers. **All 39 unexpected results are in `e2e/egg-quality.spec.ts`** (13 of its 16 tests × 3 browsers). Every existing Product 001–003 suite passed on all three browsers (smoke, calculators, a5, backup-integrity, indexeddb-faults, persistence, runtime, profiles, prediction-dataset, prediction-workspace, price-apply, history-immutability, product002-*, product003-final-qa, formulation-roundtrip). The 3 egg-quality tests that passed on all browsers: home navigation, both themes, Product 001–003 smoke.

## The Web Worker verdict (the question this run had to answer)

**The K3 runtime assertion never executed** — the batch test (`recomputes the series in a real Web Worker and matches the synthetic fixture values`) failed in its setup helper on all three browsers before reaching the "Computed in a Web Worker" assertion. Runtime answer obtained instead by direct inspection + a one-off Chromium probe against the same build (no repo changes; probe script in `/tmp/eq-worker-probe.mjs`):

1. **Build output at `987d8bb`:** `.next/static/media/egg-quality.worker.0t2j0x0kwrepo.ts` exists (1,134 bytes) and is the **raw TypeScript source** (`import { runBatchJob } from "@/lib/egg-quality/worker-protocol"; …` — unresolved aliases). No compiled worker chunk exists anywhere in `.next/static/chunks` (a search for `runBatchJob`/`BatchComputeRequest` across compiled chunks returns nothing). The referencing chunk is `.next/static/chunks/0w3lmc-nqa4f6.js`. The same defect pattern persists for the pre-existing `optimization.worker.*.ts` and `prediction.worker.*.ts` assets.
2. **Runtime probe (chromium, page on the real server on 3100):**

```json
{
 "url": "http://127.0.0.1:3100/_next/static/media/egg-quality.worker.0t2j0x0kwrepo.ts",
 "contentType": "video/mp2t",
 "startsWithTsSource": true,
 "workerOutcome": "onerror: unknown error"
}
```

The asset is served as `video/mp2t` (Next.js treats `.ts` as an MPEG transport stream media file) and `new Worker(url, { type: "module" })` fires `onerror` immediately. Conclusion, quoted: **the egg-quality batch panel would report the fallback — "The Web Worker was unavailable, so the synchronous engine ran." — never "Computed in a Web Worker."** The `new Worker(new URL(..., import.meta.url), { type: "module" })` pattern in `worker-client.ts` resolves to the media asset, so the worker cannot start in any browser at this revision; A12's real-worker path is not delivered by the production build despite the 7609a71 "worker bundling" fix commit.

## Failures verbatim (root cause: the spec's own locators — QA-side, not product code)

Dominant class — **strict mode violations** from non-exact cell-name matching in the spec's helpers (`addFlock`, `addTreatment`, `addSample` and the follow-on assertions). Example (identical on all three browsers):

```
### chromium | creates a project with flock, treatment and sample records | failed
Error: expect(locator).toBeVisible() failed

Locator: locator('#eq-groups').getByRole('cell', { name: 'SYN flock 1' })
Expected: visible
Error: strict mode violation: locator('#eq-groups').getByRole('cell', { name: 'SYN flock 1' }) resolved to 2 elements:
    1) <td …>SYN flock 1</td> aka getByRole('cell', { name: 'SYN flock 1', exact: true })
    2) <td …>…</td> aka getByRole('cell', { name: 'Delete: SYN flock' })

Call log:
  - Expect "toBeVisible" locator('#eq-groups').getByRole('cell', { name: 'SYN flock 1' }) with timeout 15000ms
```

```
### chromium | rejects impossible values, accepts unusual values, and a blank stays missing | failed
Locator: locator('#eq-samples').getByRole('cell', { name: 'SYN-SAMPLE-A' })
Error: strict mode violation: … resolved to 2 elements:
    1) <td …>…</td> aka getByRole('cell', { name: 'SYN-SAMPLE-A 2026-' })
    2) <td …>…</td> aka getByRole('cell', { name: 'Measurement entry: SYN-SAMPLE' })
```

The same violation pattern (`#eq-samples` label cell vs the "Measurement entry: …" button cell) is the recorded failure for: imports a CSV…, imports JSON…, recomputes the series…, creates an immutable dataset version snapshot, statistics panel…, report contains every A14 section…, export controls download CSV and JSON…, backup and restore round-trip…, records persist across a reload, egg-quality pages do not overflow horizontally at 320 px.

```
### chromium | renders the product in both locales | timedOut
Error: Test timeout of 90000ms exceeded.
```
(Spec defect: the switch-back click targets `aria-label "Ganti ke Bahasa Indonesia"`, but that label exists only when the UI is in English; in the Indonesian locale the toggle's aria-label is "Switch to English", so the click waited until the test timeout.)

**Required spec fixes (for whoever owns `e2e/egg-quality.spec.ts`; QA did not touch it this session — write scope `research/egg-quality/final-qa/**` only):**
1. Use exact matching: `getByText(label, { exact: true })` for flock/treatment/sample rows (the label cell embeds a date span; the action cell embeds the label in its aria-label).
2. Locale test: click `aria-label "Switch to English"` while in the `id` locale.
3. Minor: "Row errors" appears both as a preview column header and in the result block — use `.first()` or scope; the snapshot assertion should target "Latest version: v1" / the saved-hash line.
4. The product-side findings that the suite did reach are real and are recorded in dev-run-4.md context: none — all 001–003 surfaces green.

## Artifacts

- HTML report: `/data/home/unggas-labs/playwright-report/index.html` (on muse-2; not copied into the repo).
- JSON report: `/data/home/unggas-labs/test-results/results.json` (on muse-2); per-failure traces retained per the config (`trace: retain-on-failure`, `screenshot: only-on-failure`).
- Job log: instabox job `29bf3a3c` on muse-2 (tail retained by the job-log store: `285 passed (14.6m)`, `E2E_EXIT_CODE:1`).

## Hygiene

The temporary `next start -p 3100` probe server (job `02c01a01`) was stopped (`exited(143)`); post-run `ss -tlnp` on muse-2: **no listeners on 3000/3100/3200/3300**; 0 browser processes; all jobs exited.

## Verdict

Product 001–003 regression: GREEN on all three browsers (276 tests each incl. smoke). Product 004 K3: NOT RUN to completion — 13 of 16 tests blocked by spec-side locator defects (strict-mode violations + one wrong-locale aria-label), recorded verbatim; the suite needs the exact-matching fixes above before the next run. The worker question is answered at build + runtime-probe level: the batch worker is a raw `.ts` media asset served as `video/mp2t` that fails to start — the panel reports the fallback, not the real Web Worker (A12 still not delivered at `987d8bb`).
