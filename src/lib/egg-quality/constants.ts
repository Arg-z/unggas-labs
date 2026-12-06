/**
 * Every numeric constant the Product 004 engines use, extracted from
 * `research/egg-quality/SCIENTIFIC_FORMULA_REGISTRY.md` (registry version
 * 1.0.0) and tagged with the formula ids and reference ids it comes from (B3).
 *
 * There is no other source of a literal in the formula bodies: a constant that
 * is not in this table does not exist. Changing a value here is a registry
 * version bump, not a refactor (registry §4 "Formula stamp"). Nothing in this
 * module is computed, inferred or rounded: each value is transcribed exactly as
 * the registry states it, and the `note` says where.
 *
 * Nothing here is a threshold for judging an egg. `USDA_HU_GRADE_*` and the
 * weight-class tables are chicken-only reference values from a US regulatory
 * standard; they are never applied outside `species = chicken` (B2).
 */

export type RegistryConstantValue = number | Readonly<Record<string, number | null>>;

export interface RegistryConstantDefinition {
  readonly key: string;
  readonly value: RegistryConstantValue;
  /** Unit of the constant when it carries one; null for counts and ratios. */
  readonly unit: string | null;
  readonly formulaIds: readonly string[];
  readonly referenceIds: readonly string[];
  /** Where the registry states this value, in one line. */
  readonly note: string;
}

type ConstantBase = Omit<RegistryConstantDefinition, "value">;

const DEFINITIONS: RegistryConstantDefinition[] = [];

function defineNumberConstant(definition: ConstantBase & { readonly value: number }): number {
  DEFINITIONS.push(definition);
  return definition.value;
}

function defineTableConstant<T extends Readonly<Record<string, number | null>>>(
  definition: ConstantBase & { readonly value: T },
): T {
  DEFINITIONS.push(definition);
  return definition.value;
}

/** The percent convention written as `× 100` in registry EQ-F-001/005/010/012/013/014/015/016/021. */
export const PERCENT_SCALE = defineNumberConstant({
  key: "PERCENT_SCALE",
  value: 100,
  unit: null,
  formulaIds: [
    "EQ-F-001",
    "EQ-F-005",
    "EQ-F-010",
    "EQ-F-012",
    "EQ-F-013",
    "EQ-F-014",
    "EQ-F-015",
    "EQ-F-016",
    "EQ-F-021",
  ],
  referenceIds: ["wang-2021", "samli-2026", "konca-2026"],
  note: "Percent form: the ratio is multiplied by 100, as each of these registry equations writes it. EQ-F-010 is included because HU = 100 × log10(...) uses the same factor.",
});

/** EQ-F-004: V = (π/6) × L × W². The 6 is the equation's own divisor. */
export const GEOMETRIC_VOLUME_DIVISOR = defineNumberConstant({
  key: "GEOMETRIC_VOLUME_DIVISOR",
  value: 6,
  unit: null,
  formulaIds: ["EQ-F-004"],
  referenceIds: ["wang-2021"],
  note: "Registry EQ-F-004 writes V = (π/6) × L × W² (prolate-spheroid-type approximation).",
});

/** EQ-F-010: HU = 100 × log10(H + 7.57 − 1.7 × W^0.37). */
export const HAUGH_ADDITIVE_MM = defineNumberConstant({
  key: "HAUGH_ADDITIVE_MM",
  value: 7.57,
  unit: "mm",
  formulaIds: ["EQ-F-010"],
  referenceIds: ["samli-2026", "zhang-2026", "eisen-1962"],
  note: "The unrounded 7.57 form: `samli-2026` and `zhang-2026` state it identically; the rounded 7.6 form was not implemented.",
});

