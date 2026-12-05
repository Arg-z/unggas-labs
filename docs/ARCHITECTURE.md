# Architecture

## Shape

A single Next.js App Router application with no runtime data store. Everything scientific lives in
`src/lib/calculations/`; everything presentational lives in `src/app/` and `src/components/`.

```
types/calculator.ts        contract: input, output, definition, outcome
lib/calculations/engine.ts units, categories, validation, evaluate, formatNumber, define()
lib/calculations/*.ts      one module per category, exporting CalculatorDefinition[]
lib/calculations/index.ts  registry, lookup maps, search index, related calculators
data/references.ts         verified reference records
app/                       server components; one dynamic route resolves category or calculator
components/                client form/search/theme, server-safe primitives
```

## Request flow

1. A route asks `getLocale()` for the `ul-lang` cookie.
2. The page reads the registry, not a database.
3. `CalculatorForm` receives only the calculator `id`. It looks the definition up from the shared
   registry, so the same pure compute function runs on the client.
4. `evaluate()` converts each input to its dimension base unit, validates it, calls `compute`, then
   checks every declared output for finiteness.
5. Rendering is static where possible; only the form and search hydrate.

## Why one dynamic route

`/calculators/[slug]` resolves a calculator first, then a category, then 404. This keeps category
and calculator URLs flat, avoids duplicated layouts, and lets the sitemap enumerate one list.

## Extension point

Adding a calculator is one registry entry. No route, component or sitemap edit is required.
`define()` supplies defaults for method version, status, species and empty assumption lists; a
calculator that needs different values overrides them explicitly.

## Constraints

- No database, auth, AI, paid API, or server-side calculation.
- No client component imports server-only modules; the engine is dependency-free TypeScript.
- Scientific prose is English. UI chrome is bilingual through `lib/i18n.ts`.
