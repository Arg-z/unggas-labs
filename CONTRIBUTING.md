# Contributing

## Ground rules

1. Scientific accuracy outranks feature count. A wrong number is a defect, not a preference.
2. Never invent a reference, DOI, page number, standard value or benchmark.
3. Do not add a feature that implies a recommendation the method cannot support.
4. Keep calculations pure and client-side. No database, auth, AI or paid API.

## Adding a calculator

1. Add a `define({...})` entry to the module matching its category in `src/lib/calculations/`.
2. Declare inputs with units, outputs with display precision, the LaTeX formula, interpretation,
   assumptions, limitations, validation status and existing `referenceIds`.
3. Provide a worked `example` whose expected outputs are correct by hand.
4. If the formula is shared with another calculator (FCR, IP/EPEF), reuse the function — do not
   copy the equation.
5. Run `pnpm typecheck && pnpm lint && pnpm test`. The registry test checks count, uniqueness,
   documentation completeness, reference resolution and worked examples.

The directory, search index, metadata, sitemap and category pages update automatically.

## Validation status

- `verified`: definitional equation with traceable references.
- `experimental`: empirical or industry convention. State the limitation explicitly.
- `unverified`: primary source could not be confirmed. Avoid unless unavoidable.

## Style

- TypeScript strict, no `any`, no non-null assertion where a guard fits.
- Tailwind utility classes; shared primitives in `src/components/ui.tsx`.
- Scientific prose in English; UI strings go through `src/lib/i18n.ts`.
- Prettier: `pnpm format`.

## Commits

Atomic commits with a scoped message, e.g. `feat(calculators): add water-to-feed ratio`.
Do not mix refactors, features and documentation in one commit.
