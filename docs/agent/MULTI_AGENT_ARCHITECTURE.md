# Multi-Agent Architecture

The UnggasLabs team is built from **native Vibe CLI subagents**. There is no external orchestrator,
no queue, no daemon and no second transport. One principal agent talks to the owner; seven specialist
subagents do the work.

Verified against **Vibe CLI 3.2.1** on 2026-12-06. Everything below was observed on that build.

## 1. Configuration locations

| Path | Purpose | Committed |
|---|---|---|
| `.vibe/config.toml` | Project settings: `default_agent`, subagent enablement, concurrency | yes |
| `.vibe/agents/principal.toml` | The principal (`agent_type = "agent"`) | yes |
| `.vibe/agents/{developer,scientific,frontend,qa,security,documentation,reviewer}.toml` | The seven specialists (`agent_type = "subagent"`) | yes |
| `~/.vibe/config.toml` | User settings: theme, `active_model`, bash allowlist | **no** |
| `~/.vibe/.env` | Provider credentials | **never** |
| `~/.vibe/trusted_folders.toml` | Which folders may load `.vibe/` | **no** |

**Trust gate.** Vibe loads a project's `.vibe/` only for a trusted folder. On this host
`trusted_folders.toml` is empty, so a plain `vibe` in the repository does **not** load this
configuration. Either accept the trust prompt on first launch, or grant it explicitly:

```bash
cd /home/ubuntu/unggas-labs
vibe                     # answer "yes" to the trust prompt for this folder
```

For a single non-interactive invocation, `--trust` grants it without persisting:

```bash
vibe -p "..." --workdir /home/ubuntu/unggas-labs --trust
```

An untrusted folder falls back to the `default` agent with no error. If the principal is not active,
check trust before suspecting the agent files.

## 2. Roles

| Agent | Type | Model | Write? | Runs tests? | Primary output |
|---|---|---|---|---|---|
| `principal` | agent | `mistral-large-4-0` | yes, and owns commits | no | one consolidated owner report |
| `developer` | subagent | `deepseek-v4-1-flash-1017` | yes, assigned files | typecheck only | source, test source, diffs |
| `scientific` | subagent | `zai-glm-5-3` | no | no | provenance/assumption findings, verification design |
| `frontend` | subagent | `deepseek-v4-1-flash-1017` | yes, assigned files | InstaBox only | UI, a11y, i18n, visual evidence |
| `qa` | subagent | `zai-glm-5-3-flash` | evidence files | **yes, InstaBox only** | executed results, logs |
| `security` | subagent | `zai-glm-5-3` | no | no | findings with severity and fix |
| `documentation` | subagent | `zai-glm-5-3-flash` | docs only | no | documentation, checkpoints |
| `reviewer` | subagent | `mistral-large-4-0` | no | no | verdict per dimension |

Full responsibilities live in the `.toml` `instructions` fields — that is the single source of
truth, and it is what the model actually reads. Model identifiers are in `MODEL_REGISTRY.md`.

## 3. Permission boundaries — read this before trusting them

**What is enforced by the runtime:**

- Only the principal can commit and push — by instruction, and by being the only role whose brief
  includes it.
- Subagents are **not given the `agents` connector**. Verified: a `developer` subagent reported
  `tools.agents` as undefined and could not delegate. Recursion is blocked natively, not by list.
- The session approval policy still gates tool calls, including a subagent's.

**What is not enforced:**

- Per-agent `enabled_tools` / `disabled_tools` are **ignored for subagents on the Unified Harness
  path in 3.2.1**. Verified directly: an agent declaring `enabled_tools = ["file_system.read_file"]`
  and another declaring `disabled_tools = ["file_system.write_file", "file_system.edit"]` both
  advertised the same eight-tool surface, including `write_file`, `edit` and `bash`. Short names and
  qualified names both failed to bind.

Consequence: **"read-only" describes the role's mandate and its instructions, not a sandbox.** A
`security` or `reviewer` subagent physically can write; it is told not to, and the principal must
review the diff before integrating anything. Do not describe these roles as incapable of writing.

The `enabled_tools`/`disabled_tools` lists stay in the files: they are valid, they state intent, and
they bind on a runtime that honours them. Every file that declares one carries the caveat inline.

## 4. Concurrency

Configured in `.vibe/config.toml`:

```toml
enable_subagents = true
max_concurrent_subagents = 3   # children running a turn at the same time
max_subagents = 8              # children alive at once
show_subagent_status_list = true
```

Native semantics, from the 3.2.1 schema:

