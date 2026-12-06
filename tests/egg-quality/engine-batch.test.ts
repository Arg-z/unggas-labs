import { describe, expect, it } from "vitest";
import { computeDerived, measurementInputsFor, toDerivedValue } from "@/lib/egg-quality/engine";
import { haughUnit } from "@/lib/egg-quality/engine/internal";
import { derivedValueSchema, type DerivedValue, type MeasurementRecord } from "@/lib/egg-quality/schema";
import type { FormulaResult } from "@/lib/egg-quality/engine/outcome";
import { FIXED_NOW, entry, thicknessEntry } from "./fixtures";

/**
 * Batch consistency, missing propagation (A4), species gating (B2) and
 * determinism (A16) across the whole engine, using the registry's worked
 * examples as the expected values (see engine-external/internal/shell tests for
 * the per-formula derivations).
 */

const BASE = {
  projectId: "p1",
  observationId: "o1",
  datasetVersion: 1,
  computedAt: FIXED_NOW,
  /** A8: only an individual egg may enter per-egg computation. */
  observationType: "individual",
} as const;

function fullRecord(): MeasurementRecord {
  return {
    eggWeight: entry(60, "g"),
    eggLength: entry(57, "mm"),
    eggWidth: entry(45, "mm"),
    eggVolume: entry(56, "cm3"),
    albumenHeight: entry(8, "mm"),
    albumenLength: entry(120, "mm"),
    albumenWidth: entry(95, "mm"),
    yolkWeight: entry(18, "g"),
    yolkHeight: entry(17, "mm"),
    yolkDiameter: entry(42, "mm"),
    shellWeight: entry(6, "g"),
    shellThickness: thicknessEntry([
      { location: "blunt", value: 0.32 },
      { location: "equator", value: 0.36 },
      { location: "sharp", value: 0.34 },
    ]),
    submergedWeight: entry(55, "g"),
    waterTemperatureC: entry(20, "degC"),
  };
}

function rowOf(rows: readonly DerivedValue[], formulaId: string): DerivedValue {
  const row = rows.find((candidate) => candidate.formulaId === formulaId);
  if (!row) throw new Error(`No derived value for ${formulaId}.`);
  return row;
}

function evaluationOf(evaluations: readonly FormulaResult[], formulaId: string): FormulaResult {
  const evaluation = evaluations.find((candidate) => candidate.formulaId === formulaId);
  if (!evaluation) throw new Error(`No evaluation for ${formulaId}.`);
  return evaluation;
}

