# Observability

How to see what the agent team is doing, and what the runtime will and will not tell you.

## 1. The four model identities

Never collapse these. An agent describing its own model is **not** evidence.

| Layer | Where to read it | Trustworthy? |
|---|---|---|
| Requested | the owner's mission text | it is the request, not the fact |
| Configured | `active_model` in `.vibe/agents/<name>.toml` | yes, for intent |
| Resolved | `export.json` → `config.models` (key set) | yes, it is the runtime's own map |
| Runtime | `export.json` → `subagents[].model` | **yes — this is the proof** |

If `subagents[].model` is absent, the honest label is `MODEL_RUNTIME_UNVERIFIED`. Do not fill the
gap with the configured value and call it verified.

## 2. Interactive monitoring (owner-facing)

The native surface, nothing custom:

- **Subagent status list** in the prompt — enabled by `show_subagent_status_list = true`. Shows each
  live subagent, its state and its read-only transcript view.
- **Transcript views** — open a child's transcript to read what it actually did.
- `agents.list` (from the principal's tool set) — its children, their state and identifiers.
- `agents.interrupt` — stop a child's current turn; the child stays available for a re-brief.
- `/log-level` and `~/.vibe/logs/vibe.log` — runtime diagnostics when a spawn misbehaves.

No monitoring web service, no dashboard, no extra infrastructure. That is deliberate: the AWS host
is 2 vCPU and belongs to production.

## 3. Programmatic monitoring (scriptable)

Every headless run can emit a machine-readable record:

```bash
vibe -p --prompt-file task.txt \
  --workdir /home/ubuntu/unggas-labs --trust \
  --output json --output-dir /tmp/run \
  --max-turns 30
```

`/tmp/run/export.json` contains:

| Field | Use |
|---|---|
| `vibe_version`, `session_id`, `journal_dir` | run identity |
| `usage` | `{input_tokens, output_tokens, cached_input_tokens, total_tokens}` |
| `cost_usd` | reported price; **`0.0` here means unpriced, not free** |
| `steps`, `outcome`, `stop_reason`, `error`, `exit_code` | how it ended |
| `limits` | `max_turns`, `max_price`, `max_tokens`, `time_limit_s` as applied |
| `config` | the **effective** configuration, including `models`, `active_model` and the concurrency keys |
| `subagents[]` | one record per child |

Each `subagents[]` record carries:

```
session_id, parent_session_id, root_session_id
agent_name      the instance name the principal chose
agent_type      the config_name actually used  ← role selection, verifiable
status, steps
model           the model the runtime ran it on ← MODEL_RUNTIME_VERIFIED
usage           tokens for that child alone
cost_usd, pricing_model, pricing_fallback
journal_dir     subagents/<session_id>/ — its full transcript
```

`/tmp/run/session/` holds the root journal; `CURRENT`, `meta.json`, `journal/*.jsonl` and the
per-generation `checkpoint.json` are the durable record.

## 4. Token accounting

- Per child: `subagents[].usage.total_tokens`.
- Whole run: `export.json.usage.total_tokens`, root plus children.
- Observed reference points from verification on 2026-12-06:
  - seven-role delegation run — 216 877 total tokens, of which about 100 000 were children;
  - single read-only `reviewer` delegation — 53 377 total tokens;
  - concurrency probe (three children running `sleep 45`) — three children, fourth spawn rejected.

These are measurements from one host and one task shape. Do not extrapolate them into a forecast,
and never present them as subscription consumption.

## 5. Session logs and privacy

- Local sessions: `~/.vibe/logs/session/`. Keep them **private** and out of the repository.
- Exports under `/tmp/...` are scratch: do not commit them. They contain full prompts, tool
  arguments and tool output, which can include paths and, in a bad day, secrets.
- Never commit a raw transcript. Commit a *summary* you wrote: command, commit, counts, result.
- `~/.vibe/.env` and any `.env` are off limits to every agent, including the auditor.

## 6. Failure surfaces

| Symptom | Where it shows |
|---|---|
| Agent file rejected (unknown model, missing `description`, >65 536 chars) | spawn fails with `subagent_type_rejected`; startup warnings name the file |
| Concurrency rejection | `ToolError: Subagent concurrent Turn limit reached; wait for a child to finish, or do the work yourself` |
| Project config ignored | session starts on `default`, no warning if the folder is merely untrusted — check the agent name in the footer |
| A setting an agent may not hold | startup warning `Agent '<name>' sets '<key>', which an agent may not set` |
| Turn cut off | `stop_reason` / `outcome` in `export.json`; `limits` shows which cap applied |

## 7. What is not observable here

- Provider-side model attestation. `subagents[].model` is the runtime's record, not a cryptographically
  signed provider claim. That is the strongest signal available and it is recorded as such.
- Real per-request billing. `cost_usd` is `0.0` on this installation.
- `agents.list_configs` — documented by the connector but **not exposed** in 3.2.1. Discovery is by
  reading `.vibe/agents/` and the effective config.
