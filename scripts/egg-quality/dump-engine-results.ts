import { computeDerived } from "../../src/lib/egg-quality/engine";
import { measurementInputsFor } from "../../src/lib/egg-quality/engine/index";
import { REGISTRY_FORMULAS, REGISTRY_VERSION } from "../../src/lib/egg-quality/registry";
import {
  EGG_QUALITY_SCHEMA_VERSION,
  MEASUREMENT_FIELDS,
  type MeasurementEntry,
  type MeasurementFieldKey,
  type MeasurementRecord,
  type SpeciesId,
} from "../../src/lib/egg-quality/schema";
import {
  correlate,
  summariseNumeric,
  type CorrelationMethod,
  type CorrelationResult,
  type CorrelationRow,
  type NumericSummary,
  type StatisticUndefinedReason,
  type StatisticValue,
  type VarianceBasis,
} from "../../src/lib/egg-quality/stats";

/**
 * Engine-output dump for the independent verification harness (B1 / checkpoint
 * K2).
 *
 * The script runs the real Product 004 engines over a deterministic grid and
 * writes the inputs and the outputs as JSON on stdout; a Python/NumPy harness on
 * InstaBox then re-derives every record from the same inputs and compares. The
 * app never verifies itself: this file only produces the evidence.
 *
 * Run with:
 *   pnpm exec vite-node scripts/egg-quality/dump-engine-results.ts > dump.json
 *
 * Determinism: no clock, no `Math.random`, no I/O beyond stdout. The grid and
 * the seeded statistic series are fixed here, so the same build always emits
 * byte-identical JSON. The seed lives in this script on purpose; the engines
 * carry no randomness (A16).
 */

const GENERATED_AT_PLACEHOLDER = "2026-12-06T09:00:00.000Z";

/** Canonical-unit base observation: one coherent chicken egg, all fields present. */
const BASE_MEASUREMENTS: Readonly<Partial<Record<MeasurementFieldKey, number>>> = {
  eggWeight: 60,
  eggLength: 57,
  eggWidth: 45,
  eggVolume: 55,
  albumenWeight: 32,
  albumenHeight: 8,
  albumenLength: 80,
  albumenWidth: 60,
  yolkWeight: 17,
  yolkHeight: 17,
  yolkDiameter: 40,
  shellWeight: 6,
  shellThickness: 0.34,
  breakingStrength: 35,
  airCellDepth: 5,
  submergedWeight: 3,
  waterTemperatureC: 20,
};

/**
 * Probe ladders per field, in the field's canonical unit. Three values per
 * field: a low edge, the base value and a high edge. Some combinations trip a
 * cross-field impossibility rule on purpose — a failure path is evidence too.
 */
const LADDERS: Readonly<Record<MeasurementFieldKey, readonly number[]>> = {
  eggWeight: [45, 60, 85],
  eggLength: [45, 57, 75],
  eggWidth: [35, 45, 60],
  eggVolume: [40, 55, 75],
  albumenWeight: [22, 32, 45],
  albumenHeight: [3, 8, 14],
  albumenLength: [55, 80, 105],
  albumenWidth: [40, 60, 80],
  yolkWeight: [10, 17, 25],
  yolkHeight: [10, 17, 24],
  yolkDiameter: [30, 40, 50],
  shellWeight: [3, 6, 10],
  shellThickness: [0.2, 0.34, 0.55],
  breakingStrength: [15, 35, 60],
  airCellDepth: [1, 5, 10],
  submergedWeight: [1, 3, 6],
  waterTemperatureC: [5, 20, 35],
};

const SPECIES_PROBES: readonly SpeciesId[] = ["chicken", "quail", "goose"];

/**
 * Albumen-height protocol the grid is written under.
 *
 * The engine resolves the protocol before anything else: a 3-point protocol
 * needs exactly three located readings, and a record with one reading under a
 * 3-point protocol is a `protocol-reading-count` domain error. The grid
 * therefore records the protocol on every case and keeps the readings coherent
 * with it: one reading for the default single-point records, three readings
 * (mean = the base height) for the explicit three-point probe.
 */
const DEFAULT_ALBUMEN_HEIGHT_POINTS = 1 as const;

/** Three located readings under the 3-point protocol; the mean is 8.0 mm. */
const THREE_POINT_HEIGHT_READINGS: readonly number[] = [7.8, 8, 8.2];

