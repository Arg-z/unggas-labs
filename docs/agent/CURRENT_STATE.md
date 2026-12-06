# Current State

Snapshot taken **2026-12-06** during the post-migration infrastructure readiness mission. Numbers are
measured, not estimated. Update this file when a mission changes them; do not append history here —
evidence belongs in `research/`.

## Revisions

| Ref | Commit | Meaning |
|---|---|---|
| Accepted source | `796f2f9` | Product 003 source, CSV-injection fix applied |
| Accepted evidence | `7e233c4` | Accepted evidence commit (HEAD of the mission branch; parent is `796f2f9`) |
| Branch | `mission-003-poultry-prediction` | Working branch, tracks `origin` |
| `main` | `185f8aa` | Release line. Unchanged by this mission. |
| Production release | `20261206-e289c38` | `/home/ubuntu/releases/current` on the AWS host |

Working trees are clean at `7e233c4` on both hosts.

## Product status

| Product | Engineering | Numerical | Scientific | Licensing | Production |
|---|---|---|---|---|---|
| 001 Calculators | Released `0.1.0` | n/a | per-calculator status | n/a | Live |
| 002 Feed formulation | Accepted | 19/19 | **FAIL** (G04) | **FAIL** (G02) | Blocked |
| 003 Prediction | **FINAL_QA_PASS** | 72/72 | S1 PARTIAL, S2–S6 **BLOCKED** | L2 **NOT REVIEWED** | Blocked |

- `FEATURE_FREEZE: ACTIVE` for Product 003.
- Product 004: **NOT AUTHORIZED**, not defined.
- Model ranking: blocked by design. Trees/RF/Richards: deliberately absent.

## Agent team

Configured and runtime-verified 2026-12-06 on **Vibe CLI 3.2.1**. Configuration and model
resolution are in `.vibe/`, described in `MULTI_AGENT_ARCHITECTURE.md` and `MODEL_REGISTRY.md`.

| Agent | Model (runtime-verified) |
|---|---|
| `principal` | `mistral-large-4-0` |
| `developer`, `frontend` | `deepseek-v4-1-flash-1017` |
| `scientific`, `security` | `zai-glm-5-3` |
| `qa`, `documentation` | `zai-glm-5-3-flash` |
| `reviewer` | `mistral-large-4-0` |

- Concurrency: `max_concurrent_subagents = 3`, `max_subagents = 8`. The 4th simultaneous spawn is
  rejected at runtime — verified.
- Delegation to all seven specialists, with runtime model identity per child, was verified. Not
  simulated.
- **Enforced session-level controls** (added 2026-12-06, runtime-probed with disposable files):
  `outside_workdir = "deny"` on `write_file`/`edit` blocks out-of-repo writes for every role
  including subagents; `[tools.bash]` sensitive command/file patterns always require approval; the
  `pre_tool` guard hook `.vibe/hooks.toml` → `.vibe/hooks/agent_guard.py` (strict, fail-closed)
  deterministically denies writes/shell access to production releases, `/etc`, `~/.vibe`,
  `~/.config/instabox` and credential material, and denies all git mutations from subagents.
  See `MULTI_AGENT_ARCHITECTURE.md` §3a.
- **Limitation (unchanged):** per-agent `enabled_tools`/`disabled_tools` are not enforced by this
  build's harness. Read-only roles are mandated read-only; a subagent can still write **inside** the
  working directory, so the principal reviews every diff. Policy-only, not isolation.
- **Not implemented (needs owner approval):** OS-level least privilege (dedicated user / file
  ownership) and production permission changes. No session sandbox exists in the 3.2.1 config
  schema; `vibe --worktree` is the available restricted workspace.
- **Before use:** the folder must be trusted, otherwise `.vibe/` is ignored and sessions fall back
  to the `default` agent.
