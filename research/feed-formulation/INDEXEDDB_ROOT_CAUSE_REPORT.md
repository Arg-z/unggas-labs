# IndexedDB Root Cause Report

Confirmed cause of the earlier SID fixture non-rendering: the test opened IndexedDB before the application initialized its schema. The test upgrade handler created only the `ingredients` store at version 1; the application then saw an existing database without `formulations`/`preferences` and hydration failed, so the fixture was stored but never rendered.

Fix: deterministic readiness (wait for rendered ingredient checkboxes) before any direct IndexedDB work, and build-time fixture injection for scientific tests. No sleep-based synchronization remains in the fixed path.
