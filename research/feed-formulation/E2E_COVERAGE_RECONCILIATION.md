# E2E Coverage Reconciliation

A5: 78 tests (66 pass, 6 failed, 6 skipped). A6: 75 tests after replacing one duplicate conditional IndexedDB fixture test with the stronger Registry V2 scientific matrix already present in A5; all 75 passed.

Mission B adds 4 profile scenarios × 3 browsers = 12. Current total: 87, all passing. No legitimate assertion was removed; the removed duplicate was weaker than and subsumed by the scientific mismatch matrix.
