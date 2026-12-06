/**
 * Canonical-unit layer of the Egg Quality Laboratory (acceptance A3).
 *
 * Canonical storage units are fixed by SCIENTIFIC_FORMULA_REGISTRY.md §4:
 * mass g, length mm, volume cm3, area cm2, density g/cm3, strength N.
 * A conversion exists only for the pairs listed in `UNIT_DEFINITIONS`, it
 * happens only here, and the outcome always states the unit it came from.
 * Nothing else in the data layer may multiply a measurement by a factor.
 *
 * Nothing in this module reads the clock or a random source.
 */

export const CANONICAL_UNITS = ["g", "mm", "cm3", "cm2", "g/cm3", "N"] as const;
export type CanonicalUnit = (typeof CANONICAL_UNITS)[number];

/** Recorded parameters that have no alternative unit and therefore no conversion. */
export const RECORDED_UNITS = ["degC"] as const;
export type RecordedUnit = (typeof RECORDED_UNITS)[number];

export const DIMENSIONS = ["mass", "length", "volume", "area", "density", "force", "temperature"] as const;
export type Dimension = (typeof DIMENSIONS)[number];

export const EGG_UNITS = ["g", "kg", "mm", "cm", "cm3", "mm3", "cm2", "mm2", "g/cm3", "g/L", "N", "kgf", "degC"] as const;
export type EggUnit = (typeof EGG_UNITS)[number];

/**
 * 1 kgf = 9.80665 N exactly, by the definition of the kilogram-force through
 * standard gravity (9.80665 m/s², CGPM 1901). Documented, and applied only
 * when the caller elects the conversion (A3, registry §4, protocols S3).
 */
export const KGF_TO_NEWTON_FACTOR = 9.80665;

export interface UnitDefinition {
  readonly unit: EggUnit;
  readonly dimension: Dimension;
  readonly canonicalUnit: CanonicalUnit | RecordedUnit;
  readonly factorToCanonical: number;
  /** kgf → N: the conversion is refused unless the user elects it. */
  readonly requiresElection: boolean;
  /** Unit that may be displayed but is not a storage unit. */
  readonly displayOnly: boolean;
}

export const UNIT_DEFINITIONS: Readonly<Record<EggUnit, UnitDefinition>> = {
  g: { unit: "g", dimension: "mass", canonicalUnit: "g", factorToCanonical: 1, requiresElection: false, displayOnly: false },
  kg: { unit: "kg", dimension: "mass", canonicalUnit: "g", factorToCanonical: 1000, requiresElection: false, displayOnly: false },
  mm: { unit: "mm", dimension: "length", canonicalUnit: "mm", factorToCanonical: 1, requiresElection: false, displayOnly: false },
  cm: { unit: "cm", dimension: "length", canonicalUnit: "mm", factorToCanonical: 10, requiresElection: false, displayOnly: false },
  cm3: { unit: "cm3", dimension: "volume", canonicalUnit: "cm3", factorToCanonical: 1, requiresElection: false, displayOnly: false },
  mm3: { unit: "mm3", dimension: "volume", canonicalUnit: "cm3", factorToCanonical: 0.001, requiresElection: false, displayOnly: false },
  cm2: { unit: "cm2", dimension: "area", canonicalUnit: "cm2", factorToCanonical: 1, requiresElection: false, displayOnly: false },
  mm2: { unit: "mm2", dimension: "area", canonicalUnit: "cm2", factorToCanonical: 0.01, requiresElection: false, displayOnly: false },
  "g/cm3": { unit: "g/cm3", dimension: "density", canonicalUnit: "g/cm3", factorToCanonical: 1, requiresElection: false, displayOnly: false },
  "g/L": { unit: "g/L", dimension: "density", canonicalUnit: "g/cm3", factorToCanonical: 0.001, requiresElection: false, displayOnly: true },
  N: { unit: "N", dimension: "force", canonicalUnit: "N", factorToCanonical: 1, requiresElection: false, displayOnly: false },
  kgf: {
    unit: "kgf",
    dimension: "force",
    canonicalUnit: "N",
    factorToCanonical: KGF_TO_NEWTON_FACTOR,
    requiresElection: true,
    displayOnly: false,
  },
  degC: { unit: "degC", dimension: "temperature", canonicalUnit: "degC", factorToCanonical: 1, requiresElection: false, displayOnly: false },
};

export function isEggUnit(unit: string): unit is EggUnit {
  return (EGG_UNITS as readonly string[]).includes(unit.trim());
}

export function isCanonicalUnit(unit: string): unit is CanonicalUnit {
  return (CANONICAL_UNITS as readonly string[]).includes(unit.trim());
}

/**
 * A unit a measurement may be stored in: canonical, or a recorded parameter
 * unit with no conversion (degC). Units with a conversion factor are input
 * units and must be converted before storage (A3).
 */
export function isStorageUnit(unit: string): boolean {
  const definition = unitDefinition(unit);
  return definition !== null && definition.factorToCanonical === 1;
}

export function unitDefinition(unit: string): UnitDefinition | null {
  const trimmed = unit.trim();
  return isEggUnit(trimmed) ? UNIT_DEFINITIONS[trimmed] : null;
}

export function canonicalUnitFor(unit: string): CanonicalUnit | RecordedUnit | null {
  return unitDefinition(unit)?.canonicalUnit ?? null;
}

export function dimensionOf(unit: string): Dimension | null {
  return unitDefinition(unit)?.dimension ?? null;
}

/** Throws for a unit that is not a canonical storage unit; use at storage boundaries. */
export function requireCanonicalUnit(unit: string): CanonicalUnit {
  const trimmed = unit.trim();
  if (!isCanonicalUnit(trimmed)) {
    throw new Error(`Storage unit "${unit}" is not canonical. Canonical units: ${CANONICAL_UNITS.join(", ")}.`);
  }
  return trimmed;
}