/** EQ-F-010: coefficient of the weight term. */
export const HAUGH_WEIGHT_COEFFICIENT = defineNumberConstant({
  key: "HAUGH_WEIGHT_COEFFICIENT",
  value: 1.7,
  unit: null,
  formulaIds: ["EQ-F-010"],
  referenceIds: ["samli-2026", "zhang-2026"],
  note: "Registry EQ-F-010 writes 1.7 × W^0.37.",
});

/** EQ-F-010: exponent of the weight term. */
export const HAUGH_WEIGHT_EXPONENT = defineNumberConstant({
  key: "HAUGH_WEIGHT_EXPONENT",
  value: 0.37,
  unit: null,
  formulaIds: ["EQ-F-010"],
  referenceIds: ["samli-2026", "zhang-2026"],
  note: "Registry EQ-F-010 writes 1.7 × W^0.37.",
});

/**
 * EQ-F-007: water density used by `calil-2026` at 20 °C, g/cm³.
 * The app stores ρ_water(T) as a recorded parameter; this single documented
 * value is the only density the code may assume, and only at 20 °C.
 */
export const WATER_DENSITY_20C_G_PER_CM3 = defineNumberConstant({
  key: "WATER_DENSITY_20C_G_PER_CM3",
  value: 0.998,
  unit: "g/cm3",
  formulaIds: ["EQ-F-007"],
  referenceIds: ["calil-2026"],
  note: "Registry EQ-F-007: ρ_water(20 °C) ≈ 0.998 g/cm³, stored as a recorded parameter, not a hidden constant.",
});

/** EQ-F-007: the temperature the documented water density belongs to. */
export const ARCHIMEDES_REFERENCE_TEMPERATURE_C = defineNumberConstant({
  key: "ARCHIMEDES_REFERENCE_TEMPERATURE_C",
  value: 20,
  unit: "degC",
  formulaIds: ["EQ-F-007"],
  referenceIds: ["calil-2026"],
  note: "Registry EQ-F-007 states the 0.998 g/cm³ correction at 20 °C.",
});

/** EQ-F-008: ESA = 3.9782 × W^0.7056 (attributed to Carter 1975 and Hughes 1984; conflict recorded). */
export const ESA_WEIGHT_COEFFICIENT = defineNumberConstant({
  key: "ESA_WEIGHT_COEFFICIENT",
  value: 3.9782,
  unit: null,
  formulaIds: ["EQ-F-008"],
  referenceIds: ["konca-2026", "boenkum-2026", "carter-1975", "hughes-1984"],
  note: "Identical coefficients in `konca-2026` (Carter 1975) and `boenkum-2026` (Hughes 1984); the origin conflict is recorded, not resolved.",
});

/** EQ-F-008: exponent of the weight term. */
export const ESA_WEIGHT_EXPONENT = defineNumberConstant({
  key: "ESA_WEIGHT_EXPONENT",
  value: 0.7056,
  unit: null,
  formulaIds: ["EQ-F-008"],
  referenceIds: ["konca-2026", "boenkum-2026"],
  note: "Registry EQ-F-008 writes W^0.7056.",
});

/** EQ-F-020: the mean requires at least two located readings (N ≥ 2). */
export const SHELL_THICKNESS_MINIMUM_LOCATIONS = defineNumberConstant({
  key: "SHELL_THICKNESS_MINIMUM_LOCATIONS",
  value: 2,
  unit: null,
  formulaIds: ["EQ-F-020"],
  referenceIds: ["konca-2026", "zhang-2026", "pashaei-2026"],
  note: "Registry EQ-F-020 domain: each t_i > 0 and N ≥ 2 recorded locations.",
});

/** EQ-F-022: SWUSA is reported in mg/cm², so the shell weight is expressed in mg. */
export const MILLIGRAMS_PER_GRAM = defineNumberConstant({
  key: "MILLIGRAMS_PER_GRAM",
  value: 1000,
  unit: "mg/g",
  formulaIds: ["EQ-F-022"],
  referenceIds: ["konca-2026"],
  note: "Registry EQ-F-022: SWUSA = shell weight [mg] / surface area [cm²]; 1000 mg = 1 g.",
});

