import { describe, expect, it } from "vitest";
import { auditObservations } from "@/lib/prediction/audit";
import { parseCsvObservations, parseJsonObservations, suggestMapping } from "@/lib/prediction/import";
import { observationSchema, trainingConfigSchema } from "@/lib/prediction/schema";
import { describeNumeric, pearsonCorrelation } from "@/lib/prediction/stats";
import { TARGETS } from "@/lib/prediction/targets";

const base = {
  observationId: "o1",
  datasetId: "ds1",
  datasetVersion: 1,
  sourceId: "source-1",
  species: "broiler" as const,
  sex: "mixed" as const,
  productionPurpose: "meat" as const,
  productionPhase: "grower" as const,
  ageValue: 21,
  ageUnit: "day" as const,
  targetId: "BW" as const,
  observedValue: 950,
  valueStatus: "present" as const,
  measurementUnit: "g",
  sampleSize: null,
  observationType: "individual" as const,
  verificationStatus: "unverified" as const,
  licenseStatus: "LICENSE_UNRESOLVED" as const,
  isSynthetic: false,
};

describe("prediction observation contract", () => {
  it("accepts a valid observation and distinguishes missing from zero", () => {
    expect(observationSchema.safeParse(base).success).toBe(true);
    expect(observationSchema.safeParse({ ...base, observedValue: 0 }).success).toBe(true);
    expect(observationSchema.safeParse({ ...base, observedValue: null, valueStatus: "missing" }).success).toBe(true);
    expect(observationSchema.safeParse({ ...base, observedValue: null, valueStatus: "present" }).success).toBe(false);
    expect(observationSchema.safeParse({ ...base, observedValue: Number.NaN }).success).toBe(false);
    expect(observationSchema.safeParse({ ...base, measurementUnit: "lb" }).success).toBe(false);
  });

  it("requires a compatible interval for FCR", () => {
    const fcr = { ...base, targetId: "FCR" as const, observedValue: 1.6, measurementUnit: "g/g" };
    expect(observationSchema.safeParse(fcr).success).toBe(false);
    expect(observationSchema.safeParse({ ...fcr, intervalStartAgeDays: 7, intervalEndAgeDays: 21, feedBasis: "as_fed" }).success).toBe(true);
    expect(observationSchema.safeParse({ ...fcr, intervalStartAgeDays: 21, intervalEndAgeDays: 7, feedBasis: "as_fed" }).success).toBe(false);
  });

  it("defines target units and derived-target restrictions", () => {
    expect(TARGETS.BW.allowedUnits).toContain("kg");
    expect(TARGETS.FCR.derivedFrom).toEqual(["CFI", "BW"]);
    expect(TARGETS.EPR.species).not.toContain("broiler");
  });
});

describe("supervised feature contracts", () => {
  const config = {
    targetId: "BW" as const,
    targetField: "observedValue" as const,
    features: [{ id: "age", label: "Age", sourceField: "ageValue", type: "numeric" as const, unit: "day", requiredAtPrediction: true, missingPolicy: "reject" as const }],
    groupField: "flockId",
    timeField: "observationDate",
    splitStrategy: "group" as const,
    allocation: { train: 0.6, validation: 0.2, test: 0.2 },
    preprocessing: { numeric: "standardize" as const, categorical: "one_hot" as const },
    randomSeed: 42,
  };

  it("accepts a leakage-safe group configuration", () => {
    expect(trainingConfigSchema.safeParse(config).success).toBe(true);
  });

  it("rejects target, identifier and unsafe split leakage", () => {
    expect(trainingConfigSchema.safeParse({ ...config, features: [{ ...config.features[0], sourceField: "observedValue" }] }).success).toBe(false);
    expect(trainingConfigSchema.safeParse({ ...config, features: [{ ...config.features[0], sourceField: "flockId" }] }).success).toBe(false);
    expect(trainingConfigSchema.safeParse({ ...config, splitStrategy: "group", groupField: null }).success).toBe(false);
    expect(trainingConfigSchema.safeParse({ ...config, allocation: { train: 0.8, validation: 0.2, test: 0.2 } }).success).toBe(false);
  });
});

describe("dataset import", () => {
  const csv = [
    "observation_id,species,age_value,age_unit,target_id,observed_value,measurement_unit,observation_type,flock_id",
    "o1,broiler,21,day,BW,0.95,kg,individual,f1",
    "o2,broiler,28,day,BW,1.4,kg,individual,f1",
  ].join("\n");

  it("maps CSV headers, converts units and audits groups", () => {
    const mapping = suggestMapping(csv.split("\n")[0].split(","));
    const result = parseCsvObservations({ text: csv, mapping, datasetId: "ds", datasetVersion: 1, isSynthetic: false, sourceName: "unit-test" });
    expect(result.errors).toEqual([]);
    expect(result.observations).toHaveLength(2);
    expect(result.observations[0].observedValue).toBe(950);
    const audit = auditObservations(result.observations);
    expect(audit.observationCount).toBe(2);
    expect(audit.flockCount).toBe(1);
    expect(audit.repeatedMeasurementGroups).toBe(1);
    expect(audit.licensingIncomplete).toBe(2);
  });

  it("rejects duplicate ids and forced trust claims", () => {
    const mapping = suggestMapping(csv.split("\n")[0].split(","));
    const duplicate = csv + "\no1,broiler,35,day,BW,1.8,kg,individual,f1";
    expect(parseCsvObservations({ text: duplicate, mapping, datasetId: "ds", datasetVersion: 1, isSynthetic: false, sourceName: "unit-test" }).errors.length).toBeGreaterThan(0);
    const json = JSON.stringify([{ ...base, verificationStatus: "verified", licenseStatus: "OPEN_COMMERCIAL" }]);
    const result = parseJsonObservations({ text: json, datasetId: "ds", datasetVersion: 1, isSynthetic: false, sourceName: "unit-test" });
    expect(result.errors).toEqual([]);
    expect(result.observations[0].verificationStatus).toBe("unverified");
    expect(result.observations[0].licenseStatus).toBe("LICENSE_UNRESOLVED");
  });

  it("rejects prototype-pollution JSON", () => {
    const result = parseJsonObservations({ text: '[{"__proto__":{"polluted":true}}]', datasetId: "ds", datasetVersion: 1, isSynthetic: false, sourceName: "unit-test" });
    expect(result.errors[0]).toMatch(/prototype/i);
  });
});

describe("descriptive statistics", () => {
  it("computes explicit conventions and handles invalid input", () => {
    const summary = describeNumeric([1, 2, 3, 4]);
    expect(summary.count).toBe(4);
    expect(summary.mean).toBe(2.5);
    expect(summary.median).toBe(2.5);
    expect(summary.q1).toBe(1.75);
    expect(summary.q3).toBe(3.25);
    expect(summary.standardDeviation).toBeCloseTo(1.290994, 5);
    expect(describeNumeric([2, 2, 2]).constant).toBe(true);
    expect(describeNumeric([Number.NaN, Infinity, null]).nonFinite).toBe(2);
    expect(describeNumeric([]).mean).toBeNull();
  });

  it("correlates complete pairs only and refuses constants", () => {
    expect(pearsonCorrelation([1, 2, 3], [2, 4, 6]).r).toBeCloseTo(1, 12);
    expect(pearsonCorrelation([1, 2, null], [2, 4, 6]).n).toBe(2);
    expect(pearsonCorrelation([1, 1], [2, 3]).r).toBeNull();
  });
});
