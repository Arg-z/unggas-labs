import {
  derivedValueSchema,
  derivedValueId,
  EGG_QUALITY_SCHEMA_VERSION,
  type DerivedUnit,
  type DerivedValue,
  type MeasurementFieldKey,
  type MeasurementRecord,
  type Observation,
  type ObservationType,
  type SpeciesId,
} from "../schema";
import { perEggEligibility, type ObservationContractReason } from "../observation-contract";
import { REGISTRY_FORMULAS, registryFormula, type RegistryDerivationClass } from "../registry";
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
  interpretationContractBlocked,
  usdaHaughGrade,
  usdaWeightClass,
  type InterpretationOutcome,
  type UsdaHaughInterpretation,
  type UsdaWeightClassInterpretation,
} from "./interpretation";
import {
  formulaContractBlocked,
  type FormulaContext,
  type FormulaInputId,
  type FormulaResult,
} from "./outcome";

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
 *
 * Observation-type contract (A8): the gate is the first thing this function does.
 * Only an `individual` observation is one egg; an `aggregate` summarises a group
 * and a `synthetic` is an engineering fixture, so both are refused with a typed
 * `contract-blocked` result for every formula and the arithmetic never runs. The
 * refusal is unconditional — there is no override switch, because a per-egg
 * number derived from a group mean would be pseudoreplication presented as data.
 */

export interface ComputeDerivedInput {
  readonly projectId: string;
  readonly observationId: string;
  readonly datasetVersion: number;
  readonly species: SpeciesId;
  /**
   * The source observation's type (A8), copied from the stored record.
   *
   * Required on purpose: an omitted type must be a compile error, not a silent
   * "assume individual". Every caller — single compute, the batch worker, any
   * future caller — therefore states what it is computing.
   */
  readonly observationType: ObservationType;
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

/** The A8 refusal, reported once so a caller can show why nothing was computed. */
export interface ContractBlock {
  readonly observationType: ObservationType;
  readonly reason: ObservationContractReason;
  readonly message: string;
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
  /** Set when the observation-type gate refused the record; nothing was computed. */
  readonly contractBlock: ContractBlock | null;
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

/**
 * Converts one evaluation to the persisted row shape.
 *
 * A species block and an observation-type block persist nothing at all: there is
 * no such thing as a stored number for a formula that never ran. Everything else
 * becomes a row, with `missing-input` and `domain-error` recorded as such (A4).
 */
export function toDerivedValue(result: FormulaResult, context: DerivedValueContext): DerivedValue | null {
  if (result.status === "species-gated" || result.status === "contract-blocked") return null;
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
  if (result.status === "domain-error") {
    return derivedValueSchema.parse({ ...base, value: null, status: "domain-error", missingInputs: [] });
  }
  // Unreachable by construction: every arm is handled above. Kept as a hard stop
  // so a new FormulaResult arm can never be persisted by accident.
  throw new Error(`Formula "${result.formulaId}" returned a status that cannot be persisted.`);
}

function numericValue(result: FormulaResult): number | null {
  return result.status === "ok" || result.status === "estimate" ? result.value : null;
}

/** Numeric registry entries, in registry order: every formula this engine implements. */
function numericFormulaIds(): readonly string[] {
  return REGISTRY_FORMULAS.filter((formula) => formula.outputKind === "numeric").map(
    (formula) => formula.formulaId,
  );
}

/** Interpretation registry entries the caller can ask for. */
const INTERPRETATION_FORMULA_IDS = ["EQ-X-001", "EQ-X-002"] as const;

/**
 * The A8 refusal: one `contract-blocked` result per implemented formula, no
 * numbers, no derived rows. Reported in the same shapes the caller already
 * handles, so a UI can render "refused" without a second code path.
 */
function contractBlockedResult(
  input: ComputeDerivedInput,
  refusal: { readonly reason: ObservationContractReason; readonly message: string },
): ComputeDerivedResult {
  const evaluations = numericFormulaIds().map((formulaId) =>
    formulaContractBlocked(formulaId, input.observationType, refusal.reason, refusal.message),
  );
  const interpretations: InterpretationResult[] =
    input.includeInterpretations === true
      ? INTERPRETATION_FORMULA_IDS.map((formulaId) =>
          interpretationContractBlocked(formulaId, input.observationType, refusal.reason, refusal.message),
        )
      : [];
  return {
    derivedValues: [],
    evaluations,
    blocked: [],
    skipped: [],
    interpretations,
    contractBlock: {
      observationType: input.observationType,
      reason: refusal.reason,
      message: refusal.message,
    },
  };
}

/** Computes every applicable formula for one observation. */
export function computeDerived(input: ComputeDerivedInput): ComputeDerivedResult {
  // A8: the gate is first. An aggregate or synthetic observation is refused
  // before any input is read, so no arithmetic and no derived row can exist.
  const eligibility = perEggEligibility({ observationType: input.observationType });
  if (!eligibility.allowed) return contractBlockedResult(input, eligibility);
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

  return { derivedValues, evaluations, blocked, skipped, interpretations, contractBlock: null };
}

/** Everything the engine takes from a stored sample/protocol rather than the observation. */
export interface ObservationEngineContext {
  readonly species: SpeciesId;
  /** Injected clock value for the computation timestamp (A16). */
  readonly computedAt: string;
  readonly albumenHeightPoints?: AlbumenHeightPointCount | null;
  readonly electOutsideScope?: boolean;
  readonly includeInterpretations?: boolean;
  readonly surfaceAreaForSwusa?: SurfaceAreaFormulaId | null;
  readonly waterDensityGPerCm3?: number | null;
}

/**
 * Builds the engine input from a stored observation record.
 *
 * This is the call shape to prefer: `observationType` is read from the record, so
 * a caller cannot forget it and cannot label an aggregate as an individual egg by
 * omission. It also keeps the clock injected — `computedAt` still comes from the
 * caller, never from the engine.
 */
export function engineInputForObservation(
  observation: Pick<Observation, "id" | "projectId" | "datasetVersion" | "observationType" | "measurements">,
  context: ObservationEngineContext,
): ComputeDerivedInput {
  return {
    projectId: observation.projectId,
    observationId: observation.id,
    datasetVersion: observation.datasetVersion,
    observationType: observation.observationType,
    species: context.species,
    measurements: observation.measurements,
    computedAt: context.computedAt,
    albumenHeightPoints: context.albumenHeightPoints ?? null,
    electOutsideScope: context.electOutsideScope ?? false,
    includeInterpretations: context.includeInterpretations ?? false,
    surfaceAreaForSwusa: context.surfaceAreaForSwusa ?? null,
    waterDensityGPerCm3: context.waterDensityGPerCm3 ?? null,
  };
}
