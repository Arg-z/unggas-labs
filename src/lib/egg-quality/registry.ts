import type { DerivedUnit, MeasurementFieldKey, SpeciesId } from "./schema";

/**
 * Machine-readable export of the implemented subset of
 * `research/egg-quality/SCIENTIFIC_FORMULA_REGISTRY.md` (registry version
 * 1.0.0), plus the deferred entries with their reasons.
 *
 * This module is the parity source for B3: the engines import their version,
 * units and species scope from here, `provenance.ts` builds its renderable
 * metadata from here, `constants.ts` tags every literal with the ids declared
 * below, and the tests assert that code, constants and text agree.
 *
 * Transcribed only. Nothing in this file is a new formula, threshold or claim:
 * the prose fields abbreviate the registry's own statements, and every numeric
 * value the engines use lives in `constants.ts` with its reference ids.
 */

export const REGISTRY_VERSION = "1.0.0" as const;

export type RegistrySpeciesApplicability = "approved" | "outside-validated-scope" | "blocked" | "chicken-reference";

export type RegistryDerivationClass =
  | "measured"
  | "deterministically-derived"
  | "empirical-estimate"
  | "species-dependent-interpretation"
  | "experimental-classification";

export type RegistryStatus = "approved" | "restricted";

export type RegistryOutputKind = "numeric" | "class-label";

export interface RegistryInputSpec {
  /** Registry id of the measured field, or the derived formula that supplies it. */
  readonly id: string;
  /** Measurement field key when the input is a measured observation field. */
  readonly fieldKey: MeasurementFieldKey | null;
  readonly label: string;
  readonly unit: string;
  readonly source: "measured" | "derived";
}

export interface RegistryFormulaSpec {
  readonly formulaId: string;
  readonly version: string;
  readonly title: string;
  readonly equation: string;
  readonly derivationClass: RegistryDerivationClass;
  readonly status: RegistryStatus;
  readonly outputKind: RegistryOutputKind;
  readonly outputLabel: string;
  readonly outputUnit: DerivedUnit | null;
  /** Empirical estimates are always labelled `estimate` in UI, export and report (B4). */
  readonly estimateLabelled: boolean;
  readonly inputs: readonly RegistryInputSpec[];
  readonly speciesScope: Readonly<Record<SpeciesId, RegistrySpeciesApplicability>>;
  readonly speciesScopeNotes: Readonly<Partial<Record<SpeciesId, string>>>;
  readonly referenceIds: readonly string[];
  readonly prerequisites: readonly string[];
  readonly limitations: readonly string[];
  /** Null unless the entry is RESTRICTED; then the hard constraint in one sentence. */
  readonly restriction: string | null;
  /** Keys of `constants.ts` this entry's arithmetic uses (B3 parity, both directions). */
  readonly constantKeys: readonly string[];
  readonly notes: string;
}

function measured(id: string, fieldKey: MeasurementFieldKey, label: string, unit: string): RegistryInputSpec {
  return { id, fieldKey, label, unit, source: "measured" };
}

function derived(id: string, label: string, unit: string): RegistryInputSpec {
  return { id, fieldKey: null, label, unit, source: "derived" };
}

