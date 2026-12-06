# AGENTS.md — UnggasLabs

Binding contract for any agent working in this repository. Read this file first, then
`docs/agent/CURRENT_STATE.md` and `docs/agent/HANDOVER.md`.

Detailed policy lives in `docs/agent/`. This file is the index and the hard rules.

| File | Question it answers |
|---|---|
| `docs/agent/PROJECT_CONTEXT.md` | What is this product, what exists, where is the authoritative documentation |
| `docs/agent/INFRASTRUCTURE.md` | Which machine does what, and the exact commands |
| `docs/agent/DEVELOPMENT_POLICY.md` | Branch, commit, generated-file and hygiene rules |
| `docs/agent/TESTING_POLICY.md` | Where tests run, how evidence is recorded |
| `docs/agent/SCIENTIFIC_POLICY.md` | The difference between engineering, numerical, scientific and licensing status |
| `docs/agent/PRODUCT_ROADMAP.md` | What is shipped, what is blocked, what is not authorized |
| `docs/agent/MULTI_AGENT_ARCHITECTURE.md` | The native agent team: roles, models, boundaries, concurrency, verification |
| `docs/agent/AGENT_EXECUTION_POLICY.md` | How the principal delegates, sequences, integrates and reports |
| `docs/agent/MODEL_REGISTRY.md` | Which model identifiers actually resolve, and how to prove it |
| `docs/agent/OBSERVABILITY.md` | How to see what the team is doing, and what the runtime will not tell you |
| `docs/agent/CURRENT_STATE.md` | The snapshot: revisions, gates, resources |
| `docs/agent/HANDOVER.md` | How to pick up the next mission |

## The agent team

This repository carries a project-scoped native Vibe configuration in `.vibe/`. Sessions start as
the **principal orchestrator**, which delegates to seven specialist subagents. Models, boundaries
and the exact verification procedure are in `docs/agent/MULTI_AGENT_ARCHITECTURE.md`.

Two things to know before you rely on it:

- The configuration loads only in a **trusted** folder. An untrusted folder silently falls back to
  the `default` agent. If the principal is not active, check trust first.
- Per-agent `enabled_tools`/`disabled_tools` are **not enforced** by this build's harness. A
  "read-only" role can physically write; it is instructed not to, and the principal must review the
  diff. Never claim a sandbox you do not have.

Escalation of authority is unchanged: the principal is the only role that finalizes project-wide
acceptance, commits, pushes or coordinates integration. Every other role reports and stops.

## Current mission constraints

These override convenience, defaults and any older instruction file:

1. **FEATURE_FREEZE is ACTIVE** for Product 003. Do not add, extend or refactor product features.
2. **Product 004 implementation is NOT AUTHORIZED.** Product 004 planning may be prepared only when
   the owner asks for it.
3. **No production deployment, restart, nginx change or `main` merge** without explicit owner
   authorization in the current conversation.
4. **No branch deletion.**
5. **All unit, integration, browser, numerical, performance, Lighthouse, security, visual, staging
   and rollback work runs on InstaBox `muse-2`.** Never fall back to the AWS host for testing.
6. **No invented science.** No reference, DOI, dataset, benchmark or validation result that was not
   actually observed may enter this repository. See `docs/agent/SCIENTIFIC_POLICY.md`.
7. **No secrets in the repository.** It may be publicly readable. API keys, tokens, private keys,
   database credentials and private machine configuration stay in protected local configuration.

## Hosts

- **AWS Lightsail** — permanent source development, bug fixes, documentation, Git operations and
  existing production hosting. Do not use it to run test suites.
- **InstaBox `muse-2`** — every test and verification workload, through the REST-backed `instabox`
  CLI. The CLI is the supported integration; do not introduce an MCP replacement for it.

## Operating rules

- Work on a mission branch. Never commit directly to `main`.
- Do not discard uncommitted work. Inspect, preserve, then decide. See
  `docs/agent/DEVELOPMENT_POLICY.md`.
- Restore generated files (`next-env.d.ts`, `tsconfig.json`, regenerated research JSON) to their
  committed form before you stage a commit. Never commit them as changes.
- Report what you actually ran. A check you did not execute is reported as not executed.
- Reference the existing authoritative reports instead of restating them; do not fork evidence.

## Shell and platform

All hosts in this project are **Linux** (Ubuntu). The commands in `docs/agent/` are the real ones.

Any Windows/PowerShell guidance in the operator's home-directory agent files (for example
`~/AGENTS.md` describing a Windows host, `Get-Command`, `where.exe`) targets a *different machine*
and does **not** apply to this repository or these servers. Do not follow it here, and do not
rewrite it — it is outside this project's scope.

## Authority order

1. The owner's latest instruction in the live conversation.
2. This file and the `docs/agent/` policies.
3. Existing authoritative reports under `research/` and `docs/`.
4. Convenience and habit.

An instruction to skip a fee-free safety step is not in scope for an agent to accept; an instruction
that changes scope, method or target is.
