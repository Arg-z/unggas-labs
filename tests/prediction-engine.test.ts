import { describe, expect, it } from "vitest";
import { fitModel, predictRuntime, splitRows, type TrainingRow } from "@/lib/prediction/models";
import { evaluate, solveLeastSquares } from "@/lib/prediction/numerics";
import type { FeatureDefinition, TrainingConfig } from "@/lib/prediction/schema";

const ageFeature: FeatureDefinition = { id: "age", label: "Age", sourceField: "ageDays", type: "numeric", unit: "day", requiredAtPrediction: true, missingPolicy: "reject" };

function config(overrides: Partial<TrainingConfig> = {}): TrainingConfig {
  return {
    targetId: "BW",
    targetField: "observedValue",
    features: [ageFeature],
    groupField: "flockId",
    timeField: "observationDate",
    splitStrategy: "group",
    allocation: { train: 0.6, validation: 0.2, test: 0.2 },
    preprocessing: { numeric: "none", categorical: "one_hot" },
    randomSeed: 7,
    ...overrides,
  };
}

function linearRows(): TrainingRow[] {
  return Array.from({ length: 24 }, (_, index) => {
    const age = index + 1;
    return { id: `o${index}`, y: 2 + 3 * age, ageDays: age, group: `f${Math.floor(index / 6)}`, time: age, raw: { age } };
  });
}

describe("least squares", () => {
  it("recovers exact linear coefficients and residuals", () => {
    const x = Array.from({ length: 12 }, (_, index) => [1, index + 1]);
    const y = x.map(([intercept, age]) => 2 * intercept + 3 * age);
    const result = solveLeastSquares(x, y);
    expect(result.coefficients[0]).toBeCloseTo(2, 10);
    expect(result.coefficients[1]).toBeCloseTo(3, 10);
    expect(Math.max(...result.residuals.map(Math.abs))).toBeLessThan(1e-9);
  });

  it("rejects singular designs", () => {
    expect(() => solveLeastSquares([[1, 1], [1, 1], [1, 1]], [1, 2, 3])).toThrow(/rank deficient/i);
  });
});

describe("supervised regression", () => {
  it("fits simple linear regression on the original age scale", () => {
    const fitted = fitModel(linearRows(), config({ features: [ageFeature], preprocessing: { numeric: "none", categorical: "one_hot" } }), "simple_linear_regression");
    expect(fitted.runtime.coefficients[0]).toBeCloseTo(2, 10);
    expect(fitted.runtime.coefficients[1]).toBeCloseTo(3, 10);
    const prediction = predictRuntime(fitted.runtime, { age: 25 });
    expect(prediction.value).toBeCloseTo(77, 10);
    expect(prediction.interval).not.toBeNull();
  });

  it("fits a quadratic exactly and refuses ill-defined polynomial requests", () => {
    const rows = Array.from({ length: 15 }, (_, index) => {
      const age = index + 1;
      return { id: `q${index}`, y: 1 + 2 * age + 0.5 * age * age, ageDays: age, group: "f1", time: age, raw: { age } };
    });
    const fitted = fitModel(rows, config({ features: [ageFeature] }), "polynomial_regression", 2);
    expect(predictRuntime(fitted.runtime, { age: 10 }).value).toBeCloseTo(1 + 20 + 50, 8);
    expect(() => fitModel(rows, config({ features: [ageFeature, { ...ageFeature, id: "x2" }] }), "polynomial_regression", 2)).toThrow(/one numeric feature/i);
  });

  it("does not penalize the intercept and matches the closed-form ridge solution", () => {
    const rows: TrainingRow[] = Array.from({ length: 20 }, (_, index) => {
      const age = index + 1;
      return { id: `r${index}`, y: 5 + 2 * age, ageDays: age, group: "f1", time: age, raw: { age } };
    });
    const lambda = 4;
    const fitted = fitModel(rows, config({ features: [ageFeature], preprocessing: { numeric: "none", categorical: "one_hot" } }), "ridge_regression", 2, lambda);
    const xbar = rows.reduce((sum, row) => sum + row.ageDays, 0) / rows.length;
    const ybar = rows.reduce((sum, row) => sum + row.y, 0) / rows.length;
    const sxx = rows.reduce((sum, row) => sum + (row.ageDays - xbar) ** 2, 0);
    const sxy = rows.reduce((sum, row) => sum + (row.ageDays - xbar) * (row.y - ybar), 0);
    const slope = sxy / (sxx + lambda);
    const intercept = ybar - slope * xbar;
    expect(fitted.runtime.coefficients[0]).toBeCloseTo(intercept, 10);
    expect(fitted.runtime.coefficients[1]).toBeCloseTo(slope, 10);
  });

  it("applies ridge shrinkage without changing the exact unpenalized fit", () => {
    const rows = linearRows();
    const ols = fitModel(rows, config({ features: [ageFeature], preprocessing: { numeric: "standardize", categorical: "one_hot" } }), "multiple_linear_regression");
    const ridge = fitModel(rows, config({ features: [ageFeature], preprocessing: { numeric: "standardize", categorical: "one_hot" } }), "ridge_regression", 2, 10);
    expect(Math.abs(ridge.runtime.coefficients[1])).toBeLessThanOrEqual(Math.abs(ols.runtime.coefficients[1]) + 1e-9);
  });

  it("computes independent metrics with undefined states", () => {
    const metrics = evaluate([1, 2, 3], [1, 2, 4]);
    expect(metrics.mae).toBeCloseTo(1 / 3, 10);
    expect(metrics.bias).toBeCloseTo(1 / 3, 10);
    expect(evaluate([2, 2], [2, 2]).r2).toBeNull();
    expect(evaluate([0, 1], [0, 2]).mape).toBeNull();
  });
});

