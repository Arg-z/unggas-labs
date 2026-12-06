import {
  MEASUREMENT_FIELDS,
  MEASUREMENT_ISSUE_CODES,
  isMeasurementFieldKey,
  primaryValue,
  type MeasurementEntry,
  type MeasurementFieldKey,
  type MeasurementIssueCode,
  type MeasurementRecord,
} from "./schema";
import {
  dimensionOf,
  parseNumberInput,
  toCanonical,
  type CanonicalUnit,
  type ConversionRecord,
  type EggUnit,
  type RecordedUnit,
} from "./units";

/**
 * Validation layer: impossible versus unusual (acceptance A5), and
 * missing-stays-missing (A4).
 *
 * Impossible means physically or logically contradictory: a positive quantity
 * that is zero or negative, a width larger than the length it is measured
 * across, a yolk taller than its own diameter, components heavier than the
 * egg they came from, an input at or below zero where a log domain requires
 * positive. Those are rejected with a typed error and never stored.
 *
 * Unusual means outside a plausibility bound the caller supplies: accepted
 * with a warning that persists on the measurement. No default bound ships
 * here, because no verified universal threshold exists in the formula
 * registry; a fabricated bound would be invented science.
 *
 * Blank input is missing and becomes an absent field, never a zero. No
 * function ever returns NaN or Infinity as a data value.
 */

export const IMPOSSIBLE_CODES = [
  "non-positive-measurement",
  "width-exceeds-length",
  "yolk-height-exceeds-diameter",
  "component-exceeds-whole-egg",
  "log-domain-violation",
  "field-shape-mismatch",
  "unsupported-unit",
  "election-required",
  "dimension-mismatch",
  "not-a-number",
  "non-finite",
] as const;
export type ImpossibleCode = (typeof IMPOSSIBLE_CODES)[number];

/** The warning codes a stored measurement may carry; one definition, in the schema. */
export const UNUSUAL_CODES: readonly MeasurementIssueCode[] = MEASUREMENT_ISSUE_CODES;
export type UnusualCode = MeasurementIssueCode;

export interface PlausibilityBound {
  readonly min?: number;
  readonly max?: number;
}

export type PlausibilityBounds = Readonly<Partial<Record<MeasurementFieldKey, PlausibilityBound>>>;

export interface ValidationError {
  readonly code: ImpossibleCode;
  readonly field: MeasurementFieldKey | "cross-field";
  readonly message: string;
}

export interface ValidationWarning {
  readonly code: UnusualCode;
  readonly field: MeasurementFieldKey;
  readonly message: string;
  readonly bound: PlausibilityBound;
}

export type MeasurementValidation =
  | {
      readonly status: "accepted";
      readonly field: MeasurementFieldKey;
      /** Canonical values, one per reading. A site mean is a formula's job, not this layer's. */
      readonly values: readonly number[];
      readonly unit: CanonicalUnit | RecordedUnit;
      readonly entry: MeasurementEntry;
      readonly conversion: ConversionRecord | null;
      readonly warnings: readonly ValidationWarning[];
    }
  | {
      readonly status: "missing";
      readonly field: MeasurementFieldKey;
      readonly unit: CanonicalUnit | RecordedUnit | null;
    }
  | {
      readonly status: "rejected";
      readonly field: MeasurementFieldKey;
      readonly errors: readonly ValidationError[];
      readonly warnings: readonly ValidationWarning[];
    };

/**
 * Representation slack for sums and comparisons on IEEE-754 doubles: it only
 * absorbs binary rounding (0.1 + 0.2 versus 0.3). It is not a measurement
 * tolerance and must not be widened to make data pass.
 */
const REPRESENTATION_SLACK = Number.EPSILON * 8;

/** Exported so the engines apply exactly the same representation slack as the data layer. */
export function exceedsByRepresentation(value: number, reference: number): boolean {
  return value - reference > Math.max(Math.abs(reference), 1) * REPRESENTATION_SLACK;
}

