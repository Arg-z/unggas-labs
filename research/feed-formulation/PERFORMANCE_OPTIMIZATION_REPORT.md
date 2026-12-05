# Performance Optimization Report — Product 002

No quantified benchmark is claimed; formal measurement is deferred to Final QA.

## Worker lifecycle
- Replaced one-worker-per-request with a single active worker.
- `RequestGate` accepts only the newest response ID; late responses are ignored.
- New requests, cancellation and component unmount terminate the worker.
- Input changes invalidate and terminate in-flight work, preventing stale results from being displayed.
- Worker start failures surface a user-facing error without leaving a dangling worker.

## Bundle and loading
- PDF (`pdf-lib`) and XLSX (`exceljs`) exporters are dynamically imported only when the user requests an export.
- ExcelJS was already dynamically imported by parsers; this remains unchanged.
- Reference datasets and the solver/WASM remain outside the initial export path.

## Database and I/O
- Cached IndexedDB connection is reset on `versionchange`, `close`, open error and blocked upgrade.
- `put`/`remove` now await the transaction outcome, not only the request.
- Formulation save writes formulation, history snapshot and last-result preference in one transaction.
- Backup restore keeps validation before writes and aborts on failure.

## Final pass
- IndexedDB v3 adds formulation name, history formulationId, ingredient name and price ingredientId/date indexes; price lookup uses the index.
- Merged ingredient catalogue is cached and invalidated on ingredient writes.
- Production build isolation uses `NEXT_DIST_DIR`; isolated build passed without changing `.next`.
- Still open for Final QA: formulation-name lookup, reference-data duplication, FCP/TTI, bundle and solver memory measurement.