/** K2 coverage ladders for the two height-driven formulas (item 7). */
const HAUGH_WEIGHT_GRID: readonly number[] = [30, 40, 50, 60, 70, 80];
const ALBUMEN_HEIGHT_GRID: readonly number[] = [2, 4, 6, 8, 10, 12];
const ALBUMEN_WIDTH_GRID: readonly number[] = [30, 40, 50, 60, 70, 80];

function measurementEntry(field: MeasurementFieldKey, value: number): MeasurementEntry {
  const multiReading = MEASUREMENT_FIELDS[field].multiReading;
  return {
    unit: MEASUREMENT_FIELDS[field].canonicalUnit,
    sourceUnit: MEASUREMENT_FIELDS[field].canonicalUnit,
    readings: multiReading
      ? [
          { location: "blunt", value: Number((value - 0.01).toFixed(4)) },
          { location: "equator", value },
          { location: "sharp", value: Number((value + 0.01).toFixed(4)) },
        ]
      : [{ location: null, value }],
    quality: "ok",
    issues: [],
  };
}

/** One albumen-height field holding exactly the readings the protocol declares. */
function albumenHeightEntry(readings: readonly number[]): MeasurementEntry {
  const unit = MEASUREMENT_FIELDS.albumenHeight.canonicalUnit;
  return {
    unit,
    sourceUnit: unit,
    readings: readings.map((value) => ({ location: null, value })),
    quality: "ok",
    issues: [],
  };
}

function measurementsFrom(values: Readonly<Partial<Record<MeasurementFieldKey, number>>>): MeasurementRecord {
  const record: MeasurementRecord = {};
  for (const field of Object.keys(values).sort() as MeasurementFieldKey[]) {
    const value = values[field];
    if (value === undefined) continue;
    record[field] = measurementEntry(field, value);
  }
  return record;
}

function fieldsFor(formulaId: string): readonly MeasurementFieldKey[] {
  return measurementInputsFor(formulaId).filter((field) => LADDERS[field] !== undefined);
}

export interface FormulaRecord {
  readonly kind: "formula";
  readonly caseId: string;
  readonly formulaId: string;
  readonly inputs: {
    readonly species: SpeciesId;
    readonly electOutsideScope: boolean;
    readonly measurements: Readonly<Record<string, number>>;
    /** Located albumen-height readings when the case used more than one. */
    readonly albumenHeightReadings?: readonly number[];
    readonly thicknessReadings?: readonly { readonly location: string; readonly value: number }[];
    /** Recorded albumen-height protocol; always present so a reader never guesses it. */
    readonly albumenHeightPoints: 1 | 3;
  };
  readonly output: {
    readonly status: string;
    readonly value: number | null;
    readonly unit: string | null;
    readonly formulaVersion: string | null;
    readonly derivationClass: string | null;
    readonly warningCodes: readonly string[];
    readonly missingInputs: readonly string[];
    /** Band or class label for a chicken-only interpretation; null for a numeric formula. */
    readonly interpretationLabel: string | null;
  };
}

