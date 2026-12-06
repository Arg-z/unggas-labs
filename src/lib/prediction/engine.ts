import type { DatasetMetadata, ModelArtifact, Observation, TrainingConfig } from "./schema";
import { MODEL_FAMILIES, TARGETS, type TargetId } from "./targets";
import { buildTrainingRows, evaluateRows, fitModel, splitRows, type ModelFamily, type ModelRuntime, type TrainingRow } from "./models";
import type { Metrics } from "./numerics";

export interface TrainRequest {
  datasetId: string;
  datasetVersion: number;
  targetId: TargetId;
  family: ModelFamily;
  features: TrainingConfig["features"];
  splitStrategy: TrainingConfig["splitStrategy"];
  independenceAttested?: boolean;
  groupField: string | null;
  timeField: string | null;
  allocation: TrainingConfig["allocation"];
  preprocessing: TrainingConfig["preprocessing"];
  randomSeed: number;
  degree?: number;
  ridgeLambda?: number;
}

export interface TrainCounts {
  observations: number;
  training: number;
  validation: number;
  test: number;
  trainingGroups: number;
  validationGroups: number;
  testGroups: number;
}

export interface TrainSuccess {
  status: "completed";
  artifact: ModelArtifact;
  runtime: ModelRuntime;
  metrics: { train: Metrics; validation: Metrics; test: Metrics };
  counts: TrainCounts;
  warnings: string[];
  durationMs: number;
}

export interface TrainFailure {
  status: "failed" | "invalid";
  message: string;
  diagnostics: string[];
  durationMs: number;
}

export type TrainResult = TrainSuccess | TrainFailure;

function modelFamilyAllowed(targetId: TargetId, family: ModelFamily): boolean {
  if (family === "mean_baseline") return true;
  return TARGETS[targetId].compatibleModels.some((allowed) => allowed === family);
}

function familyModelClass(family: ModelFamily): ModelArtifact["modelClass"] {
  if (family === "gompertz" || family === "logistic") return "mathematical";
  return "statistical";
}

function toArtifactFamily(family: ModelFamily): ModelArtifact["modelFamily"] {
  return family as ModelArtifact["modelFamily"];
}

async function hashText(text: string): Promise<string> {
  if (typeof crypto !== "undefined" && crypto.subtle) {
    const digest = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(text));
    return Array.from(new Uint8Array(digest)).map((byte) => byte.toString(16).padStart(2, "0")).join("");
  }
  let hash = 2166136261;
  for (let i = 0; i < text.length; i += 1) { hash ^= text.charCodeAt(i); hash = Math.imul(hash, 16777619); }
  return `fnv-${(hash >>> 0).toString(16)}`;
}

function metricRecord(metrics: Metrics): Record<string, number> {
  const output: Record<string, number> = { n: metrics.n };
  for (const key of ["mae", "mse", "rmse", "r2", "bias", "mape"] as const) {
    const value = metrics[key];
    if (value !== null && Number.isFinite(value)) output[key] = value;
  }
  return output;
}

function groups(rows: TrainingRow[]): number {
  return new Set(rows.map((row) => row.group).filter(Boolean)).size;
}

