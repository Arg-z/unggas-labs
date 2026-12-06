import { describe, expect, it } from "vitest";
import {
  albumenIndex,
  albumenPercentage,
  albumenWeightByDifference,
  haughUnit,
  resolveAlbumenHeight,
  yolkIndex,
  yolkPercentage,
  yolkToAlbumenRatio,
} from "@/lib/egg-quality/engine/internal";
import * as internalEngine from "@/lib/egg-quality/engine/internal";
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
 * (`SCIENTIFIC_FORMULA_REGISTRY.md` EQ-F-010/012/013/014/015/016/017, registry
 * 1.0.0). The Haugh-unit examples are quoted to one decimal place in the
 * registry, so the assertions allow that rounding while pinning the full double.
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

describe("albumen-height protocol resolution", () => {
  it("averages three located readings when the protocol declares three points", () => {
    const resolved = resolveAlbumenHeight({
      albumenHeightReadingsMm: [8, 8.4, 7.6],
      albumenHeightPoints: 3,
    });
    expect(resolved.status).toBe("ok");
    if (resolved.status !== "ok") return;
    expect(resolved.valueMm).toBeCloseTo(8, 12);
    expect(resolved.protocol).toBe("three-point-mean");
    expect(resolved.warnings).toHaveLength(0);
  });

  it("refuses a protocol that contradicts its readings", () => {
    const threeDeclaredOneValue = resolveAlbumenHeight({ albumenHeightMm: 8, albumenHeightPoints: 3 });
    expect(threeDeclaredOneValue.status).toBe("domain-error");
    expect(threeDeclaredOneValue.status === "domain-error" && threeDeclaredOneValue.code).toBe("protocol-reading-count");

    const oneDeclaredThreeValues = resolveAlbumenHeight({
      albumenHeightReadingsMm: [8, 8.2, 7.9],
      albumenHeightPoints: 1,
    });
    expect(oneDeclaredThreeValues.status === "domain-error" && oneDeclaredThreeValues.code).toBe(
      "protocol-reading-count",
    );

    const twoOfThree = resolveAlbumenHeight({ albumenHeightReadingsMm: [8, 8.2], albumenHeightPoints: 3 });
    expect(twoOfThree.status === "domain-error" && twoOfThree.code).toBe("protocol-reading-count");
  });

  it("keeps a missing height missing and flags an unrecorded point count", () => {
    expect(resolveAlbumenHeight({}).status).toBe("missing");
    const unspecified = resolveAlbumenHeight({ albumenHeightMm: 8 });
    expect(unspecified.status).toBe("ok");
    expect(unspecified.status === "ok" && unspecified.warnings.map((warning) => warning.code)).toEqual([
      "protocol-unspecified",
    ]);
  });
});

