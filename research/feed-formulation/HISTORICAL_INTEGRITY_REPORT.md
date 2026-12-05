# Historical Integrity Report

Snapshots are deep-cloned on write (`saveFormulationAsync`), so later price history, profile edit/delete or current-formulation changes do not mutate saved history. The unit suite verifies formulation constraint snapshots remain unchanged after profile edits.

Browser test verified save → history → restore. A dedicated browser test that edits a price/profile between save and snapshot comparison was not added; G09 remains PARTIAL.