export async function trainPredictionModel(observations: Observation[], request: TrainRequest, dataset: DatasetMetadata): Promise<TrainResult> {
  const started = performance.now();
  try {
    const target = TARGETS[request.targetId];
    if (!target) return { status: "invalid", message: "Unknown prediction target.", diagnostics: [], durationMs: performance.now() - started };
    if (["decision_tree", "random_forest", "richards"].includes(String(request.family))) {
      return { status: "invalid", message: `${request.family} is deferred by the Phase C model-family disposition and is not implemented.`, diagnostics: [], durationMs: performance.now() - started };
    }
    if (target.derivedFrom.length > 0) return { status: "invalid", message: `${request.targetId} is a derived target and cannot be trained directly.`, diagnostics: [target.limitations.join(" ")], durationMs: performance.now() - started };
    if (!modelFamilyAllowed(request.targetId, request.family)) return { status: "invalid", message: `Model family ${request.family} is not registered for ${request.targetId}.`, diagnostics: [], durationMs: performance.now() - started };
    if (request.features.length === 0) return { status: "invalid", message: "Select at least one input feature.", diagnostics: [], durationMs: performance.now() - started };
    if (request.family === "simple_linear_regression" && request.features.length !== 1) return { status: "invalid", message: "Simple linear regression requires exactly one feature.", diagnostics: [], durationMs: performance.now() - started };
    if (request.family === "polynomial_regression") {
      const numeric = request.features.filter((feature) => feature.type === "numeric");
      if (numeric.length !== 1 || request.features.length !== 1) return { status: "invalid", message: "Polynomial regression requires exactly one numeric feature.", diagnostics: [], durationMs: performance.now() - started };
      if ((request.degree ?? 2) < 1 || (request.degree ?? 2) > 3) return { status: "invalid", message: "Polynomial degree must be between 1 and 3.", diagnostics: [], durationMs: performance.now() - started };
    }
    if ((request.family === "gompertz" || request.family === "logistic") && (request.features.length !== 1 || request.features[0].sourceField !== "ageDays")) {
      return { status: "invalid", message: "Growth models require exactly one numeric ageDays feature.", diagnostics: [], durationMs: performance.now() - started };
    }
    const built = buildTrainingRows(observations, request.targetId, request.features, request.groupField, request.timeField);
    if (built.errors.length > 0) return { status: "invalid", message: built.errors[0], diagnostics: built.errors, durationMs: performance.now() - started };
    const config: TrainingConfig = {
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
    };
    const split = splitRows(built.rows, config);
    if (split.errors.length > 0) return { status: "invalid", message: split.errors[0], diagnostics: split.errors, durationMs: performance.now() - started };
    if (split.train.length < 4) return { status: "invalid", message: "Fewer than four training observations after the split.", diagnostics: [], durationMs: performance.now() - started };
    const fitted = fitModel(split.train, config, request.family, request.degree ?? 2, request.ridgeLambda ?? 0.1);
    const metrics = {
      train: evaluateRows(fitted.runtime, split.train),
      validation: evaluateRows(fitted.runtime, split.validation),
      test: evaluateRows(fitted.runtime, split.test),
    };
    const primary = metrics.test.n > 0 ? metrics.test : metrics.validation;
    if (primary.n === 0) return { status: "failed", message: "No held-out observations were available for evaluation.", diagnostics: [], durationMs: performance.now() - started };
    const runtimeJson = JSON.stringify({ ...fitted.runtime, metrics });
    const artifactHash = await hashText(runtimeJson + request.datasetId + request.datasetVersion + request.targetId);
    const createdAt = new Date().toISOString();
    const modelId = `pred-${Date.now().toString(36)}`;
    const parameterValues = fitted.runtime.growth
      ? [
          { name: "A", value: fitted.runtime.growth.A, unit: TARGETS[request.targetId].canonicalUnit, standardError: fitted.runtime.covariance?.[0]?.[0] ? Math.sqrt(fitted.runtime.covariance[0][0]) : null, atBoundary: false },
          { name: "k", value: fitted.runtime.growth.k, unit: "day^-1", standardError: fitted.runtime.covariance?.[1]?.[1] ? Math.sqrt(fitted.runtime.covariance[1][1]) : null, atBoundary: false },
          { name: "ti", value: fitted.runtime.growth.ti, unit: "day", standardError: fitted.runtime.covariance?.[2]?.[2] ? Math.sqrt(fitted.runtime.covariance[2][2]) : null, atBoundary: false },
        ]
      : fitted.runtime.coefficients.map((value, index) => ({
          name: fitted.runtime.names[index] ?? `coef_${index}`,
          value,
          unit: index === 0 ? TARGETS[request.targetId].canonicalUnit : "standardized",
          standardError: fitted.runtime.covariance?.[index]?.[index] ? Math.sqrt(fitted.runtime.covariance[index][index]) : null,
          atBoundary: false,
        }));
    const artifact: ModelArtifact = {
      modelId,
      modelVersion: "1.0.0",
      artifactSchemaVersion: "1.0.0",
      createdAt,
      modelFamily: toArtifactFamily(request.family),
      modelClass: familyModelClass(request.family),
      targetId: request.targetId,
      targetUnit: TARGETS[request.targetId].canonicalUnit,
      equation: fitted.runtime.growth ? (request.family === "gompertz" ? "W(t)=A*exp(-exp(-k*(t-ti)))" : "W(t)=A/(1+exp(-k*(t-ti)))") : "linear predictor with fitted preprocessing",
      parameters: parameterValues,
      features: request.features,
      trainingDatasetId: request.datasetId,
      trainingDatasetVersion: request.datasetVersion,
      validationDatasetIds: [],
      preprocessing: {
        runtime: runtimeJson,
        numeric: JSON.stringify(fitted.runtime.preprocessor.numeric),
        categories: JSON.stringify(fitted.runtime.preprocessor.categories),
        polynomialDegree: String(fitted.runtime.degree),
      },
      evaluation: {
        splitStrategy: request.splitStrategy,
        metrics: metricRecord(primary),
        independent: false,
        reportId: null,
      },
      ageRangeDays: [fitted.runtime.ageRange[0], fitted.runtime.ageRange[1]],
      inputRanges: fitted.runtime.inputRanges,
      uncertaintyMethod: fitted.runtime.family === "gompertz" || fitted.runtime.family === "logistic" ? "none" : fitted.runtime.covariance ? "asymptotic" : "none",
      limitations: [...TARGETS[request.targetId].limitations, "User-fitted model; no independent scientific validation."],
      references: [],
      license: { artifact: "MIT", datasets: [dataset.licenseStatus] },
      scientificStatus: "user_fitted",
      productionEligible: false,
      review: null,
      artifactHash,
      softwareVersion: "mission-003",
      runtime: { model: runtimeJson, metrics: JSON.stringify(metrics), datasetId: request.datasetId, datasetVersion: String(request.datasetVersion) },
    };
    const warnings = [...fitted.warnings];
    if (metrics.validation.n < 3 || metrics.test.n < 3) warnings.push("Held-out sample is small; metrics are unstable.");
    if (dataset.licenseStatus === "LICENSE_UNRESOLVED") warnings.push("Dataset licence is unresolved; this model cannot be production-eligible.");
    if (request.splitStrategy === "random_independent") warnings.push("Random splitting was explicitly attested; confirm independence before scientific use.");
    if (!MODEL_FAMILIES.includes(request.family as (typeof MODEL_FAMILIES)[number])) warnings.push("Model family is not in the public registry.");
    return {
      status: "completed",
      artifact,
      runtime: fitted.runtime,
      metrics,
      counts: {
        observations: built.rows.length,
        training: split.train.length,
        validation: split.validation.length,
        test: split.test.length,
        trainingGroups: groups(split.train),
        validationGroups: groups(split.validation),
        testGroups: groups(split.test),
      },
      warnings,
      durationMs: performance.now() - started,
    };
  } catch (error) {
    return { status: "failed", message: error instanceof Error ? error.message : "Model fitting failed.", diagnostics: [], durationMs: performance.now() - started };
  }
}

export function predictFromArtifact(artifact: ModelArtifact, input: Record<string, number | string | null>): { value: number; interval: [number, number] | null; extrapolation: boolean } {
  const raw = artifact.runtime?.model;
  if (!raw) throw new Error("Model artifact has no runtime payload.");
  const runtime = JSON.parse(raw) as ModelRuntime;
  return predictRuntimeExport(runtime, input);
}

// Kept as a named wrapper so the worker and UI share one prediction path.
import { predictRuntime } from "./models";
function predictRuntimeExport(runtime: ModelRuntime, input: Record<string, number | string | null>) {
  return predictRuntime(runtime, input);
}