- **Owner acceptance (2026-12-06):** the native multi-agent architecture is **accepted**. All eight
  agent roles and all four verified model assignments are retained; `max_concurrent_subagents = 3`.
  The security guard (`outside_workdir` deny on writes/edits, bash sensitive patterns, the strict
  `pre_tool` guard hook) is enabled and stays on. The residual permission limitation (per-agent tool
  lists unenforced; subagents can write inside the workdir; principal diff review mandatory) is
  **explicitly accepted by the owner for controlled development**. OS-level isolation is **deferred** —
  no OS permission changes or process isolation. High-risk operations (production paths, deploys,
  restarts, pushes) require explicit owner approval every time. AWS Lightsail remains development +
  production only; InstaBox `muse-2` remains the exclusive testing environment via the REST-backed
  `instabox` CLI.

## Infrastructure

### AWS Lightsail — source and production

- 2 vCPU, ~2 GiB RAM, 58 GB disk (about 31 GB free).
- `unggaslabs.service` **active**, `WorkingDirectory=/home/ubuntu/releases/current`, serving
  `127.0.0.1:3000` behind nginx for `unggaslabs.tech`.
- Node `v22.x`, pnpm `12.26.0`.
- Production was **not** touched by this mission: no restart, no deploy, no nginx change, no merge.

### InstaBox `muse-2` — testing

- 4 vCPU, 8 GiB RAM, 20 GiB persistent `/data`, 16 GiB root, Debian 13, template `agent-browser`.
- Node `v24.22.1`, pnpm `12.15.0`, npm `11.19.1`, Python `3.13.5`.
- Playwright `1.65.2`; engines installed: `chromium-1255`, `chromium_headless_shell-1255`,
  `firefox-1572`, `webkit-2388`, `ffmpeg-1013`.
- Numerical environment: `/data/home/.venvs/scientific-qa` — NumPy `2.5.5`, SciPy `1.18.1`.
- Graphical desktop: Xvnc on `:1`, VNC on `127.0.0.1:5901`, `xfce4-session`, `xdotool`, `scrot`,
  `xrandr` modes up to `1920x1200`. Screenshot capture verified.
- Worktrees: `/data/home/unggas-labs` (branch, `7e233c4`) and `/data/home/unggas-p3`
  (detached, `7e233c4`).
- No Git identity configured on the sandbox — set `user.name` / `user.email` before committing
  there. This is intentional (identity is not repository content).

### Storage, measured on `muse-2`

| Mount | Before | After (end of mission) | Delta |
|---|---|---|---|
| `/data` (20 GiB) | 6.52 GiB free | **7.19 GiB free** | +0.67 GiB |
| `/` (16 GiB) | 7.01 GiB free | **9.46 GiB free** | +2.45 GiB |
| `/tmp` (tmpfs) | 1.17 GiB used | **8 MB used** | +1.17 GiB |

Total reclaimed ≈ **4.3 GiB** across all mounts. Immediately after reclamation `/data` held 7.70 GiB
free; it read 7.19 GiB at the end of the mission because unrelated agent-runtime activity on the
sandbox (`.hermes`, `.cache`) grew by roughly 0.5 GiB during the session. Either way `/data` is above
the 5 GiB target, and the reclamation itself removed no project artifact that was not reproducible.

Two caveats worth keeping:

- The mission brief described `/data` as having ~183 MB free. Measured at the start of this mission
  it had **6.52 GiB free**. The brief's figure did not match the machine; the discrepancy is recorded
  rather than reconciled by assumption.
- `du` totals under `/data/home` exceed `df` usage because pnpm hardlinks into one shared store. Use
  `df` for capacity decisions.

Preserved, not deleted: Git repositories and `.git`, `node_modules` on both worktrees, the pnpm store,
all Playwright browser engines, the scientific virtual environment, committed QA evidence,
`/var/tmp/ul-d*-evidence`, `/data/home/lighthouse`, and every unrelated or unidentified file
(other projects, user scratch under `/data/workspace`, agent tooling under `/data/home/.hermes`).

Preservation bundle for the pre-sync working trees:
`/data/home/preserved/pre-infra-sync-20261206/` — full snapshot tarball, tracked patch, untracked
list, status files, and a recovered CI harness config.