function boundWarnings(
  field: MeasurementFieldKey,
  value: number,
  bound: PlausibilityBound | undefined,
): readonly ValidationWarning[] {
  if (!bound) return [];
  const warnings: ValidationWarning[] = [];
  if (bound.min !== undefined && value < bound.min) {
    warnings.push({
      code: "below-plausibility-bound",
      field,
      message: `${MEASUREMENT_FIELDS[field].definition} (${value}) is below the supplied plausibility minimum ${bound.min}. Accepted with a warning.`,
      bound,
    });
  }
  if (bound.max !== undefined && value > bound.max) {
    warnings.push({
      code: "above-plausibility-bound",
      field,
      message: `${MEASUREMENT_FIELDS[field].definition} (${value}) is above the supplied plausibility maximum ${bound.max}. Accepted with a warning.`,
      bound,
    });
  }
  return warnings;
}

function positivityError(field: MeasurementFieldKey, value: number): ValidationError | null {
  const definition = MEASUREMENT_FIELDS[field];
  if (!definition.positive || value > 0) return null;
  const detail =
    field === "submergedWeight"
      ? " A submerged weight of zero or less means the egg floated; the EQ-F-007 density is undefined."
      : "";
  return {
    code: "non-positive-measurement",
    field,
    message: `${definition.definition} must be greater than zero; ${value} is impossible.${detail}`,
  };
}

interface CanonicalReading {
  readonly value: number;
  readonly unit: CanonicalUnit | RecordedUnit;
  readonly fromUnit: EggUnit;
  readonly factor: number;
  readonly elected: boolean;
}

/** Converts one entered reading; returns either a canonical reading or an error. */
function canonicalReading(
  field: MeasurementFieldKey,
  value: unknown,
  unit: string,
  electKgfConversion: boolean | undefined,
): CanonicalReading | { readonly error: ValidationError } {
  const parsed = parseNumberInput(value);
  if (parsed.status === "missing") {
    return { error: { code: "not-a-number", field, message: "Reading is missing." } };
  }
  if (parsed.status === "rejected") {
    return { error: { code: parsed.code, field, message: parsed.message } };
  }
  const converted = toCanonical(parsed.value, unit, { electKgfConversion });
  if (converted.status === "rejected") {
    return { error: { code: converted.code, field, message: converted.message } };
  }
  if (converted.status === "missing") {
    return { error: { code: "not-a-number", field, message: "Reading is missing." } };
  }
  const definition = MEASUREMENT_FIELDS[field];
  if (dimensionOf(converted.toUnit) !== definition.dimension || converted.toUnit !== definition.canonicalUnit) {
    return { error: { code: "dimension-mismatch", field, message: `${unit} is not a ${definition.dimension} unit for ${field}.` } };
  }
  if (!Number.isFinite(converted.value)) {
    return { error: { code: "non-finite", field, message: "Converted value is not finite." } };
  }
  const domainError = positivityError(field, converted.value);
  if (domainError) return { error: domainError };
  return {
    value: converted.value,
    unit: definition.canonicalUnit,
    fromUnit: converted.fromUnit,
    factor: converted.factor,
    elected: converted.elected,
  };
}

export interface MeasurementInput {
  readonly field: MeasurementFieldKey;
  readonly value: unknown;
  readonly unit: string;
  readonly bounds?: PlausibilityBounds;
  readonly electKgfConversion?: boolean;
}

/**
 * Validates one scalar measurement and returns the storage-ready entry in
 * canonical units. `entry.sourceUnit` keeps the unit the operator entered, so
 * the conversion stays recoverable.
 */
export function validateMeasurement(input: MeasurementInput): MeasurementValidation {
  const definition = MEASUREMENT_FIELDS[input.field];
  if (definition.multiReading) {
    return {
      status: "rejected",
      field: input.field,
      errors: [
        {
          code: "field-shape-mismatch",
          field: input.field,
          message: `${input.field} holds one reading per site; use validateLocatedMeasurement.`,
        },
      ],
      warnings: [],
    };
  }

  const parsed = parseNumberInput(input.value);
  if (parsed.status === "missing") return { status: "missing", field: input.field, unit: null };
  if (parsed.status === "rejected") {
    return {
      status: "rejected",
      field: input.field,
      errors: [{ code: parsed.code, field: input.field, message: parsed.message }],
      warnings: [],
    };
  }

  const canonical = canonicalReading(input.field, parsed.value, input.unit, input.electKgfConversion);
  if ("error" in canonical) {
    return { status: "rejected", field: input.field, errors: [canonical.error], warnings: [] };
  }

  const warnings = boundWarnings(input.field, canonical.value, input.bounds?.[input.field]);
  const entry: MeasurementEntry = {
    unit: canonical.unit,
    sourceUnit: canonical.fromUnit,
    readings: [{ location: null, value: canonical.value }],
    quality: warnings.length > 0 ? "unusual" : "ok",
    issues: warnings.map((warning) => warning.code),
  };
  const conversion: ConversionRecord | null =
    canonical.fromUnit === canonical.unit
      ? null
      : {
          fromUnit: canonical.fromUnit,
          toUnit: canonical.unit,
          factor: canonical.factor,
          elected: canonical.elected,
          status: "converted",
        };

  return {
    status: "accepted",
    field: input.field,
    values: [canonical.value],
    unit: canonical.unit,
    entry,
    conversion,
    warnings,
  };
}

