# IndexedDB Architecture

Single database `unggaslabs-feed`, version 2. Stores: formulations, history, ingredients, profiles, prices, preferences, metadata. Existing v1 databases upgrade in place; `onupgradeneeded` creates any missing store, so a partial-v1 schema is repaired without deleting user records. Connections close on `versionchange`; upgrades blocked by another tab return a structured error.

Repository layer in `src/features/feed-formulation/db.ts` owns reads/writes. Writes use transaction completion events. No second initialization path. Data remains browser-local and may be evicted; backups are required.
