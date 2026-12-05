# Security Verification Report

## Positive
- CSP, frame-ancestors none, nosniff, DENY, referrer and permissions policies present on production responses.
- Source-URL validation rejects javascript/data/file/blob, credentials, control characters and malformed URLs (3/3 tests).
- RFC 4180 CSV parser and import-security tests pass (duplicate IDs, prototype pollution, formula/markup handling).
- Imported trust/licence/production claims are normalized; no automatic trusted status.

## XLSX residual risk — CLOSED BY DISABLING IMPORT
XLSX import is disabled in the UI and `parseIngredientXlsx` fails closed; bounded decompression is not implemented. XLSX export remains enabled. This avoids claiming metadata-only protection.

## Findings
- `pnpm audit`: 1 low (KaTeX prototype pollution), 2 moderate (uuid buffer bounds via transitive use; glob ignore bypass in tooling). No high/critical.
- `dangerouslySetInnerHTML` usages: static theme bootstrap, JSON-LD from own data, and KaTeX-rendered formula HTML. Manual review found no direct user-controlled HTML injection; formal penetration test NOT_RUN.
- **CRITICAL production finding:** live `/_next/static/chunks/*.js` return HTTP 500 due process/disk artifact mismatch. Release blocker; not modified.
