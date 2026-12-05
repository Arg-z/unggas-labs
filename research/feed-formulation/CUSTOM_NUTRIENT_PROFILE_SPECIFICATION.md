# Custom Nutrient Profile Specification

Custom profiles are USER_PROVIDED requirement sets stored locally and never promoted to reference or production-eligible data automatically. They are selectable in the existing formulation workspace in draft mode; production mode rejects them through the existing scientific validation pipeline.

Implemented operations: create, view, edit (version increment), duplicate, delete, search, species filter, sort, JSON import/export, official-profile copy, workspace selection, and clear selection (custom constraints). Official profiles remain read-only.

Schema: `custom-profile` v1.0.0, Registry V2.0.0. Constraints use a canonical Registry V2 identifier mapped to the solver slot, unit, as-fed basis, optional min/max/target, hard/soft flag, weight and source note.