describe("computeDerived: chicken observation with a complete record", () => {
  const result = computeDerived({
    ...BASE,
    species: "chicken",
    measurements: fullRecord(),
    albumenHeightPoints: 1,
  });

  it("computes every formula the record supports, in registry order", () => {
    expect(result.derivedValues.map((row) => row.formulaId)).toEqual([
      "EQ-F-001",
      "EQ-F-002",
      "EQ-F-003",
      "EQ-F-004",
      "EQ-F-005",
      "EQ-F-006",
      "EQ-F-007",
      "EQ-F-008",
      "EQ-F-010",
      "EQ-F-012",
      "EQ-F-013",
      "EQ-F-015",
      "EQ-F-016",
      "EQ-F-017",
      "EQ-F-020",
      "EQ-F-021",
      "EQ-F-022",
    ]);
  });

  it("stamps provenance and the injected clock on every row", () => {
    for (const row of result.derivedValues) {
      expect(row.projectId).toBe("p1");
      expect(row.observationId).toBe("o1");
      expect(row.datasetVersion).toBe(1);
      expect(row.computedAt).toBe(FIXED_NOW);
      expect(row.formulaVersion).toBe("1.0.0");
      expect(row.id).toBe(`o1::${row.formulaId}::1.0.0`);
      expect(derivedValueSchema.safeParse(row).success).toBe(true);
    }
  });

  it("carries the registry worked examples through the batch", () => {
    expect(rowOf(result.derivedValues, "EQ-F-001").value).toBeCloseTo(78.94736842105263, 10);
    expect(rowOf(result.derivedValues, "EQ-F-002").value).toBeCloseTo(48.68927349854389, 10);
    expect(rowOf(result.derivedValues, "EQ-F-003")).toMatchObject({ status: "estimate", unit: "cm2" });
    expect(rowOf(result.derivedValues, "EQ-F-003").value).toBeCloseTo(74.47602027815148, 10);
    expect(rowOf(result.derivedValues, "EQ-F-004").value).toBeCloseTo(60.43638867343363, 10);
    expect(rowOf(result.derivedValues, "EQ-F-005").value).toBeCloseTo(85.41977806762087, 10);
    expect(rowOf(result.derivedValues, "EQ-F-006").value).toBeCloseTo(1.0714285714285714, 10);
    expect(rowOf(result.derivedValues, "EQ-F-007").value).toBeCloseTo(1088.7272727272725, 8);
    expect(rowOf(result.derivedValues, "EQ-F-007").unit).toBe("g/L");
    expect(rowOf(result.derivedValues, "EQ-F-008")).toMatchObject({ status: "estimate", unit: "cm2" });
    expect(rowOf(result.derivedValues, "EQ-F-010").value).toBeCloseTo(89.41331962054761, 10);
    expect(rowOf(result.derivedValues, "EQ-F-012").value).toBeCloseTo(7.441860465116279, 10);
    expect(rowOf(result.derivedValues, "EQ-F-013")).toMatchObject({ status: "ok", unit: "ratio" });
    expect(rowOf(result.derivedValues, "EQ-F-015").value).toBeCloseTo(30, 10);
    expect(rowOf(result.derivedValues, "EQ-F-017").value).toBeCloseTo(36, 10);
    expect(rowOf(result.derivedValues, "EQ-F-020").value).toBeCloseTo(0.34, 10);
    expect(rowOf(result.derivedValues, "EQ-F-021").value).toBeCloseTo(10, 10);
    expect(rowOf(result.derivedValues, "EQ-F-022")).toMatchObject({ status: "estimate", unit: "mg/cm2" });
    expect(rowOf(result.derivedValues, "EQ-F-022").value).toBeCloseTo(83.9, 1);
  });

  it("marks estimate rows with the estimate class, never as deterministic (B4)", () => {
    for (const row of result.derivedValues) {
      if (row.status === "estimate") expect(row.derivationClass).toBe("empirical-estimate");
      if (row.status === "ok") expect(row.derivationClass).not.toBe("empirical-estimate");
    }
  });

  it("propagates a missing input instead of dropping or zeroing it (A4)", () => {
    const byDifference = rowOf(result.derivedValues, "EQ-F-016");
    expect(byDifference.status).toBe("missing-input");
    expect(byDifference.value).toBeNull();
    expect(byDifference.missingInputs).toEqual(["albumenWeight"]);
    expect(byDifference.inputFields).toContain("albumenWeight");
  });

  it("computes the mean shell thickness from the recorded sites (EQ-F-020)", () => {
    const thickness = rowOf(result.derivedValues, "EQ-F-020");
    expect(thickness.status).toBe("ok");
    expect(thickness.unit).toBe("mm");
    // (0.32 + 0.36 + 0.34) / 3 = 0.34
    expect(thickness.value).toBeCloseTo(0.34, 12);
    expect(thickness.inputFields).toEqual(["shellThickness"]);
  });

  it("attempts EQ-F-020 when a site is recorded, and refuses a single reading as a domain error", () => {
    const single = computeDerived({
      ...BASE,
      species: "chicken",
      measurements: {
        ...fullRecord(),
        shellThickness: thicknessEntry([{ location: "equator", value: 0.34 }]),
      },
    });
    const row = rowOf(single.derivedValues, "EQ-F-020");
    expect(row.status).toBe("domain-error");
    expect(row.value).toBeNull();
    expect(single.skipped.map((skip) => skip.formulaId)).not.toContain("EQ-F-020");
  });

  it("keeps EQ-F-020 out of the batch when no thickness site is recorded", () => {
    const record = fullRecord();
    delete record.shellThickness;
    const withoutThickness = computeDerived({ ...BASE, species: "chicken", measurements: record });
    expect(withoutThickness.derivedValues.some((row) => row.formulaId === "EQ-F-020")).toBe(false);
    expect(withoutThickness.skipped.map((skip) => skip.formulaId)).toContain("EQ-F-020");
  });

  it("reports formulas the record does not cover as skipped, not as missing", () => {
    expect(result.skipped.map((skip) => skip.formulaId)).toContain("EQ-F-014");
    expect(result.derivedValues.some((row) => row.formulaId === "EQ-F-014")).toBe(false);
  });

  it("is deterministic: identical input yields identical output (A16)", () => {
    const first = computeDerived({
      ...BASE,
      species: "chicken",
      measurements: fullRecord(),
      albumenHeightPoints: 1,
    });
    const second = computeDerived({
      ...BASE,
      species: "chicken",
      measurements: fullRecord(),
      albumenHeightPoints: 1,
    });
    expect(JSON.stringify(second)).toBe(JSON.stringify(first));
  });

  it("changes nothing but computedAt when the clock differs", () => {
    const later = computeDerived({
      ...BASE,
      computedAt: "2027-01-01T00:00:00.000Z",
      species: "chicken",
      measurements: fullRecord(),
      albumenHeightPoints: 1,
    });
    const strip = (rows: readonly DerivedValue[]) => rows.map((row) => ({ ...row, computedAt: null }));
    expect(strip(later.derivedValues)).toEqual(strip(result.derivedValues));
  });
});

