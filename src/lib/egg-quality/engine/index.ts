import {
  derivedValueSchema,
  derivedValueId,
  EGG_QUALITY_SCHEMA_VERSION,
  type DerivedUnit,
  type DerivedValue,
  type MeasurementFieldKey,
  type MeasurementRecord,
  type SpeciesId,
} from "../schema";
import { registryFormula, type RegistryDerivationClass } from "../registry";
import { canonicalValues } from "../validation";
import { formulaProvenance } from "../provenance";
import {
  albumenIndex,
  albumenPercentage,
  albumenWeightByDifference,
  haughUnit,
  yolkIndex,
  yolkPercentage,
  yolkToAlbumenRatio,
  type AlbumenHeightPointCount,
} from "./internal";
import {
  archimedesSpecificDensity,
  densityFromMeasuredVolume,
  estimatedShellSurfaceArea,
  geometricMeanDiameter,
  geometricSurfaceArea,
  geometricVolume,
  shapeIndex,
  sphericity,
} from "./external";
import {
  meanShellThickness,
  shellPercentage,
  shellWeightPerSurfaceArea,
  type SurfaceAreaFormulaId,
} from "./shell";
import {
  usdaHaughGrade,
  usdaWeightClass,
  type InterpretationOutcome,
  type UsdaHaughInterpretation,
  type UsdaWeightClassInterpretation,
} from "./interpretation";
import type { FormulaContext, FormulaInputId, FormulaResult } from "./outcome";

/**
 * Batch API: all applicable formulas for one observation.
 *
 * Deterministic by construction (A16): the only timestamp is the caller's
 * `computedAt`, there is no clock and no randomness, and the same record always
 * yields the same rows in the same order.
 *
 * Missing inputs propagate (A4): an attempted formula with an absent input is
 * returned as `missing-input` with the measurement fields named. A formula whose
 * inputs are all absent from the observation is *skipped* (reported, not
 * persisted): the observation simply did not cover it, which is different from
 * a measurement that was attempted and is missing. Species-blocked formulas are
 * returned in `blocked` and are never persisted as a number (B2).
 */

export interface ComputeDerivedInput {
  readonly projectId: string;
  readonly observationId: string;
  readonly datasetVersion: number;
  readonly species: SpeciesId;
  readonly measurements: MeasurementRecord;
  /** Injected clock: the only source of a timestamp in this module. */
  readonly computedAt: string;
  /** Recorded albumen-height protocol (1 or 3 points, or unspecified). */
  readonly albumenHeightPoints?: AlbumenHeightPointCount | null;
  /** User election for a formula whose species is outside its validated scope. */
  readonly electOutsideScope?: boolean;
  /** EQ-F-022 surface-area source; defaults to the chicken ESA, else the geometric estimate. */
  readonly surfaceAreaForSwusa?: SurfaceAreaFormulaId | null;
  /** Recorded ρ_water(T) for EQ-F-007, when the operator measured it. */
  readonly waterDensityGPerCm3?: number | null;
  /** Adds EQ-X-001 / EQ-X-002 outcomes (chicken only) to the result. */
  readonly includeInterpretations?: boolean;
}

export interface BlockedFormula {
  readonly formulaId: string;
  readonly species: SpeciesId;
  readonly message: string;
}

export interface SkippedFormula {
  readonly formulaId: string;
  readonly reason: string;
}

export type InterpretationResult =
  InterpretationOutcome<UsdaHaughInterpretation> | InterpretationOutcome<UsdaWeightClassInterpretation>;

export interface ComputeDerivedResult {
  /** Persistable rows in registry order (ok, estimate, missing-input, domain-error). */
  readonly derivedValues: readonly DerivedValue[];
  /** Every attempted evaluation with its full provenance, for display and report. */
  readonly evaluations: readonly FormulaResult[];
  readonly blocked: readonly BlockedFormula[];
  readonly skipped: readonly SkippedFormula[];
  /** Only when `includeInterpretations` was set; species-gated outcomes stay gated. */
  readonly interpretations: readonly InterpretationResult[];
}

