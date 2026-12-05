# Legacy Workflow Migration Report

`stampLegacyWorkflow` adds schema version `2.0.0` idempotently to saved formulations on load in both localStorage and IndexedDB paths.

Values, identifiers, units, provenance, verification state and historical results are preserved. The 30 ambiguous ME records remain `energy_me_unspecified`; they are not converted to AMEn.
