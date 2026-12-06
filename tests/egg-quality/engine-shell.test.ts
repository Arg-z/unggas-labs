import { describe, expect, it } from "vitest";
import {
  breakingStrengthPassthrough,
  meanShellThickness,
  shellPercentage,
  shellWeightPerSurfaceArea,
} from "@/lib/egg-quality/engine/shell";
import * as shellEngine from "@/lib/egg-quality/engine/shell";
import { estimatedShellSurfaceArea } from "@/lib/egg-quality/engine/external";
import type { BreakingStrengthResult } from "@/lib/egg-quality/engine/shell";
import type { FormulaContext, FormulaResult } from "@/lib/egg-quality/engine/outcome";

type ValueResult = Extract<FormulaResult, { status: "ok" | "estimate" }>;

function valueResult(result: FormulaResult): ValueResult {
  if (result.status !== "ok" && result.status !== "estimate") {
    throw new Error(`Expected a value, received ${result.status} (${result.formulaId}).`);
  }
  return result;
}

/**
 * Expected values are the registry's worked examples
 * (`SCIENTIFIC_FORMULA_REGISTRY.md` EQ-F-020/021/022, registry 1.0.0).
 */

const chicken: FormulaContext = { species: "chicken" };
const duck: FormulaContext = { species: "duck" };
const quail: FormulaContext = { species: "quail" };

function valueOf(result: FormulaResult): number {
  return valueResult(result).value;
}

function codesOf(result: FormulaResult): string[] {
  return result.warnings.map((warning) => warning.code);
}

describe("EQ-F-020 mean shell thickness", () => {
  // Registry worked example: 0.32, 0.36, 0.34 mm -> t̄ = 0.34 mm.
  it("computes the registry worked example", () => {
    const result = meanShellThickness(
      {
        readings: [
          { location: "blunt", valueMm: 0.32 },
          { location: "equator", valueMm: 0.36 },
          { location: "sharp", valueMm: 0.34 },
        ],
      },
      chicken,
    );
    expect(result.status).toBe("ok");
    expect(valueOf(result)).toBe(0.34);
    expect(valueResult(result).unit).toBe("mm");
    if (result.status !== "ok") return;
    expect(result.components.readingCount).toBe(3);
  });

  it("drops blank sites and averages what was measured", () => {
    const result = meanShellThickness(
      {
        readings: [
          { location: "blunt", valueMm: 0.32 },
          { location: "equator", valueMm: null },
          { location: "sharp", valueMm: 0.34 },
        ],
      },
      chicken,
    );
    expect(valueOf(result)).toBeCloseTo(0.33, 12);
  });

  it("requires at least two located readings", () => {
    const single = meanShellThickness({ readings: [{ location: "equator", valueMm: 0.34 }] }, chicken);
    expect(single.status).toBe("domain-error");
    expect(single.status === "domain-error" && single.code).toBe("protocol-reading-count");
    expect(single.status === "domain-error" && single.message).toContain("at least 2");
  });

  it("keeps an unmeasured thickness missing and refuses a zero reading", () => {
    const missing = meanShellThickness({ readings: [{ location: "blunt", valueMm: null }] }, chicken);
    expect(missing.status === "missing-input" && missing.missingInputs).toEqual(["shellThickness"]);

    const zero = meanShellThickness(
      {
        readings: [
          { location: "blunt", valueMm: 0 },
          { location: "equator", valueMm: 0.36 },
        ],
      },
      chicken,
    );
    expect(zero.status === "domain-error" && zero.code).toBe("non-positive-input");
  });

  it("is approved for every species, including goose", () => {
    const readings = [
      { location: "blunt", valueMm: 0.32 },
      { location: "equator", valueMm: 0.36 },
    ];
    for (const context of [chicken, quail, duck, { species: "goose" } as const, { species: "other" } as const]) {
      expect(meanShellThickness({ readings }, context).status).toBe("ok");
    }
  });
});

describe("EQ-F-021 shell percentage", () => {
  // Registry worked example: shell 6.0 g, egg 60.0 g -> 10.0 %.
  it("computes the registry worked example", () => {
    const result = shellPercentage({ shellWeightG: 6, eggWeightG: 60 }, chicken);
    expect(valueOf(result)).toBe(10);
    expect(valueResult(result).unit).toBe("%");
  });

  it("refuses a shell heavier than the egg", () => {
    const result = shellPercentage({ shellWeightG: 61, eggWeightG: 60 }, chicken);
    expect(result.status === "domain-error" && result.code).toBe("impossible-relation");
  });

  it("warns outside the validated scope for quail only", () => {
    expect(codesOf(shellPercentage({ shellWeightG: 6, eggWeightG: 60 }, quail))).toEqual([
      "species-outside-validated-scope",
    ]);
    expect(codesOf(shellPercentage({ shellWeightG: 6, eggWeightG: 60 }, duck))).toEqual([]);
  });

  it("propagates a missing weight", () => {
    const missing = shellPercentage({ shellWeightG: null, eggWeightG: 60 }, chicken);
    expect(missing.status === "missing-input" && missing.missingInputs).toEqual(["shellWeight"]);
  });
});

