import { describe, expect, it } from "vitest";
import {
  archimedesSpecificDensity,
  densityFromMeasuredVolume,
  estimatedShellSurfaceArea,
  geometricMeanDiameter,
  geometricSurfaceArea,
  geometricVolume,
  shapeIndex,
  sphericity,
} from "@/lib/egg-quality/engine/external";
import type { FormulaContext, FormulaResult } from "@/lib/egg-quality/engine/outcome";

type ValueResult = Extract<FormulaResult, { status: "ok" | "estimate" }>;

function valueResult(result: FormulaResult): ValueResult {
  if (result.status !== "ok" && result.status !== "estimate") {
    throw new Error(`Expected a value, received ${result.status} (${result.formulaId}).`);
  }
  return result;
}

/**
 * Expected values are the registry's own worked examples
 * (`SCIENTIFIC_FORMULA_REGISTRY.md`, registry 1.0.0), which are hand-checkable
 * arithmetic illustrations and NOT validation evidence. Assertions use the
 * full double value where the registry rounds for print.
 */

const chicken: FormulaContext = { species: "chicken" };
const goose: FormulaContext = { species: "goose" };
const quail: FormulaContext = { species: "quail" };

function valueOf(result: FormulaResult): number {
  return valueResult(result).value;
}

function codesOf(result: FormulaResult): string[] {
  return result.warnings.map((warning) => warning.code);
}

describe("EQ-F-001 shape index", () => {
  // Registry worked example: L = 57 mm, W = 45 mm -> SI = 78.95 %.
  it("computes the registry worked example", () => {
    const result = shapeIndex({ eggLengthMm: 57, eggWidthMm: 45 }, chicken);
    expect(result.status).toBe("ok");
    expect(valueOf(result)).toBeCloseTo(78.94736842105263, 10);
    expect(valueResult(result).unit).toBe("%");
    expect(result.formulaVersion).toBe("1.0.0");
    expect(valueResult(result).derivationClass).toBe("deterministically-derived");
    expect(valueResult(result).estimateLabelled).toBe(false);
  });

  it("is approved without warning for every species", () => {
    for (const context of [chicken, goose, quail, { species: "duck" } as const, { species: "other" } as const]) {
      const result = shapeIndex({ eggLengthMm: 57, eggWidthMm: 45 }, context);
      expect(result.status).toBe("ok");
      expect(codesOf(result)).toEqual([]);
    }
  });

  it("refuses width greater than length as an impossible record", () => {
    const result = shapeIndex({ eggLengthMm: 45, eggWidthMm: 57 }, chicken);
    expect(result.status).toBe("domain-error");
    if (result.status !== "domain-error") return;
    expect(result.code).toBe("impossible-relation");
    expect(result.message).toContain("cannot be one egg");
  });

  it("refuses a non-positive axis and a non-finite value", () => {
    const zero = shapeIndex({ eggLengthMm: 0, eggWidthMm: 45 }, chicken);
    expect(zero.status === "domain-error" && zero.code).toBe("non-positive-input");
    const notFinite = shapeIndex({ eggLengthMm: Number.NaN, eggWidthMm: 45 }, chicken);
    expect(notFinite.status === "domain-error" && notFinite.code).toBe("invalid-measurement");
  });

  it("propagates a missing input instead of assuming zero", () => {
    const missingWidth = shapeIndex({ eggLengthMm: 57, eggWidthMm: null }, chicken);
    expect(missingWidth.status).toBe("missing-input");
    expect(missingWidth.status === "missing-input" && missingWidth.missingInputs).toEqual(["eggWidth"]);
    const missingBoth = shapeIndex({ eggLengthMm: null, eggWidthMm: null }, chicken);
    expect(missingBoth.status === "missing-input" && missingBoth.missingInputs).toEqual(["eggLength", "eggWidth"]);
  });
});

describe("EQ-F-002 geometric mean diameter", () => {
  // Registry worked example: L = 57, W = 45 -> Dg = 48.69 mm.
  it("computes the registry worked example", () => {
    const result = geometricMeanDiameter({ eggLengthMm: 57, eggWidthMm: 45 }, chicken);
    expect(result.status).toBe("ok");
    expect(valueOf(result)).toBeCloseTo(48.68927349854389, 10);
    expect(valueResult(result).unit).toBe("mm");
  });

  it("warns outside the validated scope for quail and other poultry", () => {
    expect(codesOf(geometricMeanDiameter({ eggLengthMm: 57, eggWidthMm: 45 }, quail))).toEqual([
      "species-outside-validated-scope",
    ]);
    expect(codesOf(geometricMeanDiameter({ eggLengthMm: 57, eggWidthMm: 45 }, goose))).toEqual([]);
  });

  it("refuses a zero width", () => {
    const result = geometricMeanDiameter({ eggLengthMm: 57, eggWidthMm: 0 }, chicken);
    expect(result.status === "domain-error" && result.code).toBe("non-positive-input");
  });
});

