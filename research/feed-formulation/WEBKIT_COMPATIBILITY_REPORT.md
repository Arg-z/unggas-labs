# WebKit Compatibility Report

WebKit CSV and XLSX uploads imported and persisted; invalid headers, oversized CSV and corrupted XLSX were rejected. WebKit FCR computed 2.000 and rejected a zero denominator after switching to the example-values path with explicit blur. Route rendering passed. WebKit emitted Next RSC prefetch “access control checks” messages for `_rsc` navigation; these are classified as browser/Next prefetch noise, not uncaught calculator exceptions, and were isolated in the console assertion.
