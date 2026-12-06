import type { FeatureDefinition, Observation, TrainingConfig } from "./schema";
import { evaluate, solveLeastSquares, tCritical95, type Metrics } from "./numerics";
import { normalizeAgeDays } from "./units";

export type ModelFamily = TrainingConfig["features"] extends never ? never : "mean_baseline" | "simple_linear_regression" | "multiple_linear_regression" | "ridge_regression" | "polynomial_regression" | "gompertz" | "logistic";

export interface TrainingRow {
  id: string;
  y: number;
  ageDays: number;
  group: string;
  time: number;
  raw: Record<string, number | string | null>;
}

export interface NumericPrep {
  fill: number;
  mean: number;
  scale: number;
  min: number;
  max: number;
}

export interface Preprocessor {
  numeric: Record<string, NumericPrep>;
  categories: Record<string, string[]>;
  names: string[];
}

export interface ModelRuntime {
  family: ModelFamily;
  targetId: string;
  features: FeatureDefinition[];
  preprocessor: Preprocessor;
  coefficients: number[];
  names: string[];
  degree: number;
  growth: { A: number; k: number; ti: number } | null;
  covariance: number[][] | null;
  residualStdError: number | null;
  df: number;
  ageRange: [number, number];
  inputRanges: Record<string, [number, number]>;
}

export interface FittedModel {
  runtime: ModelRuntime;
  warnings: string[];
}


export function numericFeatureValue(observation: Observation, field: string): number | null {
  if (field === "ageDays") return normalizeAgeDays(observation.ageValue, observation.ageUnit);
  if (field === "sampleSize") return observation.sampleSize;
  if (field === "intervalStartAgeDays") return observation.intervalStartAgeDays ?? null;
  if (field === "intervalEndAgeDays") return observation.intervalEndAgeDays ?? null;
  return null;
}

export function categoricalFeatureValue(observation: Observation, field: string): string | null {
  if (field === "species") return observation.species;
  if (field === "sex") return observation.sex;
  if (field === "productionPurpose") return observation.productionPurpose;
  if (field === "productionPhase") return observation.productionPhase;
  if (field === "breedOrStrain") return observation.breedOrStrain ?? null;
  if (field === "observationType") return observation.observationType;
  if (field === "treatmentGroup") return observation.treatmentGroup ?? null;
  if (field === "feedingContext") return observation.feedingContext ?? null;
  return null;
}

export function buildTrainingRows(observations: Observation[], targetId: string, features: FeatureDefinition[], groupField: string | null, timeField: string | null): { rows: TrainingRow[]; errors: string[] } {
  const errors: string[] = [];
  const rows: TrainingRow[] = [];
  for (const observation of observations) {
    if (observation.targetId !== targetId) continue;
    if (observation.valueStatus !== "present" || observation.observedValue === null) continue;
    const raw: Record<string, number | string | null> = {};
    for (const feature of features) {
      if (feature.type === "numeric") raw[feature.id] = numericFeatureValue(observation, feature.sourceField);
      else raw[feature.id] = categoricalFeatureValue(observation, feature.sourceField);
    }
    const group = groupField === "flockId" ? observation.flockId ?? "" : groupField === "studyId" ? observation.studyId ?? "" : groupField === "treatmentGroup" ? observation.treatmentGroup ?? "" : "";
    const time = timeField === "observationDate" ? Date.parse(observation.observationDate ?? "") : normalizeAgeDays(observation.ageValue, observation.ageUnit);
    rows.push({ id: observation.observationId, y: observation.observedValue, ageDays: normalizeAgeDays(observation.ageValue, observation.ageUnit), group, time: Number.isFinite(time) ? time : 0, raw });
  }
  if (rows.length === 0) errors.push("No present observations match the selected target.");
  return { rows, errors };
}