describe("EQ-F-003 estimated geometric surface area", () => {
  // Registry worked example: Dg = 48.69 mm -> S = 74.48 cm².
  it("computes the registry worked example and is labelled estimate (B4)", () => {
    const result = geometricSurfaceArea({ dgMm: 48.68927349854389 }, chicken);
    expect(result.status).toBe("estimate");
    expect(valueOf(result)).toBeCloseTo(74.47602027815148, 10);
    expect(valueResult(result).unit).toBe("cm2");
    expect(valueResult(result).derivationClass).toBe("empirical-estimate");
    expect(valueResult(result).estimateLabelled).toBe(true);
    expect(codesOf(result)).toContain("estimate");
  });

  it("records the explicit mm² to cm² conversion", () => {
    const result = geometricSurfaceArea({ dgMm: 48.68927349854389 }, chicken);
    if (result.status !== "estimate") throw new Error("expected an estimate");
    expect(result.conversions).toHaveLength(1);
    expect(result.conversions[0]).toMatchObject({ fromUnit: "mm2", toUnit: "cm2", factor: 0.01 });
  });

  it("carries the species warning outside the validated scope but is never blocked", () => {
    const quailResult = geometricSurfaceArea({ dgMm: 40 }, quail);
    expect(quailResult.status).toBe("estimate");
    expect(codesOf(quailResult)).toContain("species-outside-validated-scope");
  });

  it("propagates a missing Dg and refuses a non-positive one", () => {
    expect(geometricSurfaceArea({ dgMm: null }, chicken).status).toBe("missing-input");
    const zero = geometricSurfaceArea({ dgMm: 0 }, chicken);
    expect(zero.status === "domain-error" && zero.code).toBe("non-positive-input");
  });
});

describe("EQ-F-004 estimated geometric volume", () => {
  // Registry worked example: L = 57 mm, W = 45 mm -> V = 60.44 cm³.
  it("computes the registry worked example with an explicit mm³ → cm³ conversion", () => {
    const result = geometricVolume({ eggLengthMm: 57, eggWidthMm: 45 }, chicken);
    expect(result.status).toBe("estimate");
    expect(valueOf(result)).toBeCloseTo(60.43638867343363, 10);
    expect(valueResult(result).unit).toBe("cm3");
    if (result.status !== "estimate") return;
    expect(result.conversions[0]).toMatchObject({ fromUnit: "mm3", toUnit: "cm3", factor: 0.001 });
  });

  it("keeps missing inputs missing", () => {
    const result = geometricVolume({ eggLengthMm: null, eggWidthMm: 45 }, chicken);
    expect(result.status === "missing-input" && result.missingInputs).toEqual(["eggLength"]);
  });
});

describe("EQ-F-005 sphericity", () => {
  // Registry worked example: Dg = 48.69 mm, L = 57 mm -> Φ = 85.42 %.
  it("computes the registry worked example", () => {
    const result = sphericity({ dgMm: 48.68927349854389, eggLengthMm: 57 }, chicken);
    expect(result.status).toBe("ok");
    expect(valueOf(result)).toBeCloseTo(85.41977806762087, 10);
    expect(valueResult(result).unit).toBe("%");
  });

  it("refuses a Dg larger than the length", () => {
    const result = sphericity({ dgMm: 60, eggLengthMm: 57 }, chicken);
    expect(result.status === "domain-error" && result.code).toBe("impossible-relation");
  });
});

describe("EQ-F-006 density from measured volume", () => {
  // Registry worked example: m = 60.0 g, V = 56.0 cm³ -> ρ = 1.071 g/cm³.
  it("computes the registry worked example", () => {
    const result = densityFromMeasuredVolume({ eggWeightG: 60, measuredVolumeCm3: 56 }, chicken);
    expect(result.status).toBe("ok");
    expect(valueOf(result)).toBeCloseTo(1.0714285714285714, 10);
    expect(valueResult(result).unit).toBe("g/cm3");
  });

  it("does not reject a drift value as unusual science, and refuses a non-positive volume", () => {
    const drift = densityFromMeasuredVolume({ eggWeightG: 60, measuredVolumeCm3: 50 }, chicken);
    expect(drift.status).toBe("ok");
    expect(codesOf(drift)).not.toContain("estimate");
    const zero = densityFromMeasuredVolume({ eggWeightG: 60, measuredVolumeCm3: 0 }, chicken);
    expect(zero.status === "domain-error" && zero.code).toBe("non-positive-input");
  });

  it("is approved for every species", () => {
    for (const context of [chicken, quail, goose]) {
      expect(densityFromMeasuredVolume({ eggWeightG: 60, measuredVolumeCm3: 56 }, context).status).toBe("ok");
    }
  });
});

