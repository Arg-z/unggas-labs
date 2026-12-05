# IndexedDB Recovery Report

Partial database recovery relies on database v2 upgrade creating missing stores. Failed migration keeps source localStorage untouched. Restore uses one transaction; abort leaves existing records intact. A blocked upgrade surfaces “close other tabs” rather than deleting the database.

Not verified: controlled crash during bulk restore, quota exhaustion, and multi-tab versionchange race. Those remain incomplete.