/** Measurement fields a derived input stands for, so a stored row names real fields. */
const DERIVED_INPUT_FIELDS: Readonly<Record<string, readonly MeasurementFieldKey[]>> = {
  "EQ-F-003": ["eggLength", "eggWidth"],
  "EQ-F-005": ["eggLength", "eggWidth"],
  "EQ-F-022": ["eggWeight", "eggLength", "eggWidth"],
};

function dedupe<T>(values: readonly T[]): T[] {
  const out: T[] = [];
  for (const value of values) if (!out.includes(value)) out.push(value);
  return out;
}

/** The measurement fields a formula reads, taken from the registry plus its derived inputs. */
export function measurementInputsFor(formulaId: string): readonly MeasurementFieldKey[] {
  const formula = registryFormula(formulaId);
  const declared = formula ? formula.inputs.flatMap((input) => (input.fieldKey ? [input.fieldKey] : [])) : [];
  return dedupe([...declared, ...(DERIVED_INPUT_FIELDS[formulaId] ?? [])]);
}

function measurementFieldFor(inputId: FormulaInputId): MeasurementFieldKey {
  if (inputId === "geometricMeanDiameterMm") return "eggLength";
  if (inputId === "surfaceAreaCm2") return "eggWeight";
  return inputId;
}

function missingFieldsFor(inputIds: readonly FormulaInputId[]): MeasurementFieldKey[] {
  const fields = inputIds.map(measurementFieldFor);
  return dedupe(fields.length > 0 ? fields : ["eggWeight"]);
}

function persistedDerivationClass(value: RegistryDerivationClass): DerivedValue["derivationClass"] {
  if (
    value === "deterministically-derived" ||
    value === "empirical-estimate" ||
    value === "species-dependent-interpretation"
  ) {
    return value;
  }
  throw new Error(`A ${value} value cannot be persisted as a derived value.`);
}

function persistedUnit(formulaId: string): DerivedUnit {
  const provenance = formulaProvenance(formulaId);
  if (!provenance || provenance.outputUnit === null) {
    throw new Error(`Formula "${formulaId}" has no numeric output unit to persist.`);
  }
  return provenance.outputUnit;
}

export interface DerivedValueContext {
  readonly projectId: string;
  readonly observationId: string;
  readonly datasetVersion: number;
  readonly computedAt: string;
}

/** Converts one evaluation to the persisted row shape; species blocks persist nothing. */
export function toDerivedValue(result: FormulaResult, context: DerivedValueContext): DerivedValue | null {
  if (result.status === "species-gated") return null;
  const inputFields = measurementInputsFor(result.formulaId);
  const base = {
    schemaVersion: EGG_QUALITY_SCHEMA_VERSION,
    id: derivedValueId(context.observationId, result.formulaId, result.formulaVersion),
    projectId: context.projectId,
    observationId: context.observationId,
    formulaId: result.formulaId,
    formulaVersion: result.formulaVersion,
    derivationClass: persistedDerivationClass(result.provenance.derivationClass),
    unit: persistedUnit(result.formulaId),
    inputFields,
    datasetVersion: context.datasetVersion,
    computedAt: context.computedAt,
  };
  if (result.status === "ok" || result.status === "estimate") {
    return derivedValueSchema.parse({
      ...base,
      value: result.value,
      status: result.status,
      missingInputs: [],
    });
  }
  if (result.status === "missing-input") {
    return derivedValueSchema.parse({
      ...base,
      value: null,
      status: "missing-input",
      missingInputs: missingFieldsFor(result.missingInputs),
    });
  }
  return derivedValueSchema.parse({ ...base, value: null, status: "domain-error", missingInputs: [] });
}

function numericValue(result: FormulaResult): number | null {
  return result.status === "ok" || result.status === "estimate" ? result.value : null;
}