export type NumericInputErrorCode = "not-a-number" | "non-finite";

export type NumericInputOutcome =
  | { readonly status: "value"; readonly value: number }
  | { readonly status: "missing" }
  | { readonly status: "rejected"; readonly code: NumericInputErrorCode; readonly message: string };

const NUMERIC_TEXT = /^[+-]?(?:\d+\.?\d*|\.\d+)(?:[eE][+-]?\d+)?$/;

/**
 * Blank input is missing, never zero (A4). Text that is not a plain decimal
 * number is rejected, not coerced: "1,5", "12 g" and "abc" are all invalid.
 */
export function parseNumberInput(input: unknown): NumericInputOutcome {
  if (input === null || input === undefined) return { status: "missing" };
  if (typeof input === "number") {
    if (!Number.isFinite(input)) return { status: "rejected", code: "non-finite", message: "Value must be a finite number." };
    return { status: "value", value: input };
  }
  if (typeof input === "string") {
    const text = input.trim();
    if (text === "") return { status: "missing" };
    if (!NUMERIC_TEXT.test(text)) return { status: "rejected", code: "not-a-number", message: `"${input}" is not a number.` };
    const parsed = Number(text);
    if (!Number.isFinite(parsed)) return { status: "rejected", code: "non-finite", message: "Value must be a finite number." };
    return { status: "value", value: parsed };
  }
  return { status: "rejected", code: "not-a-number", message: "Value must be a number." };
}

export interface ConversionOptions {
  /** User-elected kgf → N conversion; without it the conversion is refused. */
  readonly electKgfConversion?: boolean;
}

export type UnitConversionErrorCode =
  | "unsupported-unit"
  | "election-required"
  | "dimension-mismatch"
  | "not-a-number"
  | "non-finite";

export type UnitConversionOutcome =
  | {
      readonly status: "ok";
      readonly value: number;
      readonly fromUnit: EggUnit;
      readonly toUnit: EggUnit;
      readonly factor: number;
      readonly elected: boolean;
    }
  | { readonly status: "missing"; readonly fromUnit: string | null; readonly toUnit: string | null }
  | {
      readonly status: "rejected";
      readonly code: UnitConversionErrorCode;
      readonly message: string;
      readonly fromUnit: string | null;
      readonly toUnit: string | null;
    };

function rejectedConversion(
  code: UnitConversionErrorCode,
  message: string,
  fromUnit: string | null,
  toUnit: string | null,
): UnitConversionOutcome {
  return { status: "rejected", code, message, fromUnit, toUnit };
}

/**
 * Converts a value between declared units. Never returns NaN or Infinity:
 * every failure is a typed rejection and every blank input stays missing.
 */
export function convert(
  value: unknown,
  fromUnit: string,
  toUnit: string,
  options: ConversionOptions = {},
): UnitConversionOutcome {
  const parsed = parseNumberInput(value);
  if (parsed.status === "missing") return { status: "missing", fromUnit, toUnit };
  if (parsed.status === "rejected") return rejectedConversion(parsed.code, parsed.message, fromUnit, toUnit);

  const source = unitDefinition(fromUnit);
  if (!source) return rejectedConversion("unsupported-unit", `Unsupported unit: ${fromUnit}.`, fromUnit, toUnit);
  const target = unitDefinition(toUnit);
  if (!target) return rejectedConversion("unsupported-unit", `Unsupported unit: ${toUnit}.`, fromUnit, toUnit);
  if (source.dimension !== target.dimension) {
    return rejectedConversion(
      "dimension-mismatch",
      `${source.unit} (${source.dimension}) cannot be converted to ${target.unit} (${target.dimension}).`,
      fromUnit,
      toUnit,
    );
  }
  if (source.requiresElection && options.electKgfConversion !== true) {
    return rejectedConversion(
      "election-required",
      `${source.unit} → ${target.unit} requires the user to elect the ${KGF_TO_NEWTON_FACTOR} N/kgf conversion.`,
      fromUnit,
      toUnit,
    );
  }

  const factor = source.factorToCanonical / target.factorToCanonical;
  const converted = parsed.value * factor;
  if (!Number.isFinite(converted)) {
    return rejectedConversion("non-finite", "Converted value is not finite.", fromUnit, toUnit);
  }
  return { status: "ok", value: converted, fromUnit: source.unit, toUnit: target.unit, factor, elected: source.requiresElection };
}

/** Converts to the canonical unit of the source dimension; the storage boundary. */
export function toCanonical(value: unknown, fromUnit: string, options: ConversionOptions = {}): UnitConversionOutcome {
  const definition = unitDefinition(fromUnit);
  if (!definition) return rejectedConversion("unsupported-unit", `Unsupported unit: ${fromUnit}.`, fromUnit, null);
  return convert(value, fromUnit, definition.canonicalUnit, options);
}

export interface ConversionRecord {
  readonly fromUnit: EggUnit;
  readonly toUnit: EggUnit;
  readonly factor: number;
  readonly elected: boolean;
  readonly status: "converted" | "identity";
}

/** The audit record a stored measurement keeps, so a conversion is never silent. */
export function conversionRecord(outcome: UnitConversionOutcome): ConversionRecord | null {
  if (outcome.status !== "ok") return null;
  return {
    fromUnit: outcome.fromUnit,
    toUnit: outcome.toUnit,
    factor: outcome.factor,
    elected: outcome.elected,
    status: outcome.fromUnit === outcome.toUnit ? "identity" : "converted",
  };
}
