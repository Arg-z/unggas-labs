# Product 004 — Dev Test Run 2 (InstaBox muse-2)

Date (UTC): 2026-12-06T09:55–09:58Z
Host: InstaBox sandbox `muse-2` (4 vCPU / 8 GB). Identity verified via `instabox whoami` (redacted per DEVELOPMENT_POLICY).
All execution on muse-2; nothing run on AWS. One heavy job at a time. Previous run: dev-run-1.md (ac7f792).

## Sync

```bash
cd /data/home/unggas-labs && git fetch origin && git checkout mission-004-egg-quality-laboratory && git merge --ff-only origin/mission-004-egg-quality-laboratory
```

Fast-forward `ac7f792..5048b70` (checkpoints B–G: data architecture, quality engines, statistics, workspace shell; 56 files, +16834 lines).
Revision: `5048b70` (5048b70512879dc75029be39d25974a5776dd2fe), 2026-12-06 16:54:42 +0700.
Disk free: `/data` 7.2G of 20G (64% used). Pre-existing local modifications to 4 research/feed-formulation + research/poultry-prediction JSON files were left untouched (read-only).

## Layer results (serial background jobs)

| Layer     | Command (on muse-2, cwd /data/home/unggas-labs) | Job ID    | Exit code | Result |
|-----------|--------------------------------------------------|-----------|-----------|--------|
| typecheck | `pnpm typecheck` (tsc --noEmit)                  | 86a970f7  | 0         | clean, no errors |
| lint      | `pnpm lint` (eslint .)                           | 11bb8ba1  | **1**     | 4 errors, 0 warnings (3 files) — see below |
| test      | `pnpm test` (vitest run, v5.1.2)                 | f87a04f7  | **1**     | Test Files 3 failed / 40 passed (43); Tests **5 failed / 521 passed (526)**, 6.25s |

Literal vitest summary: `Test Files 3 failed | 40 passed (43)` / `Tests 5 failed | 521 passed (526)`.
Suite composition: 244 existing Product 001–003 tests (all passed) + 282 Product 004 tests/egg-quality cases (first execution; 279 passed, 5 failed).

### Per-file counts, tests/egg-quality/ (13 test files, 282 tests)

| File | Tests | Result |
|---|---|---|
| engine-external.test.ts | 28 | pass |
| stats.test.ts | 45 | 2 failed |
| engine-batch.test.ts | 19 | 2 failed |
| engine-internal.test.ts | 24 | pass |
| engine-registry.test.ts | 22 | 1 failed |
| schema.test.ts | 29 | pass |
| validation.test.ts | 23 | pass |
| engine-interpretation.test.ts | 12 | pass |
| backup.test.ts | 16 | pass |
| db.test.ts | 20 | pass |
| engine-shell.test.ts | 17 | pass |
| observation-contract.test.ts | 15 | pass |
| units.test.ts | 12 | pass |

## Failures — verbatim (recorded, NOT fixed; code not in my scope)

### Lint (exit 1) — rule `react-hooks/*`, eslint.

```
src/features/egg-quality/project-directory.tsx
  43:10  error  Error: Calling setState synchronously within an effect can trigger cascading renders ... react-hooks/set-state-in-effect
    42 |   useEffect(() => {
  > 43 |     void load();
       |          ^^^^ Avoid calling setState() directly within an effect
    44 |   }, [load]);

src/features/egg-quality/project-workspace.tsx
  59:10  error  ... react-hooks/set-state-in-effect
    58 |   useEffect(() => {
  > 59 |     void load();
       |          ^^^^ Avoid calling setState() directly within an effect
    60 |   }, [load]);

src/features/egg-quality/report-view.tsx
  187:10  error  ... react-hooks/set-state-in-effect
    186 |   useEffect(() => {
  > 187 |     void load();
        |          ^^^^ Avoid calling setState() directly within an effect
    188 |   }, [load]);

src/features/egg-quality/results-view.tsx
  181:75  error  Compilation Skipped: Existing memoization could not be preserved
  > 181 |   const gate = useMemo(() => gateSummaryFor(species, electOutsideScope), [species, electOutsideScope]);
        |                                                                           ^^^^^^^ This dependency may be modified later
    react-hooks/preserve-manual-memoization

✖ 4 problems (4 errors, 0 warnings)
```

