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
  type CorrelationRow,
  type NumericSummary,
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
    readonly thicknessReadings?: readonly { readonly location: string; readonly value: number }[];
    readonly albumenHeightPoints?: 1 | 3;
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
  options: { readonly electOutsideScope?: boolean; readonly albumenHeightPoints?: 1 | 3 } = {},
): FormulaRecord {
  const measurements = measurementsFrom(values);
  const computed = computeDerived({
    projectId: "grid",
    observationId: caseId,
    datasetVersion: 1,
    species,
    measurements,
    computedAt: GENERATED_AT_PLACEHOLDER,
    albumenHeightPoints: options.albumenHeightPoints ?? 3,
    electOutsideScope: options.electOutsideScope ?? false,
    includeInterpretations: true,
  });

  const evaluation = computed.evaluations.find((row) => row.formulaId === formulaId);

  const measuredInputs: Record<string, number> = {};
  for (const field of Object.keys(values).sort() as MeasurementFieldKey[]) {
    const value = values[field];
    if (value !== undefined) measuredInputs[field] = value;
  }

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
      inputs: {
        species,
        electOutsideScope: options.electOutsideScope ?? false,
        measurements: measuredInputs,
      },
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
      inputs: {
        species,
        electOutsideScope: options.electOutsideScope ?? false,
        measurements: measuredInputs,
        ...(options.albumenHeightPoints === undefined
          ? {}
          : { albumenHeightPoints: options.albumenHeightPoints }),
      },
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
      electOutsideScope: options.electOutsideScope ?? false,
      measurements: measuredInputs,
      ...(options.albumenHeightPoints === undefined
        ? {}
        : { albumenHeightPoints: options.albumenHeightPoints }),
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
    readonly mean: unknown;
    readonly median: unknown;
    readonly variance: unknown;
    readonly standardDeviation: unknown;
    readonly standardError: unknown;
    readonly min: unknown;
    readonly max: unknown;
    readonly range: unknown;
    readonly q1: unknown;
    readonly q3: unknown;
    readonly iqr: unknown;
    readonly cvPercent: unknown;
    readonly outliers: readonly {
      readonly index: number;
      readonly value: number;
      readonly direction: string;
      readonly fence: number;
    }[];
  };
}

function statsOutput(summary: NumericSummary): StatsRecord["output"] {
  return {
    n: summary.n,
    missing: summary.missing,
    invalid: summary.invalid,
    mean: summary.mean,
    median: summary.median,
    variance: summary.variance,
    standardDeviation: summary.standardDeviation,
    standardError: summary.standardError,
    min: summary.min,
    max: summary.max,
    range: summary.range,
    q1: summary.q1,
    q3: summary.q3,
    iqr: summary.iqr,
    cvPercent: summary.cvPercent,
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
  readonly output: unknown;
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
      correlations.push({ caseId: `${name}:${method}`, inputs: { x: xs, y: ys, method }, output: result });
    }
  }

  return { stats, correlations };
}

/** The whole dump; pure and deterministic so the smoke test can call it. */
export function buildEngineDump(): EngineDump {
  const { stats, correlations } = statisticRecords();
  const records = formulaRecords();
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