describe("growth models", () => {
  it("recovers Gompertz parameters from noise-free data", () => {
    const A = 2500, k = 0.06, ti = 35;
    const rows: TrainingRow[] = Array.from({ length: 20 }, (_, index) => {
      const age = 7 + index * 3;
      const y = A * Math.exp(-Math.exp(-k * (age - ti)));
      return { id: `g${index}`, y, ageDays: age, group: "f1", time: age, raw: { age } };
    });
    const fitted = fitModel(rows, config({ features: [ageFeature] }), "gompertz");
    expect(fitted.runtime.growth?.A).toBeCloseTo(A, -1);
    expect(fitted.runtime.growth?.k).toBeCloseTo(k, 2);
    expect(fitted.runtime.growth?.ti).toBeCloseTo(ti, 0);
    expect(predictRuntime(fitted.runtime, { ageDays: 56 }).value).toBeGreaterThan(1800);
  });

  it("recovers logistic parameters from noise-free data", () => {
    const A = 2000, k = 0.08, ti = 30;
    const rows: TrainingRow[] = Array.from({ length: 18 }, (_, index) => {
      const age = 5 + index * 3;
      const y = A / (1 + Math.exp(-k * (age - ti)));
      return { id: `l${index}`, y, ageDays: age, group: "f1", time: age, raw: { age } };
    });
    const fitted = fitModel(rows, config({ features: [ageFeature] }), "logistic");
    expect(fitted.runtime.growth?.A).toBeCloseTo(A, -1);
    expect(fitted.runtime.growth?.k).toBeCloseTo(k, 2);
  });
});

describe("leakage-safe splitting", () => {
  it("keeps groups exclusive", () => {
    const split = splitRows(linearRows(), config());
    expect(split.errors).toEqual([]);
    const trainGroups = new Set(split.train.map((row) => row.group));
    const testGroups = new Set(split.test.map((row) => row.group));
    for (const group of testGroups) expect(trainGroups.has(group)).toBe(false);
  });

  it("requires attestation for random row splitting", () => {
    const split = splitRows(linearRows(), config({ splitStrategy: "random_independent", groupField: null, timeField: null }));
    expect(split.errors.length).toBeGreaterThan(0);
    expect(splitRows(linearRows(), config({ splitStrategy: "random_independent", groupField: null, timeField: null, independenceAttested: true })).errors).toEqual([]);
  });

  it("orders temporal splits without future leakage", () => {
    const split = splitRows(linearRows(), config({ splitStrategy: "temporal", groupField: null }));
    expect(Math.max(...split.train.map((row) => row.time))).toBeLessThanOrEqual(Math.min(...split.validation.map((row) => row.time)));
    expect(Math.max(...split.validation.map((row) => row.time))).toBeLessThanOrEqual(Math.min(...split.test.map((row) => row.time)));
  });
});