**What was removed and why.** Every item below was either a cache, a rebuildable build output, or a
checkout whose commit is on `origin`. Nothing unique to this project was lost.

| Removed | Size | Why it was disposable |
|---|---|---|
| `/var/cache/apt` | 717 MiB | Downloaded `.deb` cache; `apt-get clean` |
| `/var/tmp/ul-test-20261205` | 811 MiB | Stale staging clone at `355467d`, present on `origin` |
| `/var/tmp/ul/{node_modules,.next,.next-e2e}` | 953 MiB | Dependencies and builds of a scratch copy; source and reports kept |
| `/var/tmp/pnpm-store`, `/var/tmp/.pnpm-store`, `/tmp/.pnpm-store` | ~1.9 GiB (hardlinked) | Duplicate package stores; the canonical store at `~/.local/share/pnpm/store` was kept |
| `/tmp/qa` | 937 MiB (288 MiB incremental) | Stale QA clone at `4250647`, present on `origin`; its two logs were harvested first |
| `/tmp/prev` | 795 MiB | Git worktree at `2aea930` used for the R3 rollback fixture; the commit is on `origin` |
| `/tmp/node-compile-cache`, `/tmp/bench-profile`, `/tmp/r2-profile` | ~108 MiB | Compiler cache and throwaway browser profiles |
| `/data/home/.npm/_npx`, `_prebuilds`, remainder | ~422 MiB | npm cache; `npm cache clean --force` |
| `/data/home/.cache/{pip,node-gyp,pnpm}` | ~512 MiB | Package-manager caches, all re-downloadable |
| `/data/home/unggas-p3/.next-prod` | 142 MiB | Staging build of the server that was stopped |
| `/data/home/unggas-labs/.next-dev` | 131 MiB | Development build cache |

The rollback fixture is cheap to recreate when a future rehearsal needs it:

```bash
cd /data/home/unggas-labs
git worktree add /tmp/prev 2aea930
cd /tmp/prev && pnpm install --frozen-lockfile && NEXT_DIST_DIR=.next-prev pnpm build
```

Sizes above are per-item `du` values; pnpm hardlinks mean the sum exceeds the measured `df` delta.

### Processes

- Port `3200` (Product 003 staging server) is **stopped**. It was an orphaned, detached
  `pnpm exec next start` pair serving the `.next-prod` build of `/data/home/unggas-p3`, with a pid
  file pointing at a PID that no longer existed. Stopped with `SIGTERM`; port confirmed free.
- Nothing left listening on 3000, 3100 or 3200.
- Xvnc, and the unrelated Hermes gateway, are untouched and running.

### Verification performed in this mission

| Check | Result |
|---|---|
| InstaBox identity and capacity | `instabox-muse-2`, 4 vCPU / 8 GiB / 20 GiB + 16 GiB |
| Rest CLI connectivity | `whoami`, `ls`, `disk`, `exec` all succeed |
| Accepted revision present and checked out | `7e233c4` in both worktrees |
| Node / pnpm / Playwright | present, versions above |
| Browser engines | all five directories present |
| Numerical tooling | restored and importable |
| Graphical desktop | Xvnc `:1`, screenshot captured, `xdotool` responsive |
| Regression suites | **deliberately not re-run** — no onboarding rerun |

## Open items carried forward

1. Scientific validation and licensing remain blocked for Products 002 and 003. This is a scientific
   and legal state, not an infrastructure defect.
2. The L2 redistribution review for Product 003 has not been performed.
3. Dependency advisories accepted as residual risk: 2 moderate (`uuid`, `glob` via `exceljs`),
   1 low (`katex`).
4. The InstaBox Git identity is unset, by design; configure it on first use.
5. `/data` has 7.19 GiB free at the end of the mission and about 0.5 GiB of that is routinely
   re-consumed by the sandbox's own agent runtime. Comfortable for this project; not generous if
   several Playwright projects and production builds run concurrently.
