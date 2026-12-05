# Architecture

`src/lib/nutrition` (types, units, data), `src/lib/optimization` (model, LP, solver, verify, sensitivity, report), `src/features/feed-formulation` (UI, storage, worker hook), `src/workers/optimization.worker.ts`. UI and solver share one typed model; no business logic in components.
