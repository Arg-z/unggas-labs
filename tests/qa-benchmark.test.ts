import { mkdirSync, writeFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { auditObservations } from "@/lib/prediction/audit";
import { parseCsvObservations, suggestMapping } from "@/lib/prediction/import";
import { buildTrainingRows, fitModel, predictRuntime } from "@/lib/prediction/models";
import { predictBatch } from "@/lib/prediction/batch";
import { observationSchema, type FeatureDefinition, type ModelArtifact, type Observation, type TrainingConfig } from "@/lib/prediction/schema";

const outDir = "research/poultry-prediction/final-qa";
const features: FeatureDefinition[] = [
  { id: "age", label: "Age", sourceField: "ageDays", type: "numeric", unit: "day", requiredAtPrediction: true, missingPolicy: "reject" },
  { id: "sample", label: "Sample", sourceField: "sampleSize", type: "numeric", unit: "count", requiredAtPrediction: false, missingPolicy: "allow" },
];

function makeObservation(index: number): Observation {
  const age = 7 + (index % 100) * 0.5;
  return observationSchema.parse({
    observationId: `bench-${index}`, datasetId: "bench", datasetVersion: 1, sourceId: "bench",
    species: "broiler", sex: "mixed", productionPurpose: "meat", productionPhase: "grower",
    ageValue: age, ageUnit: "day", targetId: "BW", observedValue: 400 + age * 38 + (index % 7), valueStatus: "present",
    measurementUnit: "g", sampleSize: 10 + (index % 10), observationType: "flock_mean", flockId: `f${index % 40}`,
    verificationStatus: "synthetic", licenseStatus: "PUBLIC_DOMAIN_CONFIRMED", isSynthetic: true,
  });
}

function stats(values: number[]) {
  const sorted = [...values].sort((a, b) => a - b);
  const median = sorted[Math.floor(sorted.length / 2)];
  const p95 = sorted[Math.max(0, Math.ceil(sorted.length * 0.95) - 1)];
  return { medianMs: Number(median.toFixed(3)), p95Ms: Number(p95.toFixed(3)), runs: values.map((v) => Number(v.toFixed(3))) };
}

function measure(runs: number, fn: () => void) {
  const values: number[] = [];
  for (let i = 0; i < runs; i += 1) { const start = performance.now(); fn(); values.push(performance.now() - start); }
  return stats(values);
}

describe("Phase I controlled benchmark", () => {
  it("measures supported numeric and data paths", () => {
    const observations = Array.from({ length: 1000 }, (_, index) => makeObservation(index));
    const csv = ["observation_id,species,age_value,age_unit,target_id,observed_value,measurement_unit,observation_type,flock_id,sample_size", ...observations.map((row) => [row.observationId, row.species, row.ageValue, row.ageUnit, row.targetId, row.observedValue, row.measurementUnit, row.observationType, row.flockId, row.sampleSize].join(","))].join("\n");
    const mapping = suggestMapping(csv.split("\n")[0].split(","));
    const config: TrainingConfig = {
      targetId: "BW", targetField: "observedValue", features, groupField: "flockId", timeField: "observationDate",
      splitStrategy: "group", independenceAttested: false, allocation: { train: 0.6, validation: 0.2, test: 0.2 },
      preprocessing: { numeric: "standardize", categorical: "one_hot" }, randomSeed: 42,
    };
    const rows = buildTrainingRows(observations, "BW", features, "flockId", "observationDate").rows;
    const fitted = fitModel(rows, config, "multiple_linear_regression");
    const artifact = { modelFamily: "multiple_linear_regression", targetUnit: "g", features, runtime: { model: JSON.stringify(fitted.runtime) } } as unknown as ModelArtifact;
    const batch = ["age,sample", ...observations.slice(0, 500).map((row) => `${row.ageValue},${row.sampleSize}`)].join("\n");
    const result = {
      generatedAt: new Date().toISOString(),
      environment: { cpu: "Instabox muse-2 4 vCPU", memoryMiB: 8192, node: process.version },
      sampleSize: 1000,
      importCsv: measure(5, () => { parseCsvObservations({ text: csv, mapping, datasetId: "bench", datasetVersion: 1, isSynthetic: true, sourceName: "bench" }); }),
      audit: measure(5, () => { auditObservations(observations); }),
      fitMultipleLinear: measure(5, () => { fitModel(rows, config, "multiple_linear_regression"); }),
      predict1000: measure(5, () => { for (const row of rows) predictRuntime(fitted.runtime, { ...row.raw, ageDays: row.ageDays }); }),
      batch500: measure(5, () => { predictBatch(batch, features, artifact); }),
      modelSerialization: measure(5, () => { JSON.stringify(artifact); }),
      notMeasured: {
        workerInitialization: "No isolated worker benchmark retained.",
        workerCancellation: "No isolated worker cancellation benchmark retained.",
        indexedDB: "Functional browser coverage retained; no repeated timing benchmark retained.",
        backupRestore: "Functional browser coverage retained; no repeated timing benchmark retained.",
      },
    };
    mkdirSync(outDir, { recursive: true });
    writeFileSync(`${outDir}/benchmarks.json`, JSON.stringify(result, null, 2));
    expect(result.batch500.medianMs).toBeGreaterThan(0);
  });
});