describe("computeDerived: sparse record", () => {
  const result = computeDerived({
    ...BASE,
    species: "chicken",
    measurements: {
      eggWeight: entry(60, "g"),
      eggLength: entry(57, "mm"),
      eggWidth: entry(45, "mm"),
    },
  });

  it("stores the missing input on the affected formula only", () => {
    const density = rowOf(result.derivedValues, "EQ-F-006");
    expect(density.status).toBe("missing-input");
    expect(density.value).toBeNull();
    expect(density.missingInputs).toEqual(["eggVolume"]);
  });

  it("skips formulas with no recorded input at all", () => {
    const skipped = result.skipped.map((skip) => skip.formulaId);
    expect(skipped).toEqual(
      expect.arrayContaining(["EQ-F-007", "EQ-F-010", "EQ-F-013", "EQ-F-017", "EQ-F-020", "EQ-F-022"]),
    );
    const computed = result.derivedValues.map((row) => row.formulaId);
    expect(computed).toEqual([
      "EQ-F-001",
      "EQ-F-002",
      "EQ-F-003",
      "EQ-F-004",
      "EQ-F-005",
      "EQ-F-006",
      "EQ-F-008",
    ]);
  });
});

describe("computeDerived: species gate (B2)", () => {
  const goose = computeDerived({
    ...BASE,
    species: "goose",
    measurements: fullRecord(),
    albumenHeightPoints: 1,
  });

  it("never persists a blocked formula as a number", () => {
    const ids = goose.derivedValues.map((row) => row.formulaId);
    for (const blockedId of ["EQ-F-007", "EQ-F-008", "EQ-F-010", "EQ-F-012", "EQ-F-013", "EQ-F-022"]) {
      expect(ids).not.toContain(blockedId);
      expect(goose.blocked.map((row) => row.formulaId)).toContain(blockedId);
    }
    expect(ids).toContain("EQ-F-001");
    expect(ids).toContain("EQ-F-006");
    expect(evaluationOf(goose.evaluations, "EQ-F-010").status).toBe("species-gated");
  });

  it("keeps quail HU inside its approved scope but warns for quail geometry", () => {
    const quail = computeDerived({
      ...BASE,
      species: "quail",
      measurements: fullRecord(),
      albumenHeightPoints: 1,
    });
    const hu = evaluationOf(quail.evaluations, "EQ-F-010");
    expect(hu.status).toBe("ok");
    expect(hu.warnings.map((warning) => warning.code)).toEqual([]);
    const dg = evaluationOf(quail.evaluations, "EQ-F-002");
    expect(dg.warnings.map((warning) => warning.code)).toContain("species-outside-validated-scope");
    expect(rowOf(quail.derivedValues, "EQ-F-010").status).toBe("ok");
  });

  it("honours an explicit election without hiding it", () => {
    const elected = computeDerived({
      ...BASE,
      species: "goose",
      measurements: fullRecord(),
      albumenHeightPoints: 1,
      electOutsideScope: true,
    });
    const hu = rowOf(elected.derivedValues, "EQ-F-010");
    expect(hu.status).toBe("ok");
    const evaluation = evaluationOf(elected.evaluations, "EQ-F-010");
    expect(evaluation.warnings.map((warning) => warning.code)).toContain("species-elected-outside-scope");
  });
});

