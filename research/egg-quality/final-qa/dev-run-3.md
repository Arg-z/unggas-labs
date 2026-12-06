# Product 004 — Dev Test Run 3 (InstaBox muse-2) + K2 numerical verification

Date (UTC): 2026-12-06 ~10:00–10:25Z. Host: InstaBox `muse-2` (4 vCPU / 8 GB). Identity: **verified** (`instabox whoami` exit 0; account identifiers intentionally not recorded — see security note below). All execution on muse-2; nothing run on AWS. One heavy job at a time. Previous evidence: dev-run-1.md (ac7f792), dev-run-2.md (5048b70).

**Security note (recorded per instruction):** evidence files must never contain instabox account identity (email / user id / plan). Identity was verified with a bare `instabox whoami >/dev/null && echo ok`-style check and is recorded here only as "identity verified".

## Sync

```bash
cd /data/home/unggas-labs && git fetch origin && git checkout mission-004-egg-quality-laboratory && git merge --ff-only origin/mission-004-egg-quality-laboratory
```

Fast-forward `5048b70..c1e990f` (2 commits: docs/execution-checkpoint update + fix round; 39 files, +8119/−267). Requested revision `7609a71` **is an ancestor of HEAD** (`git merge-base --is-ancestor 7609a71 HEAD` → confirmed, job 8262460b); origin had moved one commit further to `c1e990f` ("docs(egg-quality): update execution checkpoint after checkpoints A-I and fix round", 2026-12-06 18:20:12 +0700). All layers ran against `c1e990f` (registry version 1.0.0).
Disk free: `/data` 7.2G of 20G (64%). Pre-existing local modifications to 4 research JSON files untouched (read-only).

## Task A — layer results (serial background jobs)

| Layer     | Command (on muse-2, cwd /data/home/unggas-labs) | Job ID   | Exit code | Result |
|-----------|--------------------------------------------------|----------|-----------|--------|
| typecheck | `pnpm typecheck` (tsc --noEmit)                  | 8262460b | 0         | clean |
| lint      | `pnpm lint` (eslint .)                           | 10a9f582 | **1**     | 3 errors, 0 warnings (1 file) — see below |
| test      | `pnpm test` (vitest run, v5.1.2)                 | 7418e40b | **1**     | Test Files 5 failed / 45 passed (50); Tests **7 failed / 605 passed (612)**, 3.11s |
| build     | `pnpm build` (next build)                        | 4ce3ac8c | 0         | compiled in 5.4s; 44/44 static pages; **no warnings** |

Literal vitest summary: `Test Files 5 failed | 45 passed (50)` / `Tests 7 failed | 605 passed (612)`.
Suite: 244 existing 001–003 cases (all passed) + 368 Product 004 cases (605 total passed; 361/368 Product 004 passed). dev-run-2's 5 test failures and 4 lint errors are all fixed; 7 new failures appeared in this round's new/changed files.

### Lint failures — verbatim (exit 1)

```
/data/home/unggas-labs/tests/egg-quality/pseudoreplication-cluster.test.ts
  5:10  error  'EGG_QUALITY_DB_VERSION' is defined but never used    @typescript-eslint/no-unused-vars
  5:34  error  'EGG_QUALITY_STORES' is defined but never used        @typescript-eslint/no-unused-vars
  5:54  error  'describeEggQualitySchema' is defined but never used  @typescript-eslint/no-unused-vars

✖ 3 problems (3 errors, 0 warnings)
```

### Vitest failures — verbatim (7)

```
FAIL tests/egg-quality/dump-script.test.ts > engine dump script > records the chicken-only interpretations and their species gate
AssertionError: expected 'missing-input' to be 'interpretation' // Object.is equality
  Expected: "interpretation" / Received: "missing-input"
 ❯ tests/egg-quality/dump-script.test.ts:49:41
```
(The default 3-point albumen protocol with a single located reading makes EQ-F-010 a domain error, so EQ-X-001 on `:base` is missing-input instead of an interpretation.)

```
FAIL tests/egg-quality/dump-script.test.ts > engine dump script > carries no NaN, Infinity or undefined in the JSON payload
AssertionError: expected '{"product":"egg-quality","generator":…' not to contain 'undefined'
 ❯ tests/egg-quality/dump-script.test.ts:65:22
```

```
FAIL tests/egg-quality/export.test.ts > portable analysis JSON > represents a missing value as null, never as zero and never as undefined
AssertionError: expected '{\n  "kind": "egg-quality-analysis",\…' not to contain 'undefined'
 ❯ tests/egg-quality/export.test.ts:318:22
```

