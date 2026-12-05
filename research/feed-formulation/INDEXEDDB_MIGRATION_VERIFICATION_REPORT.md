# IndexedDB Migration Verification

Legacy localStorage formulations, custom ingredients and last result migrate through `initFeedStorage`. Verified in Chromium, Firefox and WebKit: record counts, input snapshots, nutrient values, scientific IDs, license/verification fields and ambiguous ME (`energy_me_unspecified`) preserved. Second reload does not duplicate. Invalid JSON preserves the original localStorage payload.

Interrupted-transaction fault injection and every-store upgrade-conflict matrix were not exhaustively executed; G08 is PARTIAL.
