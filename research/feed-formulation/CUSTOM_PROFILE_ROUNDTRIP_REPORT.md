# Custom Profile Round-trip Report

Browser flow executed in all three engines: create → save → reload → export canonical JSON → delete → import → reload → compare. Nutrient definition (`lysine_total`), value (9), unit (g/kg), as-fed basis, schema/registry versions and USER_PROVIDED status were preserved.

Identifier and timestamp normalization: imported profiles receive new constraint record ids and an updated import timestamp; profile id is preserved. Verification/licensing/eligibility claims are forcibly normalized to USER_PROVIDED / LICENSE_UNRESOLVED / false.