function evaluateCase(
  formulaId: string,
  caseId: string,
  values: Readonly<Partial<Record<MeasurementFieldKey, number>>>,
  species: SpeciesId,
  options: {
    readonly electOutsideScope?: boolean;
    readonly albumenHeightPoints?: 1 | 3;
    readonly albumenHeightReadings?: readonly number[];
  } = {},
): FormulaRecord {
  const albumenHeightPoints = options.albumenHeightPoints ?? DEFAULT_ALBUMEN_HEIGHT_POINTS;
  const measurements = measurementsFrom(values);
  if (options.albumenHeightReadings && options.albumenHeightReadings.length > 0) {
    measurements.albumenHeight = albumenHeightEntry(options.albumenHeightReadings);
  }
  const computed = computeDerived({
    projectId: "grid",
    observationId: caseId,
    datasetVersion: 1,
    // The grid models one egg per case; A8 requires the type to be stated.
    observationType: "individual",
    species,
    measurements,
    computedAt: GENERATED_AT_PLACEHOLDER,
    albumenHeightPoints,
    electOutsideScope: options.electOutsideScope ?? false,
    includeInterpretations: true,
  });

  const evaluation = computed.evaluations.find((row) => row.formulaId === formulaId);

  const measuredInputs: Record<string, number> = {};
  for (const field of Object.keys(values).sort() as MeasurementFieldKey[]) {
    const value = values[field];
    if (value !== undefined) measuredInputs[field] = value;
  }

  // The protocol travels with every record: a reader must never have to assume
  // how many albumen-height readings the case carried.
  const protocol = {
    electOutsideScope: options.electOutsideScope ?? false,
    albumenHeightPoints,
    ...(options.albumenHeightReadings && options.albumenHeightReadings.length > 0
      ? { albumenHeightReadings: options.albumenHeightReadings }
      : {}),
  };

  const interpretation = computed.interpretations.find((row) => row.formulaId === formulaId);
  if (!evaluation && interpretation) {
    const label =
      interpretation.status === "interpretation"
        ? "bandLabel" in interpretation
          ? interpretation.bandLabel
          : interpretation.classLabel
        : null;
    return {
      kind: "formula",
      caseId,
      formulaId,
      inputs: { species, ...protocol, measurements: measuredInputs },
      output: {
        status: interpretation.status,
        value: null,
        unit: null,
        formulaVersion: interpretation.status === "interpretation" ? interpretation.formulaVersion : null,
        derivationClass: "species-dependent-interpretation",
        warningCodes:
          interpretation.status === "interpretation"
            ? interpretation.warnings.map((warning) => warning.code)
            : [],
        missingInputs: interpretation.status === "missing-input" ? interpretation.missingInputs : [],
        interpretationLabel: label,
      },
    };
  }

  if (!evaluation) {
    const skipped = computed.skipped.find((row) => row.formulaId === formulaId);
    return {
      kind: "formula",
      caseId,
      formulaId,
      inputs: { species, ...protocol, measurements: measuredInputs },
      output: {
        status: skipped ? "skipped" : "absent",
        value: null,
        unit: null,
        formulaVersion: null,
        derivationClass: null,
        warningCodes: [],
        missingInputs: [],
        interpretationLabel: null,
      },
    };
  }

  const value = evaluation.status === "ok" || evaluation.status === "estimate" ? evaluation.value : null;
  return {
    kind: "formula",
    caseId,
    formulaId,
    inputs: {
      species,
      ...protocol,
      measurements: measuredInputs,
      ...(formulaId === "EQ-F-020" && values.shellThickness !== undefined
        ? {
            thicknessReadings: [
              { location: "blunt", value: Number((values.shellThickness - 0.01).toFixed(4)) },
              { location: "equator", value: values.shellThickness },
              { location: "sharp", value: Number((values.shellThickness + 0.01).toFixed(4)) },
            ],
          }
        : {}),
    },
    output: {
      status: evaluation.status,
      value,
      unit: evaluation.provenance.outputUnit,
      formulaVersion: evaluation.formulaVersion,
      derivationClass: evaluation.provenance.derivationClass,
      warningCodes: evaluation.warnings.map((warning) => warning.code),
      missingInputs: evaluation.status === "missing-input" ? evaluation.missingInputs : [],
      interpretationLabel: null,
    },
  };
}

function formulaRecords(): FormulaRecord[] {
  const records: FormulaRecord[] = [];
  for (const formula of REGISTRY_FORMULAS) {
    const fields = fieldsFor(formula.formulaId);
    for (const species of SPECIES_PROBES) {
      records.push(
        evaluateCase(formula.formulaId, `${formula.formulaId}:${species}:base`, BASE_MEASUREMENTS, species),
      );
      for (const field of fields) {
        for (const [index, ladder] of LADDERS[field].entries()) {
          const values = { ...BASE_MEASUREMENTS, [field]: ladder };
          records.push(
            evaluateCase(
              formula.formulaId,
              `${formula.formulaId}:${species}:${field}:${index}`,
              values,
              species,
            ),
          );
        }
        const withoutField: Partial<Record<MeasurementFieldKey, number>> = { ...BASE_MEASUREMENTS };
        delete withoutField[field];
        records.push(
          evaluateCase(
            formula.formulaId,
            `${formula.formulaId}:${species}:${field}:missing`,
            withoutField,
            species,
          ),
        );
      }
      if (species !== "chicken") {
        records.push(
          evaluateCase(
            formula.formulaId,
            `${formula.formulaId}:${species}:elected`,
            BASE_MEASUREMENTS,
            species,
            {
              electOutsideScope: true,
            },
          ),
        );
      }
    }
    records.push(
      evaluateCase(
        formula.formulaId,
        `${formula.formulaId}:three-point-albumen`,
        BASE_MEASUREMENTS,
        "chicken",
        {
          albumenHeightPoints: 3,
          albumenHeightReadings: THREE_POINT_HEIGHT_READINGS,
        },
      ),
    );
    records.push(
      evaluateCase(
        formula.formulaId,
        `${formula.formulaId}:single-point-albumen`,
        BASE_MEASUREMENTS,
        "chicken",
        {
          albumenHeightPoints: 1,
        },
      ),
    );
  }
  return records;
}

