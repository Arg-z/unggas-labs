# Data Round-trip Report

Ingredient: create → save → reload → export JSON → delete → import → reload → compare PASS in Chromium, Firefox, WebKit; nutrients and trust normalization preserved.
Formulation: serialization unit tests PASS; browser import of a canonical formulation PASS (same schema/registry/constraints); formulation export-button download was not browser-verified. Backup: export → validate → merge restore PASS.
CSV/XLSX remain non-lossless for V2 metadata and are not claimed.
