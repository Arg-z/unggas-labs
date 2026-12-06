# Model Registry

Every model assignment in this project resolves through four distinct layers. Keep them apart:
an agent's opinion about its own model proves nothing.

| Layer | Where it lives | How to read it |
|---|---|---|
| 1. Requested | The owner's instruction | The mission text |
| 2. Configured | `active_model` in `.vibe/agents/*.toml` | `grep active_model .vibe/agents/*.toml` |
| 3. Resolved | The effective config's `models` map, keyed by model key | `export.json` → `config.models` |
| 4. Runtime | What the runtime reports for the running subagent | `export.json` → `subagents[].model` |

Layers 3 and 4 are the only ones that count as verification. A model key that is absent from
layer 3 rejects the agent file — Vibe never falls back to the session model for a subagent that
names an unknown model.

## Available models (verified in Vibe 3.2.1)

`vibe -p ... --output-dir DIR` writes an `export.json` whose `config.models` lists the resolved
keys. On this installation the map contains exactly four keys, all served by the `mistral`
provider:

| Resolved key (layer 3) | Display name | Catalog aliases | Context | Vision |
|---|---|---|---|---|
| `mistral-large-4-0` | Mistral Large 4 | `mistral-large-4` | 1 048 576 | yes |
| `deepseek-v4-1-flash-1017` | DeepSeek V4.1 Flash (Mistral Hosted) | — | — | — |
| `zai-glm-5-3` | GLM 5.3 (Mistral Hosted) | `glm-5-3`, `zai-glm-5`, `zai-glm-latest` | 1 048 576 | no |
| `zai-glm-5-3-flash` | GLM 5.3 Flash (Mistral Hosted) | — | 1 048 576 | yes |

These are the identifiers actually used in `.vibe/agents/*.toml`. They are the catalog's canonical
model keys, not display names and not guesses.

The effective-config alias map on this installation is:

```json
{"mistral-large-4-0": ["mistral-large-4"], "zai-glm-5-3": ["glm-5-3", "zai-glm-5", "zai-glm-latest"]}
```

`deepseek-v4-1-flash-1017` and `zai-glm-5-3-flash` have no catalog alias, so their key is the only
name that resolves. Prefer the key everywhere; it cannot be shadowed.

## Assignment

| Agent | File | Role | Requested model | `active_model` |
|---|---|---|---|---|
| `principal` | `.vibe/agents/principal.toml` | Principal orchestrator | Mistral Large 4 | `mistral-large-4-0` |
| `developer` | `.vibe/agents/developer.toml` | Software engineer | DeepSeek V4.1 Flash | `deepseek-v4-1-flash-1017` |
| `scientific` | `.vibe/agents/scientific.toml` | Scientific engineer | GLM 5.3 | `zai-glm-5-3` |
| `frontend` | `.vibe/agents/frontend.toml` | UI/UX engineer | DeepSeek V4.1 Flash | `deepseek-v4-1-flash-1017` |
| `qa` | `.vibe/agents/qa.toml` | QA engineer | GLM 5.3 Flash | `zai-glm-5-3-flash` |
| `security` | `.vibe/agents/security.toml` | Security auditor | GLM 5.3 | `zai-glm-5-3` |
| `documentation` | `.vibe/agents/documentation.toml` | Technical writer | GLM 5.3 Flash | `zai-glm-5-3-flash` |
| `reviewer` | `.vibe/agents/reviewer.toml` | Final reviewer | Mistral Large 4 | `mistral-large-4-0` |

## Authentication

The `mistral` provider and its credentials come from the user-level configuration on the host
(`~/.vibe/`). No credential, token, key or machine identifier is stored in `.vibe/` — that
directory is committed.

Do not create additional API keys, switch to a separately billed inference API, or assume that
public per-token pricing describes a Mistral Pro subscription. `export.json` reports
`cost_usd: 0.0` on this installation, which means the runtime did not price the calls; it does not
mean the calls were free. Never publish a cost or subscription-consumption estimate derived from
that field.

## Model availability limitations

- **No model is missing.** All four requested models resolve and were observed at runtime; no role
  needed a substitute.
- A model absent from `config.models` cannot be assigned to a subagent. Adding one means adding a
  `[[models]]` entry with `name`, `provider` and `alias` — that is a configuration change for the
  owner to approve, not a workaround to improvise mid-mission.
- `agents.list_configs` is **not exposed** in this build, despite appearing in the connector's
  documentation. The available operations are `agents.spawn`, `agents.list`, `agents.send_message`
  and `agents.interrupt`. Discovery is done by reading the files and the effective config, not by
  that call.
- If a requested model ever disappears from the catalog, the affected agent file is **rejected**
  rather than silently downgraded; a spawn of that `config_name` fails with `subagent_type_rejected`.
  Report the affected role instead of re-pointing it at an unapproved model.