export function splitRows(rows: TrainingRow[], config: TrainingConfig): { train: TrainingRow[]; validation: TrainingRow[]; test: TrainingRow[]; errors: string[] } {
  const errors: string[] = [];
  const allocation = config.allocation;
  const splitCounts = (n: number) => {
    const train = Math.max(1, Math.floor(n * allocation.train));
    const validation = Math.max(1, Math.floor(n * allocation.validation));
    const test = n - train - validation;
    return { train, validation, test };
  };
  if (config.splitStrategy === "temporal") {
    if (!config.timeField) return { train: [], validation: [], test: [], errors: ["Temporal splitting requires a time field."] };
    const sorted = [...rows].sort((a, b) => a.time - b.time);
    if (sorted.length < 3) return { train: [], validation: [], test: [], errors: ["At least three observations are required for a temporal split."] };
    const counts = splitCounts(sorted.length);
    if (counts.test < 1) return { train: [], validation: [], test: [], errors: ["Allocation leaves no test observations."] };
    return { train: sorted.slice(0, counts.train), validation: sorted.slice(counts.train, counts.train + counts.validation), test: sorted.slice(counts.train + counts.validation), errors };
  }
  if (config.splitStrategy === "group") {
    if (!config.groupField) return { train: [], validation: [], test: [], errors: ["Group splitting requires a group field."] };
    const groups = [...new Set(rows.map((row) => row.group).filter(Boolean))];
    if (groups.length < 3) return { train: [], validation: [], test: [], errors: ["At least three independent groups are required for group splitting."] };
    const seeded = [...groups].sort((a, b) => hashString(`${config.randomSeed}:${a}`) - hashString(`${config.randomSeed}:${b}`));
    const counts = splitCounts(seeded.length);
    if (counts.test < 1) return { train: [], validation: [], test: [], errors: ["Group allocation leaves no test group."] };
    const trainGroups = new Set(seeded.slice(0, counts.train));
    const validationGroups = new Set(seeded.slice(counts.train, counts.train + counts.validation));
    return {
      train: rows.filter((row) => trainGroups.has(row.group)),
      validation: rows.filter((row) => validationGroups.has(row.group)),
      test: rows.filter((row) => !trainGroups.has(row.group) && !validationGroups.has(row.group)),
      errors,
    };
  }
  if (config.independenceAttested !== true) return { train: [], validation: [], test: [], errors: ["Random row-level splitting requires explicit independence attestation."] };
  const shuffled = [...rows].sort((a, b) => hashString(`${config.randomSeed}:${a.id}`) - hashString(`${config.randomSeed}:${b.id}`));
  const counts = splitCounts(shuffled.length);
  if (counts.test < 1) return { train: [], validation: [], test: [], errors: ["Allocation leaves no test observations."] };
  return { train: shuffled.slice(0, counts.train), validation: shuffled.slice(counts.train, counts.train + counts.validation), test: shuffled.slice(counts.train + counts.validation), errors };
}

function hashString(value: string): number {
  let hash = 2166136261;
  for (let i = 0; i < value.length; i += 1) { hash ^= value.charCodeAt(i); hash = Math.imul(hash, 16777619); }
  return hash >>> 0;
}

function median(values: number[]): number {
  const sorted = [...values].sort((a, b) => a - b);
  const mid = Math.floor(sorted.length / 2);
  return sorted.length % 2 ? sorted[mid] : (sorted[mid - 1] + sorted[mid]) / 2;
}