describe("EQ-F-022 shell weight per unit surface area (RESTRICTED, estimate)", () => {
  // Registry worked example: shell 6000 mg, ESA 71.51 cm² -> 83.9 mg/cm².
  it("computes the registry worked example and is labelled estimate", () => {
    const esa = estimatedShellSurfaceArea({ eggWeightG: 60 }, chicken);
    if (esa.status !== "estimate") throw new Error("expected the ESA estimate");
    const result = shellWeightPerSurfaceArea(
      { shellWeightG: 6, surfaceArea: { valueCm2: esa.value, formulaId: "EQ-F-008" } },
      chicken,
    );
    expect(result.status).toBe("estimate");
    expect(valueOf(result)).toBeCloseTo(83.9, 1);
    expect(valueOf(result)).toBeCloseTo(83.90756442471006, 8);
    expect(valueResult(result).unit).toBe("mg/cm2");
    expect(valueResult(result).derivationClass).toBe("empirical-estimate");
    expect(codesOf(result)).toContain("estimate");
  });

  it("records which surface area it divided by", () => {
    const result = shellWeightPerSurfaceArea(
      { shellWeightG: 6, surfaceArea: { valueCm2: 71.51, formulaId: "EQ-F-008" } },
      chicken,
    );
    if (result.status !== "estimate") throw new Error("expected an estimate");
    expect(result.notes.join(" ")).toContain("EQ-F-008");
  });

  it("blocks quail and goose, and permits duck only with the geometric surface area", () => {
    const geometric = { valueCm2: 74.48, formulaId: "EQ-F-003" } as const;
    const chickenEsa = { valueCm2: 71.51, formulaId: "EQ-F-008" } as const;

    expect(shellWeightPerSurfaceArea({ shellWeightG: 6, surfaceArea: chickenEsa }, quail).status).toBe("species-gated");
    expect(shellWeightPerSurfaceArea({ shellWeightG: 6, surfaceArea: geometric }, { species: "goose" }).status).toBe(
      "species-gated",
    );

    const duckEsa = shellWeightPerSurfaceArea({ shellWeightG: 6, surfaceArea: chickenEsa }, duck);
    expect(duckEsa.status).toBe("species-gated");

    const duckGeometric = shellWeightPerSurfaceArea({ shellWeightG: 6, surfaceArea: geometric }, duck);
    expect(duckGeometric.status).toBe("estimate");
    expect(codesOf(duckGeometric)).toContain("species-outside-validated-scope");
  });

  it("propagates a missing shell weight and refuses a zero area", () => {
    const missing = shellWeightPerSurfaceArea(
      { shellWeightG: null, surfaceArea: { valueCm2: 71.51, formulaId: "EQ-F-008" } },
      chicken,
    );
    expect(missing.status === "missing-input" && missing.missingInputs).toEqual(["shellWeight"]);

    const zeroArea = shellWeightPerSurfaceArea(
      { shellWeightG: 6, surfaceArea: { valueCm2: 0, formulaId: "EQ-F-008" } },
      chicken,
    );
    expect(zeroArea.status === "domain-error" && zeroArea.code).toBe("non-positive-input");
  });
});

describe("EQ-M-013 breaking strength is measured, never estimated", () => {
  it("passes a measured value through with its instrument metadata", () => {
    const result = breakingStrengthPassthrough({
      breakingStrengthN: 35,
      instrument: "universal testing machine",
      orientation: "horizontal-equator",
      loadingSpeedMmPerMin: 10,
    });
    expect(result.status).toBe("measured");
    if (result.status !== "measured") return;
    expect(result.valueN).toBe(35);
    expect(result.unit).toBe("N");
    expect(result.derivationClass).toBe("measured");
    expect(result.orientation).toBe("horizontal-equator");
    expect(result.notes.join(" ")).toContain("No estimate of strength from shell thickness");
  });

  it("reports a missing measurement instead of deriving one", () => {
    const result: BreakingStrengthResult = breakingStrengthPassthrough({ breakingStrengthN: null });
    expect(result.status).toBe("missing");
    if (result.status !== "missing") return;
    expect(result.notes.join(" ")).toContain("thickness is not strength");
  });

  it("refuses a non-positive strength", () => {
    const result = breakingStrengthPassthrough({ breakingStrengthN: 0 });
    expect(result.status).toBe("domain-error");
    expect(result.status === "domain-error" && result.code).toBe("non-positive-input");
  });

  it("exposes no strength estimator in the shell module", () => {
    const strengthApis = Object.keys(shellEngine).filter((name) => /strength/i.test(name));
    expect(strengthApis).toEqual(["breakingStrengthPassthrough"]);
    const shellDensityApis = Object.keys(shellEngine).filter((name) => /density/i.test(name));
    expect(shellDensityApis).toEqual([]);
  });
});
