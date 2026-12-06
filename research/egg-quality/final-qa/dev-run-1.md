# Product 004 — Dev Test Run 1 (InstaBox muse-2)

Date (UTC): 2026-12-06T09:25–09:27Z
Host: InstaBox sandbox `muse-2` (4 vCPU / 8 GB, persistent disk 20 GB) — all execution on muse-2; nothing run on AWS.
InstaBox identity: verified via `instabox whoami` (account identity redacted per DEVELOPMENT_POLICY — no personal emails, account ids or plan details in the repo).

## Sync

Command (on muse-2):

```bash
cd /data/home/unggas-labs && git fetch origin && git checkout mission-004-egg-quality-laboratory && git merge --ff-only origin/mission-004-egg-quality-laboratory
```

Result: checkout from mission-003 → mission-004-egg-quality-laboratory; merge: "Already up to date."
Revision: `ac7f792` (ac7f792f3f0003cdbc2e6f0371420bffff376ed9), 2026-12-06 16:00:54 +0700,
"research(egg-quality): checkpoint A scientific foundation, principal-locked acceptance criteria".
Disk free: `/data` 7.2G free of 20G (64% used). Node v24.22.1, pnpm 12.15.0.
node_modules present (24 top-level entries) → `pnpm install --frozen-lockfile` skipped per plan.

## Layer results (serial; one heavy job at a time; background via `instabox exec --background` + `instabox jobs wait`)

| Layer     | Command (on muse-2, cwd /data/home/unggas-labs) | Job ID   | Exit code | Result |
|-----------|--------------------------------------------------|----------|-----------|--------|
| typecheck | `pnpm typecheck` (tsc --noEmit)                  | 53b268db | 0         | clean, no errors |
| lint      | `pnpm lint` (eslint .)                           | 56f22398 | 0         | clean, no errors |
| test      | `pnpm test` (vitest run, v5.1.2)                 | 845c8893 | 0         | 30 files / 244 tests passed, 0 failed, 0 skipped; duration 1.82s |

Vitest literal summary line: `Test Files 30 passed (30)` / `Tests 244 passed (244)`.
Non-blocking noise: Vite warning about `__dirname` in vitest.config.mts:6:32 (configLoader: 'native');
Node circular-dependency warnings from a browser-launcher dependency. No test failures.

## Scope gap — Product 004 cases NOT executed (recorded as partial)

`tests/egg-quality/` does not exist on the synced branch at `ac7f792`:

- `ls tests/egg-quality` on muse-2 → "No such file or directory"; `git ls-tree -r HEAD --name-only tests/ | grep -i egg` → empty.
- `src/lib/egg-quality/` also absent at this commit.
- The 237 new Product 004 cases exist only as uncommitted, in-flight edits in the AWS working tree (another agent). They were deliberately not pulled, merged or executed: the synced InstaBox copy was used per instruction, and mixing uncommitted AWS writes into the run would taint the result.

Coverage actually executed: existing Product 001–003 suites only (244 tests, all green) — confirms no regressions from anything committed on the branch, but the first execution of the egg-quality cases remains outstanding and must be re-run once they are committed and pushed to origin/mission-004-egg-quality-laboratory.

## Failures

None. No fix-up performed; no source, test or config files modified.

## Hygiene

All three background jobs reached `exited` state (0 / 0 / 0). No dev servers started, no listeners left, no browser suites run, no credentials read or printed. Evidence file written only under `research/egg-quality/final-qa/`; not committed.
