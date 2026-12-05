# IndexedDB Migration Verification

Direct object-store lifecycle and legacy localStorage migration tests were written but could not be stabilized within this mission; both are marked `test.fixme` and reported BLOCKED, not passed. Existing A4 save/reload smoke remains PASS.

Schema/store inventory: formulations, history, ingredients, profiles, prices, preferences exist. Full create/read/update/delete, deep migration equality, interrupted migration and idempotency remain unverified. No user data was deleted.
