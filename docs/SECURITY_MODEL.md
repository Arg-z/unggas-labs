# Security model

## Assets

- Integrity of the scientific output.
- User privacy: calculator inputs and results.
- Availability of a small public site.

## Trust boundaries

| Boundary | Control |
|----------|---------|
| Browser input | `evaluate()` validation before compute |
| Server → browser | React escaping; KaTeX rendered with `throwOnError: false` on trusted registry strings |
| HTTP | CSP, nosniff, frame denial, referrer policy, permissions policy |
| Host | systemd dynamic user, loopback bind, nginx TLS |

## Input handling

All calculator inputs are strings parsed once. Empty is missing, not zero. Non-finite, negative,
fractional-integer, out-of-range and impossible values are rejected with a message. Declared
outputs must be finite. `compute` is wrapped in try/catch, so a thrown error becomes a controlled
failure rather than a stack trace.

## Content security policy

`default-src 'self'`; scripts and styles allow `'unsafe-inline'` because Next injects a bootstrap
script and Tailwind/KaTeX emit inline style attributes. No third-party origin is allowed. If a
future feature needs one, add it explicitly and document why.

## Privacy

No account, database or analytics. Inputs never leave the browser. Only `ul-theme` and `ul-lang`
cookies plus `ul-favorites`/`ul-history` in localStorage.

## Denial of service

Next.js route handlers are not used; pages are static or cookie-dependent. Extremely large numeric
inputs are rejected as non-finite after conversion. No user-supplied string reaches a shell, SQL
query or filesystem path.

## Dependency hygiene

Lockfile committed. Run `pnpm audit` before release. Remove unused dependencies rather than
silencing advisories.