export const REGISTRY_FORMULAS: readonly RegistryFormulaSpec[] = [
  {
    formulaId: "EQ-F-001",
    version: "1.0.0",
    title: "Shape index (SI)",
    equation: "SI = (W / L) × 100",
    derivationClass: "deterministically-derived",
    status: "approved",
    outputKind: "numeric",
    outputLabel: "Shape index",
    outputUnit: "%",
    estimateLabelled: false,
    inputs: [measured("EQ-M-002", "eggLength", "Egg length (longest axis)", "mm"), measured("EQ-M-003", "eggWidth", "Egg width (maximum equatorial)", "mm")],
    speciesScope: {
      chicken: "approved",
      quail: "approved",
      duck: "approved",
      goose: "approved",
      other: "approved",
    },
    speciesScopeNotes: {},
    referenceIds: ["wang-2021", "boenkum-2026", "pashaei-2026", "zhang-2026"],
    prerequisites: ["L and W measured on the same egg: L along the longest axis, W as the maximum equatorial diameter."],
    limitations: [
      "A geometric descriptor, not a quality grade.",
      "No universal SI threshold exists across species or strains; normal ranges are species- and strain-specific.",
    ],
    restriction: null,
    constantKeys: ["PERCENT_SCALE"],
    notes: "W > L is a data error and is rejected by the data layer, never reported as a shape.",
  },
  {
    formulaId: "EQ-F-002",
    version: "1.0.0",
    title: "Geometric mean diameter (Dg)",
    equation: "Dg = (L × W²)^(1/3)",
    derivationClass: "deterministically-derived",
    status: "approved",
    outputKind: "numeric",
    outputLabel: "Geometric mean diameter",
    outputUnit: "mm",
    estimateLabelled: false,
    inputs: [measured("EQ-M-002", "eggLength", "Egg length (longest axis)", "mm"), measured("EQ-M-003", "eggWidth", "Egg width (maximum equatorial)", "mm")],
    speciesScope: {
      chicken: "approved",
      quail: "outside-validated-scope",
      duck: "approved",
      goose: "approved",
      other: "outside-validated-scope",
    },
    speciesScopeNotes: {},
    referenceIds: ["wang-2021"],
    prerequisites: ["Valid L and W of the same egg."],
    limitations: ["Descriptive geometric summary.", "Assumes an egg of revolution with a circular cross-section."],
    restriction: null,
    constantKeys: [],
    notes: "The cube root is computed with Math.cbrt (registry: overflow-safe, use logs or cbrt).",
  },
  {
    formulaId: "EQ-F-003",
    version: "1.0.0",
    title: "Estimated surface area from geometry (S = π·Dg²)",
    equation: "S = π × Dg²",
    derivationClass: "empirical-estimate",
    status: "approved",
    outputKind: "numeric",
    outputLabel: "Estimated surface area (geometric)",
    outputUnit: "cm2",
    estimateLabelled: true,
    inputs: [derived("EQ-F-002", "Geometric mean diameter (Dg)", "mm")],
    speciesScope: {
      chicken: "approved",
      quail: "outside-validated-scope",
      duck: "approved",
      goose: "approved",
      other: "outside-validated-scope",
    },
    speciesScopeNotes: {},
    referenceIds: ["wang-2021"],
    prerequisites: ["Valid L and W, hence a valid Dg."],
    limitations: [
      "Treats the egg as a sphere of diameter Dg: a deliberate engineering approximation, systematically biased against the true ovoid surface.",
      "Always labelled estimate.",
      "Cross-checking against EQ-F-008 is a sanity warning, not a correctness test.",
    ],
    restriction: null,
    constantKeys: [],
    notes: "Dg is in mm, so the product is mm² and is converted to cm² through the unit layer (1 cm² = 100 mm²).",
  },
  {
    formulaId: "EQ-F-004",
    version: "1.0.0",
    title: "Estimated volume from geometry (V = (π/6)·L·W²)",
    equation: "V = (π/6) × L × W²",
    derivationClass: "empirical-estimate",
    status: "approved",
    outputKind: "numeric",
    outputLabel: "Estimated volume (geometric)",
    outputUnit: "cm3",
    estimateLabelled: true,
    inputs: [measured("EQ-M-002", "eggLength", "Egg length (longest axis)", "mm"), measured("EQ-M-003", "eggWidth", "Egg width (maximum equatorial)", "mm")],
    speciesScope: {
      chicken: "approved",
      quail: "outside-validated-scope",
      duck: "approved",
      goose: "approved",
      other: "outside-validated-scope",
    },
    speciesScopeNotes: {},
    referenceIds: ["wang-2021", "pashaei-2026"],
    prerequisites: ["Valid L and W of the same egg."],
    limitations: [
      "Assumes an ovoid with a circular cross-section and no taper; the pointed end makes this an approximation.",
      "Compare with the measured displacement volume (EQ-M-004): a large divergence signals a measurement error or an unusual shape.",
    ],
    restriction: null,
    constantKeys: ["GEOMETRIC_VOLUME_DIVISOR"],
    notes: "The product of mm terms is mm³ and is converted to cm³ explicitly (÷ 1000) through the unit layer.",
  },
  {
    formulaId: "EQ-F-005",
    version: "1.0.0",
    title: "Sphericity (Φ)",
    equation: "Φ = (Dg / L) × 100",
    derivationClass: "deterministically-derived",
    status: "approved",
    outputKind: "numeric",
    outputLabel: "Sphericity",
    outputUnit: "%",
    estimateLabelled: false,
    inputs: [derived("EQ-F-002", "Geometric mean diameter (Dg)", "mm"), measured("EQ-M-002", "eggLength", "Egg length (longest axis)", "mm")],
    speciesScope: {
      chicken: "approved",
      quail: "outside-validated-scope",
      duck: "approved",
      goose: "approved",
      other: "outside-validated-scope",
    },
    speciesScopeNotes: {},
    referenceIds: ["wang-2021"],
    prerequisites: ["Valid Dg and L of the same egg."],
    limitations: ["Shape descriptor only.", "A monotone transform of the shape index: it adds no independent information beyond SI and Dg."],
    restriction: null,
    constantKeys: ["PERCENT_SCALE"],
    notes: "Dg ≤ L physically; Φ > 100 would mean W > L, which the data layer already rejects.",
  },
  {
    formulaId: "EQ-F-006",
    version: "1.0.0",
    title: "Egg density from measured displacement volume",
    equation: "ρ = m / V",
    derivationClass: "deterministically-derived",
    status: "approved",
    outputKind: "numeric",
    outputLabel: "Whole-egg density",
    outputUnit: "g/cm3",
    estimateLabelled: false,
    inputs: [measured("EQ-M-001", "eggWeight", "Egg weight", "g"), measured("EQ-M-004", "eggVolume", "Direct displacement volume", "cm3")],
    speciesScope: {
      chicken: "approved",
      quail: "approved",
      duck: "approved",
      goose: "approved",
      other: "approved",
    },
    speciesScopeNotes: {},
    referenceIds: ["calil-2026", "wangy-2026"],
    prerequisites: ["Measured displacement volume of the same egg, with the medium temperature recorded."],
    limitations: ["The measured volume includes the shell.", "The displacement-medium temperature affects volume negligibly for reporting but should be recorded."],
    restriction: null,
    constantKeys: [],
    notes: "Fresh chicken whole-egg density is near 1.07–1.10 g/cm³; values far outside the species-plausible band are an unusual-value warning, never a rejection.",
  },
  {
    formulaId: "EQ-F-007",
    version: "1.0.0",
    title: "Specific density by Archimedes (underwater weighing)",
    equation: "ρ = (m_air / m_sub) × ρ_water(T), with ρ_water(20 °C) ≈ 0.998 g/cm³",
    derivationClass: "deterministically-derived",
    status: "approved",
    outputKind: "numeric",
    outputLabel: "Specific density (Archimedes)",
    outputUnit: "g/L",
    estimateLabelled: false,
    inputs: [
      measured("EQ-M-001", "eggWeight", "Egg weight in air (m_air)", "g"),
      derived("EQ-F-007:m_sub", "Egg weight submerged in fresh water (m_sub)", "g"),
      derived("EQ-F-007:T", "Water temperature during submerged weighing", "degC"),
    ],
    speciesScope: {
      chicken: "approved",
      quail: "outside-validated-scope",
      duck: "outside-validated-scope",
      goose: "blocked",
      other: "outside-validated-scope",
    },
    speciesScopeNotes: {
      goose: "No goose evidence was read for underwater weighing; goose eggs may not submerge under the same apparatus assumptions.",
      quail: "Quail specific gravity in `pashaei-2026` used saline flotation, a different method.",
    },
    referenceIds: ["calil-2026", "thompson-hamilton-1982"],
    prerequisites: ["Intact shell.", "Submerged weighing with the suspension tare removed.", "Water temperature recorded."],
    limitations: [
      "Method comparability is a real problem: `calil-2026` measured a systematic Archimedes-vs-saline-flotation bias (Bland–Altman −5.07 units, r = 0.466); series measured by different methods are never pooled.",
      "ρ_water(T) is a recorded parameter; no temperature–density table is implemented.",
    ],
    restriction: null,
    constantKeys: ["WATER_DENSITY_20C_G_PER_CM3", "ARCHIMEDES_REFERENCE_TEMPERATURE_C"],
    notes: "Output is g/L as the registry states (equivalently g/cm³ × 1000). The documented 0.998 g/cm³ is applied only at a recorded 20 °C; any other temperature needs a recorded ρ_water(T).",
  },
  {
    formulaId: "EQ-F-008",
    version: "1.0.0",
    title: "Estimated shell surface area from egg weight (Carter/Hughes equation)",
    equation: "ESA = 3.9782 × W^0.7056",
    derivationClass: "empirical-estimate",
    status: "restricted",
    outputKind: "numeric",
    outputLabel: "Estimated shell surface area",
    outputUnit: "cm2",
    estimateLabelled: true,
    inputs: [measured("EQ-M-001", "eggWeight", "Egg weight", "g")],
    speciesScope: {
      chicken: "approved",
      quail: "blocked",
      duck: "blocked",
      goose: "blocked",
      other: "blocked",
    },
    speciesScopeNotes: {
      chicken: "Fitted on hen eggs; still an estimate and always labelled as such.",
    },
    referenceIds: ["konca-2026", "boenkum-2026", "carter-1975", "hughes-1984"],
    prerequisites: ["Chicken observation.", "Egg weight within the fitted range of hen eggs."],
    limitations: [
      "A one-parameter regression: it carries no shape information at all.",
      "Fitted on hen eggs and not validated outside the chicken weight range sampled; extrapolation far beyond that range must be flagged.",
      "Attribution is ambiguous: `konca-2026` credits Carter (1975) and `boenkum-2026` credits Hughes (1984); the conflict is recorded, not resolved.",
    ],
    restriction: "Chicken only. Cross-species use is not approved: surface-to-mass scaling is size- and shape-dependent.",
    constantKeys: ["ESA_WEIGHT_COEFFICIENT", "ESA_WEIGHT_EXPONENT"],
    notes: "Always an estimate: status estimate, derivation class empirical-estimate, in UI, export and report.",
  },
  {
    formulaId: "EQ-F-010",
    version: "1.0.0",
    title: "Haugh Unit (corrected/standard parameterization)",
    equation: "HU = 100 × log10(H + 7.57 − 1.7 × W^0.37)",
    derivationClass: "deterministically-derived",
    status: "approved",
    outputKind: "numeric",
    outputLabel: "Haugh unit",
    outputUnit: "HU",
    estimateLabelled: false,
    inputs: [measured("EQ-M-006", "albumenHeight", "Albumen height (or 3-point mean)", "mm"), measured("EQ-M-001", "eggWeight", "Egg weight", "g")],
    speciesScope: {
      chicken: "approved",
      quail: "approved",
      duck: "approved",
      goose: "blocked",
      other: "outside-validated-scope",
    },
    speciesScopeNotes: {
      quail: "Computed per Haugh (1937) in `pashaei-2026`; no quail norm or threshold exists.",
      duck: "Same parameterization applied by `zhang-2026` with duck-specific reference ranges; no cross-species equivalence is claimed.",
      goose: "No HU evidence on goose eggs was read.",
    },
    referenceIds: ["haugh-1937", "samli-2026", "zhang-2026", "pashaei-2026", "eisen-1962", "smartegg-2026", "bermudez-2026", "usda-ah75"],
    prerequisites: [
      "Albumen height measured at the conventional breakout point, or the mean of three locations, within minutes of breakout.",
      "Egg internal temperature 45–60 °F (7.2–15.6 °C) per AMS 56 / AH 75.",
    ],
    limitations: [
      "HU falls with storage time and rises with refrigeration (`bermudez-2026`).",
      "A freshness and albumen-structure index, not a safety or nutritional measure.",
      "Destructive; instrument and operator variation materially affect comparability.",
      "Constants were derived from chicken eggs; no cross-species equivalence of values or thresholds is claimed.",
      "Grade bands are a separate, chicken-only interpretation (EQ-X-001).",
    ],
    restriction: null,
    constantKeys: ["PERCENT_SCALE", "HAUGH_ADDITIVE_MM", "HAUGH_WEIGHT_COEFFICIENT", "HAUGH_WEIGHT_EXPONENT"],
    notes: "Domain: H > 0, W > 0 and the log10 argument H + 7.57 − 1.7 × W^0.37 > 0. Otherwise the result is undefined and returned as a typed domain error, never NaN and never clamped. The 1937 parameterization (EQ-F-011) is deferred and not implemented.",
  },
  {
    formulaId: "EQ-F-012",
    version: "1.0.0",
    title: "Albumen index (AI)",
    equation: "AI = H_alb / ((L_alb + W_alb)/2) × 100",
    derivationClass: "deterministically-derived",
    status: "approved",
    outputKind: "numeric",
    outputLabel: "Albumen index",
    outputUnit: "%",
    estimateLabelled: false,
    inputs: [
      measured("EQ-M-006", "albumenHeight", "Albumen height (or 3-point mean)", "mm"),
      measured("EQ-M-007", "albumenLength", "Thick albumen length", "mm"),
      measured("EQ-M-007", "albumenWidth", "Thick albumen width", "mm"),
    ],
    speciesScope: {
      chicken: "approved",
      quail: "outside-validated-scope",
      duck: "outside-validated-scope",
      goose: "blocked",
      other: "outside-validated-scope",
    },
    speciesScopeNotes: {
      quail: "`samli-2026` applied the index to partridge eggs; quail application was not read.",
      duck: "Albumen index on ducks was not read; HU was.",
      goose: "No albumen-index evidence on goose eggs was read.",
    },
    referenceIds: ["samli-2026", "smartegg-2026"],
    prerequisites: ["Albumen poured on a flat level surface; the outer thick-albumen boundary measured as length and perpendicular width."],
    limitations: [
      "Sensitive to breakout technique and surface: a flat-versus-rounded albumen boundary changes L and W.",
      "The protocol must be recorded per observation for comparability.",
    ],
    restriction: null,
    constantKeys: ["PERCENT_SCALE"],
    notes: "The albumen height is resolved by the same 1-point / 3-point protocol rule as EQ-F-010.",
  },
  {
    formulaId: "EQ-F-013",
    version: "1.0.0",
    title: "Yolk index (YI)",
    equation: "YI = H_yolk / D_yolk (percent convention: × 100)",
    derivationClass: "deterministically-derived",
    status: "approved",
    outputKind: "numeric",
    outputLabel: "Yolk index",
    outputUnit: "ratio",
    estimateLabelled: false,
    inputs: [measured("EQ-M-009", "yolkHeight", "Yolk height", "mm"), measured("EQ-M-010", "yolkDiameter", "Yolk diameter", "mm")],
    speciesScope: {
      chicken: "approved",
      quail: "outside-validated-scope",
      duck: "approved",
      goose: "blocked",
      other: "outside-validated-scope",
    },
    speciesScopeNotes: {
      goose: "No yolk-index evidence on goose eggs was read.",
      quail: "Quail application was not read.",
    },
    referenceIds: ["samli-2026", "smartegg-2026", "zhang-2026", "bermudez-2026"],
    prerequisites: ["Yolk unruptured; height at the highest point; diameter as the widest spread on the flat surface."],
    limitations: [
      "Declines as the vitelline membrane weakens and water moves from albumen to yolk during storage.",
      "Both the ratio and the percent convention exist in the literature; the convention used is stamped on every value and never silently converted.",
    ],
    restriction: null,
    constantKeys: ["PERCENT_SCALE"],
    notes: "Primary output is the dimensionless ratio; the percent form is a stamped display variant of the same value, not a second computation. A yolk taller than its diameter is an impossible record.",
  },
  {
    formulaId: "EQ-F-014",
    version: "1.0.0",
    title: "Albumen percentage",
    equation: "albumen % = (albumen weight / egg weight) × 100",
    derivationClass: "deterministically-derived",
    status: "approved",
    outputKind: "numeric",
    outputLabel: "Albumen percentage",
    outputUnit: "%",
    estimateLabelled: false,
    inputs: [measured("EQ-M-005", "albumenWeight", "Albumen weight (weighed, or by difference)", "g"), measured("EQ-M-001", "eggWeight", "Egg weight", "g")],
    speciesScope: {
      chicken: "approved",
      quail: "approved",
      duck: "approved",
      goose: "approved",
      other: "approved",
    },
    speciesScopeNotes: {},
    referenceIds: ["samli-2026", "hacisalihoglu-2026", "zhang-2026"],
    prerequisites: ["Albumen weight for the same egg."],
    limitations: [
      "The ratio moves with both numerator and denominator.",
      "Hen-age and strain context is needed for interpretation; there is no universal threshold.",
    ],
    restriction: null,
    constantKeys: ["PERCENT_SCALE"],
    notes: "An albumen weight obtained by difference (EQ-F-017) is labelled by difference; the two protocols are never pooled silently.",
  },
  {
    formulaId: "EQ-F-015",
    version: "1.0.0",
    title: "Yolk percentage",
    equation: "yolk % = (yolk weight / egg weight) × 100",
    derivationClass: "deterministically-derived",
    status: "approved",
    outputKind: "numeric",
    outputLabel: "Yolk percentage",
    outputUnit: "%",
    estimateLabelled: false,
    inputs: [measured("EQ-M-008", "yolkWeight", "Yolk weight", "g"), measured("EQ-M-001", "eggWeight", "Egg weight", "g")],
    speciesScope: {
      chicken: "approved",
      quail: "approved",
      duck: "approved",
      goose: "approved",
      other: "approved",
    },
    speciesScopeNotes: {},
    referenceIds: ["samli-2026", "zhang-2026", "hacisalihoglu-2026"],
    prerequisites: ["Yolk weight for the same egg."],
    limitations: ["The ratio moves with both numerator and denominator.", "No universal threshold; species, strain and age context is needed."],
    restriction: null,
    constantKeys: ["PERCENT_SCALE"],
    notes: "Definitional ratio: computed exactly as stated, with no adjustment for membrane or spillage.",
  },
  {
    formulaId: "EQ-F-016",
    version: "1.0.0",
    title: "Yolk-to-albumen ratio",
    equation: "Y:A = yolk weight / albumen weight (percent convention = × 100)",
    derivationClass: "deterministically-derived",
    status: "approved",
    outputKind: "numeric",
    outputLabel: "Yolk-to-albumen ratio",
    outputUnit: "ratio",
    estimateLabelled: false,
    inputs: [measured("EQ-M-008", "yolkWeight", "Yolk weight", "g"), measured("EQ-M-005", "albumenWeight", "Albumen weight", "g")],
    speciesScope: {
      chicken: "approved",
      quail: "approved",
      duck: "approved",
      goose: "approved",
      other: "approved",
    },
    speciesScopeNotes: {},
    referenceIds: ["samli-2026", "wangy-2026"],
    prerequisites: ["Yolk and albumen weights for the same egg."],
    limitations: ["Both conventions exist; the convention is stamped per value.", "No universal threshold."],
    restriction: null,
    constantKeys: ["PERCENT_SCALE"],
    notes: "Primary output is the dimensionless ratio; the percent form is a stamped display variant of the same value.",
  },
  {
    formulaId: "EQ-F-017",
    version: "1.0.0",
    title: "Albumen weight by difference",
    equation: "albumen = egg − yolk − shell",
    derivationClass: "deterministically-derived",
    status: "approved",
    outputKind: "numeric",
    outputLabel: "Albumen weight (by difference)",
    outputUnit: "g",
    estimateLabelled: false,
    inputs: [
      measured("EQ-M-001", "eggWeight", "Egg weight", "g"),
      measured("EQ-M-008", "yolkWeight", "Yolk weight", "g"),
      measured("EQ-M-011", "shellWeight", "Dried shell weight", "g"),
    ],
    speciesScope: {
      chicken: "approved",
      quail: "approved",
      duck: "approved",
      goose: "approved",
      other: "approved",
    },
    speciesScopeNotes: {},
    referenceIds: ["hacisalihoglu-2026"],
    prerequisites: ["Egg, yolk and shell weighed on the same balance; shell membrane state recorded (EQ-M-011)."],
    limitations: [
      "Accumulates the measurement error of three weighings and absorbs spilled albumen and membrane ambiguity into albumen.",
      "Always labelled by difference, so direct-weighed and by-difference series are never silently pooled.",
    ],
    restriction: null,
    constantKeys: [],
    notes: "Domain: the egg must exceed yolk + shell. A non-positive remainder is an impossible record and is rejected, never clamped to zero.",
  },
  {
    formulaId: "EQ-F-020",
    version: "1.0.0",
    title: "Mean shell thickness",
    equation: "t̄ = (Σ t_i) / N, N ≥ 2",
    derivationClass: "deterministically-derived",
    status: "approved",
    outputKind: "numeric",
    outputLabel: "Mean shell thickness",
    outputUnit: "mm",
    estimateLabelled: false,
    inputs: [measured("EQ-M-012", "shellThickness", "Shell thickness per named location", "mm")],
    speciesScope: {
      chicken: "approved",
      quail: "approved",
      duck: "approved",
      goose: "approved",
      other: "approved",
    },
    speciesScopeNotes: {},
    referenceIds: ["konca-2026", "zhang-2026", "pashaei-2026", "wang-2021"],
    prerequisites: ["At least two located readings; membrane state and location set recorded on the observation."],
    limitations: [
      "Thickness is not strength: `butcher-miles-2012` states that a thick shell is not necessarily a strong one.",
      "Point sampling misses local variation.",
      "Membrane-inclusive and calcified-only thickness differ materially; the protocol field is mandatory.",
    ],
    restriction: null,
    constantKeys: ["SHELL_THICKNESS_MINIMUM_LOCATIONS"],
    notes: "The arithmetic mean of the recorded locations: no weighting, no trimming, no estimation.",
  },
  {
    formulaId: "EQ-F-021",
    version: "1.0.0",
    title: "Shell percentage",
    equation: "shell % = (shell weight / egg weight) × 100",
    derivationClass: "deterministically-derived",
    status: "approved",
    outputKind: "numeric",
    outputLabel: "Shell percentage",
    outputUnit: "%",
    estimateLabelled: false,
    inputs: [measured("EQ-M-011", "shellWeight", "Dried shell weight", "g"), measured("EQ-M-001", "eggWeight", "Egg weight", "g")],
    speciesScope: {
      chicken: "approved",
      quail: "outside-validated-scope",
      duck: "approved",
      goose: "approved",
      other: "approved",
    },
    speciesScopeNotes: {
      quail: "Quail shell-weight evidence was not read at the level used for chicken and duck.",
    },
    referenceIds: ["samli-2026", "konca-2026", "zhang-2026"],
    prerequisites: ["Dried shell weight of the same egg, with the membrane state and drying protocol recorded."],
    limitations: [
      "Depends on the shell drying and membrane protocol: fresh-rinsed, dried and membrane-removed shells give different values.",
      "The protocol field is mandatory.",
    ],
    restriction: null,
    constantKeys: ["PERCENT_SCALE"],
    notes: "Shell heavier than the whole egg is an impossible record; the data layer rejects it before this formula runs.",
  },
  {
    formulaId: "EQ-F-022",
    version: "1.0.0",
    title: "Shell weight per unit surface area (SWUSA)",
    equation: "SWUSA = shell weight [mg] / surface area [cm²] (1000 mg = 1 g)",
    derivationClass: "empirical-estimate",
    status: "restricted",
    outputKind: "numeric",
    outputLabel: "Shell weight per unit surface area",
    outputUnit: "mg/cm2",
    estimateLabelled: true,
    inputs: [measured("EQ-M-011", "shellWeight", "Dried shell weight", "g"), derived("EQ-F-003|EQ-F-008", "Surface area (geometric estimate or chicken ESA)", "cm2")],
    speciesScope: {
      chicken: "approved",
      quail: "blocked",
      duck: "blocked",
      goose: "blocked",
      other: "blocked",
    },
    speciesScopeNotes: {
      duck: "Permitted only when the geometric surface area (EQ-F-003) is elected and labelled; the chicken ESA (EQ-F-008) is not approved for duck.",
    },
    referenceIds: ["konca-2026"],
    prerequisites: ["A surface area value with its own formula id and estimate label."],
    limitations: [
      "Inherits every limitation of the surface-area estimate it divides by; the value's class is that of its surface-area input and is stamped as such.",
      "Units are mg/cm² and must not be confused with mg/mm² (a 100× error).",
    ],
    restriction: "Computation approved only with an estimate-class surface area. The chicken-fitted ESA limits cross-species use, and the value is always labelled estimate.",
    constantKeys: ["MILLIGRAMS_PER_GRAM"],
    notes: "Duck is the only non-chicken species with a documented exception: the geometric surface area may be elected and labelled.",
  },
  {
    formulaId: "EQ-X-001",
    version: "1.0.0",
    title: "USDA Haugh-unit grade reference (chicken only)",
    equation: "HU ≥ 72 → AA; 60 ≤ HU < 72 → A; HU < 60 → B (at 45–60 °F / 7.2–15.6 °C)",
    derivationClass: "species-dependent-interpretation",
    status: "restricted",
    outputKind: "class-label",
    outputLabel: "USDA HU reference band",
    outputUnit: null,
    estimateLabelled: false,
    inputs: [derived("EQ-F-010", "Haugh unit", "HU")],
    speciesScope: {
      chicken: "chicken-reference",
      quail: "blocked",
      duck: "blocked",
      goose: "blocked",
      other: "blocked",
    },
    speciesScopeNotes: {
      chicken: "Reference display quoting AMS 56 §56.210, never a certification or grade stamp.",
    },
    referenceIds: ["usda-ams-56", "usda-ah75"],
    prerequisites: ["Chicken observation.", "HU measured on a broken-out egg at 45–60 °F."],
    limitations: [
      "Grade also depends on candled shell, air-cell and yolk factors (AMS 56 §56.201–56.203); the HU thresholds alone do not determine a grade.",
      "Circulating subdivisions below B (a C band) were not found in the AMS 56 text read and are not implemented.",
    ],
    restriction: "Chicken only: AMS 56 §56.200(a) states the standards apply only to eggs of the domesticated chicken hen.",
    constantKeys: ["USDA_HU_GRADE_AA_MIN", "USDA_HU_GRADE_A_MIN", "USDA_BREAKOUT_TEMPERATURE_MIN_C", "USDA_BREAKOUT_TEMPERATURE_MAX_C"],
    notes: "Bands are transcribed from AMS 56 §56.210; below 60 HU the standard's wording is 'weak and watery (B)'.",
  },
  {
    formulaId: "EQ-X-002",
    version: "1.0.0",
    title: "USDA consumer weight classes (chicken only)",
    equation:
      "per-dozen equivalent [oz] = egg weight [g] × 12 / 28.3495; classes (lot minimum / individual-egg minimum, oz per dozen): Jumbo 30/29, Extra Large 27/26, Large 24/23, Medium 21/20, Small 18/17, Peewee 15/–; lot tolerance 3.3 %",
    derivationClass: "species-dependent-interpretation",
    status: "restricted",
    outputKind: "class-label",
    outputLabel: "USDA consumer weight class (reference)",
    outputUnit: null,
    estimateLabelled: false,
    inputs: [measured("EQ-M-001", "eggWeight", "Egg weight", "g")],
    speciesScope: {
      chicken: "chicken-reference",
      quail: "blocked",
      duck: "blocked",
      goose: "blocked",
      other: "blocked",
    },
    speciesScopeNotes: {
      chicken: "Reference display quoting AMS 56 Table I, never a certification.",
    },
    referenceIds: ["usda-ams-56"],
    prerequisites: ["Chicken observation.", "Single egg weight on a balance."],
    limitations: [
      "The table is a lot-level standard; a single egg is classified against the individual-egg minimum at the rate per dozen.",
      "The 3.3 % lot tolerance is a lot rule and is never applied to one egg.",
      "Weight class is not a quality grade.",
    ],
    restriction: "Chicken only: AMS 56 §56.200(a) and §56.218 apply to eggs of the domesticated chicken hen.",
    constantKeys: [
      "GRAMS_PER_OUNCE",
      "EGGS_PER_DOZEN",
      "USDA_WEIGHT_CLASS_LOT_OZ_PER_DOZEN",
      "USDA_WEIGHT_CLASS_INDIVIDUAL_EGG_OZ_PER_DOZEN",
      "USDA_LOT_TOLERANCE_PERCENT",
    ],
    notes: "Classes are matched against the individual-egg minimums (29, 26, 23, 20, 17 oz per dozen); Peewee states none, so anything below the Small minimum but at or above the Peewee lot minimum is Peewee, and below that is outside the standard's classes.",
  },
];