/** Computes every applicable formula for one observation. */
export function computeDerived(input: ComputeDerivedInput): ComputeDerivedResult {
  const context: FormulaContext = {
    species: input.species,
    electOutsideScope: input.electOutsideScope ?? false,
  };
  const values = canonicalValues(input.measurements);
  /**
   * Whether the observation carries usable input for a field.
   *
   * `canonicalValues` deliberately omits multi-reading fields (their scalar form
   * is a computed mean, not a stored reading), so those entries are inspected
   * directly. Reading only `values` made EQ-F-020 look "not attempted" even when
   * the thickness sites were recorded, and the mean shell thickness then never
   * reached the batch result.
   */
  const recorded = (key: MeasurementFieldKey): boolean => {
    if (values[key] !== undefined) return true;
    const entry = input.measurements[key];
    if (!entry) return false;
    return entry.readings.some((reading) => Number.isFinite(reading.value));
  };
  const value = (key: MeasurementFieldKey): number | null => values[key] ?? null;
  const thicknessReadings = (input.measurements.shellThickness?.readings ?? []).map((reading) => ({
    location: reading.location,
    valueMm: Number.isFinite(reading.value) ? reading.value : null,
  }));
  const heightReadings = (input.measurements.albumenHeight?.readings ?? []).map((reading) =>
    Number.isFinite(reading.value) ? reading.value : null,
  );

  const evaluations: FormulaResult[] = [];
  const blocked: BlockedFormula[] = [];
  const skipped: SkippedFormula[] = [];

  const collect = (result: FormulaResult, attempted: boolean): void => {
    if (!attempted) {
      skipped.push({
        formulaId: result.formulaId,
        reason: "No input of this formula is present on the observation.",
      });
      return;
    }
    evaluations.push(result);
    if (result.status === "species-gated") {
      blocked.push({ formulaId: result.formulaId, species: input.species, message: result.message });
    }
  };

  const lengthWidth = { eggLengthMm: value("eggLength"), eggWidthMm: value("eggWidth") };
  const hasLengthOrWidth = recorded("eggLength") || recorded("eggWidth");

  collect(shapeIndex(lengthWidth, context), hasLengthOrWidth);

  const dgResult = geometricMeanDiameter(lengthWidth, context);
  collect(dgResult, hasLengthOrWidth);
  const dgMm = numericValue(dgResult);

  const surfaceResult = geometricSurfaceArea({ dgMm }, context);
  collect(surfaceResult, hasLengthOrWidth);
  const geometricSurfaceCm2 = numericValue(surfaceResult);

  collect(geometricVolume(lengthWidth, context), hasLengthOrWidth);
  collect(sphericity({ dgMm, eggLengthMm: lengthWidth.eggLengthMm }, context), hasLengthOrWidth);

  collect(
    densityFromMeasuredVolume(
      { eggWeightG: value("eggWeight"), measuredVolumeCm3: value("eggVolume") },
      context,
    ),
    recorded("eggWeight") || recorded("eggVolume"),
  );

  collect(
    archimedesSpecificDensity(
      {
        eggWeightInAirG: value("eggWeight"),
        submergedWeightG: value("submergedWeight"),
        waterTemperatureC: value("waterTemperatureC"),
        waterDensityGPerCm3: input.waterDensityGPerCm3 ?? null,
      },
      context,
    ),
    recorded("submergedWeight"),
  );

  const esaResult = estimatedShellSurfaceArea({ eggWeightG: value("eggWeight") }, context);
  collect(esaResult, recorded("eggWeight"));
  const esaCm2 = numericValue(esaResult);

  // The stored entry always carries its readings, so the batch passes the readings
  // only: handing over the first reading as a separate "single" value would raise a
  // spurious duplicate-input warning on a legitimate 3-point record.
  const albumenHeightInput = {
    albumenHeightMm: null,
    albumenHeightReadingsMm: heightReadings,
    albumenHeightPoints: input.albumenHeightPoints ?? null,
  };
  const hasAlbumenHeight = recorded("albumenHeight") || heightReadings.some((reading) => reading !== null);

  const haughResult = haughUnit({ ...albumenHeightInput, eggWeightG: value("eggWeight") }, context);
  collect(haughResult, hasAlbumenHeight);

  collect(
    albumenIndex(
      {
        ...albumenHeightInput,
        albumenLengthMm: value("albumenLength"),
        albumenWidthMm: value("albumenWidth"),
      },
      context,
    ),
    hasAlbumenHeight || recorded("albumenLength") || recorded("albumenWidth"),
  );

  collect(
    yolkIndex({ yolkHeightMm: value("yolkHeight"), yolkDiameterMm: value("yolkDiameter") }, context),
    recorded("yolkHeight") || recorded("yolkDiameter"),
  );

  collect(
    albumenPercentage({ albumenWeightG: value("albumenWeight"), eggWeightG: value("eggWeight") }, context),
    recorded("albumenWeight"),
  );

  collect(
    yolkPercentage({ yolkWeightG: value("yolkWeight"), eggWeightG: value("eggWeight") }, context),
    recorded("yolkWeight"),
  );

  collect(
    yolkToAlbumenRatio({ yolkWeightG: value("yolkWeight"), albumenWeightG: value("albumenWeight") }, context),
    recorded("yolkWeight") || recorded("albumenWeight"),
  );

  collect(
    albumenWeightByDifference(
      {
        eggWeightG: value("eggWeight"),
        yolkWeightG: value("yolkWeight"),
        shellWeightG: value("shellWeight"),
      },
      context,
    ),
    recorded("shellWeight"),
  );

  collect(meanShellThickness({ readings: thicknessReadings }, context), recorded("shellThickness"));

  collect(
    shellPercentage({ shellWeightG: value("shellWeight"), eggWeightG: value("eggWeight") }, context),
    recorded("shellWeight"),
  );

  const surfaceAreaFormulaId: SurfaceAreaFormulaId =
    input.surfaceAreaForSwusa ?? (input.species === "chicken" ? "EQ-F-008" : "EQ-F-003");
  const swusaArea = surfaceAreaFormulaId === "EQ-F-008" ? esaCm2 : geometricSurfaceCm2;
  collect(
    shellWeightPerSurfaceArea(
      {
        shellWeightG: value("shellWeight"),
        surfaceArea: { valueCm2: swusaArea, formulaId: surfaceAreaFormulaId },
      },
      context,
    ),
    recorded("shellWeight"),
  );

  const derivationContext: DerivedValueContext = {
    projectId: input.projectId,
    observationId: input.observationId,
    datasetVersion: input.datasetVersion,
    computedAt: input.computedAt,
  };
  const derivedValues = evaluations.flatMap((evaluation) => {
    const row = toDerivedValue(evaluation, derivationContext);
    return row ? [row] : [];
  });

  const interpretations: InterpretationResult[] = [];
  if (input.includeInterpretations === true) {
    const haughInterpretation = usdaHaughGrade({
      haughUnit: numericValue(haughResult),
      species: input.species,
      measurementTemperatureC: null,
    });
    interpretations.push(haughInterpretation);
    if (haughInterpretation.status === "species-gated") {
      blocked.push({
        formulaId: haughInterpretation.formulaId,
        species: input.species,
        message: haughInterpretation.message,
      });
    }
    const weightInterpretation = usdaWeightClass({ eggWeightG: value("eggWeight"), species: input.species });
    interpretations.push(weightInterpretation);
    if (weightInterpretation.status === "species-gated") {
      blocked.push({
        formulaId: weightInterpretation.formulaId,
        species: input.species,
        message: weightInterpretation.message,
      });
    }
  }

  return { derivedValues, evaluations, blocked, skipped, interpretations };
}