export function fitPreprocessor(rows: TrainingRow[], features: FeatureDefinition[], numericPolicy: TrainingConfig["preprocessing"]["numeric"], _categoricalPolicy: TrainingConfig["preprocessing"]["categorical"]): Preprocessor {
  const numeric: Record<string, NumericPrep> = {};
  const categories: Record<string, string[]> = {};
  for (const feature of features) {
    if (feature.type === "numeric") {
      const values = rows.map((row) => row.raw[feature.id]).filter((value): value is number => typeof value === "number" && Number.isFinite(value));
      if (values.length === 0) throw new Error(`Feature ${feature.label} has no numeric training values.`);
      const fill = numericPolicy === "mean_impute" ? values.reduce((a, b) => a + b, 0) / values.length : median(values);
      const rawMean = values.reduce((a, b) => a + b, 0) / values.length;
      const variance = values.length > 1 ? values.reduce((sum, value) => sum + (value - rawMean) ** 2, 0) / (values.length - 1) : 0;
      numeric[feature.id] = {
        fill,
        mean: numericPolicy === "standardize" ? rawMean : 0,
        scale: numericPolicy === "standardize" && variance > 0 ? Math.sqrt(variance) : 1,
        min: Math.min(...values),
        max: Math.max(...values),
      };
    } else {
      const values = rows.map((row) => row.raw[feature.id]).filter((value): value is string => typeof value === "string" && value.length > 0);
      const unique = [...new Set(values)].sort();
      if (unique.length === 0) throw new Error(`Feature ${feature.label} has no categorical training values.`);
      categories[feature.id] = unique;
    }
  }
  return { numeric, categories, names: [] };
}

function transform(row: TrainingRow, preprocessor: Preprocessor, features: FeatureDefinition[], categoricalPolicy: TrainingConfig["preprocessing"]["categorical"]): number[] {
  const vector = [1];
  for (const feature of features) {
    if (feature.type === "numeric") {
      const prep = preprocessor.numeric[feature.id];
      const raw = row.raw[feature.id];
      if (typeof raw !== "number" || !Number.isFinite(raw)) {
        if (feature.missingPolicy === "reject") throw new Error(`Missing required feature: ${feature.label}.`);
        vector.push((prep.fill - prep.mean) / prep.scale);
      } else vector.push((raw - prep.mean) / prep.scale);
    } else {
      const raw = row.raw[feature.id];
      if (typeof raw !== "string" && feature.missingPolicy === "reject") throw new Error(`Missing required feature: ${feature.label}.`);
      const levels = preprocessor.categories[feature.id];
      if (categoricalPolicy === "none" && levels.length > 1) throw new Error(`Categorical feature ${feature.label} requires one-hot or mode encoding.`);
      const selected = typeof raw === "string" ? raw : levels[0];
      for (const level of levels) vector.push(selected === level ? 1 : 0);
    }
  }
  return vector;
}

function designMatrix(rows: TrainingRow[], preprocessor: Preprocessor, features: FeatureDefinition[], categoricalPolicy: TrainingConfig["preprocessing"]["categorical"], degree: number): { x: number[][]; names: string[] } {
  const base = rows.map((row) => transform(row, preprocessor, features, categoricalPolicy));
  const names = ["intercept", ...features.flatMap((feature) => feature.type === "numeric" ? [feature.id] : preprocessor.categories[feature.id].map((level) => `${feature.id}:${level}`))];
  if (degree <= 1) return { x: base, names };
  if (features.length !== 1 || features[0].type !== "numeric") throw new Error("Polynomial regression requires exactly one numeric feature.");
  const x = base.map((row) => [1, ...Array.from({ length: degree }, (_, index) => row[1] ** (index + 1))]);
  return { x, names: ["intercept", ...Array.from({ length: degree }, (_, index) => `${features[0].id}^${index + 1}`)] };
}