describe("EQ-F-007 Archimedes specific density", () => {
  // Registry worked example: m_air = 60.0 g, m_sub = 55.0 g, T = 20 °C -> 1089 g/L.
  it("computes the registry worked example in g/L and records the conversion", () => {
    const result = archimedesSpecificDensity(
      { eggWeightInAirG: 60, submergedWeightG: 55, waterTemperatureC: 20 },
      chicken,
    );
    expect(result.status).toBe("ok");
    expect(valueOf(result)).toBeCloseTo(1089, 0);
    expect(valueOf(result)).toBeCloseTo(1088.7272727272725, 8);
    expect(valueResult(result).unit).toBe("g/L");
    if (result.status !== "ok") return;
    expect(result.conversions[0]).toMatchObject({ fromUnit: "g/cm3", toUnit: "g/L", factor: 1000 });
    expect(codesOf(result)).toContain("prerequisite-not-recorded");
  });

  it("uses a recorded water density without the 20 °C fallback", () => {
    const result = archimedesSpecificDensity(
      { eggWeightInAirG: 60, submergedWeightG: 55, waterTemperatureC: 18, waterDensityGPerCm3: 0.9986 },
      chicken,
    );
    expect(valueOf(result)).toBeCloseTo((60 / 55) * 0.9986 * 1000, 8);
    expect(codesOf(result)).not.toContain("prerequisite-not-recorded");
  });

  it("refuses to invent a water density away from 20 °C", () => {
    const result = archimedesSpecificDensity(
      { eggWeightInAirG: 60, submergedWeightG: 55, waterTemperatureC: 25 },
      chicken,
    );
    expect(result.status).toBe("domain-error");
    if (result.status !== "domain-error") return;
    expect(result.code).toBe("unknown-water-density");
    expect(result.message).toContain("no temperature–density table is implemented");
  });

  it("refuses a floating egg instead of reporting zero density", () => {
    const result = archimedesSpecificDensity(
      { eggWeightInAirG: 60, submergedWeightG: 0, waterTemperatureC: 20 },
      chicken,
    );
    expect(result.status).toBe("domain-error");
    if (result.status !== "domain-error") return;
    expect(result.code).toBe("impossible-relation");
    expect(result.message).toContain("floated");
  });

  it("blocks goose, warns for quail and can be elected explicitly", () => {
    const input = { eggWeightInAirG: 60, submergedWeightG: 55, waterTemperatureC: 20 };
    const gooseResult = archimedesSpecificDensity(input, goose);
    expect(gooseResult.status).toBe("species-gated");
    expect(gooseResult.status === "species-gated" && gooseResult.message).toContain("goose");

    const quailResult = archimedesSpecificDensity(input, quail);
    expect(quailResult.status).toBe("ok");
    expect(codesOf(quailResult)).toContain("species-outside-validated-scope");

    const elected = archimedesSpecificDensity(input, { species: "goose", electOutsideScope: true });
    expect(elected.status).toBe("ok");
    expect(codesOf(elected)).toContain("species-elected-outside-scope");
  });

  it("names the missing temperature and submerged weight", () => {
    const result = archimedesSpecificDensity(
      { eggWeightInAirG: 60, submergedWeightG: null, waterTemperatureC: null },
      chicken,
    );
    expect(result.status === "missing-input" && result.missingInputs).toEqual(["submergedWeight", "waterTemperatureC"]);
  });
});

describe("EQ-F-008 estimated shell surface area (RESTRICTED, chicken only)", () => {
  // Registry worked example: W = 60 g -> ESA = 71.51 cm².
  it("computes the registry worked example and is labelled estimate", () => {
    const result = estimatedShellSurfaceArea({ eggWeightG: 60 }, chicken);
    expect(result.status).toBe("estimate");
    expect(valueOf(result)).toBeCloseTo(71.50725969866254, 10);
    expect(valueResult(result).unit).toBe("cm2");
    expect(valueResult(result).derivationClass).toBe("empirical-estimate");
    expect(codesOf(result)).toContain("estimate");
  });

  it("blocks every non-chicken species", () => {
    for (const species of ["quail", "duck", "goose", "other"] as const) {
      const result = estimatedShellSurfaceArea({ eggWeightG: 60 }, { species });
      expect(result.status).toBe("species-gated");
      expect(result.status === "species-gated" && result.message).toMatch(/chicken/i);
    }
  });

  it("propagates a missing weight", () => {
    expect(estimatedShellSurfaceArea({ eggWeightG: null }, chicken).status).toBe("missing-input");
  });
});
