# Production Artifact Isolation — Product 002

## Read-only findings (2026-12-06)
- Service: `unggaslabs.service`, active, `WorkingDirectory=/home/ubuntu/unggas-labs/.next/standalone`, `node server.js` on `127.0.0.1:3000`.
- Local and public health checks return HTTP 200.
- Running process started 2026-12-05 18:00 WIB, built from the revision current at that time (`e289c38`, on `main` history).
- The development repository and the live `.next/standalone` directory were shared. Test builds overwrote `.next` on 2026-12-06 01:27 with a branch working-tree build. The running process still holds the older build in memory; on-disk artifacts no longer match it.
- No unggaslabs deployment script was found; the service file is `/etc/systemd/system/unggaslabs.service`. Production was not restarted, stopped, rebuilt or modified.

## Isolation implemented
- `next.config.ts` now honours `NEXT_DIST_DIR` and defaults to `.next`.
- Playwright builds and starts with `NEXT_DIST_DIR=.next-dev`; `.next-dev/` is gitignored and ignored by ESLint.
- An isolated production build was executed with `NEXT_DIST_DIR=.next-dev pnpm build`: PASS. The live `.next/BUILD_ID` mtime was unchanged before and after.
- Future test builds cannot overwrite `.next` unless `NEXT_DIST_DIR=.next` is explicitly set.

## Recovery procedure (requires owner authorization)
1. Freeze merges and confirm the exact commit to deploy.
2. Build in a separate directory/clone with `NEXT_DIST_DIR=.next-prod` and verify `verify-production-build.mjs`.
3. Stop the service only with authorization, switch `WorkingDirectory` to the verified standalone artifact, start, and check `/`.
4. Keep the previous artifact for rollback; never build inside the live directory.
5. Confirm the running build ID matches the recorded release revision.

## Status
- Production: untouched, no deployment, no restart.
- Residual risk: the live process and on-disk artifacts are still out of sync until an authorized recovery.


## Final QA closure — 2026-12-06

- **Production recovery: PRODUCTION_RECOVERED.** Revision `e289c38`, BUILD_ID `pMlQl_heWgc38ooYYJCg9`, release `/home/ubuntu/releases/20261206-e289c38` via `/home/ubuntu/releases/current`. Public site 200; 79/79 referenced assets 200; hydration and calculator interactions pass; 0 console errors, 0 ENOENT.
- **Versioned release architecture** is active. Development/test builds never overwrite the active release; production is switched by the `current` symlink.
- **XLSX import is deferred by explicit owner authorization.** Supported initial scope: CSV import/export, JSON import/export, XLSX export, PDF export. The earlier "CSV/XLSX import PASS" statement is superseded; native XLSX import is not claimed.
- **ESLint correction:** `.next-prod/**` ignored in `a7a45ff`; typecheck, lint and 204 unit tests pass.
- **a5 correction:** legacy IndexedDB is seeded before application initialization; XLSX tests assert fail-closed behavior (`4250647`). Both migration tests pass.
- **Full Playwright inventory (Instabox muse-2, 1 worker, 0 retries):** 240/258 passed, 18 failed in 19.2 minutes. Failures cluster in JSON interchange/import and historical snapshot immutability; all failures retained as evidence. Engineering status: **FINAL_QA_FAIL**.
- **Not executed:** performance benchmarks, Lighthouse, full manual WCAG 2.2 AA review, physical devices, rollback rehearsal. These remain NOT_RUN.
- **Scientific/legal:** 0 eligible ingredients, 0 eligible profiles, 21 canonical solver definitions, 95 registry-only definitions. BLOCKED.