/**
 * Dense grid for the Haugh unit (EQ-F-010): egg weight × albumen height.
 *
 * K2 verification found only one numeric EQ-F-010 point in the previous dump,
 * because the default protocol contradicted the single-reading records. The
 * grid below is the formula's own input plane at the single-point protocol.
 */
function haughGridRecords(): FormulaRecord[] {
  const records: FormulaRecord[] = [];
  for (const weight of HAUGH_WEIGHT_GRID) {
    for (const height of ALBUMEN_HEIGHT_GRID) {
      records.push(
        evaluateCase(
          "EQ-F-010",
          `EQ-F-010:grid:W${weight}:H${height}`,
          { eggWeight: weight, albumenHeight: height },
          "chicken",
          { albumenHeightPoints: 1 },
        ),
      );
    }
  }
  return records;
}

/** Dense grid for the albumen index (EQ-F-012): albumen width × height. */
function albumenIndexGridRecords(): FormulaRecord[] {
  const records: FormulaRecord[] = [];
  for (const width of ALBUMEN_WIDTH_GRID) {
    for (const height of ALBUMEN_HEIGHT_GRID) {
      records.push(
        evaluateCase(
          "EQ-F-012",
          `EQ-F-012:grid:W${width}:H${height}`,
          { albumenHeight: height, albumenLength: 80, albumenWidth: width },
          "chicken",
          { albumenHeightPoints: 1 },
        ),
      );
    }
  }
  return records;
}

