import { describe, expect, it } from "vitest";
import {
  isInterpretation,
  usdaHaughGrade,
  usdaWeightClass,
  type InterpretationOutcome,
  type UsdaHaughInterpretation,
  type UsdaWeightClassInterpretation,
} from "@/lib/egg-quality/engine/interpretation";

/**
 * Thresholds are transcribed from AMS 56 as the registry records them
 * (EQ-X-001 §56.210: AA ≥ 72, A 60–<72, B < 60; EQ-X-002 Table I weight
 * classes). These interpretations are chicken-only reference displays, never
 * certifications, and the gate must be impossible to bypass.
 */

type HaughOutcome = InterpretationOutcome<UsdaHaughInterpretation>;
type WeightOutcome = InterpretationOutcome<UsdaWeightClassInterpretation>;

function haughLabel(outcome: HaughOutcome): UsdaHaughInterpretation {
  if (outcome.status !== "interpretation") throw new Error(`Expected an interpretation, received ${outcome.status}.`);
  return outcome;
}

function weightLabel(outcome: WeightOutcome): UsdaWeightClassInterpretation {
  if (outcome.status !== "interpretation") throw new Error(`Expected an interpretation, received ${outcome.status}.`);
  return outcome;
}

function codes(warnings: readonly { readonly code: string }[]): string[] {
  return warnings.map((warning) => warning.code);
}

describe("EQ-X-001 USDA Haugh-unit reference bands (chicken only)", () => {
  it("assigns the bands at their documented boundaries", () => {
    const cases: ReadonlyArray<[number, string, string]> = [
      [95, "AA", "firm (AA)"],
      [72, "AA", "firm (AA)"],
      [71.99, "A", "reasonably firm (A)"],
      [60, "A", "reasonably firm (A)"],
      [59.99, "B", "weak and watery (B)"],
    ];
    for (const [haughUnit, band, label] of cases) {
      const interpretation = haughLabel(usdaHaughGrade({ haughUnit, species: "chicken" }));
      expect(interpretation.band).toBe(band);
      expect(interpretation.bandLabel).toBe(label);
      expect(interpretation.derivationClass).toBe("species-dependent-interpretation");
      expect(interpretation.referenceText).toContain("AMS 56 §56.210");
    }
  });

  it("always states that it is not a grade", () => {
    const interpretation = haughLabel(usdaHaughGrade({ haughUnit: 89.4, species: "chicken" }));
    expect(codes(interpretation.warnings)).toContain("not-a-grade");
    const notAGrade = interpretation.warnings.find((warning) => warning.code === "not-a-grade");
    expect(notAGrade?.message).toContain("not a certification");
  });

  it("warns when the measurement temperature is unrecorded or outside 7.2–15.6 °C", () => {
    const unrecorded = haughLabel(usdaHaughGrade({ haughUnit: 89.4, species: "chicken" }));
    expect(codes(unrecorded.warnings)).toContain("temperature-not-recorded");

    const inside = haughLabel(usdaHaughGrade({ haughUnit: 89.4, species: "chicken", measurementTemperatureC: 10 }));
    expect(codes(inside.warnings)).not.toContain("temperature-not-recorded");
    expect(codes(inside.warnings)).not.toContain("temperature-outside-standard");

    const outside = haughLabel(usdaHaughGrade({ haughUnit: 89.4, species: "chicken", measurementTemperatureC: 25 }));
    expect(codes(outside.warnings)).toContain("temperature-outside-standard");
  });

  it("is hard-gated to chicken: every other species gets a typed refusal", () => {
    for (const species of ["quail", "duck", "goose", "other"] as const) {
      const outcome = usdaHaughGrade({ haughUnit: 95, species });
      expect(outcome.status).toBe("species-gated");
      if (outcome.status !== "species-gated") return;
      expect(outcome.species).toBe(species);
      expect(outcome.message).toContain("chicken-only reference interpretation");
      expect(outcome.message).toContain("§56.200(a)");
      expect("band" in outcome).toBe(false);
    }
  });

  it("keeps missing and invalid values typed", () => {
    expect(usdaHaughGrade({ haughUnit: null, species: "chicken" }).status).toBe("missing-input");
    expect(usdaHaughGrade({ haughUnit: -1, species: "chicken" }).status).toBe("domain-error");
    expect(usdaHaughGrade({ haughUnit: Number.NaN, species: "chicken" }).status).toBe("domain-error");
  });

  it("carries full provenance for a view to render alone (A2)", () => {
    const interpretation = haughLabel(usdaHaughGrade({ haughUnit: 89.4, species: "chicken" }));
    expect(interpretation.formulaVersion).toBe("1.0.0");
    expect(interpretation.provenance.status).toBe("RESTRICTED");
    expect(interpretation.provenance.referenceIds).toContain("usda-ams-56");
    expect(interpretation.provenance.references.map((reference) => reference.id)).toContain("usda-ams-56");
  });
});

describe("EQ-X-002 USDA consumer weight classes (chicken only)", () => {
  it("matches a single egg against the individual-egg minima at the rate per dozen", () => {
    // 60 g -> 60 × 12 / 28.3495 = 25.397 oz per dozen: Large (≥ 23, < 26).
    const interpretation = weightLabel(usdaWeightClass({ eggWeightG: 60, species: "chicken" }));
    expect(interpretation.classId).toBe("large");
    expect(interpretation.classLabel).toBe("Large");
    expect(interpretation.perDozenEquivalentOz).toBeCloseTo(25.39727332051712, 10);
    expect(interpretation.basis).toContain("individual-egg minimum");
  });

  it("classifies the documented boundaries", () => {
    const cases: ReadonlyArray<[number, string]> = [
      [70, "jumbo"],
      [60, "large"],
      [50, "medium"],
      [45, "small"],
      [40, "peewee"],
      [30, "outside-standard"],
    ];
    for (const [eggWeightG, classId] of cases) {
      expect(weightLabel(usdaWeightClass({ eggWeightG, species: "chicken" })).classId).toBe(classId);
    }
  });

  it("states that lot rules do not apply to one egg and that it is not a grade", () => {
    const interpretation = weightLabel(usdaWeightClass({ eggWeightG: 60, species: "chicken" }));
    expect(codes(interpretation.warnings)).toContain("not-a-grade");
    expect(codes(interpretation.warnings)).toContain("single-egg-basis");
    const singleEgg = interpretation.warnings.find((warning) => warning.code === "single-egg-basis");
    expect(singleEgg?.message).toContain("3.3 % lot tolerance");

    const outside = weightLabel(usdaWeightClass({ eggWeightG: 30, species: "chicken" }));
    expect(codes(outside.warnings)).toContain("outside-standard-classes");
  });

  it("is hard-gated to chicken", () => {
    for (const species of ["quail", "duck", "goose", "other"] as const) {
      const outcome = usdaWeightClass({ eggWeightG: 60, species });
      expect(outcome.status).toBe("species-gated");
      expect("classId" in outcome).toBe(false);
    }
  });

  it("keeps missing and invalid weights typed", () => {
    expect(usdaWeightClass({ eggWeightG: null, species: "chicken" }).status).toBe("missing-input");
    expect(usdaWeightClass({ eggWeightG: 0, species: "chicken" }).status).toBe("domain-error");
  });
});

describe("interpretation narrowing helper", () => {
  it("distinguishes a label from a refusal", () => {
    expect(isInterpretation(usdaHaughGrade({ haughUnit: 89.4, species: "chicken" }))).toBe(true);
    expect(isInterpretation(usdaHaughGrade({ haughUnit: 89.4, species: "quail" }))).toBe(false);
  });
});