- `max_concurrent_subagents` — a spawn or message beyond the limit **fails** until a child finishes
  its turn. It does not queue.
- `max_subagents` — a spawn beyond it **closes the child that has waited longest**.

**Runtime-verified:** with `max_concurrent_subagents = 3`, four simultaneous spawns produced three
children and the fourth returned

```
ToolError: Subagent concurrent Turn limit reached; wait for a child to finish, or do the work yourself
```

Policy: batch at most three spawns per turn, wait, continue. Sequence anything with a dependency.
Never spawn a role because the roster exists.

## 5. Source ownership

- The principal assigns an explicit file scope in every brief. Two writers never share a file
  concurrently; overlapping areas run sequentially.
- Shared interfaces — types, contracts, i18n keys, evidence schemas — are decided by the principal
  *before* writers start.
- Only the principal commits and pushes. Specialists leave the tree for review.
- Destructive conflict resolution is forbidden: no `git reset --hard`, `git checkout -- <paths>`,
  `git clean`, `git stash drop`. Read, reconcile by hand, preserve uncommitted work.
- Never `main`, never a force-push, never a branch deletion, never a repository visibility change.

## 6. Testing coordination

One test host, one heavy job at a time.

- All execution on InstaBox `muse-2` through the `instabox` CLI. Never AWS.
- Only the `qa` role runs suites. `developer` may run `pnpm typecheck` on AWS; nobody runs browsers,
  builds, Lighthouse, benchmarks or numerical suites on AWS.
- Check before starting: `instabox jobs ls muse-2`, `instabox ps muse-2`, `instabox disk muse-2`.
- Long runs: `instabox exec --background` + `instabox jobs logs|wait`.
- Ports: 3000 dev, 3100 Playwright `webServer`, 3200 staging. Never two owners of the same port, and
  never leave one listening.
- Disposable browser profiles for staging rehearsals; a shared profile collides between agents.

## 7. Operating the team

```bash
cd /home/ubuntu/unggas-labs
vibe                      # principal, per default_agent
vibe --agent default      # plain session, no orchestration
vibe --model mistral-large-4   # per-session model override
```

Reload after editing configuration: `/reload` in an interactive session re-reads it. Agent files and
`.vibe/config.toml` are read at session start, so a **new session** is required for a newly added
agent file to appear; an already-running session keeps its pinned agent and model.

Monitoring: see `OBSERVABILITY.md`. Verification procedure: see §8.

## 8. Verifying the team after a change

Cheap, read-only, and it exercises the real path:

```bash
cd /home/ubuntu/unggas-labs
vibe -p "Spawn the reviewer with the task: reply with the first heading line of AGENTS.md. \
Report its reply verbatim." \
  --workdir /home/ubuntu/unggas-labs --trust \
  --output json --output-dir /tmp/verify --max-turns 10

python3 -c "
import json; d=json.load(open('/tmp/verify/export.json'))
print({k: d['config'].get(k) for k in ('default_agent','max_subagents','max_concurrent_subagents')})
for s in d.get('subagents') or []:
    print(s['agent_type'], '->', s['model'], '|', s['status'])"
```

`subagents[].model` is the runtime's own record. That is the only acceptable model proof — never the
agent's self-description.

## 9. Failure recovery

| Symptom | Cause | Action |
|---|---|---|
| Session starts as `default`, no warning | folder not trusted | trust it, or pass `--trust` |
| `subagent_type_rejected` | agent file invalid: unknown `active_model`, missing `description`, instructions > 65 536 chars | read the startup warning; fix the file or report |
| `Subagent concurrent Turn limit reached` | 3 children busy | wait, then retry |
| Agent sets a key it may not | e.g. `approval_policy` in an agent file | it is ignored with a warning; move it to config |
| Child stalls | model or tool loop | `agents.interrupt`, re-brief tighter |
| Child returns a refusal | scope unclear, or it lacked a tool | re-brief; do not spawn a duplicate |

## 10. Known limitations

1. Per-agent tool filtering is not honoured (§3). Read-only is a mandate, not a sandbox.
2. `agents.list_configs` is documented but **not exposed** in 3.2.1. Use `agents.spawn`,
   `agents.list`, `agents.send_message`, `agents.interrupt`.
3. No provider-side model attestation. `subagents[].model` is the runtime's record.
4. `cost_usd` reports `0.0` on this installation — unpriced, not free. No cost forecasts.
5. Untrusted folder = silent fallback to `default`; trust is per-machine, never committed.
6. The interactive TUI's subagent status list is the only live monitor; there is no dashboard, by
   design, because the AWS host belongs to production.
