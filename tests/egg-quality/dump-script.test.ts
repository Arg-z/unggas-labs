import { describe, expect, it } from "vitest";
import { buildEngineDump } from "../../scripts/egg-quality/dump-engine-results";
import { implementedFormulaIds } from "@/lib/egg-quality/registry";
import type { StatisticValue } from "@/lib/egg-quality/stats";

/**
 * Smoke test for the verification dump (B1 / checkpoint K2).
 *
 * The dump is evidence for the Python harness, so the test only checks the
 * properties the harness depends on: every implemented formula appears, the
 * payload is finite and JSON-safe, nothing is random, and the fixture cases are
 * the ones the harness will recompute.
 */

function summaryValue(value: unknown): StatisticValue {
  return value as StatisticValue;
}

describe("engine dump script", () => {
  const dump = buildEngineDump();

  it("emits evidence for every implemented formula", () => {
    const seen = new Set(dump.records.map((record) => record.formulaId));
    for (const formulaId of implementedFormulaIds()) expect(seen.has(formulaId), formulaId).toBe(true);
    expect(dump.formulaRecordCount).toBe(dump.records.length);
    expect(dump.records.length).toBeGreaterThan(100);
  });

  it("includes valid, edge, missing-input and species-gate cases", () => {
    const statuses = new Set(dump.records.map((record) => record.output.status));
    expect(statuses.has("ok")).toBe(true);
    expect(statuses.has("missing-input") || statuses.has("skipped")).toBe(true);
    expect(statuses.has("species-gated")).toBe(true);
    const missingCase = dump.records.find((record) => record.caseId.endsWith(":missing"));
    expect(missingCase).toBeDefined();
    const quailCase = dump.records.find(
      (record) => record.inputs.species === "quail" && record.caseId.endsWith(":base"),
    );
    expect(quailCase).toBeDefined();
  });

  it("records the chicken-only interpretations and their species gate", () => {
    const chickenGrade = dump.records.find(
      (record) =>
        record.formulaId === "EQ-X-001" &&
        record.inputs.species === "chicken" &&
        record.caseId.endsWith(":base"),
    );
    expect(chickenGrade?.output.status).toBe("interpretation");
    expect(chickenGrade?.output.interpretationLabel).toBeTruthy();
    const quailGrade = dump.records.find(
      (record) =>
        record.formulaId === "EQ-X-001" &&
        record.inputs.species === "quail" &&
        record.caseId.endsWith(":base"),
    );
    expect(quailGrade?.output.status).toBe("species-gated");
    expect(quailGrade?.output.interpretationLabel).toBeNull();
  });

  it("carries no NaN, Infinity or undefined in the JSON payload", () => {
    const text = JSON.stringify(dump);
    expect(text).not.toContain("NaN");
    expect(text).not.toContain("Infinity");
    expect(text).not.toContain("undefined");
    for (const record of dump.records) {
      if (record.output.value !== null) expect(Number.isFinite(record.output.value)).toBe(true);
    }
  });

  it("is deterministic: two builds serialise identically", () => {
    expect(JSON.stringify(buildEngineDump())).toBe(JSON.stringify(dump));
  });

  it("reports the fixture statistics the harness recomputes in NumPy", () => {
    const fiveEven = dump.statistics.find((record) => record.caseId === "fixture:five-even");
    expect(fiveEven).toBeDefined();
    const mean = summaryValue(fiveEven?.output.mean);
    expect(mean.status).toBe("defined");
    if (mean.status === "defined") expect(mean.value).toBe(14);
    const variance = summaryValue(fiveEven?.output.variance);
    if (variance.status === "defined") expect(variance.value).toBeCloseTo(10, 12);
    const zeroMean = dump.statistics.find((record) => record.caseId === "fixture:zero-mean");
    const cv = summaryValue(zeroMean?.output.cvPercent);
    expect(cv.status).toBe("undefined");
    expect(dump.statistics.some((record) => record.caseId === "edge:empty")).toBe(true);
  });

  it("reports both correlation methods over the hand-computed pair", () => {
    const hand = dump.correlations.filter((record) => record.caseId.startsWith("hand:"));
    expect(hand.map((record) => record.caseId).sort()).toEqual(["hand:pearson", "hand:spearman"]);
    const pearson = hand.find((record) => record.caseId === "hand:pearson")?.output as
      { status: string; coefficient?: number } | undefined;
    expect(pearson?.status).toBe("defined");
    expect(pearson?.coefficient).toBeCloseTo(0.5, 12);
  });
});
