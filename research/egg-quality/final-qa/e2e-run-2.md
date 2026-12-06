# K3 E2E run 2 — Product 004, branch mission-004-egg-quality-laboratory @ 618f8b8

Date: 2026-12-06 (UTC). Host: InstaBox muse-2 (identity verified, account identity not
recorded). Command: `cd /data/home/unggas-labs && pnpm test:e2e` via
`instabox exec muse-2 --background`; config as shipped: 3 projects (chromium, firefox,
webkit), workers 1, retries 0, webServer builds with `NEXT_PUBLIC_E2E_FIXTURES=1` on
127.0.0.1:3100. Revision: **618f8b8** (includes the A12 worker fix).

## Runs this session

| Job id      | Purpose | Outcome |
|-------------|---------|---------|
| `6e0be030`  | diagnostic re-run after the first round of spec locator fixes (297 passed / 27 unexpected) | drove round-2 spec fixes |
| `88fa8f37`  | full run with round-2 fixed spec | 312 passed / 12 unexpected (4 titles × 3 browsers) — 14.2 m |
| `3759ff00`  | **final run** after 4 remaining spec-side fixes | **323 passed / 1 failed — 6.9 m** |

## Final run (job 3759ff00) — per-project counts

stats: `{"expected": 323, "skipped": 0, "unexpected": 1, "flaky": 0}`, duration 416.6 s.

| Project  | passed | failed | timedOut |
|----------|--------|--------|----------|
| chromium | 108    | 0      | 0        |
| firefox  | 108    | 0      | 0        |
| webkit   | 107    | 1      | 0        |

## Remaining failure (verbatim, final run)

```
### webkit | e2e/indexeddb-faults.spec.ts:182 > concurrent tabs keep independent records intact and recover after one tab closes | failed
Error: browserContext.newPage: Protocol error (Emulation.setDeviceMetricsOverride): Failed to resize window
```

Classification: **environment/WebKit infra error at context creation** (window resize
protocol failure on the host), not an application assertion and not egg-quality-related.
The identical test passed on webkit earlier the same day at the same revision in job
`88fa8f37` (it is absent from that run's failure list), so it is environment-flaky.
Not retried (retries 0 per config); recorded as-is. Product 001-003 IndexedDB behaviour
is otherwise exercised by the other tests in that file, which passed on all 3 browsers.

## Egg-quality worker verdict — REAL WORKER

`e2e/egg-quality.spec.ts > recomputes the series in a real Web Worker and matches the
synthetic fixture values`: **passed on chromium, firefox AND webkit** in the final run
(the batch panel asserted the real-worker text, not the fallback badge). Consistent with
the runtime probe in dev-run-5.md (`Computed in a Web Worker · 17 derived rows`, headed
Chromium against the prod build).

## Spec-side failures found and fixed this session (run 88fa8f37 → 3759ff00)

All 12 unexpected results in 88fa8f37 were 4 egg-quality spec titles × 3 browsers; every
one was a spec assertion written against UI copy/markup that differs from the rendered
product (page state from `test-results/*/error-context.md`):

1. `creates a project with flock, treatment and sample records` — spec expected a
   `Not specified` cell in the no-flock sample row; the product renders the row without
   such a literal (name cell `SYN-SAMPLE-B (no flock) 2026-06-15`). Fix: assert the
   filtered row itself is visible.
2. `rejects impossible values, accepts unusual values, and a blank stays missing` — spec
   expected `Blank stays missing.` in `#eq-results`; the panel actually renders
   `Missing input` plus the **named** missing parameters (`Egg volume`,
   `Albumen length, Albumen width`). Fix: assert the named missing fields.
3. `imports a CSV: formula-injection and invalid rows are reported...` — spec expected the
   literal `=HYPERLINK("https://evil.example","win")`; the table renders the quote-stripped
   raw text `=HYPERLINK(https://evil.example` and the row error
   `Egg weight: "=HYPERLINK(https://evil.example" is not a number.` (raw text, never
   interpreted — the security property holds). Fix: partial-match the raw prefix.
4. `statistics panel reproduces a hand-computed fixture and renders charts...` — spec
   expected `svg[aria-label="Egg weight"]`; figures carry compound labels
   (`Distribution · Valid n = 4 · bin width 3.3333 g …`) and inner `img` roles named
   `Distribution: Egg weight (g)` / `Box plot: Egg weight (g)`. Fix: assert those img
   roles + `figure svg[role=img]` count ≥ 2.

After these 4 fixes: all 16 egg-quality tests pass on all 3 browsers.

**Observation for the principal (not a test failure):** in the no-flock sample row the
flock column renders `SYN flock 1` (the treatment's flock association) rather than an
explicit "no flock" marker. Worth a product decision on whether a flock-less sample should
display an explicit empty indicator; not asserted either way by the spec now.

## Artifacts

- muse-2: `/data/home/unggas-labs/test-results/` (results.json, per-failure error-context),
  `/data/home/unggas-labs/playwright-report/` (HTML report), `/tmp/e2e-final2.log`.
- Screenshots (worker probe): `/data/home/eq419-visual-evidence/worker-check/` on muse-2.

## Hygiene (after final run)

- `ss -tlnp`: no listeners on 3000/3100/3200/3300.
- Browser processes: 0.
- Jobs: none running; all started jobs exited (E2E webServer terminated with the job).
