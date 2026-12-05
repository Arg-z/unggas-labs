# Security policy

## Reporting

Email `security@unggaslabs.tech` or open a private GitHub security advisory. Do not publish an
exploit before a fix is available. There is no bug bounty.

## Scope

- The Next.js application and its HTTP headers.
- The calculation engine (input validation, denial of service through pathological input).
- Deployment configuration (systemd unit, nginx vhost, TLS).

Out of scope: the scientific correctness of a cited source, and decisions taken from a result.
Those are methodology issues; see `docs/SCIENTIFIC_METHODOLOGY.md`.

## Design

- No authentication, no database, no server-side user data.
- Calculator inputs never leave the browser.
- Only two functional cookies (`ul-theme`, `ul-lang`) and localStorage for favorites/history.
- CSP, `X-Content-Type-Options`, `X-Frame-Options: DENY`, Referrer-Policy and Permissions-Policy
  are set in `next.config.ts`.
- Dependencies are pinned by lockfile; run `pnpm audit` before each release.

## Supported versions

Only the latest deployed release receives fixes.
