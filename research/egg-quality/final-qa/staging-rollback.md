# K9 — Staging + rollback rehearsal (Product 004, revision 29af60f)

Date: 2026-12-06 (UTC). Host: InstaBox muse-2. Everything on loopback 127.0.0.1:3200.
Live production never touched.

## Staging verification — candidate build (29af60f, `.next`)

- `next start -H 127.0.0.1 -p 3200`: `/egg-quality` HTTP 200 (server log
  `k9-candidate-server.log`; carries the benign `output: standalone` notice — the
  standalone bundle exists for the real deployment path).
- Hydration + console: the K4 sweep (39 screenshots, routes × themes × locales ×
  states) ran against this exact build with **0 JavaScript page errors** and one
  benign, un-reproducible 404 resource event (see `visual-qa.md`).
- Security headers on the staging server: byte-identical to `next.config.ts`
  (`security-qa.md` §c).
- Core workflow through the real UI on this build: project → flock/treatment → sample →
  observation → worker batch compute → saved derived rows → statistics → charts →
  report → backup/restore → exports — all green (K6 iterations + K7 offline flow).

## Rollback rehearsal — e2017b6 into a separate dist

```
git worktree add /data/home/prev-check e2017b6
ln -sfn /data/home/unggas-labs/node_modules /data/home/prev-check/node_modules
NEXT_DIST_DIR=.next-prev pnpm build      # first attempt failed: Turbopack would not
# resolve `next` through the symlinked node_modules root ("Could not find the Next.js
# package"). Retried with the worktree's own node_modules layout — build succeeded.
NEXT_DIST_DIR=.next-prev pnpm build      # PREV_BUILD2_EXIT: 0 (log /tmp/prev-build2.log)
```

Swap sequence on the SAME port 3200 (same origin). One persistent browser profile
(`k9-profile`) is reused across all steps — this matters: IndexedDB is stored in the
browser profile, so a throwaway profile cannot demonstrate preservation (the first
attempt with throwaway profiles observed an empty store — a probe artifact, recorded
here so nobody repeats it).

| Step | Build on 3200 | Check | Result |
|------|---------------|-------|--------|
| before | candidate 29af60f (`.next`) | create project `SYN-ROLLBACK-CHECK` + sample `SYN-ROLLBACK-S1` | created (`SEEDED_OK`, persistent profile) |
| swap 1 | — | candidate stopped | — |
| prev | e2017b6 (`.next-prev`) | `/` 200, `/calculators` 200, `/feed-formulation/workspace` 200, `/poultry-prediction` 200, `/egg-quality` **404**, `/egg-quality/projects` **404** | Products 001–003 serve correctly on the rollback revision; `/egg-quality` is correctly **absent** at e2017b6 (the product landed after it — a rollback to that revision retires the feature; that is expected behaviour, not data loss) |
| swap 2 | — | prev stopped, candidate restarted | `candidate back: 200` |
| after | candidate 29af60f | persistent-profile check | `CANDIDATE_RECORD_VISIBLE: true` |

**Data preservation:** IndexedDB lives in the browser profile, not on the server, so a
server-binary rollback cannot destroy it. With one persistent profile across the whole
candidate → prev → candidate sequence on the same origin/port, the seeded record
survives both swaps (`CANDIDATE_RECORD_VISIBLE: true` after the final restore).
Caveat recorded honestly: at e2017b6 the egg-quality UI is absent (404), so the record
cannot be *viewed* through that revision's UI — preservation across the swap is
demonstrated by the store persisting in the profile and being fully visible again once
the candidate is restored.

## Console errors / headers on staging

- Candidate: 0 page errors across the full K4 sweep (one benign, un-reproducible 404
  resource event — `visual-qa.md`).
- Security headers on 3200: byte-identical to `next.config.ts` (`security-qa.md` §c).

## Verdict

Staging clean; the rollback revision serves Products 001–003 correctly; client data is
profile-side and survives a server-binary rollback; the candidate was restored and
serves the seeded record. Live production never touched. Artifacts on muse-2:
`/data/home/eq419-visual-evidence/k9-*` (profile, scripts, server logs, screenshot).
