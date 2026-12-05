# E2E Fixture Isolation Report

Test build: `NEXT_PUBLIC_E2E_FIXTURES=1`; fixtures injected only for that build.
Normal build: alias maps `@/data/feed/e2e-fixtures` to an empty module when the flag is off, for both webpack and Turbopack.
Guard: `scripts/verify-production-build.mjs` rejects the E2E flag or synthetic markers in `.next`. Result: PASS after a clean build.
Normal production server smoke: `/`, `/calculators`, `/calculators/feed-conversion-ratio`, `/feed-formulation/workspace` returned 200; `SYNTHETIC_SERVED=NO`.
No query parameter, public route or client switch enables fixtures. Production eligibility policy unchanged.
