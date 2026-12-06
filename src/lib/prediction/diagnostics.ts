import type { TrainRequest } from "./engine";
import { buildTrainingRows, predictRuntime, splitRows, type ModelRuntime, type TrainingRow } from "./models";
import type { Observation } from "./schema";

export type DiagnosticSplit = "train" | "validation" | "test";

export interface DiagnosticRow {
  id: string;
  split: DiagnosticSplit;
  ageDays: number;
  observed: number;
  predicted: number;
  residual: number;
  lower: number | null;
  upper: number | null;
  extrapolation: boolean;
}

export interface DiagnosticsResult {
  rows: DiagnosticRow[];
  counts: Record<DiagnosticSplit, number>;
  warnings: string[];
}

/** Rebuilds the same deterministic split used for training and records per-row predictions. */
export function buildDiagnostics(observations: Observation[], request: TrainRequest, runtime: ModelRuntime): DiagnosticsResult {
  const warnings: string[] = [];
  const built = buildTrainingRows(observations, request.targetId, request.features, request.groupField, request.timeField);
  if (built.errors.length > 0) return { rows: [], counts: { train: 0, validation: 0, test: 0 }, warnings: built.errors };
  const split = splitRows(built.rows, {
    targetId: request.targetId,
    targetField: "observedValue",
    features: request.features,
    groupField: request.groupField,
    timeField: request.timeField,
    splitStrategy: request.splitStrategy,
    independenceAttested: request.independenceAttested,
    allocation: request.allocation,
    preprocessing: request.preprocessing,
    randomSeed: request.randomSeed,
  });
  if (split.errors.length > 0) return { rows: [], counts: { train: 0, validation: 0, test: 0 }, warnings: split.errors };
  const rows: DiagnosticRow[] = [];
  const counts = { train: 0, validation: 0, test: 0 };
  for (const name of ["train", "validation", "test"] as const) {
    for (const row of split[name]) {
      const result = safePredict(runtime, row);
      if (!result) continue;
      counts[name] += 1;
      rows.push({
        id: row.id,
        split: name,
        ageDays: row.ageDays,
        observed: row.y,
        predicted: result.value,
        residual: row.y - result.value,
        lower: result.interval?.[0] ?? null,
        upper: result.interval?.[1] ?? null,
        extrapolation: result.extrapolation,
      });
    }
  }
  if (runtime.family === "gompertz" || runtime.family === "logistic") warnings.push("Growth models return point predictions only; no interval is claimed.");
  return { rows, counts, warnings };
}

function safePredict(runtime: ModelRuntime, row: TrainingRow): { value: number; interval: [number, number] | null; extrapolation: boolean } | null {
  try {
    const input: Record<string, number | string | null> = { ...row.raw, ageDays: row.ageDays };
    return predictRuntime(runtime, input);
  } catch {
    return null;
  }
}

export interface CurvePoint {
  x: number;
  y: number;
  lower: number | null;
  upper: number | null;
}

/** Samples a fitted curve over the training age range for charting. */
export function sampleCurve(runtime: ModelRuntime, points = 64): CurvePoint[] {
  const [start, end] = runtime.ageRange;
  if (!(end > start) || !Number.isFinite(start) || !Number.isFinite(end)) return [];
  const count = Math.max(2, Math.min(200, Math.floor(points)));
  const output: CurvePoint[] = [];
  for (let index = 0; index < count; index += 1) {
    const x = start + ((end - start) * index) / (count - 1);
    try {
      const input: Record<string, number | string | null> = { ageDays: x };
      for (const feature of runtime.features) {
        if (feature.type === "numeric" && feature.sourceField !== "ageDays") input[feature.id] = runtime.preprocessor.numeric[feature.id]?.fill ?? 0;
        if (feature.type === "categorical" && feature.sourceField !== "ageDays") input[feature.id] = runtime.preprocessor.categories[feature.id]?.[0] ?? null;
      }
      const result = predictRuntime(runtime, input);
      output.push({ x, y: result.value, lower: result.interval?.[0] ?? null, upper: result.interval?.[1] ?? null });
    } catch {
      // Skip unsampleable points; the chart remains a diagnostic, not a model claim.
    }
  }
  return output;
}
