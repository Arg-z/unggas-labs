# Backup and Restore Report

`/feed-formulation/data-management` exports permitted user data: custom ingredients, custom profiles, formulations, history and prices. Excludes reference datasets, credentials and session tokens. Import validates schema/size/content and shows a preview with counts.

Merge is default and non-destructive: conflicting formulation IDs are skipped; conflicting ingredient/profile/price IDs are remapped. Replace requires explicit confirmation and runs in one transaction. Verified export → validate → merge restore in all three browsers.