describe("computeDerived: interpretations stay chicken-only", () => {
  it("attaches both USDA references for a chicken observation when asked", () => {
    const result = computeDerived({
      ...BASE,
      species: "chicken",
      measurements: fullRecord(),
      albumenHeightPoints: 1,
      includeInterpretations: true,
    });
    expect(result.interpretations).toHaveLength(2);
    const [haugh, weight] = result.interpretations;
    expect(haugh.status).toBe("interpretation");
    expect(weight.status).toBe("interpretation");
    if (haugh.status !== "interpretation" || weight.status !== "interpretation") return;
    expect(haugh.formulaId).toBe("EQ-X-001");
    expect(weight.formulaId).toBe("EQ-X-002");
    expect("band" in haugh && haugh.band).toBe("AA");
    expect("classId" in weight && weight.classId).toBe("large");
    expect(result.derivedValues.some((row) => row.formulaId.startsWith("EQ-X"))).toBe(false);
  });

  it("returns typed refusals for a quail observation and lists them as blocked", () => {
    const result = computeDerived({
      ...BASE,
      species: "quail",
      measurements: fullRecord(),
      albumenHeightPoints: 1,
      includeInterpretations: true,
    });
    expect(result.interpretations.every((outcome) => outcome.status === "species-gated")).toBe(true);
    const blockedIds = result.blocked.map((row) => row.formulaId);
    expect(blockedIds).toContain("EQ-X-001");
    expect(blockedIds).toContain("EQ-X-002");
  });

  it("omits interpretations unless asked", () => {
    const result = computeDerived({
      ...BASE,
      species: "chicken",
      measurements: fullRecord(),
      albumenHeightPoints: 1,
    });
    expect(result.interpretations).toEqual([]);
  });
});

describe("computeDerived: protocol contradictions surface as domain errors", () => {
  it("refuses a declared three-point protocol with a single height", () => {
    const result = computeDerived({
      ...BASE,
      species: "chicken",
      measurements: fullRecord(),
      albumenHeightPoints: 3,
    });
    const hu = evaluationOf(result.evaluations, "EQ-F-010");
    expect(hu.status).toBe("domain-error");
    expect(hu.status === "domain-error" && hu.code).toBe("protocol-reading-count");
    expect(rowOf(result.derivedValues, "EQ-F-010").status).toBe("domain-error");
    expect(rowOf(result.derivedValues, "EQ-F-010").value).toBeNull();
  });
});

describe("derived-value conversion helpers", () => {
  it("names the measurement fields each formula reads", () => {
    expect(measurementInputsFor("EQ-F-001")).toEqual(["eggLength", "eggWidth"]);
    expect(measurementInputsFor("EQ-F-003")).toEqual(["eggLength", "eggWidth"]);
    expect(measurementInputsFor("EQ-F-022")).toEqual(
      expect.arrayContaining(["shellWeight", "eggWeight", "eggLength", "eggWidth"]),
    );
    expect(measurementInputsFor("EQ-F-021")).toEqual(["shellWeight", "eggWeight"]);
  });

  it("drops a species-gated evaluation instead of inventing a row", () => {
    const gated = haughUnit(
      { albumenHeightMm: 8, eggWeightG: 60, albumenHeightPoints: 1 },
      { species: "goose" },
    );
    expect(gated.status).toBe("species-gated");
    expect(
      toDerivedValue(gated, {
        projectId: "p1",
        observationId: "o1",
        datasetVersion: 1,
        computedAt: FIXED_NOW,
      }),
    ).toBeNull();
  });
});