export interface DeferredFormulaSpec {
  readonly formulaId: string;
  readonly title: string;
  /** Why it is not implemented, in the registry's own terms. */
  readonly reason: string;
  readonly referenceIds: readonly string[];
}

export const DEFERRED_FORMULAS: readonly DeferredFormulaSpec[] = [
  {
    formulaId: "EQ-F-009",
    title: "Improved Narushin-type geometric models (1997; 2005; later)",
    reason:
      "The Narushin equations could not be read in the page range available (paywalled); no coefficient may be transcribed from memory or from citing papers' descriptions.",
    referenceIds: ["narushin-2005", "narushin-1997"],
  },
  {
    formulaId: "EQ-F-011",
    title: "Haugh Unit, original 1937 parameterization",
    reason:
      "A commonly reproduced 1937 parameterization could not be verified against any readable source; transcribing unverified constants would violate the no-fabrication rule. EQ-F-010 is implemented instead.",
    referenceIds: ["haugh-1937", "eisen-1962"],
  },
  {
    formulaId: "EQ-F-023",
    title: "Shell (material) density",
    reason:
      "No published computation formula was verifiable in the sources read, and its honest inputs (true shell volume excluding membranes, cuticle and pores) are not measurable with this product's instruments.",
    referenceIds: ["butcher-miles-2012", "wangy-2026"],
  },
];

export function registryFormula(formulaId: string): RegistryFormulaSpec | null {
  return REGISTRY_FORMULAS.find((formula) => formula.formulaId === formulaId) ?? null;
}

export function implementedFormulaIds(): readonly string[] {
  return REGISTRY_FORMULAS.map((formula) => formula.formulaId);
}

export function deferredFormulaIds(): readonly string[] {
  return DEFERRED_FORMULAS.map((formula) => formula.formulaId);
}

/** Reference ids any implemented entry cites, in registry order of first use. */
export function citedReferenceIds(): readonly string[] {
  const ids: string[] = [];
  for (const formula of REGISTRY_FORMULAS) {
    for (const referenceId of formula.referenceIds) {
      if (!ids.includes(referenceId)) ids.push(referenceId);
    }
  }
  return ids;
}