function fitGrowth(rows: TrainingRow[], family: "gompertz" | "logistic"): { growth: { A: number; k: number; ti: number }; covariance: number[][]; residualStdError: number; df: number } {
  const data = rows.filter((row) => Number.isFinite(row.ageDays) && Number.isFinite(row.y) && row.y > 0).sort((a, b) => a.ageDays - b.ageDays);
  if (data.length < 6) throw new Error("Growth fitting requires at least six positive observations.");
  let A = Math.max(...data.map((row) => row.y)) * 1.1;
  let k = 0.05;
  let ti = median(data.map((row) => row.ageDays));
  const predict = (x: number, p: { A: number; k: number; ti: number }) => family === "gompertz" ? p.A * Math.exp(-Math.exp(-p.k * (x - p.ti))) : p.A / (1 + Math.exp(-p.k * (x - p.ti)));
  let lambda = 1e-3;
  let previous = Infinity;
  let covariance: number[][] = [];
  let residualStdError = 0;
  for (let iteration = 0; iteration < 100; iteration += 1) {
    const residuals = data.map((row) => row.y - predict(row.ageDays, { A, k, ti }));
    const sse = residuals.reduce((sum, value) => sum + value * value, 0);
    if (sse < 1e-12) break;
    const jacobian = data.map((row) => {
      const h = Math.max(1e-5, Math.abs(row.ageDays) * 1e-5);
      const pA = predict(row.ageDays, { A: A + h, k, ti });
      const pK = predict(row.ageDays, { A, k: k + h, ti });
      const pT = predict(row.ageDays, { A, k, ti: ti + h });
      return [(pA - predict(row.ageDays, { A, k, ti })) / h, (pK - predict(row.ageDays, { A, k, ti })) / h, (pT - predict(row.ageDays, { A, k, ti })) / h];
    });
    const step = solveLeastSquares(jacobian, residuals, lambda);
    const candidate = { A: A + step.coefficients[0], k: k + step.coefficients[1], ti: ti + step.coefficients[2] };
    if (!Number.isFinite(candidate.A) || !Number.isFinite(candidate.k) || !Number.isFinite(candidate.ti) || candidate.A <= 0 || candidate.k <= 0 || candidate.ti < 0) {
      lambda *= 10; continue;
    }
    const candidateSse = data.reduce((sum, row) => sum + (row.y - predict(row.ageDays, candidate)) ** 2, 0);
    if (candidateSse < sse) {
      A = candidate.A; k = candidate.k; ti = candidate.ti; lambda = Math.max(1e-9, lambda / 3);
      previous = candidateSse;
      covariance = step.covariance ?? [];
      residualStdError = Math.sqrt(candidateSse / Math.max(1, data.length - 3));
      if (sse - candidateSse < 1e-10 * Math.max(1, sse)) break;
    } else lambda *= 10;
    if (lambda > 1e12) break;
  }
  if (!Number.isFinite(previous) || previous === Infinity) throw new Error("Growth fitting did not converge.");
  return { growth: { A, k, ti }, covariance, residualStdError, df: Math.max(1, data.length - 3) };
}

export function fitModel(rows: TrainingRow[], config: TrainingConfig, family: ModelFamily, degree = 2, ridge = 0.1): FittedModel {
  const warnings: string[] = [];
  if (rows.length < 4) throw new Error("At least four training observations are required.");
  if (family === "gompertz" || family === "logistic") {
    if (config.features.length !== 1 || config.features[0].sourceField !== "ageDays") throw new Error("Growth models require exactly one ageDays feature.");
    const growth = fitGrowth(rows, family);
    return {
      runtime: {
        family,
        targetId: config.targetId,
        features: config.features,
        preprocessor: { numeric: {}, categories: {}, names: [] },
        coefficients: [],
        names: [],
        degree,
        growth: growth.growth,
        covariance: growth.covariance,
        residualStdError: growth.residualStdError,
        df: growth.df,
        ageRange: [Math.min(...rows.map((row) => row.ageDays)), Math.max(...rows.map((row) => row.ageDays))],
        inputRanges: { ageDays: [Math.min(...rows.map((row) => row.ageDays)), Math.max(...rows.map((row) => row.ageDays))] },
      },
      warnings,
    };
  }
  if (family === "polynomial_regression" && (config.features.length !== 1 || config.features[0].type !== "numeric")) {
    throw new Error("Polynomial regression requires exactly one numeric feature.");
  }
  const preprocessor = fitPreprocessor(rows, config.features, config.preprocessing.numeric, config.preprocessing.categorical);
  const design = designMatrix(rows, preprocessor, config.features, config.preprocessing.categorical, family === "polynomial_regression" ? degree : 1);
  if (family === "simple_linear_regression" && config.features.length !== 1) throw new Error("Simple linear regression requires exactly one feature.");
  const y = rows.map((row) => row.y);
  if (family === "mean_baseline") {
    const mean = y.reduce((a, b) => a + b, 0) / y.length;
    return { runtime: { family, targetId: config.targetId, features: config.features, preprocessor, coefficients: [mean], names: ["intercept"], degree: 1, growth: null, covariance: null, residualStdError: Math.sqrt(y.reduce((sum, value) => sum + (value - mean) ** 2, 0) / Math.max(1, y.length - 1)), df: Math.max(1, y.length - 1), ageRange: [Math.min(...rows.map((row) => row.ageDays)), Math.max(...rows.map((row) => row.ageDays))], inputRanges: {} }, warnings };
  }
  const ridgeVector = family === "ridge_regression"
    ? design.x[0].map((_, index) => (index === 0 ? 0 : ridge))
    : 0;
  const result = solveLeastSquares(design.x, y, ridgeVector);
  if (result.conditionHint > 1e8) warnings.push("Design matrix is ill-conditioned; coefficients may be unstable.");
  return {
    runtime: {
      family,
      targetId: config.targetId,
      features: config.features,
      preprocessor,
      coefficients: result.coefficients,
      names: design.names,
      degree: family === "polynomial_regression" ? degree : 1,
      growth: null,
      covariance: result.covariance,
      residualStdError: Math.sqrt(result.residuals.reduce((sum, value) => sum + value * value, 0) / Math.max(1, y.length - result.coefficients.length)),
      df: Math.max(1, y.length - result.coefficients.length),
      ageRange: [Math.min(...rows.map((row) => row.ageDays)), Math.max(...rows.map((row) => row.ageDays))],
      inputRanges: Object.fromEntries(Object.entries(preprocessor.numeric).map(([key, value]) => [key, [value.min, value.max]])),
    },
    warnings,
  };
}

