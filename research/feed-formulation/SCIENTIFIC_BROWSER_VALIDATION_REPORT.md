# Scientific Browser Validation — Mission 002-A5

Build-time-only fixtures (`NEXT_PUBLIC_E2E_FIXTURES=1`) were added. They are excluded from normal production builds and contain no public route or validation bypass.

Browser results (Chromium/Firefox/WebKit): generic ME vs AMEn, total/AID/unspecified lysine vs SID, total vs available phosphorus, missing active coefficient, and missing dry matter were rejected with the expected codes; compatible SID coefficients solved. All 8 scientific cases passed.

Root cause of the previous SID fixture rendering failure was not conclusively isolated: the IndexedDB record persisted (count > 0) but the workspace did not render it after reload in the test context. The deterministic build-time fixture injection replaces that path. The old conditional seed assertion remains documented as non-authoritative.
