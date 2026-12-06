import { mkdirSync, writeFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { evaluateRows, fitModel, fitPreprocessor, predictRuntime, splitRows, type ModelRuntime, type TrainingRow } from "@/lib/prediction/models";
import { averageDailyGain, cumulativeFeedIntake, eggCount, eggMass, feedConversionRatio, henDayRate, henHousedRate } from "@/lib/prediction/derived";
import { forecastSeries } from "@/lib/prediction/forecast";
import type { FeatureDefinition, TrainingConfig } from "@/lib/prediction/schema";

const outDir = "research/poultry-prediction/final-qa";
const features: FeatureDefinition[] = [
  { id: "age", label: "Age", sourceField: "ageDays", type: "numeric", unit: "day", requiredAtPrediction: true, missingPolicy: "reject" },
  { id: "sample", label: "Sample", sourceField: "sampleSize", type: "numeric", unit: "count", requiredAtPrediction: false, missingPolicy: "allow" },
];
const baseConfig: Omit<TrainingConfig, "features"> = {
  targetId: "BW", targetField: "observedValue", groupField: "flockId", timeField: "observationDate",
  splitStrategy: "group", independenceAttested: false, allocation: { train: 0.6, validation: 0.2, test: 0.2 },
  preprocessing: { numeric: "standardize", categorical: "one_hot" }, randomSeed: 42,
};

function makeRows(): TrainingRow[] {
  return Array.from({ length: 40 }, (_, index) => {
    const age = 7 + (index % 10) * 3;
    const sample = 10 + (index % 7);
    const group = `g${Math.floor(index / 10)}`;
    return {
      id: `r${index}`, y: 350 + 38 * age + 4.2 * sample + Math.sin(index) * 5,
      ageDays: age, group, time: Date.parse(`2026-01-${String((index % 20) + 1).padStart(2, "0")}T00:00:00Z`),
      raw: { age, sample, species: "broiler" },
    };
  });
}

function config(overrides: Partial<TrainingConfig> = {}): TrainingConfig {
  return { ...baseConfig, features, ...overrides };
}

function prediction(runtime: ModelRuntime, row: TrainingRow) {
  return predictRuntime(runtime, { ...row.raw, ageDays: row.ageDays }).value;
}

describe("Phase I independent numerical harness", () => {
  it("emits deterministic app outputs for Python reference comparison", () => {
    const rows = makeRows();
    const cfg = config();
    const split = splitRows(rows, cfg);
    expect(split.errors).toEqual([]);
    const fitted = fitModel(split.train, cfg, "multiple_linear_regression");
    const preprocessing = fitPreprocessor(split.train, features, "standardize", "one_hot");
    const fullMean = rows.reduce((sum, row) => sum + Number(row.raw.age), 0) / rows.length;
    const fullSd = Math.sqrt(rows.reduce((sum, row) => sum + (Number(row.raw.age) - fullMean) ** 2, 0) / (rows.length - 1));


    const simple = fitModel(split.train, { ...cfg, features: [features[0]] }, "simple_linear_regression");
    const ridge = fitModel(split.train, cfg, "ridge_regression", 2, 0.5);
    const polynomial = fitModel(split.train, { ...cfg, features: [features[0]] }, "polynomial_regression", 2);
    const meanModel = fitModel(split.train, cfg, "mean_baseline");
    const metrics = Object.fromEntries((["train", "validation", "test"] as const).map((name) => [name, {
      ...evaluateRows(fitted.runtime, split[name]),
      predictions: split[name].map((row) => prediction(fitted.runtime, row)),
      observed: split[name].map((row) => row.y),
      ids: split[name].map((row) => row.id),
    }]));

    const growthRows = (family: "gompertz" | "logistic") => Array.from({ length: 18 }, (_, index) => {
      const age = 7 + index * 2.5;
      const y = family === "gompertz" ? 2500 * Math.exp(-Math.exp(-0.06 * (age - 35))) : 2500 / (1 + Math.exp(-0.08 * (age - 28)));
      return { id: `${family}-${index}`, y: y * (1 + 0.001 * Math.sin(index)), ageDays: age, group: "g", time: age, raw: { age } };
    });
    const growth = Object.fromEntries((["gompertz", "logistic"] as const).map((family) => {
      const data = growthRows(family);
      const fittedGrowth = fitModel(data, { ...baseConfig, features: [features[0]], groupField: "flockId", timeField: "observationDate", splitStrategy: "random_independent", independenceAttested: true }, family);
      return [family, { params: fittedGrowth.runtime.growth, ageRange: fittedGrowth.runtime.ageRange, data: data.map((row) => ({ age: row.ageDays, value: row.y })), predictions: [10, 20, 30, 40].map((age) => ({ age, value: predictRuntime(fittedGrowth.runtime, { ageDays: age }).value })) }];
    }));

    const history = Array.from({ length: 14 }, (_, index) => ({ day: index + 1, value: 0.5 + 0.01 * (index + 1) + 0.002 * Math.sin(index + 1) }));
    const forecast = forecastSeries({ series: history, horizon: 7, kind: "rate" });
    const baseline = forecastSeries({ series: history.slice(0, 4), horizon: 7, kind: "rate" });
    const cfi = cumulativeFeedIntake([{ interval: { startDay: 0, endDay: 7 }, intakeG: 350 }, { interval: { startDay: 7, endDay: 14 }, intakeG: 700 }]);

    const evidence = {
      revision: process.env.GIT_REVISION ?? "unknown",
      generatedAt: new Date().toISOString(),
      split: { train: split.train.map((row) => row.id), validation: split.validation.map((row) => row.id), test: split.test.map((row) => row.id), trainGroups: [...new Set(split.train.map((row) => row.group))], validationGroups: [...new Set(split.validation.map((row) => row.group))], testGroups: [...new Set(split.test.map((row) => row.group))] },
      rows: rows.map((row) => ({ id: row.id, y: row.y, age: row.ageDays, sample: row.raw.sample, group: row.group })),
      linear: { names: fitted.runtime.names, coefficients: fitted.runtime.coefficients, preprocessor: fitted.runtime.preprocessor.numeric, metrics },
      simple: { names: simple.runtime.names, coefficients: simple.runtime.coefficients },
      ridge: { names: ridge.runtime.names, coefficients: ridge.runtime.coefficients, lambda: 0.5 },
      polynomial: { names: polynomial.runtime.names, coefficients: polynomial.runtime.coefficients, degree: 2 },
      mean: { coefficient: meanModel.runtime.coefficients[0] },
      preprocessing: { trainAgeMean: preprocessing.numeric.age.mean, trainAgeScale: preprocessing.numeric.age.scale, fullAgeMean: fullMean, fullAgeScale: fullSd },
      growth,
      forecast: { model: forecast.model, points: forecast.points, metrics: forecast.metrics, slope: forecast.slope, intercept: forecast.intercept, residualStdError: forecast.residualStdError, df: forecast.df, history },
      uncertainty: (() => {
        const row = split.test[0];
        const result = predictRuntime(fitted.runtime, { ...row.raw, ageDays: row.ageDays });
        return { row: { age: row.ageDays, sample: row.raw.sample }, value: result.value, interval: result.interval, covariance: fitted.runtime.covariance, residualStdError: fitted.runtime.residualStdError, df: fitted.runtime.df, coefficients: fitted.runtime.coefficients, preprocessor: fitted.runtime.preprocessor.numeric };
      })(),
      baseline: { model: baseline.model, points: baseline.points, metrics: baseline.metrics, warnings: baseline.warnings },
      derived: {
        adg: averageDailyGain(200, 1200, { startDay: 0, endDay: 14 }),
        fcr: feedConversionRatio({ feedG: 1000, gainG: 1000, feedInterval: { startDay: 0, endDay: 14 }, gainInterval: { startDay: 0, endDay: 14 }, feedBasis: "as_fed" }),
        cfi, dfi: cfi / 14,
        henDay: henDayRate(100, 100), henHoused: henHousedRate(100, 110),
        eggCount: eggCount(1, 100), eggMass: eggMass(1, 60),
      },
    };
    mkdirSync(outDir, { recursive: true });
    writeFileSync(`${outDir}/app-outputs.json`, JSON.stringify(evidence, null, 2));
    expect(fitted.runtime.coefficients).toHaveLength(3);
    expect(forecast.points).toHaveLength(7);
  });
});
