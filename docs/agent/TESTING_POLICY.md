# Testing Policy

## 1. Where tests run

**Every test runs on InstaBox `muse-2`, never on the AWS host.** The AWS machine is 2 vCPU / ~2 GiB
and hosts live production; a browser suite or build there can starve the product.

```bash
export INSTABOX_API_KEY="$(cat ~/.config/instabox/api-key)"
instabox exec muse-2 --timeout 900 -- 'cd /data/home/unggas-labs && pnpm test'
```

If the sandbox is unreachable, that is a blocker to report — not a reason to run the suite elsewhere.

## 2. Layers and their real commands

Run from `/data/home/unggas-labs` on the sandbox, on the mission branch at the accepted revision.

| Layer | Command | Notes |
|---|---|---|
| Unit + integration | `pnpm test` | Vitest, `tests/**/*.test.ts`, Node environment, no browser. Was **244/244 PASS** at `796f2f9`. |
| Coverage | `pnpm test:coverage` | V8, scoped to `src/lib/calculations/**`. |
| Types | `pnpm typecheck` | `tsc --noEmit`. Never merge with failing types. |
| Lint | `pnpm lint` | `eslint .`. `no-explicit-any` is an error. |
| Production build | `NEXT_DIST_DIR=.next-prod pnpm build` | Always build into a named `distDir`; do not clobber `.next`. |
| Build verification | `node scripts/verify-production-build.mjs` | Route/asset/header checks against a served build. |
| Browser E2E | `pnpm test:e2e` | Playwright, 3 projects (Chromium, Firefox, WebKit), 1 worker, 0 retries. `webServer` builds `.next-dev` with `NEXT_PUBLIC_E2E_FIXTURES=1` and serves `127.0.0.1:3100`. |
| Numerical verification | `/data/home/.venvs/scientific-qa/bin/python scripts/qa/reference_verify.py` | Independent NumPy/SciPy re-derivation of the app's numbers. |
| Browser benchmark | `node scripts/qa/browser-benchmark-v2.mjs` | Repeated-run timing with cancellation and persistence cases. |
| GUI visual QA | `node scripts/qa/gui-visual.mjs` with `DISPLAY=:1` and `CHROME_PATH` set | Headed Chromium on Xvnc; screenshots land in `research/poultry-prediction/final-qa/gui-shots/`. |
| Staging / rollback | `node scripts/qa/r2-staging.mjs`, `r3-seed.mjs`, `r3-verify.mjs` | Isolated `.next-prod` build on port 3200 with a disposable browser profile. |
| Accessibility / E10–E12 | `node scripts/qa/e10-e12.mjs` | Keyboard, dialog focus, reduced motion, dark theme, mobile width. |
| Lighthouse | Lighthouse CLI against a staged build | Raw reports are committed as `lighthouse-reports.tgz`, summary as `lighthouse-summary.tsv`. |

Prerequisites that must exist before a test run: an installed `node_modules` (or a `pnpm install` run),
the Playwright browser engines in `~/.cache/ms-playwright`, and the `scientific-qa` virtual
environment for numerical work.

## 3. Reproducibility rules

- One worker, zero retries for the browser inventory. Determinism beats speed; a flaky pass is not a
  pass.
- Never weaken an assertion, add a sleep, raise a timeout or enable retries to turn a failure green.
  Find the root cause — that is how `f6dba54` was fixed, by waiting for the navigation the app
  actually performs.
- Test servers bind `127.0.0.1` unless an outside browser must reach them. Stop them when finished;
  port 3200 is staging, port 3100 is Playwright, port 3000 is `pnpm dev`.
- Use a disposable browser profile for staging rehearsals. A persistent profile is only acceptable
  when the rehearsal is specifically about user-data preservation.
- Fixtures must never leak into a production build. Build with `NEXT_PUBLIC_E2E_FIXTURES` unset for
  anything that claims to be a production artifact, then scan for fixture markers.

## 4. Evidence discipline

Evidence is the point of the run. For every executed activity record:

1. the **exact command**;
2. the **commit** it ran against (`git rev-parse --short HEAD`);
3. the **environment** (sandbox name and spec, browser versions, dataset size);
4. the **result as observed** — counts, timings, failures with their file and line;
5. the **date**.

Rules:

- A number that was not printed by a run does not go in the repository. No estimated, extrapolated or
  "representative" values.
- Partial coverage is written as partial, with the unfinished part named. `PHASE_J_ACCEPTANCE.md`
  records several `PARTIAL` and `NOT VERIFIED` gates; that honesty is the standard.
- Failures are evidence. Keep them, including the ones that were later fixed.
- Reports go under `research/<product>/` and are referenced from the acceptance register. Do not
  create a second, parallel evidence store in a scratch directory.
- Committed evidence lives in Git: `research/poultry-prediction/final-qa/` holds the JSON, the GUI
  screenshots with a manifest, and the Lighthouse archive. Local copies are disposable; the commit
  is authoritative. Verify a local duplicate is committed before you delete it.

## 5. What not to do

- Do not re-run a completed regression suite just to confirm an environment is alive. Verify the
  toolchain instead (`node -v`, `pnpm -v`, `pnpm exec playwright --version`, browser directory
  listing, `python -c "import numpy, scipy"`).
- Do not run Playwright, Lighthouse or numerical suites on AWS.
- Do not leave a staging server, dev server or tunnel running when the work is finished.
- Do not delete `playwright-report/` or `test-results/` from the middle of an investigation; read
  them first.
- Do not add a test dependency to make an environment problem disappear.

## 6. Known limitations, inherited not invented

These are recorded in `research/poultry-prediction/final-qa/PHASE_J_ACCEPTANCE.md` and remain true:

- No physical mobile device testing; viewport emulation only.
- No manual screen-reader session; automated accessibility checks only.
- Browser worker/IndexedDB/backup benchmark coverage was incomplete at one point; the final closure
  has 10,000-observation numbers, but repeated-run coverage of worker init and cancellation remains
  thin.
- Dependency advisories: 2 moderate (`uuid`, `glob` via `exceljs`) and 1 low (`katex`), accepted as
  residual risk.