export interface LocatedReadingInput {
  readonly location: string | null;
  readonly value: unknown;
}

export interface LocatedMeasurementInput {
  readonly field: MeasurementFieldKey;
  readonly readings: readonly LocatedReadingInput[];
  readonly unit: string;
  readonly bounds?: PlausibilityBounds;
  readonly electKgfConversion?: boolean;
}

/**
 * Validates a multi-site measurement (shell thickness, EQ-M-012). Blank sites
 * are dropped, not zeroed; a field whose sites are all blank is missing.
 */
export function validateLocatedMeasurement(input: LocatedMeasurementInput): MeasurementValidation {
  const definition = MEASUREMENT_FIELDS[input.field];
  if (!definition.multiReading) {
    return {
      status: "rejected",
      field: input.field,
      errors: [
        {
          code: "field-shape-mismatch",
          field: input.field,
          message: `${input.field} holds a single reading; use validateMeasurement.`,
        },
      ],
      warnings: [],
    };
  }

  const errors: ValidationError[] = [];
  const warnings: ValidationWarning[] = [];
  const readings: Array<{ location: string | null; value: number }> = [];
  let storageUnit: CanonicalUnit | RecordedUnit | null = null;
  let enteredUnit: EggUnit | null = null;

  for (const reading of input.readings) {
    const parsed = parseNumberInput(reading.value);
    if (parsed.status === "missing") continue;
    if (parsed.status === "rejected") {
      errors.push({ code: parsed.code, field: input.field, message: parsed.message });
      continue;
    }
    const canonical = canonicalReading(input.field, parsed.value, input.unit, input.electKgfConversion);
    if ("error" in canonical) {
      errors.push(canonical.error);
      continue;
    }
    warnings.push(...boundWarnings(input.field, canonical.value, input.bounds?.[input.field]));
    storageUnit = canonical.unit;
    enteredUnit = canonical.fromUnit;
    readings.push({ location: reading.location, value: canonical.value });
  }

  if (errors.length > 0) return { status: "rejected", field: input.field, errors, warnings };
  if (readings.length === 0 || storageUnit === null || enteredUnit === null) {
    return { status: "missing", field: input.field, unit: null };
  }

  const entry: MeasurementEntry = {
    unit: storageUnit,
    sourceUnit: enteredUnit,
    readings,
    quality: warnings.length > 0 ? "unusual" : "ok",
    issues: warnings.map((warning) => warning.code),
  };
  return {
    status: "accepted",
    field: input.field,
    values: readings.map((reading) => reading.value),
    unit: storageUnit,
    entry,
    conversion: null,
    warnings,
  };
}

export interface MeasurementRecordBuild {
  readonly record: MeasurementRecord;
  readonly missing: readonly MeasurementFieldKey[];
  readonly rejected: readonly ValidationError[];
}

/** Collects accepted validations into a storable record; nothing is coerced. */
export function buildMeasurementRecord(results: readonly MeasurementValidation[]): MeasurementRecordBuild {
  const record: MeasurementRecord = {};
  const missing: MeasurementFieldKey[] = [];
  const rejected: ValidationError[] = [];
  for (const result of results) {
    if (result.status === "accepted") {
      record[result.field] = result.entry;
      continue;
    }
    if (result.status === "missing") {
      missing.push(result.field);
      continue;
    }
    rejected.push(...result.errors);
  }
  return { record, missing, rejected };
}

export interface ObservationDomainResult {
  readonly errors: readonly ValidationError[];
}

