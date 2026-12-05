# Performance

## Targets

| Metric | Target | Status |
|--------|--------|--------|
| LCP (mobile, p75) | < 2.5 s | not measured |
| CLS | < 0.1 | not measured |
| INP | < 200 ms | not measured |
| JS shipped to a calculator page | small, no chart library | by construction |
| Build | succeeds on 2 vCPU / 2 GB | verified during release |

No Lighthouse or field score is published until it is measured on production hardware. The table
records intent, not results.

## Design choices that help

- Server components for every page except the form, search, header toggles and directory filter.
- No database call on any request; the registry is bundled at build time.
- No chart library. ECharts is deliberately absent.
- KaTeX CSS and HTML are the only heavy scientific asset; formulas render on the server.
- Fonts are the system stack; no web font request.
- Icons are tree-shaken Lucide imports, not an icon font.
- `output: "standalone"` keeps the runtime image small.

## Measuring

```bash
pnpm build
pnpm start
# then run Lighthouse against http://127.0.0.1:3000
```

Record device, connection profile, build commit and date with any published number. Do not quote a
score from a different machine or a development build.

## Server capacity

The release host has 2 vCPU, ~1.9 GB RAM and 2 GB swap. Builds run serially; parallel heavy jobs
are avoided. Runtime memory is dominated by Next.js, not by calculations, which are client-side.
