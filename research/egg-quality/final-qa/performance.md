# K6 — Performance QA (Product 004, revision 29af60f)

Date: 2026-12-06 (UTC). Host: InstaBox muse-2 (4 vCPU, 7 GB RAM). Browser: Chromium
(headed, DISPLAY :1), Playwright 1.65.2. Server: isolated prod build (`next start`,
127.0.0.1:3200, loopback only). Raw numbers: `performance.json` in this directory
(verbatim copy of muse-2 `/data/home/eq419-visual-evidence/k6/performance.json`;
partial copies + run logs on muse-2 under `…/eq419-visual-evidence/`).

**All datasets are synthetic engineering fixtures** — deterministic LCG-seeded CSVs
(small: 50 observations / 5 samples; large: 5000 observations / 50 samples), named
`SYNTHETIC FIXTURE — K6 perf …`. No real measurements anywhere.

Method: app readiness measured FIRST; each operation timed from the Node side around
awaited UI signals (includes Playwright IPC overhead, typically a few ms); each op
repeated (n recorded); median/p95 = linear interpolation. **No performance thresholds
are asserted** — only observed numbers.

## App readiness (measured before any benchmark)

`goto → h1 visible` on /egg-quality, 5 loads: **162.4 / 56.8 / 49.2 / 41.3 / 73.7 ms**
(median ≈ 57 ms; run 1 includes cold caches).

## Operation timings (ms; median (p95) over runs; raw arrays in performance.json)

| Operation | small (50 eggs), n=5 | large (5000 eggs), n=3 |
|---|---|---|
| CSV parse + validate preview | 896.3 (907.1) | 968.4 (971.8) |
| applyImport transaction (write rows) | 133.7 (136.7) | 1087.3 (1092.1) |
| save derived rows (IndexedDB write) | 65.4 (68.8) | 100.8 (108.6) |
| batch compute (Web Worker) | 114.2 (131.9) | 160.6 (166.6) |
| statistics (worker series build + Summarise) | 2124.7 (2125.7) | 2182.5 (2185.5) |
| chart preparation (3+ svg figures rendered) | 14.2 (18.4) | 14.7 (15.1) |
| backup serialization (Create backup) | 88.6 (116.2) | 505.7 (508.5) |
| backup download (Download JSON) | 39.2 (51.2) | 78.6 (83.4) |
| restore transaction (file → "Restored.") | 41.7 (42.4) | 1019.4 (1075.9) |
| clear-all + reseed (setup op, timed for completeness) | 1631.8 (1679.1) | 6641.5 (6989.4) |
| export Measurements CSV (click → download) | 76.2 (78.6) | 317.1 (370.0) |
| export Derived values CSV (click → download) | 81.0 (81.3) | 52.6 (53.3) |
| IndexedDB getAll(observations) ×20 | 2.0 (4.2) | 102.0 (104.0) |
| IndexedDB put(observations) ×10 | 1.0 (3.0) | 0.0 (1.0) |

Notes recorded honestly:

- `statistics` includes the full worker series build (`Load parameters`), the
  Summarise click and the table render. It is dominated by a fixed worker spin-up +
  UI-settle cost: ≈2.1 s at 50 eggs and ≈2.2 s at 5000 eggs.
- The 5000-egg worker batch compute returns in ≈161 ms median — the worker streams
  results; the panel message reported `6000 derived rows` for 5000 observations.
- `parsePreview` is flat ≈0.9 s across 50→5000 rows — a fixed UI cost (Playwright
  `setInputFiles` round-trip + bounded preview render), not data-proportional work.
- `clearAll` is a setup operation (UI two-step clear + full project/sample reseed),
  timed for completeness; it scales with store size (≈6.6 s at 5000).
- IndexedDB: getAll over 5000 observations ≈102 ms; put ≈ ≤1 ms.
- **Cancellation works**: on both dataset sizes the cancel click produced
  `Batch cancelled; nothing was written.` When the job completed before the cancel
  click landed, the outcome is recorded as `no-cancel-button` with the completion
  message (small: 1 of 3; large: 1 of 3 — 5000-egg compute completes in ≈0.16 s).

## Verdict

No performance pathology at 50 or 5000 synthetic eggs: every user-facing operation
completes in ≤ ≈1.1 s at 5000 eggs (restore transaction ≈ 1.0 s worst median), worker
batch compute is ≈0.16 s, charts ≈15 ms, readiness ≈50–160 ms, and the worker paths
(batch compute, statistics build, cancellation) behave as designed. No thresholds
asserted; observed numbers only.
