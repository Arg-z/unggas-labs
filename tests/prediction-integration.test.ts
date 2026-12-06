import { describe, expect, it } from "vitest";
import { planDatasetVersion } from "@/lib/prediction/dataset-versions";
import { buildDiagnostics } from "@/lib/prediction/diagnostics";
import { predictBatch } from "@/lib/prediction/batch";
import { verifyModelArtifact } from "@/lib/prediction/artifact";
import { forecastSeries } from "@/lib/prediction/forecast";
import { trainPredictionModel, type TrainRequest } from "@/lib/prediction/engine";
import { datasetMetadataSchema, observationSchema, type DatasetMetadata, type Observation } from "@/lib/prediction/schema";

function observation(id: string, age: number, flock: string, value: number, version = 1): Observation {
  return observationSchema.parse({
    observationId: id,
    datasetId: "ds-test",
    datasetVersion: version,
    sourceId: "fixture",
    flockId: flock,
    species: "broiler",
    sex: "mixed",
    productionPurpose: "meat",
    productionPhase: "grower",
    ageValue: age,
    ageUnit: "day",
    targetId: "BW",
    observedValue: value,
    valueStatus: "present",
    measurementUnit: "g",
    sampleSize: 12,
    observationType: "flock_mean",
    verificationStatus: "synthetic",
    licenseStatus: "PUBLIC_DOMAIN_CONFIRMED",
    isSynthetic: true,
  });
}

const dataset: DatasetMetadata = datasetMetadataSchema.parse({
  datasetId: "ds-test",
  name: "Integration fixture",
  description: "Synthetic fixture for module integration tests.",
  createdAt: "2026-01-01T00:00:00.000Z",
  updatedAt: "2026-01-01T00:00:00.000Z",
  sourceName: "Test fixture",
  sourceUrl: null,
  licenseStatus: "PUBLIC_DOMAIN_CONFIRMED",
  verificationStatus: "synthetic",
  schemaVersion: "1.0.0",
  isSynthetic: true,
  currentVersion: 1,
});

const observations = Array.from({ length: 12 }, (_, index) => {
  const age = index + 1;
  return observation(`obs-${age}`, age, `flock-${Math.floor(index / 3) + 1}`, 20 + age * 4 + (index % 3));
});

const request: TrainRequest = {
  datasetId: dataset.datasetId,
  datasetVersion: 1,
  targetId: "BW",
  family: "gompertz",
  features: [{ id: "age", label: "Age (days)", sourceField: "ageDays", type: "numeric", unit: "day", requiredAtPrediction: true, missingPolicy: "reject" }],
  splitStrategy: "group",
  groupField: "flockId",
  timeField: null,
  allocation: { train: 0.6, validation: 0.2, test: 0.2 },
  preprocessing: { numeric: "standardize", categorical: "one_hot" },
  randomSeed: 42,
};

describe("Product 003 module integration", () => {
  it("plans an immutable dataset version with a parent and content hash", async () => {
    const plan = await planDatasetVersion({
      dataset,
      currentObservations: observations.slice(0, 6),
      newObservations: [observation("obs-append", 13, "flock-5", 72)],
      format: "csv",
      fileName: "append.csv",
      now: "2026-01-02T00:00:00.000Z",
    });
    expect(plan.version.version).toBe(2);
    expect(plan.version.parentVersion).toBe(1);
    expect(plan.version.observationCount).toBe(7);
    expect(plan.version.contentHash).toMatch(/^[a-f0-9]{64}$/);
    expect(plan.metadata.currentVersion).toBe(2);
    expect(plan.observations.every((row) => row.datasetVersion === 2)).toBe(true);
    expect(plan.importRecord.rowCount).toBe(1);
  });

  it("rejects a duplicate observation ID during version append", async () => {
    await expect(planDatasetVersion({
      dataset,
      currentObservations: observations.slice(0, 6),
      newObservations: [observation("obs-1", 14, "flock-5", 80)],
      format: "csv",
      fileName: "append.csv",
    })).rejects.toThrow(/already exists/);
  });

  it("trains, verifies the artifact hash, and produces deterministic diagnostics", async () => {
    const trained = await trainPredictionModel(observations, request, dataset);
    expect(trained.status).toBe("completed");
    if (trained.status !== "completed") return;
    const integrity = await verifyModelArtifact(trained.artifact);
    expect(integrity.valid).toBe(true);
    const diagnostics = buildDiagnostics(observations, request, trained.runtime);
    expect(diagnostics.rows.length).toBeGreaterThan(0);
    expect(diagnostics.rows.every((row) => Number.isFinite(row.predicted))).toBe(true);
    expect(diagnostics.counts.train + diagnostics.counts.validation + diagnostics.counts.test).toBe(diagnostics.rows.length);
  });

  it("detects a tampered model runtime", async () => {
    const trained = await trainPredictionModel(observations, request, dataset);
    expect(trained.status).toBe("completed");
    if (trained.status !== "completed") return;
    const tampered = { ...trained.artifact, runtime: { ...trained.artifact.runtime, model: trained.artifact.runtime.model.replace("gompertz", "logistic") } };
    const integrity = await verifyModelArtifact(tampered);
    expect(integrity.valid).toBe(false);
  });

  it("runs bounded batch prediction and reports invalid rows", async () => {
    const trained = await trainPredictionModel(observations, request, dataset);
    expect(trained.status).toBe("completed");
    if (trained.status !== "completed") return;
    const result = predictBatch("ageDays\n14\n21", trained.runtime.features, trained.artifact);
    expect(result.errors).toEqual([]);
    expect(result.rows).toHaveLength(2);
    expect(result.rows.every((row) => Number.isFinite(row.value))).toBe(true);
    const invalid = predictBatch("ageDays\nnot-a-number", trained.runtime.features, trained.artifact);
    expect(invalid.rows).toHaveLength(0);
    expect(invalid.errors.length).toBeGreaterThan(0);
  });

  it("forecasts a linear series with a real rolling-origin backtest", () => {
    const series = Array.from({ length: 10 }, (_, index) => ({ day: index + 1, value: 0.5 + index * 0.01 }));
    const result = forecastSeries({ series, horizon: 7, kind: "rate" });
    expect(result.model).toBe("linear");
    expect(result.points).toHaveLength(7);
    expect(result.points.every((point) => point.value >= 0 && point.value <= 1)).toBe(true);
    expect(result.metrics.n).toBe(3);
    expect(result.slope).toBeGreaterThan(0);
  });

  it("falls back to the mean baseline for short series and claims no interval", () => {
    const series = [{ day: 1, value: 0.6 }, { day: 2, value: 0.62 }, { day: 3, value: 0.58 }, { day: 4, value: 0.61 }];
    const result = forecastSeries({ series, horizon: 7, kind: "rate" });
    expect(result.model).toBe("mean_baseline");
    expect(result.points.every((point) => point.lower === null && point.upper === null)).toBe(true);
    expect(result.points.every((point) => Math.abs(point.value - series[0].value) < 1e-12)).toBe(true);
    expect(result.warnings.some((warning) => warning.includes("mean baseline"))).toBe(true);
  });
});