/** EQ-F-010 log-domain preconditions: the log argument needs a positive height and weight. */
export function validateHaughUnitPreconditions(
  values: Readonly<Partial<Record<MeasurementFieldKey, number>>>,
): readonly ValidationError[] {
  const errors: ValidationError[] = [];
  const height = values.albumenHeight;
  const weight = values.eggWeight;
  if (height !== undefined && height <= 0) {
    errors.push({
      code: "log-domain-violation",
      field: "albumenHeight",
      message: `EQ-F-010 takes log10 of an expression containing albumen height; ${height} is outside the log domain.`,
    });
  }
  if (weight !== undefined && weight <= 0) {
    errors.push({
      code: "log-domain-violation",
      field: "eggWeight",
      message: `EQ-F-010 raises egg weight to a power and takes log10; ${weight} is outside the log domain.`,
    });
  }
  return errors;
}

const COMPONENT_FIELDS: readonly MeasurementFieldKey[] = ["albumenWeight", "yolkWeight", "shellWeight"];

/**
 * Cross-field impossibility checks on canonical values. Missing fields are
 * simply absent; they never become zero and never enter a comparison (A4).
 */
export function validateObservationDomain(
  values: Readonly<Partial<Record<MeasurementFieldKey, number>>>,
): ObservationDomainResult {
  const errors: ValidationError[] = [];

  for (const [key, value] of Object.entries(values)) {
    if (!isMeasurementFieldKey(key) || typeof value !== "number") continue;
    if (!Number.isFinite(value)) {
      errors.push({ code: "non-finite", field: key, message: "Value must be a finite number." });
      continue;
    }
    if (key === "albumenHeight" || key === "eggWeight") continue;
    const domainError = positivityError(key, value);
    if (domainError) errors.push(domainError);
  }

  errors.push(...validateHaughUnitPreconditions(values));

  const length = values.eggLength;
  const width = values.eggWidth;
  if (length !== undefined && width !== undefined && Number.isFinite(length) && Number.isFinite(width) && width > length) {
    errors.push({
      code: "width-exceeds-length",
      field: "eggWidth",
      message: `Egg width (${width}) exceeds egg length (${length}); width is measured across the longest axis, so this cannot be one egg.`,
    });
  }

  const yolkHeight = values.yolkHeight;
  const yolkDiameter = values.yolkDiameter;
  if (
    yolkHeight !== undefined &&
    yolkDiameter !== undefined &&
    Number.isFinite(yolkHeight) &&
    Number.isFinite(yolkDiameter) &&
    yolkHeight > yolkDiameter
  ) {
    errors.push({
      code: "yolk-height-exceeds-diameter",
      field: "yolkHeight",
      message: `Yolk height (${yolkHeight}) exceeds yolk diameter (${yolkDiameter}); a yolk cannot be taller than it is wide.`,
    });
  }

  const eggWeight = values.eggWeight;
  if (eggWeight !== undefined && Number.isFinite(eggWeight)) {
    let componentSum = 0;
    let componentCount = 0;
    for (const field of COMPONENT_FIELDS) {
      const value = values[field];
      if (value === undefined || !Number.isFinite(value)) continue;
      componentSum += value;
      componentCount += 1;
      if (exceedsByRepresentation(value, eggWeight)) {
        errors.push({
          code: "component-exceeds-whole-egg",
          field,
          message: `${MEASUREMENT_FIELDS[field].definition} (${value}) is heavier than the whole egg (${eggWeight}).`,
        });
      }
    }
    if (componentCount > 1 && exceedsByRepresentation(componentSum, eggWeight)) {
      errors.push({
        code: "component-exceeds-whole-egg",
        field: "cross-field",
        message: `Albumen, yolk and shell together weigh ${componentSum}, more than the whole egg (${eggWeight}).`,
      });
    }
  }

  return { errors };
}

/** Canonical scalar values of a stored measurement record, missing fields omitted. */
export function canonicalValues(record: MeasurementRecord): Readonly<Partial<Record<MeasurementFieldKey, number>>> {
  const values: Partial<Record<MeasurementFieldKey, number>> = {};
  for (const [key, entry] of Object.entries(record)) {
    if (!isMeasurementFieldKey(key) || !entry) continue;
    if (MEASUREMENT_FIELDS[key].multiReading) continue;
    const value = primaryValue(entry);
    if (value === null || !Number.isFinite(value)) continue;
    values[key] = value;
  }
  return values;
}
