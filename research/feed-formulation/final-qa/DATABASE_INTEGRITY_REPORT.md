# Database Integrity Report

- Schema v3 indexes created: formulations.name, history.formulationId, ingredients.name, profiles.name, prices.ingredientId, prices.date.
- Migration v2→v3 preserving a formulation and creating indexes: PASS in Chromium, Firefox and WebKit smoke.
- Price lookup uses `prices.ingredientId`; catalogue cache invalidates on ingredient writes.
- Backup integrity in Chromium: 20/20 PASS, including merge/replace, conflicts, dangling references, invalid backups, synchronous and asynchronous failures, rollback after clears, deep-equality before/after failure, reload persistence, and subsequent recovery.
- Full backup suite in Firefox/WebKit and quota-recovery matrix on the final revision: NOT_RUN (Instabox offline).
- Simulated faults are test injection, not genuine browser quota exhaustion.