describe("EQ-F-010 Haugh unit (verified 7.57 / 1.7 / 0.37 parameterization only)", () => {
  // Registry worked examples: H = 8 mm, W = 60 g -> 89.4; H = 4 -> 58.4; H = 10 -> 99.3.
  it("computes the three registry worked examples", () => {
    const h8 = haughUnit({ albumenHeightMm: 8, eggWeightG: 60, albumenHeightPoints: 1 }, chicken);
    expect(h8.status).toBe("ok");
    expect(valueOf(h8)).toBeCloseTo(89.41331962054761, 10);
    expect(valueOf(h8)).toBeCloseTo(89.4, 1);
    expect(valueResult(h8).unit).toBe("HU");
    expect(valueResult(h8).derivationClass).toBe("deterministically-derived");
    expect(valueResult(h8).estimateLabelled).toBe(false);

    expect(valueOf(haughUnit({ albumenHeightMm: 4, eggWeightG: 60, albumenHeightPoints: 1 }, chicken))).toBeCloseTo(
      58.395779005948015,
      10,
    );
    expect(valueOf(haughUnit({ albumenHeightMm: 10, eggWeightG: 60, albumenHeightPoints: 1 }, chicken))).toBeCloseTo(
      99.28494061710443,
      10,
    );
  });

  it("uses the mean of three points when the protocol says so", () => {
    const single = haughUnit({ albumenHeightMm: 8, eggWeightG: 60, albumenHeightPoints: 1 }, chicken);
    const triple = haughUnit(
      { albumenHeightReadingsMm: [8, 8.4, 7.6], eggWeightG: 60, albumenHeightPoints: 3 },
      chicken,
    );
    expect(valueOf(triple)).toBeCloseTo(valueOf(single), 10);
    if (triple.status !== "ok") return;
    expect(triple.components.heightProtocol).toBe(3);
  });

  it("returns a typed log-domain error rather than NaN or a clamp", () => {
    const zeroHeight = haughUnit({ albumenHeightMm: 0, eggWeightG: 60, albumenHeightPoints: 1 }, chicken);
    expect(zeroHeight.status).toBe("domain-error");
    expect(zeroHeight.status === "domain-error" && zeroHeight.code).toBe("log-domain");

    // H = 0.1 mm, W = 1000 g: the argument H + 7.57 − 1.7 × W^0.37 is negative.
    const negativeArgument = haughUnit({ albumenHeightMm: 0.1, eggWeightG: 1000, albumenHeightPoints: 1 }, chicken);
    expect(negativeArgument.status).toBe("domain-error");
    expect(negativeArgument.status === "domain-error" && negativeArgument.code).toBe("log-domain");
    expect(negativeArgument.status === "domain-error" && negativeArgument.message).toContain("never NaN");

    const zeroWeight = haughUnit({ albumenHeightMm: 8, eggWeightG: 0, albumenHeightPoints: 1 }, chicken);
    expect(zeroWeight.status === "domain-error" && zeroWeight.code).toBe("non-positive-input");
  });

  it("propagates missing height and missing weight", () => {
    const noHeight = haughUnit({ eggWeightG: 60, albumenHeightPoints: 1 }, chicken);
    expect(noHeight.status === "missing-input" && noHeight.missingInputs).toEqual(["albumenHeight"]);
    const noWeight = haughUnit({ albumenHeightMm: 8, eggWeightG: null, albumenHeightPoints: 1 }, chicken);
    expect(noWeight.status === "missing-input" && noWeight.missingInputs).toEqual(["eggWeight"]);
  });

  it("follows the species scope: goose blocked, quail and duck approved, other warned", () => {
    const input = { albumenHeightMm: 8, eggWeightG: 60, albumenHeightPoints: 1 } as const;
    expect(haughUnit(input, goose).status).toBe("species-gated");
    expect(haughUnit(input, quail).status).toBe("ok");
    expect(codesOf(haughUnit(input, quail))).toEqual([]);
    expect(haughUnit(input, { species: "duck" }).status).toBe("ok");
    expect(codesOf(haughUnit(input, { species: "other" }))).toEqual(["species-outside-validated-scope"]);

    const elected = haughUnit(input, { species: "goose", electOutsideScope: true });
    expect(elected.status).toBe("ok");
    expect(codesOf(elected)).toContain("species-elected-outside-scope");
  });

  it("exposes exactly one Haugh-unit entry point (no 1937 variant exists)", () => {
    const haughApis = Object.keys(internalEngine).filter((name) => /haugh/i.test(name));
    expect(haughApis).toEqual(["haughUnit"]);
  });
});

describe("EQ-F-012 albumen index", () => {
  // Registry worked example: H_alb = 8 mm, L_alb = 120 mm, W_alb = 95 mm -> AI = 7.44 %.
  it("computes the registry worked example", () => {
    const result = albumenIndex(
      { albumenHeightMm: 8, albumenLengthMm: 120, albumenWidthMm: 95, albumenHeightPoints: 1 },
      chicken,
    );
    expect(result.status).toBe("ok");
    expect(valueOf(result)).toBeCloseTo(7.441860465116279, 10);
    expect(valueResult(result).unit).toBe("%");
  });

  it("refuses a non-positive albumen dimension", () => {
    const result = albumenIndex(
      { albumenHeightMm: 8, albumenLengthMm: 0, albumenWidthMm: 95, albumenHeightPoints: 1 },
      chicken,
    );
    expect(result.status === "domain-error" && result.code).toBe("non-positive-input");
  });

  it("blocks goose and warns for quail", () => {
    const input = { albumenHeightMm: 8, albumenLengthMm: 120, albumenWidthMm: 95, albumenHeightPoints: 1 } as const;
    expect(albummenIndexStatus(goose)).toBe("species-gated");
    expect(codesOf(albumenIndex(input, quail))).toContain("species-outside-validated-scope");
    function albummenIndexStatus(context: FormulaContext): string {
      return albumenIndex(input, context).status;
    }
  });
});

