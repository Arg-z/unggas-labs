import { parseCsv } from "@/lib/nutrition/csv";
import { predictFromArtifact } from "./engine";
import type { FeatureDefinition, ModelArtifact } from "./schema";

export const MAX_BATCH_ROWS = 500;

export interface BatchPredictionRow {
  index: number;
  input: Record<string, number | string | null>;
  value: number;
  lower: number | null;
  upper: number | null;
  extrapolation: boolean;
}

export interface BatchPredictionResult {
  rows: BatchPredictionRow[];
  errors: string[];
  warnings: string[];
}

function asNumber(value: string | undefined): number | null {
  if (value === undefined || value.trim() === "") return null;
  const number = Number(value);
  return Number.isFinite(number) ? number : null;
}

function parseInputRows(text: string): { rows: Record<string, string>[]; errors: string[] } {
  const trimmed = text.trim();
  if (!trimmed) return { rows: [], errors: ["Paste CSV rows or a JSON array first."] };
  if (trimmed.startsWith("[") || trimmed.startsWith("{")) {
    try {
      const parsed: unknown = JSON.parse(trimmed);
      const list = Array.isArray(parsed) ? parsed : null;
      if (!list) return { rows: [], errors: ["JSON batch input must be an array of objects."] };
      if (list.length > MAX_BATCH_ROWS) return { rows: [], errors: [`Batch input is limited to ${MAX_BATCH_ROWS} rows.`] };
      return {
        rows: list.map((item) => {
          if (!item || typeof item !== "object" || Array.isArray(item)) throw new Error("Every batch row must be an object.");
          return Object.fromEntries(Object.entries(item as Record<string, unknown>).map(([key, value]) => [key, value === null || value === undefined ? "" : String(value)]));
        }),
        errors: [],
      };
    } catch (error) {
      return { rows: [], errors: [error instanceof Error ? error.message : "JSON batch input is invalid."] };
    }
  }
  try {
    const table = parseCsv(text, { maxRows: MAX_BATCH_ROWS + 1, maxColumns: 80, maxCellLength: 4_000 });
    if (table.rows.length > MAX_BATCH_ROWS) return { rows: [], errors: [`Batch input is limited to ${MAX_BATCH_ROWS} rows.`] };
    return {
      rows: table.rows.map((row) => Object.fromEntries(table.header.map((header, index) => [header, row[index] ?? ""]))),
      errors: [],
    };
  } catch (error) {
    return { rows: [], errors: [error instanceof Error ? error.message : "CSV batch input is invalid."] };
  }
}

function valueFor(row: Record<string, string>, feature: FeatureDefinition): string | undefined {
  return row[feature.id] ?? row[feature.sourceField];
}

export function predictBatch(text: string, features: FeatureDefinition[], artifact: ModelArtifact): BatchPredictionResult {
  const parsed = parseInputRows(text);
  if (parsed.errors.length > 0) return { rows: [], errors: parsed.errors, warnings: [] };
  const rows: BatchPredictionRow[] = [];
  const errors: string[] = [];
  parsed.rows.forEach((row, index) => {
    const input: Record<string, number | string | null> = {};
    for (const feature of features) {
      const raw = valueFor(row, feature);
      if (feature.type === "numeric") {
        const value = asNumber(raw);
        if (value === null && feature.requiredAtPrediction) {
          errors.push(`Row ${index + 1}: ${feature.label} is required and must be numeric.`);
          return;
        }
        input[feature.id] = value;
      } else {
        input[feature.id] = raw && raw.trim() ? raw.trim() : null;
      }
    }
    if (artifact.modelFamily === "gompertz" || artifact.modelFamily === "logistic") {
      input.ageDays = asNumber(row.ageDays ?? row.Age ?? row["age_days"]);
    }
    try {
      const result = predictFromArtifact(artifact, input);
      rows.push({ index: index + 1, input, value: result.value, lower: result.interval?.[0] ?? null, upper: result.interval?.[1] ?? null, extrapolation: result.extrapolation });
    } catch (error) {
      errors.push(`Row ${index + 1}: ${error instanceof Error ? error.message : "prediction failed"}`);
    }
  });
  const warnings: string[] = [];
  if (rows.some((row) => row.extrapolation)) warnings.push("Some rows are outside the fitted age range; those predictions are exploratory.");
  if (rows.some((row) => row.lower === null)) warnings.push("Some rows have no supported uncertainty interval.");
  return { rows, errors, warnings };
}

export function batchRowsToCsv(rows: BatchPredictionRow[], features: FeatureDefinition[], unit: string): string {
  const escape = (value: unknown) => {
    const text = value === null || value === undefined ? "" : String(value);
    return /[",\n]/.test(text) ? `"${text.replaceAll('"', '""')}"` : text;
  };
  const header = ["row", ...features.map((feature) => feature.id), `prediction_${unit}`, "interval_lower", "interval_upper", "extrapolation"];
  const lines = rows.map((row) => [row.index, ...features.map((feature) => row.input[feature.id] ?? ""), row.value, row.lower, row.upper, row.extrapolation].map(escape).join(","));
  return [header.map(escape).join(","), ...lines].join("\n");
}

export function batchTemplate(features: FeatureDefinition[]): string {
  return `${features.map((feature) => feature.id).join(",")}\n${features.map((feature) => (feature.type === "numeric" ? "0" : "value")).join(",")}`;
}
