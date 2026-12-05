# Testing

## Layers

**Registry tests (`tests/calculators.test.ts`).** Exactly 40 calculators, 8 non-empty categories,
unique ids and slugs, search index parity, metadata completeness, references resolve, every worked
example produces every declared output.

**Validation tests.** Blank is missing not zero; negatives rejected; zero denominator rejected;
fractional whole-number fields rejected; impossible counts rejected; unit conversion yields the
same physical result.

**Known-value tests.** FCR = 2 for 12000/6000; hen-day = 80% for 480/600; IP equals EPEF; mortality
plus livability equals 100.

**End-to-end (`e2e/smoke.spec.ts`).** Home renders, directory shows 40, FCR computes and rejects a
zero denominator, unknown route returns 404, sitemap and robots respond. Requires Playwright
browsers (`pnpm exec playwright install chromium`).

## Commands

```bash
pnpm test              # Vitest, no browsers
pnpm test:coverage     # V8 coverage over src/lib/calculations
pnpm test:e2e          # Playwright; builds and starts on port 3100
pnpm typecheck
pnpm lint
```

## What is not claimed

- E2E was configured but browser binaries were not installed in the build environment.
- Lighthouse was not run; no score is published.
- No performance benchmark is asserted without measurement.