describe("EQ-F-013 yolk index", () => {
  // Registry worked example: H_yolk = 17 mm, D_yolk = 42 mm -> YI = 0.4048 (= 40.48 %).
  it("computes the primary ratio and the stamped percent display variant", () => {
    const result = yolkIndex({ yolkHeightMm: 17, yolkDiameterMm: 42 }, chicken);
    expect(result.status).toBe("ok");
    expect(valueOf(result)).toBeCloseTo(0.40476190476190477, 10);
    expect(valueResult(result).unit).toBe("ratio");
    if (result.status !== "ok") return;
    expect(result.alternateDisplay?.unit).toBe("%");
    expect(result.alternateDisplay?.value).toBeCloseTo(40.476190476190474, 10);
    expect(result.alternateDisplay?.stamped).toContain("primary output");
  });

  it("refuses a yolk taller than its diameter", () => {
    const result = yolkIndex({ yolkHeightMm: 42, yolkDiameterMm: 17 }, chicken);
    expect(result.status === "domain-error" && result.code).toBe("impossible-relation");
  });

  it("blocks goose, approves duck, warns for quail", () => {
    const input = { yolkHeightMm: 17, yolkDiameterMm: 42 } as const;
    expect(yolkIndex(input, goose).status).toBe("species-gated");
    expect(yolkIndex(input, { species: "duck" }).status).toBe("ok");
    expect(codesOf(yolkIndex(input, quail))).toContain("species-outside-validated-scope");
  });
});

describe("EQ-F-014 albumen percentage", () => {
  // Registry worked example: albumen 36.0 g, egg 60.0 g -> 60.0 %.
  it("computes the registry worked example", () => {
    const result = albumenPercentage({ albumenWeightG: 36, eggWeightG: 60 }, chicken);
    expect(result.status).toBe("ok");
    expect(valueOf(result)).toBe(60);
    expect(valueResult(result).unit).toBe("%");
  });

  it("refuses a non-positive egg weight and propagates a missing albumen weight", () => {
    expect(albumenPercentage({ albumenWeightG: 36, eggWeightG: 0 }, chicken).status).toBe("domain-error");
    const missing = albumenPercentage({ albumenWeightG: null, eggWeightG: 60 }, chicken);
    expect(missing.status === "missing-input" && missing.missingInputs).toEqual(["albumenWeight"]);
  });
});

describe("EQ-F-015 yolk percentage", () => {
  // Registry worked example: yolk 18.0 g, egg 60.0 g -> 30.0 %.
  it("computes the registry worked example", () => {
    expect(valueOf(yolkPercentage({ yolkWeightG: 18, eggWeightG: 60 }, chicken))).toBe(30);
  });

  it("is approved for every species", () => {
    for (const context of [chicken, quail, goose, { species: "duck" } as const, { species: "other" } as const]) {
      expect(yolkPercentage({ yolkWeightG: 18, eggWeightG: 60 }, context).status).toBe("ok");
    }
  });
});

describe("EQ-F-016 yolk-to-albumen ratio", () => {
  // Registry worked example: yolk 18.0 g, albumen 36.0 g -> 0.500 (= 50.0 %).
  it("computes the registry worked example with the stamped percent variant", () => {
    const result = yolkToAlbumenRatio({ yolkWeightG: 18, albumenWeightG: 36 }, chicken);
    expect(valueOf(result)).toBe(0.5);
    expect(valueResult(result).unit).toBe("ratio");
    if (result.status !== "ok") return;
    expect(result.alternateDisplay?.value).toBe(50);
  });

  it("refuses a zero albumen weight", () => {
    const result = yolkToAlbumenRatio({ yolkWeightG: 18, albumenWeightG: 0 }, chicken);
    expect(result.status === "domain-error" && result.code).toBe("non-positive-input");
  });
});

describe("EQ-F-017 albumen weight by difference", () => {
  // Registry worked example: egg 60.0, yolk 18.0, shell 6.0 -> albumen 36.0 g.
  it("computes the registry worked example and labels it by difference", () => {
    const result = albumenWeightByDifference({ eggWeightG: 60, yolkWeightG: 18, shellWeightG: 6 }, chicken);
    expect(result.status).toBe("ok");
    expect(valueOf(result)).toBe(36);
    expect(valueResult(result).unit).toBe("g");
    expect(codesOf(result)).toContain("by-difference");
  });

  it("rejects a remainder that is not positive instead of clamping to zero", () => {
    const equal = albumenWeightByDifference({ eggWeightG: 60, yolkWeightG: 54, shellWeightG: 6 }, chicken);
    expect(equal.status).toBe("domain-error");
    expect(equal.status === "domain-error" && equal.code).toBe("impossible-relation");

    const over = albumenWeightByDifference({ eggWeightG: 60, yolkWeightG: 40, shellWeightG: 25 }, chicken);
    expect(over.status === "domain-error" && over.code).toBe("impossible-relation");
  });

  it("propagates each missing weighing", () => {
    const missingShell = albumenWeightByDifference({ eggWeightG: 60, yolkWeightG: 18, shellWeightG: null }, chicken);
    expect(missingShell.status === "missing-input" && missingShell.missingInputs).toEqual(["shellWeight"]);
  });
});
