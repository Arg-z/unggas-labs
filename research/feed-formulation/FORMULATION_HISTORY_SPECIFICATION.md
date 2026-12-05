# Formulation History Specification

Every save writes a deep-cloned snapshot to `history` containing formulation ID, timestamp, full input/constraint snapshot, profile ID/snapshot, ingredient prices and result (composition, nutrients, verification, solver metadata). History is append-only and never recalculated.

Restore opens `/feed-formulation/workspace?history=<id>` and loads only the input snapshot; the original snapshot is unchanged. A restored input is re-optimized, never presented as a historical result.
