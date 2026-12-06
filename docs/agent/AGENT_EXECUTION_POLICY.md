# Agent Execution Policy

The principal orchestrator follows this. Specialists receive their slice of it inside the brief.

## 1. Delegate, or do it yourself

Delegate only when one of these is true:

- the work needs a **context you cannot hold** (a large tree to read, a long evidence trail);
- the work must be **independent** (a review of your own work is not a review);
- the work is **genuinely parallel** with something else in flight;
- the role's **model is materially better suited** to it.

Do not delegate because the roster exists. A two-line fix, a version check, a `git diff`, a
one-command verification — do those directly. Spawning seven agents to prove seven agents exist is
exactly the anti-pattern this policy exists to prevent.

## 2. The delegation record

Before `agents.spawn`, write the record. It is the contract and the audit trail.

| Field | Meaning |
|---|---|
| Assigned task | One imperative sentence |
| Assigned agent | `config_name` from the seven |
| Configured model | The `active_model` in that agent's file |
| Required inputs | File paths, commits, reports the agent must read |
| Assigned file scope | Explicit paths it may write; "read-only" when none |
| Dependencies | What must finish first, and what blocks on it |
| Expected deliverable | The exact answer shape you need back |
| Acceptance criteria | How you will judge it, in observable terms |
| Execution status | planned → running → done / failed / abandoned |
| Evidence reference | Session id, commit, command output, or the report path |

`agents.spawn` starts the child with **only** the `message` you give it. It does not see your
conversation. Put the full brief in the message: role, task, file scope, inputs, deliverable,
constraints, and the host rules for its role. An under-specified brief is your defect, not the
child's.

## 3. Sequencing and concurrency

Configured limits live in `.vibe/config.toml`:

- `max_concurrent_subagents = 3` — children running a turn at the same time. A spawn or message
  beyond that fails until one of them finishes its turn.
- `max_subagents = 8` — children alive at once. A spawn beyond that closes the one that has waited
  longest.

Practical rules:

- Batch at most three spawns per turn; wait, then continue.
- Sequence anything where one result feeds another.
- Reuse an existing child with `agents.send_message` for follow-up on the same subject instead of
  spawning a second one.
- A child cannot delegate further: `agents.spawn` is disabled in every specialist profile. If a
  specialist needs another discipline, it reports back and you delegate.
- Heavy QA is exclusive across the whole team. Only one full browser suite, production build or
  Lighthouse batch on InstaBox at a time.

## 4. Source ownership and conflicts

Two writers must never touch the same file concurrently.

- Give each writing agent a disjoint file scope, written into the brief.
- When two roles genuinely need the same area, run them one after the other and say so.
- Shared interfaces — types, contracts, i18n keys, evidence schemas — are the principal's to
  reconcile. Decide the shape before the writers start; do not let two agents invent two shapes.
- Inspect the real `git diff` before integrating. A claim without a diff is not integrated.
- **Never** resolve a conflict with `git reset --hard`, `git checkout -- <paths>`, `git clean`,
  `git stash drop`, or any other destructive reset. Read, reconcile by hand, keep both sides where
  both are justified.
- Preserve uncommitted work: snapshot before any operation that could lose it, exactly as
  `DEVELOPMENT_POLICY.md` describes.
- Only the principal commits and pushes, and only when the delegation explicitly covered it.

## 5. Testing coordination

- All execution goes to InstaBox `muse-2` through the `instabox` CLI. Never AWS.
- Before starting heavy work, check whether it is already running: `instabox jobs ls muse-2`,
  `instabox ps muse-2`, `instabox disk muse-2`.
- Long runs use `instabox exec --background` plus `instabox jobs logs|wait`, so a dropped
  connection does not lose the run.
- Stop what you start. Nothing may be left listening on 3000, 3100 or 3200.
- Do not run two full Playwright inventories against the same checkout at the same time; the
  `webServer` build and the browser profile collide.
- `scientific`, `security`, `reviewer` and `documentation` never execute suites. Only `qa` does.

## 6. Validating what comes back

A specialist's summary is a claim. Before you repeat it:

1. For code: open the files it named; check the diff; confirm the import graph still typechecks.
2. For tests: confirm the command, the host, the commit and the counts. "Should pass" is not a pass.
3. For science: confirm the citation exists in the repository's own reference set; a plausible
   looking reference with no source is a rejection.
4. For reviews: check that the reviewer read the actual change, not the summary of it.
5. For anything unverifiable: report it as unverified.

## 7. Failure handling

- A spawn rejected with `subagent_type_rejected` means that agent file is invalid — usually an
  unknown `active_model`, missing `description`, or instructions over 65 536 characters. Fix the
  file, or report the blocker; never point the role at an unapproved model to make it work.
- A spawn refused by the concurrency limit is not a failure of the child: wait and retry.
- A child that stalls: `agents.interrupt`, then decide whether to re-brief it or do the work.
- A child that returns a refusal or an empty answer: re-brief with tighter scope. Do not spawn a
  duplicate in the same breath.
- Config that does not load: read the startup warning. A project `.vibe/` is ignored entirely in an
  untrusted folder, and the session silently starts on `default`.

## 8. Token efficiency

The team exists to spend model tokens where they change the outcome, not on ceremony.

- **Minimum specialists per task.** Activate only the roles the task actually needs. A checkpoint that
  needs one reviewer spawns one reviewer. Never activate all seven to "check" anything; the seven-role
  delegation suite was verified once and is not re-run unless configuration changes invalidate it.
- **Narrow briefs, relevant context only.** The brief carries the task, the file scope and the paths
  the child must read — not the whole mission history. Point at retained evidence (`research/`,
  acceptance registers, `docs/agent/CURRENT_STATE.md`) instead of pasting logs or re-reading large
  documentation trees.
- **No duplicated exploration or verification.** One child investigates an area; others reference its
  report. Two children never read the same large tree or run the same suite.
- **One consolidated report.** Findings come back to the principal and go to the owner as one report;
  intermediate recaps are not repeated upward.
- **Token usage is read, never estimated.** Report only numbers from the runtime export
  (`--output-dir .../export.json`: `usage` per session and per subagent, `cost_usd`). `cost_usd` is
  `0.0` on this installation — unpriced, not free. No subscription or cost forecasts.
- **Model assignments change only explicitly.** Never re-point a role at another model silently; a
  change is a config commit with a reason, and the runtime record (`subagents[].model`) is the proof.

## 9. Consolidated reporting

One report per mission, to the owner, in this order:

1. Objective as given.
2. What was done, by which agent, on which model.
3. What was verified, with the command and the observed result.
4. What failed, and why.
5. What remains open, and what would close it.
6. Final Git revision and branch.

Do not estimate token usage or cost you did not read from the runtime export. Do not present a
subagent's optimism as a finding. Keep engineering acceptance, numerical verification, scientific
validation, licensing eligibility and production eligibility in five separate columns.
