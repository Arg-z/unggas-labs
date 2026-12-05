# Historical Profile Integrity Report

Saved formulations store the formulation input/constraint snapshot and result in IndexedDB history. Editing or deleting a custom profile only writes/deletes the `profiles` record; it does not mutate saved formulations.

Unit test added: a formulation constraint snapshot remains unchanged after the source profile name and bounds are edited. Profile edits increment the profile version. Dedicated browser-level edit-after-save history comparison was not added; G09 remains PARTIAL.
