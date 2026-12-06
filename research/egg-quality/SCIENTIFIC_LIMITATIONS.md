# Product 004 — Scientific Limitations (Egg Quality Laboratory)

**Status:** Checkpoint A foundation — for principal review
**Version:** 1.0.0 (2026-12-06)
**Branch:** `mission-004-egg-quality-laboratory` (HEAD `579d857`)

Global limitations of the Product 004 scientific basis. These are product-level truths: they
appear in the UI at the relevant places, in every report, and they may not be removed to make the
product look more capable. Reference IDs point at `SCIENTIFIC_FORMULA_REGISTRY.md` §3.

## 1. Empirical equations are approximations

- The Haugh unit (EQ-F-010) is a 1937-era regression construct fitted on chicken eggs
  (`usda-ah75` origin; parameterization per `samli-2026`, `zhang-2026`). Its constants are not
  physical laws. At the edges of the fitted weight range and for very low albumen heights the
  formula's log argument approaches zero — the index becomes numerically unstable and is reported
  as undefined, not as an extreme value.
- The weight-based surface area equation (EQ-F-008, `3.9782·W^0.7056`) carries no shape
  information; it is a one-parameter fit with a genuinely ambiguous origin in the open literature
  (Carter 1975 per `konca-2026` vs Hughes 1984 per `boenkum-2026`). It is chicken-restricted and
  always estimate-labelled.
- The geometric estimates (EQ-F-003, EQ-F-004) model the egg as a sphere-equivalent or
  ovoid-of-revolution; real eggs taper. These values are **estimates** by class, labelled as such,
  and are not interchangeable with direct measurements (displacement volume, true surface).
- No formula in the registry has a claimed uncertainty interval. None was published in the
  sources read; inventing standard errors would be fabrication. Display precision is a formatting
  choice, not an accuracy claim.

## 2. Time and temperature move every interior index

- The Haugh unit declines with storage time and rises with cold storage: in a 1500-egg chicken
  study, HU stayed ≈80 after 24 days at 10 °C and ≈74 after 15 weeks, but fell to ≈55 at 25–35 °C
  (`bermudez-2026`). Albumen index and yolk index declined similarly under long storage
  (`samli-2026`, on partridge eggs).
- The yolk index of a fresh chicken egg is about 0.45 and decreases as the vitelline membrane
  weakens and water migrates from albumen to yolk (`bermudez-2026`; `samli-2026`).
- Consequently: **an HU or YI value is meaningless without its time- and temperature context.** The
  product records storage fields with every observation and displays indices with that context;
  comparisons across different storage histories are comparisons of storage, not of hens.
- The USDA measurement convention itself fixes egg internal temperature at 45–60 °F (7.2–15.6 °C)
  for grade-relevant HU readings (`usda-ams-56`, `usda-ah75`).

## 3. Geometric descriptors are not quality grades

- The shape index (EQ-F-001) describes geometry. No universal "standard", "ideal" or
  "good" shape-index range was verified for any species in the sources read; normal ranges are
  species- and strain-specific. The product computes SI and refuses to rate it.
- Sphericity, surface area and volume are shape/size descriptors with no quality semantics.
- USDA grade interpretations (EQ-X-001) are chicken-only regulatory references and even for
  chicken depend on more than HU (shell, air cell, yolk factors — `usda-ams-56` §56.201–56.203).
  The product never issues a grade, only displays the thresholds as reference with their source.

## 4. No universal thresholds exist in this product

- There is no cross-species, cross-strain, cross-management "normal value" for any index here.
  The only numeric thresholds implemented are the USDA chicken ones, gated to chicken and
  labelled as regulatory reference.
- Study-specific observed ranges (e.g. duck HU reference ranges in `zhang-2026`; the
  1075–1110 g/L specific-density band in `calil-2026`) belong to those studies' flocks and
  protocols. They are recorded here as evidence that studies establish their own ranges — they
  are **not** built into the product as benchmarks.
- Any "Good/Average/Poor" rating is out of scope until a verifiable, applicable, owner-approved
  benchmark exists.

## 5. Missing data must stay missing

- A blank field is missing, never zero (`docs/SCIENTIFIC_METHODOLOGY.md` rejected-inputs rule,
  inherited). A derived value whose input is missing is itself missing.
- No imputation, no substitution of group means, no silent averaging over present fields.
  Statistics count n from non-missing values per parameter, so n differs across parameters of the
  same series — the UI shows each n.
- Component-weight consistency checks (albumen + yolk + shell ≤ egg weight, within measurement
  tolerance) reject impossible combinations; they never "repair" them.

## 6. Measurement is the weak link, not the arithmetic

- The Haugh reading depends on where on the albumen the height is taken, the instrument, and
  the delay after breakout ("a delay of a few minutes can make a significant difference" —
  `usda-ah75`). Protocols vary across studies (1-point USDA convention vs 3-point averaging in
  `zhang-2026`; caliper-measured height in `samli-2026`).
- Shell weight depends on membrane inclusion/exclusion and drying (`konca-2026` vs `wang-2021`);
  shell thickness depends on locations sampled and membrane state; breaking strength depends on
  orientation, contact geometry, speed and instrument (`wang-2021` vs `konca-2026` vs
  `bermudez-2026`); specific density depends on the method — Archimedes and saline flotation
  differ systematically (Bland–Altman −5.07 units, r = 0.466 — `calil-2026`).
- Therefore the product records a protocol per observation and refuses to pool series across
  protocols without saying so. A precise number from an unknown protocol is not data.

## 7. Destructive and sampling realities

- Interior measurements (HU, AI, YI, component weights) destroy the egg and sample only the
  broken-out subset (`smartegg-2026` on destructive sampling limits). Extrapolating sample
  statistics to an unsampled flock is the user's assumption, stated by the product, not a claim.
- Small samples overstate precision; the product always shows n and never hides it.

## 8. Species and population honesty

- Chicken-fitted empirical coefficients do not transfer (§0 of `SPECIES_APPLICABILITY.md`);
  USDA standards are explicitly chicken-only (`usda-ams-56` §56.200(a)).
- Within a species, strain, breed, flock age and management move every value
  (`wang-2021`, `zhang-2026` breed-level variation). "Chicken", "quail" and "duck" are not
  homogeneous populations.

## 9. What this product cannot do

- It cannot certify, grade or pass/fail eggs for any market.
- It cannot infer flock-level causes (nutrition, disease, heat stress) from egg-quality numbers;
  `butcher-miles-2012`: no single factor is usually responsible for shell-quality problems.
- It cannot measure shell material density (EQ-F-023 DEFERRED), predict shelf life, assess yolk
  colour, detect fertility, or replace a trained operator's candling judgement.
- It does not validate biology: a correctly computed index from a verified formula is still only
  **numerically consistent** until external scientific validation says otherwise
  (`docs/agent/SCIENTIFIC_POLICY.md` — the five separate statuses).

## 10. Synthetic fixtures

- Synthetic demo/test eggs exist for engineering only. They are labelled `synthetic`, excluded
  from scientific evidence, and never presented as observations in any output. A chart from
  synthetic fixtures is a UI demonstration, not data.

## 11. Standing scientific-status statement

Engineering acceptance of Product 004, if granted later, says the code matches this specification.
Numerical verification, if passed later, says the implementation matches an independent
re-derivation of these formulas. Neither is scientific validation, and neither makes any egg,
flock or species claim true. Scientific validation and licensing eligibility remain external,
unachieved verdicts.