/** EQ-X-001: Haugh-unit grade reference bands (chicken only). */
export const USDA_HU_GRADE_AA_MIN = defineNumberConstant({
  key: "USDA_HU_GRADE_AA_MIN",
  value: 72,
  unit: "HU",
  formulaIds: ["EQ-X-001"],
  referenceIds: ["usda-ams-56"],
  note: "AMS 56: firm (AA) white at HU ≥ 72.",
});

export const USDA_HU_GRADE_A_MIN = defineNumberConstant({
  key: "USDA_HU_GRADE_A_MIN",
  value: 60,
  unit: "HU",
  formulaIds: ["EQ-X-001"],
  referenceIds: ["usda-ams-56"],
  note: "AMS 56: reasonably firm (A) at HU 60 up to but not including 72; weak and watery (B) below 60.",
});

/** EQ-X-001 / EQ-F-010: the breakout temperature the standard states (45–60 °F). */
export const USDA_BREAKOUT_TEMPERATURE_MIN_C = defineNumberConstant({
  key: "USDA_BREAKOUT_TEMPERATURE_MIN_C",
  value: 7.2,
  unit: "degC",
  formulaIds: ["EQ-X-001"],
  referenceIds: ["usda-ams-56", "usda-ah75"],
  note: "AMS 56 / AH 75: egg internal temperature 45–60 °F, given in the registry as 7.2–15.6 °C. EQ-F-010 records the same value as a prerequisite, not as arithmetic.",
});

export const USDA_BREAKOUT_TEMPERATURE_MAX_C = defineNumberConstant({
  key: "USDA_BREAKOUT_TEMPERATURE_MAX_C",
  value: 15.6,
  unit: "degC",
  formulaIds: ["EQ-X-001"],
  referenceIds: ["usda-ams-56", "usda-ah75"],
  note: "AMS 56 / AH 75: egg internal temperature 45–60 °F, given in the registry as 7.2–15.6 °C. EQ-F-010 records the same value as a prerequisite, not as arithmetic.",
});

/** EQ-X-002: the ounce used by the AMS 56 weight-class table. */
export const GRAMS_PER_OUNCE = defineNumberConstant({
  key: "GRAMS_PER_OUNCE",
  value: 28.3495,
  unit: "g/oz",
  formulaIds: ["EQ-X-002"],
  referenceIds: ["usda-ams-56"],
  note: "Registry EQ-X-002 states the oz/dozen equivalent as egg weight [g] × 12 / 28.3495.",
});

/** EQ-X-002: a dozen eggs; the table is per dozen. */
export const EGGS_PER_DOZEN = defineNumberConstant({
  key: "EGGS_PER_DOZEN",
  value: 12,
  unit: "eggs",
  formulaIds: ["EQ-X-002"],
  referenceIds: ["usda-ams-56"],
  note: "Registry EQ-X-002 states the oz/dozen equivalent as egg weight [g] × 12 / 28.3495.",
});

/**
 * EQ-X-002, AMS 56 Table I: minimum net weight per dozen, in ounces.
 * Lot-level values; they are displayed as reference, never as a certification.
 */
export const USDA_WEIGHT_CLASS_LOT_OZ_PER_DOZEN = defineTableConstant({
  key: "USDA_WEIGHT_CLASS_LOT_OZ_PER_DOZEN",
  value: {
    jumbo: 30,
    "extra-large": 27,
    large: 24,
    medium: 21,
    small: 18,
    peewee: 15,
  },
  unit: "oz/dozen",
  formulaIds: ["EQ-X-002"],
  referenceIds: ["usda-ams-56"],
  note: "AMS 56 Table I minimum net weight per dozen: Jumbo 30, Extra Large 27, Large 24, Medium 21, Small 18, Peewee 15.",
});