### Vitest — failure 1/5: engine-batch.test.ts:66

```
FAIL tests/egg-quality/engine-batch.test.ts > computeDerived: chicken observation with a complete record > computes every formula the record supports, in registry order
AssertionError: expected [ 'EQ-F-001', 'EQ-F-002', …(14) ] to deeply equal [ 'EQ-F-001', 'EQ-F-002', …(15) ]
- Expected
+ Received
    "EQ-F-012", "EQ-F-013", "EQ-F-015", "EQ-F-016", "EQ-F-017",
-   "EQ-F-020",
    "EQ-F-021", "EQ-F-022"
 ❯ tests/egg-quality/engine-batch.test.ts:66:62
```
(Registry/derive path did not emit EQ-F-020 for the complete chicken record.)

### Vitest — failure 2/5: engine-batch.test.ts:115

```
FAIL tests/egg-quality/engine-batch.test.ts > computeDerived: chicken observation with a complete record > carries the registry worked examples through the batch
Error: No derived value for EQ-F-020.
 ❯ rowOf tests/egg-quality/engine-batch.test.ts:47:19
 ❯ tests/egg-quality/engine-batch.test.ts:115:12
```

### Vitest — failure 3/5: engine-registry.test.ts:192

```
FAIL tests/egg-quality/engine-registry.test.ts > constants ↔ registry parity (B3) > declares only constants that exist, in both directions
AssertionError: expected [ 'EQ-F-001', 'EQ-F-005', …(6) ] to include 'EQ-F-010'
 ❯ tests/egg-quality/engine-registry.test.ts:192:38
    190|         const constant = registryConstant(key);
    191|         expect(constant, `${formula.formulaId} declares unknown consta…
    192|         expect(constant?.formulaIds).toContain(formula.formulaId);
```
(EQ-F-010 references a constant whose formulaIds list does not include it — constants/registry parity gap.)

### Vitest — failure 4/5: stats.test.ts:261

```
FAIL tests/egg-quality/stats.test.ts > statistic definitions > names a definition for every statistic id
AssertionError: range: expected 10 to be greater than 20
 ❯ tests/egg-quality/stats.test.ts:261:49
    259|       const definition = statisticDefinition(id);
    260|       expect(definition, id).not.toBeNull();
    261|       expect(definition?.definition.length, id).toBeGreaterThan(20);
```
(Statistic definition text for `range` is 10 chars; test requires >20.)

### Vitest — failure 5/5: stats.test.ts:718

```
FAIL tests/egg-quality/stats.test.ts > treatment-level summaries > counts the cluster only under the explicit include-with-warning policy
AssertionError: expected '3 egg(s) in this group are not indepe…' to contain 'not independent replicates'
Expected: "not independent replicates"
Received: "3 egg(s) in this group are not independent experimental units (experimental unit: flock). They are included in the numbers above, so these are descriptive statistics of eggs, not of independent replicates; no inferential claim may be made from them."
 ❯ tests/egg-quality/stats.test.ts:718:63
```
(Warning-message wording: implementation says "independent replicates" only in a longer clause; the assertion substring "not independent replicates" does not occur verbatim.)

## Pending (next run)

K2 numerical verification is pending the developer's dump script (e.g. scripts/qa reference/JSON dump of egg-quality engine outputs); not executable this run and explicitly deferred to the next run.

## Hygiene

All 3 jobs reached `exited` (0 / 1 / 1). `ss -tlnp` on muse-2: "no listeners on 3000/3100/3200/3300"; 0 browser processes; no browser suite started; no credentials read or printed; no new infra. Evidence written only under research/egg-quality/final-qa/; not committed.

## Verdict

BLOCKED-FOR-GREEN: typecheck clean and 521/526 tests pass (all 244 Product 001–003 regression cases green; 279/282 Product 004 cases green), but lint fails with 4 react-hooks errors and 5 egg-quality failures (missing EQ-F-020 derivation, EQ-F-010 constants-parity, `range` definition too short, pseudoreplication-warning wording) — developer action required; no fixes applied from QA.