export function predictRuntime(runtime: ModelRuntime, input: Record<string, number | string | null>): { value: number; interval: [number, number] | null; extrapolation: boolean } {
  if (runtime.family === "gompertz" || runtime.family === "logistic") {
    const age = typeof input.ageDays === "number" ? input.ageDays : Number.NaN;
    if (!Number.isFinite(age)) throw new Error("ageDays is required.");
    const growth = runtime.growth;
    if (!growth) throw new Error("Growth parameters are missing.");
    const value = runtime.family === "gompertz" ? growth.A * Math.exp(-Math.exp(-growth.k * (age - growth.ti))) : growth.A / (1 + Math.exp(-growth.k * (age - growth.ti)));
    return { value, interval: null, extrapolation: age < runtime.ageRange[0] || age > runtime.ageRange[1] };
  }
  const row: TrainingRow = { id: "prediction", y: 0, ageDays: typeof input.ageDays === "number" ? input.ageDays : 0, group: "", time: 0, raw: input };
  const vector = designMatrix([row], runtime.preprocessor, runtime.features, "one_hot", runtime.degree).x[0];
  const value = vector.reduce((sum, item, index) => sum + item * (runtime.coefficients[index] ?? 0), 0);
  let interval: [number, number] | null = null;
  if (runtime.covariance && runtime.residualStdError !== null) {
    const variance = vector.reduce((sum, item, index) => {
      const row = runtime.covariance![index];
      if (!row) return sum;
      const covarianceTimesVector = row.reduce((inner, value, column) => inner + value * vector[column], 0);
      return sum + item * covarianceTimesVector;
    }, 0);
    const se = Math.sqrt(Math.max(0, variance + runtime.residualStdError ** 2));
    const t = tCritical95(runtime.df);
    if (Number.isFinite(t)) interval = [value - t * se, value + t * se];
  }
  const age = typeof input.ageDays === "number" ? input.ageDays : runtime.ageRange[0];
  return { value, interval, extrapolation: age < runtime.ageRange[0] || age > runtime.ageRange[1] };
}

export function evaluateRows(runtime: ModelRuntime, rows: TrainingRow[]): Metrics {
  const predictions = rows.map((row) => predictRuntime(runtime, { ...row.raw, ageDays: row.ageDays }).value);
  return evaluate(rows.map((row) => row.y), predictions);
}