/**
 * EQ-X-002, AMS 56 Table I: minimum net weight for an individual egg at the
 * rate per dozen, in ounces. Peewee states none, recorded as null.
 */
export const USDA_WEIGHT_CLASS_INDIVIDUAL_EGG_OZ_PER_DOZEN = defineTableConstant({
  key: "USDA_WEIGHT_CLASS_INDIVIDUAL_EGG_OZ_PER_DOZEN",
  value: {
    jumbo: 29,
    "extra-large": 26,
    large: 23,
    medium: 20,
    small: 17,
    peewee: null,
  },
  unit: "oz/dozen",
  formulaIds: ["EQ-X-002"],
  referenceIds: ["usda-ams-56"],
  note: "AMS 56 Table I individual-egg minimums at rate per dozen: 29, 26, 23, 20, 17; none for Peewee.",
});

/** EQ-X-002: the lot tolerance rule; recorded for completeness, never applied to a single egg. */
export const USDA_LOT_TOLERANCE_PERCENT = defineNumberConstant({
  key: "USDA_LOT_TOLERANCE_PERCENT",
  value: 3.3,
  unit: "%",
  formulaIds: ["EQ-X-002"],
  referenceIds: ["usda-ams-56"],
  note: "AMS 56 3.3 % lot tolerance: a lot-level rule that does not apply to one egg and is never applied here.",
});

export function registryConstants(): readonly RegistryConstantDefinition[] {
  return DEFINITIONS;
}

export function registryConstant(key: string): RegistryConstantDefinition | null {
  return DEFINITIONS.find((definition) => definition.key === key) ?? null;
}

// ---------------------------------------------------------------------------
// Operational resource limits (not registry constants)
// ---------------------------------------------------------------------------
//
// These are engineering limits on an import request, not science: they bound
// the memory one browser tab spends on a single file, and they are deliberately
// *not* passed to `defineNumberConstant`, so `registryConstants()` stays exactly
// the registry's own table (B3 parity is unaffected).
//
// The file limit is 5 MB: a lab CSV of a full study (50 000 rows × ~40 bytes of
// measurements plus headers) is roughly 2–3 MB, so 5 MB leaves headroom while
// staying far below what a single IndexedDB transaction can write comfortably.
// The row limit is 50 000 rows: past that, one transaction holds too many
// records for a mid-range phone, and the honest answer is to split the study by
// sampling date rather than to pretend the tab will survive.

/** Largest import file accepted, in bytes. */
export const MAX_IMPORT_FILE_BYTES = 5_000_000;

/** Largest number of data rows accepted in one import. */
export const MAX_IMPORT_ROWS = 50_000;

export interface ImportLimitCheck {
  readonly ok: boolean;
  readonly code: "file-too-large" | "too-many-rows" | null;
  readonly message: string | null;
}

/** Pure limit check used before a file is parsed and again before it is stored. */
export function checkImportLimits(byteLength: number, rowCount: number): ImportLimitCheck {
  if (!Number.isFinite(byteLength) || byteLength < 0) {
    return { ok: false, code: "file-too-large", message: "Import size is not a valid byte count." };
  }
  if (byteLength > MAX_IMPORT_FILE_BYTES) {
    return {
      ok: false,
      code: "file-too-large",
      message: `Import is ${byteLength} bytes; the limit is ${MAX_IMPORT_FILE_BYTES} bytes. Split the file and import the parts.`,
    };
  }
  if (!Number.isInteger(rowCount) || rowCount < 0) {
    return { ok: false, code: "too-many-rows", message: "Import row count is not a non-negative integer." };
  }
  if (rowCount > MAX_IMPORT_ROWS) {
    return {
      ok: false,
      code: "too-many-rows",
      message: `Import has ${rowCount} rows; the limit is ${MAX_IMPORT_ROWS}. Split the study and import it in parts.`,
    };
  }
  return { ok: true, code: null, message: null };
}
