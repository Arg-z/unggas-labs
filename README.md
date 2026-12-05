# UnggasLabs Poultry Calculator

Scientific poultry calculators for growth, egg production, nutrition, hatchery, population, housing, water
and economics. Local-first: every calculation runs in the browser.

- Production: <https://unggaslabs.tech>
- Stack: Next.js App Router, TypeScript strict, Tailwind CSS, KaTeX, Vitest, Playwright
- 40 calculators, 8 categories, 5 species, bilingual interface (EN/ID)
- No account, no database, no AI, no paid APIs, no farm data uploaded

## Quick start

```bash
corepack enable
pnpm install
pnpm dev            # http://127.0.0.1:3000
pnpm typecheck
pnpm lint
pnpm test
pnpm build
pnpm start
```

## How it works

`src/lib/calculations/engine.ts` holds unit conversion, validation and the evaluate loop.
Each calculator is one registry entry in `src/lib/calculations/*.ts`: metadata, inputs, outputs,
LaTeX formula, references and a pure `compute` function. UI, search, metadata, sitemap and tests
read from the same registry, so adding a calculator requires no new page.

```
src/app/                 routes (home, directory, calculator, methodology, legal)
src/components/          header, calculator form, directory, search, primitives
src/lib/calculations/    engine, registry and calculator modules
src/data/references.ts   verified reference list
tests/                   Vitest unit and registry tests
e2e/                     Playwright smoke tests
docs/                    architecture, SRS, specification, methodology, deployment
```

## Scientific policy

Every calculator states its formula, variables, units, worked example, assumptions, limitations,
validation status and references. Statuses:

- **verified** — follows a published definition with traceable references;
- **experimental** — industry or empirical convention, useful for comparison, not validated biology;
- **unverified** — primary source could not be confirmed. No calculator is currently in this class.

No benchmark is displayed unless it can be verified. No DOI, page or standard value is invented.
Scientific prose is English; interface chrome is English and Indonesian.

## Product 002 — Feed Formulation Engine

Routes under `/feed-formulation`: workspace, ingredients, nutrient requirements, saved formulas,
comparison, sensitivity, methodology, references and documentation. Least-cost and manual
formulation use a HiGHS WebAssembly linear-programming solver in a Web Worker. Every solution is
recomputed and verified independently before it is shown as valid.

```bash
pnpm test        # includes LP, solver, infeasibility, manual and data tests
```

Reference ingredient and requirement data are secondary transcriptions and are marked as such.
They are not laboratory results and must be reviewed before commercial use. See
`docs/feed-formulation/`.

## Deployment

`output: "standalone"`. See `docs/DEPLOYMENT.md` for systemd + nginx + TLS and the Docker alternative.

## License

MIT. See `LICENSE`.
