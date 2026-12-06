# Development Policy

## 1. Branch model

- `main` is the release line. It is **never** a working branch. No direct commits, no merging into
  it without explicit owner authorization in the live conversation.
- Each mission works on its own branch, e.g. `mission-003-poultry-prediction`. One mission, one
  branch, pushed to `origin`.
- **Never delete a branch**, local or remote, including superseded `mission-*` and `backup/*`
  branches. They are the rollback and archaeology record.
- Never force-push. If history must move, say so and wait for authorization.
- Before starting work: `git fetch origin`, confirm the accepted baseline revision, and branch from
  it — not from a stale local `main`.

```bash
cd /home/ubuntu/unggas-labs
git fetch origin
git status --porcelain -b
git log --oneline -3
```

## 2. Uncommitted work is not disposable

Before any operation that could lose work (`checkout`, `switch`, `restore`, `clean`, `stash drop`,
worktree removal), do all three:

1. **Inspect** — `git status --porcelain`, `git diff --stat`, `git diff` of anything unexplained.
2. **Preserve** — write a bundle outside the work tree:

   ```bash
   mkdir -p /home/ubuntu/preserved/<date>
   git status --porcelain    > /home/ubuntu/preserved/<date>/status.txt
   git diff                  > /home/ubuntu/preserved/<date>/tracked.patch
   git ls-files --others --exclude-standard > /home/ubuntu/preserved/<date>/untracked.txt
   tar czf /home/ubuntu/preserved/<date>/worktree.tar.gz \
     --exclude=node_modules --exclude='.next*' --exclude=playwright-report --exclude=test-results .
   ```

3. **Compare** — decide by evidence, not by assumption:

   ```bash
   # is this file already what the accepted revision contains?
   git show <accepted-rev>:path/to/file | cmp -s - path/to/file && echo identical
   ```

Only then change the tree. If a file differs from the accepted revision, prove it is superseded
before you drop it; if you cannot, keep it and say so.

## 3. Generated files

Four files show up dirty after a normal build or QA run. The current tree is not evidence of
intent — these are tool output.

| File | Why it changes | Disposition |
|---|---|---|
| `next-env.d.ts` | Next.js rewrites the `/// <reference>` imports to the active `distDir` (`.next`, `.next-dev`, `.next-prod`). The file says "should not be edited". | Generated. Restore before committing. Never commit. |
| `tsconfig.json` | Next.js appends `include` globs for each `distDir` it has built into (`.next-dev`, `.next-prod`). | Generated. Restore before committing. Never commit. |
| `research/feed-formulation/NUTRIENT_SCHEMA_MIGRATION.json` | Only `generatedAt` changes when the data pipeline re-runs. | Regenerated. Do not commit timestamp churn. |
| `research/feed-formulation/dataset-inventory.json` | Only `generated_at` changes for the same reason. | Regenerated. Do not commit timestamp churn. |

Rule: **restore, do not commit.**

```bash
git checkout -- next-env.d.ts tsconfig.json
```

If a *content* change in one of those research JSON files is genuinely intended, that is a separate,
reviewed commit with a stated reason — never a side effect of running tests.

Build into ignored output only: `.next/`, `.next-dev/`, `.next-prod/`, `out/`, `coverage/`,
`playwright-report/`, `test-results/`, `*.tsbuildinfo`, `*.log` are already ignored. Do not add a
`distDir` that is not ignored.

## 4. Commits

Atomic, scoped, imperative. Match the existing history:

```
feat(product-003): integrate prediction workflows, artifacts, history and backup
fix(security): neutralize spreadsheet formulas in CSV exports
docs(product-003): close R2/R3 staging and rollback evidence
test(e2e): verify historical price application
chore: ignore TypeScript build info
```

- One concern per commit. Never mix a refactor, a feature and documentation.
- The message states what changed and why it matters; it does not narrate the session.
- Verify before committing: `pnpm typecheck`, `pnpm lint`, `pnpm test` — executed **on InstaBox**.
- Never commit build output, evidence duplicates, editor state, `.env*`, or anything under
  `/tmp`.
- Do not amend or rebase a commit that has been pushed.

## 5. Git identity

The sandbox has no Git identity configured and that is deliberate; identity is machine-local
configuration, not repository content. Configure it before the first commit on a host:

```bash
git config --user.name  "<name>"
git config --user.email "<address>"
```

Do not commit a personal email address into the repository for an agent identity.

## 6. Secrets and repository hygiene

The repository may be publicly readable. Assume every byte is public.

Never commit:

- API keys, access tokens, refresh tokens, session cookies;
- private SSH keys, certificates, `known_hosts`;
- database credentials, `.env` files, connection strings;
- machine identifiers, IP addresses, hostnames, account or plan details;
- private research data, licensed datasets, personal email addresses.

Where they actually live: protected local configuration on each host, outside the repository. Read
them from there at runtime:

```bash
export INSTABOX_API_KEY="$(cat ~/.config/instabox/api-key)"
```

Before pushing, scan what you are about to publish:

```bash
git diff --cached | grep -nEi '(api[_-]?key|secret|token|password|passwd|private key|BEGIN [A-Z ]*PRIVATE KEY|ibk_|ibssh_|ghp_|AKIA)' || echo clean
grep -rnEi '(ibk_|ibssh_|ghp_|AKIA|BEGIN [A-Z ]*PRIVATE KEY)' docs/agent/ AGENTS.md || echo clean
```

If a credential reaches a commit, stop. Do not rewrite history to hide it and do not push; report it.

**Repository visibility** is changed only by the owner. Never toggle it, never add a collaborator,
never create a public fork for convenience.

## 7. Dependencies

- Adding a runtime dependency needs a written reason in the commit or the report. Product 003
  deliberately shipped no charting and no ML library.
- Change the lockfile only through `pnpm add` / `pnpm remove`, never by hand.
- `pnpm install --frozen-lockfile` in any reproducible build.
- Known accepted advisories are recorded in
  `research/poultry-prediction/final-qa/PHASE_J_ACCEPTANCE.md`. Do not "fix" them by upgrading a
  transitive package inside a frozen product without authorization; document and defer.

## 8. Code standards

- TypeScript strict. No `any` (`@typescript-eslint/no-explicit-any` is an error). No non-null
  assertion where a guard fits.
- Keep calculation, optimization and prediction logic pure and client-side. No database, no auth, no
  AI, no paid API, no server route that stores farm data.
- Shared UI primitives in `src/components/`. Tailwind utilities, no ad-hoc stylesheets.
- Scientific prose in English. UI strings through `src/lib/i18n.ts`, both languages always.
- Every user-supplied string that becomes CSV goes through `src/lib/csv-safety.ts`. Formula-leading
  values are neutralized, numbers preserved, quoting intact.
- Format with `pnpm format` before committing large edits.

## 9. Feature freeze

Product 003 is frozen (`FEATURE_FREEZE: ACTIVE`). While frozen the only accepted changes are:

- a defect that breaks a stated acceptance criterion;
- a security fix;
- documentation, evidence and infrastructure work.

Anything else waits. Product 004 implementation is not authorized; do not scaffold it, stub its
routes, or "prepare" its modules inside this branch.
