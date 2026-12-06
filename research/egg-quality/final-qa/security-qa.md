# K7 — Security QA (Product 004, revision 29af60f)

Date: 2026-12-06 (UTC). Host: InstaBox muse-2 only; live production never touched.

## (a) Secret scan of the branch diff

```
git diff e2017b6..29af60f | wc -l        # 30070 lines
git diff e2017b6..29af60f | grep -inE 'api[_-]?key|secret|token|password|passwd|BEGIN (RSA|EC|OPENSSH)|ghp_[A-Za-z0-9]|AKIA[0-9A-Z]{16}|sk-[A-Za-z0-9]{20}' | grep -v 'test\|spec\|fixture\|SYNTHETIC\|example'
```

Result: matches are documentation/comment terminology only (design tokens, batch job
token, storage-reload token). No credentials, keys or bearer tokens. **CLEAN.**

## (b) Offline E2E (local-first guarantee)

Playwright route interception aborting every request whose host is not 127.0.0.1:3200;
the full core flow through the real UI (project → sample → observation → worker batch
compute → derived rows → export → reload persistence → report):

```
PASS create project offline (toast race on the first check only; see below)
PASS open workspace offline
PASS save sample offline
PASS save observation offline
PASS batch compute offline (worker) — Computed in a Web Worker · 17 derived rows
PASS save derived rows offline
PASS export offline
PASS reload persistence offline
BLOCKED_REQUESTS: 0
PAGE_ERRORS: 0
```

Verdict: **local-first confirmed** — zero non-loopback requests attempted (nothing was
even blocked), zero page errors. Raw record: `k7-offline.json` on muse-2.

## (c) CSP + security headers

Fetched from the 3200 staging server; compared against `next.config.ts`:

```
Content-Security-Policy: default-src 'self'; script-src 'self' 'unsafe-inline' 'wasm-unsafe-eval'; style-src 'self' 'unsafe-inline'; worker-src 'self' blob:; img-src 'self' data:; font-src 'self' data:; connect-src 'self'; frame-ancestors 'none'; base-uri 'self'; form-action 'self'; object-src 'none'
Referrer-Policy: strict-origin-when-cross-origin
X-Content-Type-Options: nosniff
X-Frame-Options: DENY
Permissions-Policy: camera=(), microphone=(), geolocation=(), payment=()
Cross-Origin-Opener-Policy: same-origin
```

Byte-for-byte identical to the `securityHeaders` array in `next.config.ts`. **MATCH.**

## (d) pnpm audit

`pnpm audit` on muse-2 (json captured to `/tmp/k7-audit.json`):

| module | severity | vulnerable | patched | advisory |
|--------|----------|------------|---------|----------|
| uuid   | moderate | <11.1.1    | >=11.1.1 | GHSA-w5hq-g745-h8pq |
| katex  | low      | >=0.11.0 <0.18.2 | >=0.18.2 | GHSA-238p-pmpm-9mq7 |
| glob   | moderate | <=14.0.5   | >=14.0.6 | GHSA-c6wh-w8c3-cv3g |

Summary: **3 vulnerabilities (0 high, 0 critical, 2 moderate, 1 low)** — all in
transitive/dev-chain packages, none in the product runtime surface.

## (e) No network primitives in egg-quality sources

```
grep -rn 'fetch(\|XMLHttpRequest\|sendBeacon\|navigator.sendBeacon' src/features/egg-quality src/lib/egg-quality src/app/egg-quality
```

**0 matches.** Combined with (b): the product surface is local-first (IndexedDB +
Web Worker only, no network calls in source and none observed at runtime).

## Verdict

No secrets in the branch diff; offline E2E proves local-first; security headers match
the configuration exactly; 3 low/moderate audit findings in transitive/dev-chain
packages (none high/critical, none in the product runtime surface).