/** Mulberry32: 32-bit seeded PRNG, used only here to generate probe series. */
function seededRandom(seed: number): () => number {
  let state = seed >>> 0;
  return () => {
    state = (state + 0x6d2b79f5) >>> 0;
    let t = state;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const FIXTURE_SERIES: Readonly<Record<string, readonly (number | null)[]>> = {
  "five-even": [10, 12, 14, 16, 18],
  quartet: [1, 2, 3, 4],
  "zero-mean": [-2, -1, 1, 2],
  "missing-blanks": [10, null, 12, null, 14],
  "outlier-review": [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 100],
};

export interface StatsRecord {
  readonly kind: "stats";
  readonly caseId: string;
  readonly inputs: {
    readonly values: readonly (number | null)[];
    readonly varianceBasis: "sample" | "population";
  };
  readonly output: {
    readonly n: number;
    readonly missing: number;
    readonly invalid: number;
    readonly mean: StatisticDumpValue;
    readonly median: StatisticDumpValue;
    readonly variance: StatisticDumpValue;
    readonly standardDeviation: StatisticDumpValue;
    readonly standardError: StatisticDumpValue;
    readonly min: StatisticDumpValue;
    readonly max: StatisticDumpValue;
    readonly range: StatisticDumpValue;
    readonly q1: StatisticDumpValue;
    readonly q3: StatisticDumpValue;
    readonly iqr: StatisticDumpValue;
    readonly cvPercent: StatisticDumpValue;
    readonly outliers: readonly {
      readonly index: number;
      readonly value: number;
      readonly direction: string;
      readonly fence: number;
    }[];
  };
}

/**
 * Wire form of a statistic (A13), reduced to what a verifier can compare.
 *
 * The English `message` is dropped on purpose: it is UI prose, it is the only
 * place in the payload where a *sentence* could smuggle a non-value, and the
 * harness only needs the machine-readable `reason`. The `status` token keeps the
 * locked A13 vocabulary (`defined` / `undefined`) verbatim — it is a status, not
 * a leaked value — and a defined statistic is the only one that carries a number.
 */
export interface StatisticDumpValue {
  readonly status: "defined" | "undefined";
  readonly value: number | null;
  readonly basis: VarianceBasis | null;
  readonly reason: StatisticUndefinedReason | null;
}

function statisticDump(statistic: StatisticValue): StatisticDumpValue {
  return statistic.status === "defined"
    ? { status: "defined", value: statistic.value, basis: statistic.basis, reason: null }
    : { status: "undefined", value: null, basis: null, reason: statistic.reason };
}

/**
 * Wire form of a correlation: the coefficient, the pair counts it was built
 * from, and a machine-readable refusal/undefined reason. No prose.
 */
export interface CorrelationDumpOutput {
  readonly status: CorrelationResult["status"];
  readonly method: CorrelationMethod;
  readonly coefficient: number | null;
  /** Null for a refusal: the group was rejected before any pair was counted. */
  readonly pairsUsed: number | null;
  readonly xMissing: number | null;
  readonly yMissing: number | null;
  readonly xInvalid: number | null;
  readonly yInvalid: number | null;
  readonly compatibilityKey: string | null;
  readonly reason: StatisticUndefinedReason | null;
  readonly refusalCode: string | null;
  /** Distinct compatibility keys or duplicated row ids that caused a refusal. */
  readonly keysSeen: readonly string[];
}

function correlationDump(result: CorrelationResult): CorrelationDumpOutput {
  if (result.status === "defined") {
    return {
      status: "defined",
      method: result.method,
      coefficient: result.coefficient,
      pairsUsed: result.pairsUsed,
      xMissing: result.xMissing,
      yMissing: result.yMissing,
      xInvalid: result.xInvalid,
      yInvalid: result.yInvalid,
      compatibilityKey: result.compatibilityKey,
      reason: null,
      refusalCode: null,
      keysSeen: [],
    };
  }
  if (result.status === "undefined") {
    return {
      status: "undefined",
      method: result.method,
      coefficient: null,
      pairsUsed: result.pairsUsed,
      xMissing: result.xMissing,
      yMissing: result.yMissing,
      xInvalid: result.xInvalid,
      yInvalid: result.yInvalid,
      compatibilityKey: null,
      reason: result.reason,
      refusalCode: null,
      keysSeen: [],
    };
  }
  return {
    status: "refused",
    method: result.method,
    coefficient: null,
    pairsUsed: null,
    xMissing: null,
    yMissing: null,
    xInvalid: null,
    yInvalid: null,
    compatibilityKey: null,
    reason: null,
    refusalCode: result.code,
    keysSeen: result.keysSeen,
  };
}

function statsOutput(summary: NumericSummary): StatsRecord["output"] {
  return {
    n: summary.n,
    missing: summary.missing,
    invalid: summary.invalid,
    mean: statisticDump(summary.mean),
    median: statisticDump(summary.median),
    variance: statisticDump(summary.variance),
    standardDeviation: statisticDump(summary.standardDeviation),
    standardError: statisticDump(summary.standardError),
    min: statisticDump(summary.min),
    max: statisticDump(summary.max),
    range: statisticDump(summary.range),
    q1: statisticDump(summary.q1),
    q3: statisticDump(summary.q3),
    iqr: statisticDump(summary.iqr),
    cvPercent: statisticDump(summary.cvPercent),
    outliers: summary.outliers.map((flag) => ({
      index: flag.index,
      value: flag.value,
      direction: flag.direction,
      fence: flag.fence,
    })),
  };
}

function statsRecord(
  caseId: string,
  values: readonly (number | null)[],
  basis: "sample" | "population",
): StatsRecord {
  const summary = summariseNumeric({
    parameter: {
      parameterKey: "grid:numeric",
      label: "Grid series",
      unit: "g",
      protocolKey: "grid",
    },
    values,
    varianceBasis: basis,
  });
  return { kind: "stats", caseId, inputs: { values, varianceBasis: basis }, output: statsOutput(summary) };
}

export interface CorrelationRecord {
  readonly caseId: string;
  readonly inputs: {
    readonly x: readonly (number | null)[];
    readonly y: readonly (number | null)[];
    readonly method: "pearson" | "spearman";
  };
  readonly output: CorrelationDumpOutput;
}

export interface EngineDump {
  readonly product: "egg-quality";
  readonly generator: "scripts/egg-quality/dump-engine-results.ts";
  readonly schemaVersion: string;
  readonly registryVersion: string;
  readonly quantileConvention: string;
  readonly formulaRecordCount: number;
  readonly records: readonly FormulaRecord[];
  readonly statistics: readonly StatsRecord[];
  readonly correlations: readonly CorrelationRecord[];
}

function statisticRecords(): {
  readonly stats: StatsRecord[];
  readonly correlations: readonly CorrelationRecord[];
} {
  const stats: StatsRecord[] = [];
  for (const [name, values] of Object.entries(FIXTURE_SERIES)) {
    stats.push(statsRecord(`fixture:${name}`, values, "sample"));
  }
  stats.push(statsRecord("fixture:five-even:population", FIXTURE_SERIES["five-even"] ?? [], "population"));

  const random = seededRandom(20261206);
  const shapes: readonly (readonly [string, number])[] = [
    ["tiny", 3],
    ["small", 6],
    ["medium", 12],
    ["large", 30],
  ];
  for (const [label, length] of shapes) {
    const values: number[] = [];
    for (let index = 0; index < length; index += 1) values.push(Number((20 + random() * 60).toFixed(6)));
    stats.push(statsRecord(`seeded:${label}`, values, "sample"));
    // Same series with every third value blank: pairwise/missing handling.
    const withBlanks = values.map((value, index) => (index % 3 === 2 ? null : value));
    stats.push(statsRecord(`seeded:${label}:blanks`, withBlanks, "sample"));
  }
  // Ties on purpose, for the midrank path.
  const ties = [5, 5, 5, 6, 7, 7, 8, 8, 8, 9];
  stats.push(statsRecord("seeded:ties", ties, "sample"));
  stats.push(statsRecord("edge:constant", [42, 42, 42, 42], "sample"));
  stats.push(statsRecord("edge:single", [42], "sample"));
  stats.push(statsRecord("edge:empty", [], "sample"));

  const correlations: CorrelationRecord[] = [];
  const pairs: readonly (readonly [string, readonly (number | null)[], readonly (number | null)[]])[] = [
    ["hand", [1, 2, 3], [1, 3, 2]],
    ["perfect", [1, 2, 3, 4], [2, 4, 6, 8]],
    ["pairwise", [1, 2, null, 4, 5], [2, null, 6, 8, 10]],
    ["ties", [1, 1, 2, 3], [3, 1, 4, 2]],
    ["constant", [5, 5, 5], [1, 2, 3]],
  ];
  for (const [name, xs, ys] of pairs) {
    for (const method of ["pearson", "spearman"] as const) {
      const rows: CorrelationRow[] = xs.map((x, index) => ({
        rowId: `o${index + 1}`,
        x,
        y: ys[index] ?? null,
        compatibilityKey: "chicken::grid::v1",
      }));
      const result = correlate({
        rows,
        method,
        xParameter: { parameterKey: "grid:x", label: "x", unit: "g", protocolKey: "grid" },
        yParameter: { parameterKey: "grid:y", label: "y", unit: "HU", protocolKey: "grid" },
      });
      correlations.push({
        caseId: `${name}:${method}`,
        inputs: { x: xs, y: ys, method },
        output: correlationDump(result),
      });
    }
  }

  return { stats, correlations };
}

/** The whole dump; pure and deterministic so the smoke test can call it. */
export function buildEngineDump(): EngineDump {
  const { stats, correlations } = statisticRecords();
  const records = [...formulaRecords(), ...haughGridRecords(), ...albumenIndexGridRecords()];
  return {
    product: "egg-quality",
    generator: "scripts/egg-quality/dump-engine-results.ts",
    schemaVersion: EGG_QUALITY_SCHEMA_VERSION,
    registryVersion: REGISTRY_VERSION,
    quantileConvention: "R-7 (type 7, linear interpolation on (n - 1)p)",
    formulaRecordCount: records.length,
    records,
    statistics: stats,
    correlations,
  };
}

const entry = process.argv[1]?.replaceAll("\\", "/") ?? "";
if (entry.endsWith("scripts/egg-quality/dump-engine-results.ts")) {
  process.stdout.write(`${JSON.stringify(buildEngineDump(), null, 2)}\n`);
}