```
FAIL tests/egg-quality/export.test.ts > portable analysis JSON > round-trips through JSON without losing structure
AssertionError: expected 'mm' to be 'g' // Object.is equality
  Expected: "g" / Received: "mm"
 ❯ tests/egg-quality/export.test.ts:355:59
```

```
FAIL tests/egg-quality/import-store.test.ts > import planner > rejects the whole file when one row is impossible
AssertionError: expected [ { rowNumber: 2, …(4) }, …(1) ] to have a length of 1 but got 2
 ❯ tests/egg-quality/import-store.test.ts:106:28
```

```
FAIL tests/egg-quality/import-transaction.test.ts > applyImport > rolls everything back when a later row is impossible
AssertionError: expected [ { rowNumber: 2, …(4) }, …(1) ] to have a length of 1 but got 2
 ❯ tests/egg-quality/import-transaction.test.ts:114:27
```

```
FAIL tests/egg-quality/stats.test.ts > statistic definitions > names a definition for every statistic id
AssertionError: iqr: expected 14 to be greater than 20
 ❯ tests/egg-quality/stats.test.ts:261:49
```

Full raw log retained locally as `/tmp/run3-test.log` (469 kB; failure blocks embed large payload diffs).

## A12 — worker bundling verification: **FAILED**

After the successful build:

- `.next/static/media/egg-quality.worker.0t2j0x0kwrepo.ts` exists (**1,134 bytes**) — the egg-quality worker is emitted as a **raw `.ts` media asset**, i.e. uncompiled TypeScript (with unresolved `@/lib/egg-quality/worker-protocol` imports) served as a static file. It is referenced from `.next/static/chunks/175nxbzqixyk2.js` (24,054 bytes).
- `ls .next/static/chunks | grep -i egg` shows only `turbopack-worker-1hrsqshz0gfey.js` (Turbopack's own runtime, not the egg-quality worker). No compiled egg-quality worker chunk exists.
- `.ts` asset count under `.next/static`: **3** — `optimization.worker.*.ts`, `prediction.worker.*.ts`, `egg-quality.worker.*.ts` (the first two are pre-existing Products 001/002 with the same defect pattern; the assertion "no .ts asset contains the worker source" therefore fails for Product 004).
- Exact media asset path: `.next/static/media/egg-quality.worker.0t2j0x0kwrepo.ts`. No compiled chunk path exists to record.

A browser cannot execute this asset as a worker; A12 (main thread stays interactive during batch recompute) is not satisfied by the production build.

## Task B — K2 independent numerical verification: **PASS**

Full detail in `numerical-verification.md` / `numerical-verification.json` (same directory); reference implementation: `eq_reference.py`.

- Dump produced on muse-2 (exit 0; 676,995 bytes; 596 formula records, 18 stats series, 10 correlations). The documented `vite-node` runner is not installed; the dump was produced via a `/tmp` Node runner driving Vite's SSR module loader against the unmodified dump script.
- Independent Python reference (numpy/scipy, `/data/home/.venvs/scientific-qa/bin/python`) implemented from `SCIENTIFIC_FORMULA_REGISTRY.md`: **2842 / 2842 checks passed, 0 failed**; max relative deviation 4.64e-16; EQ-F-020 bitwise-identical 16/16. Tolerances declared before comparison: rel 1e-9 / abs 1e-12; stats vs numpy/scipy rel 1e-9.
- Fixture data: synthetic engineering fixture (labelled).

## Hygiene

All background jobs exited (job list: 27 exited, 0 running). `ss -tlnp` on muse-2: no listeners on 3000/3100/3200/3300. 0 browser processes; no browser suite started. No credentials read or printed. Repo writes confined to `research/egg-quality/final-qa/**` (dev-run-3.md, numerical-verification.json, numerical-verification.md, eq_reference.py); nothing committed.

## Verdict

NOT GREEN: typecheck and production build pass with zero warnings, but lint has 3 unused-import errors, the suite has 7 failures (dump/export payload hygiene, export unit round-trip, import rollback granularity, `iqr` definition length), A12 worker bundling fails (raw .ts media asset instead of a compiled chunk), and K2 numerical verification PASSES 2842/2842 — the arithmetic is verified independently; the remaining defects are packaging, export/import and test-fixture issues. No fixes applied from QA.
