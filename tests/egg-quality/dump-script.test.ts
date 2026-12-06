import { describe, expect, it } from "vitest";
import { buildEngineDump, type StatisticDumpValue } from "../../scripts/egg-quality/dump-engine-results";
import { implementedFormulaIds } from "@/lib/egg-quality/registry";

/**
 * Smoke test for the verification dump (B1 / checkpoint K2).
 *
 * The dump is evidence for the Python harness, so the test only checks the
 * properties the harness depends on: every implemented formula appears, the
 * payload is finite and JSON-safe, nothing is random, and the fixture cases are
 * the ones the harness will recompute.
 *
 * Payload hygiene note: `"status":"undefined"` is the locked A13 status
 * vocabulary — a *status*, not a leaked value — so the hygiene test removes that
 * one documented token and then asserts the word never appears anywhere else.
 */

const STATISTIC_KEYS = [
  "mean",
  "median",
  "variance",
  "standardDeviation",
  "standardError",
  "min",
  "max",
  "range",
  "q1",
  "q3",
  "iqr",
  "cvPercent",
] as const;

/** Compact JSON, so a `"undefined"` match can only be a whole string value. */
function dumpText(dump: ReturnType<typeof buildEngineDump>): string {
  return JSON.stringify(dump);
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

  it("carries the albumen-height protocol on every record", () => {
    // A reader (or the Python harness) must never have to guess the protocol: a
    // dropped `undefined` would silently look like the single-point default.
    for (const record of dump.records) {
      expect([1, 3], record.caseId).toContain(record.inputs.albumenHeightPoints);
    }
    const threePoint = dump.records.find((record) => record.inputs.albumenHeightPoints === 3);
    expect(threePoint).toBeDefined();
  });

  it("carries no NaN, Infinity or stray undefined in the JSON payload", () => {
    const text = dumpText(dump);
    expect(text).not.toContain("NaN");
    expect(text).not.toContain("Infinity");
    // Documented A13 status token, and only that.
    const withoutStatusToken = text.replaceAll('"undefined"', "");
    expect(withoutStatusToken).not.toContain("undefined");
    for (const record of dump.records) {
      if (record.output.value !== null) expect(Number.isFinite(record.output.value)).toBe(true);
    }
  });

  it("serialises every statistic as a typed value, never a prose message", () => {
    for (const record of dump.statistics) {
      for (const key of STATISTIC_KEYS) {
        const statistic: StatisticDumpValue = record.output[key];
        expect(["defined", "undefined"], `${record.caseId}:${key}`).toContain(statistic.status);
        if (statistic.status === "defined") {
          expect(Number.isFinite(statistic.value), `${record.caseId}:${key}`).toBe(true);
          expect(statistic.reason).toBeNull();
        } else {
          expect(statistic.value, `${record.caseId}:${key}`).toBeNull();
          expect(typeof statistic.reason).toBe("string");
        }
      }
      for (const flag of record.output.outliers) expect(Number.isFinite(flag.value)).toBe(true);
    }
    // The English `message` is UI prose and stays out of the evidence payload.
    expect(JSON.stringify(dump.statistics)).not.toContain('"message"');
    expect(JSON.stringify(dump.correlations)).not.toContain('"message"');
  });

  it("keeps the correlation payload structural: coefficient present or explicitly null", () => {
    for (const record of dump.correlations) {
      expect(Object.prototype.hasOwnProperty.call(record.output, "coefficient")).toBe(true);
      expect(["defined", "undefined", "refused"]).toContain(record.output.status);
      if (record.output.status === "defined") {
        expect(Number.isFinite(record.output.coefficient)).toBe(true);
        expect(record.output.reason).toBeNull();
      } else {
        expect(record.output.coefficient).toBeNull();
      }
      // A refusal is decided before any pair is counted, so its counts are null.
      if (record.output.status === "refused") expect(record.output.pairsUsed).toBeNull();
      else expect(record.output.pairsUsed).toBeGreaterThanOrEqual(0);
    }
  });

  it("is deterministic: two builds serialise identically", () => {
    expect(dumpText(buildEngineDump())).toBe(dumpText(dump));
  });

  it("reports the fixture statistics the harness recomputes in NumPy", () => {
    const fiveEven = dump.statistics.find((record) => record.caseId === "fixture:five-even");
    expect(fiveEven).toBeDefined();
    const mean = fiveEven?.output.mean;
    expect(mean?.status).toBe("defined");
    expect(mean?.value).toBe(14);
    const variance = fiveEven?.output.variance;
    expect(variance?.status).toBe("defined");
    expect(variance?.value).toBeCloseTo(10, 12);
    const zeroMean = dump.statistics.find((record) => record.caseId === "fixture:zero-mean");
    const cv = zeroMean?.output.cvPercent;
    expect(cv?.status).toBe("undefined");
    expect(cv?.reason).toBe("mean-zero");
    expect(dump.statistics.some((record) => record.caseId === "edge:empty")).toBe(true);
  });

  it("reports both correlation methods over the hand-computed pair", () => {
    const hand = dump.correlations.filter((record) => record.caseId.startsWith("hand:"));
    expect(hand.map((record) => record.caseId).sort()).toEqual(["hand:pearson", "hand:spearman"]);
    const pearson = hand.find((record) => record.caseId === "hand:pearson")?.output;
    expect(pearson?.status).toBe("defined");
    expect(pearson?.coefficient).toBeCloseTo(0.5, 12);
  });

  it("gives the Haugh unit and albumen index a real grid, not a single point", () => {
    // Dev-run 3 (K2) found one numeric point each; the harness needs a plane.
    const grid = (formulaId: string, widthField: "eggWeight" | "albumenWidth") => {
      const rows = dump.records.filter(
        (record) =>
          record.formulaId === formulaId &&
          record.output.status === "ok" &&
          typeof record.output.value === "number",
      );
      const widths = new Set<number>();
      const heights = new Set<number>();
      for (const row of rows) {
        const measurements = row.inputs.measurements;
        const width = measurements[widthField];
        const height = measurements.albumenHeight;
        expect(width, `${row.caseId} width`).toBeDefined();
        expect(height, `${row.caseId} height`).toBeDefined();
        if (width !== undefined) widths.add(width);
        if (height !== undefined) heights.add(height);
        expect(Number.isFinite(row.output.value)).toBe(true);
      }
      return { widths, heights, count: rows.length };
    };

    const haugh = grid("EQ-F-010", "eggWeight");
    expect(haugh.count).toBeGreaterThanOrEqual(30);
    expect(haugh.widths.size).toBeGreaterThanOrEqual(6);
    expect(haugh.heights.size).toBeGreaterThanOrEqual(6);

    const albumenIndex = grid("EQ-F-012", "albumenWidth");
    expect(albumenIndex.count).toBeGreaterThanOrEqual(30);
    expect(albumenIndex.widths.size).toBeGreaterThanOrEqual(6);
    expect(albumenIndex.heights.size).toBeGreaterThanOrEqual(6);
  });
});
