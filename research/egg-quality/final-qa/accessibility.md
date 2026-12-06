# K5 — Accessibility QA (Product 004, revision 29af60f)

Date: 2026-12-06 (UTC). Host: InstaBox muse-2; isolated prod build served on
`127.0.0.1:3200` (loopback only). Driver: headed Chromium on DISPLAY :1, Playwright
1.65.2, disposable context.

Not performed (honest scope statement): manual screen-reader testing. Automated checks
only (axe-core + keyboard probe + label audit + overflow matrix).

## Method — axe-core

axe-core was NOT resolvable from the repo's `node_modules` (no dependency present), and
adding one is outside QA's write scope. Method used instead (recorded honestly): the
official axe-core 4.10.3 single-file build was fetched from unpkg onto muse-2 QA scratch
(`/data/home/eq419-visual-evidence/axe.min.js`, 553,446 bytes) and injected per page via
Playwright `addScriptTag`; `axe.run(document)` with the `color-contrast` rule enabled.
No repo dependency was added.

## axe violations by route and theme

12 runs (6 routes × light/dark), one seeded project with a full observation:

| Route      | light | dark |
|------------|-------|------|
| overview   | 0 violations, 0 nodes | 0 violations, 0 nodes |
| projects   | 0 violations, 0 nodes | 0 violations, 0 nodes |
| workspace  | 0 violations, 0 nodes | 0 violations, 0 nodes |
| report     | **landmark-unique (moderate) ×4 nodes** | **landmark-unique (moderate) ×4 nodes** |
| backup     | 0 violations, 0 nodes | 0 violations, 0 nodes |
| limitations| 0 violations, 0 nodes | 0 violations, 0 nodes |

**A11 finding (verbatim):** on the report route only, axe flags `landmark-unique`
(moderate, 4 nodes) — `section[aria-labelledby="eq-report-*"]` elements create multiple
landmarks of the same type. Both themes identical. Lower impact; recorded for the
principal.

## Keyboard probe

- Overview: 20 Tab steps — 0 focused elements without a visible outline/ring.
- Workspace: 25 Tab steps — 0 without outline/ring.
- Backup clear flow: two-step confirmation is **inline, not a modal dialog**
  (buttons: `Clear all egg-quality data` → confirm note with `Delete`/`Cancel`), so
  there is no dialog focus trap to verify; focus stays in the normal tab order
  (recorded as such).

## Form labels

Full-page audit on the workspace: every rendered `input`/`select`/`textarea` (4 at rest;
most forms render on demand) has an associated label/aria-label — 0 missing. Wider
coverage is provided indirectly by the E2E suite, which drives every form through
`getByLabel`/accessible-name locators and passed in e2e-run-2.

## Viewport matrix — page-level horizontal overflow

Every route at 320/375/768/1280/1920 (measured after load with client scripts settled;
30 measurements in `k5-axe.json`): **0 route/width combinations exceeded the 1 px
tolerance in this matrix run** — except the report-route caveat below.

**Report-route caveat:** the K4 run (`visual-qa.md`, defect V1) and its follow-up probe
reproduce a +118 px page overflow on a fresh 375 px load of a populated report page
(tables `min-w-[40rem]`). In this K5 matrix the same route measured 0 at all widths when
the viewport was applied at 1280 first and the page reloaded — the overflow presents on
fresh mobile-sized loads. A new strict E2E test (five widths, all routes incl. report)
was added to `e2e/egg-quality.spec.ts`; until V1 is fixed it is expected to fail on the
report route at 320/375 for fresh loads.

## Tap targets

The primary controls checked during the keyboard/dialog probes carry `min-h-11`
(44 px) or larger hit areas (e.g. the species elect-out checkbox row uses
`min-h-11`); no undersized primary control was observed in the samples inspected.
This was a spot check, not an exhaustive 44px audit of every control.

## Verdict

Accessibility posture is strong: 0 axe violations on 5 of 6 routes in both themes and no
contrast failures anywhere. Two recorded findings: report-route `landmark-unique` ×4
(A11) and the mobile report overflow (V1, shared with K4).
