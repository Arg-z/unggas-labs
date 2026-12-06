import { describe, expect, it } from "vitest";
import {
  IMPOSSIBLE_CODES,
  UNUSUAL_CODES,
  buildMeasurementRecord,
  canonicalValues,
  validateHaughUnitPreconditions,
  validateLocatedMeasurement,
  validateMeasurement,
  validateObservationDomain,
} from "@/lib/egg-quality/validation";
import { MEASUREMENT_ISSUE_CODES } from "@/lib/egg-quality/schema";
import { entry, thicknessEntry } from "./fixtures";

describe("impossible values are rejected (A5)", () => {
  it("refuses a negative length and a non-positive weight", () => {
    const negativeLength = validateMeasurement({ field: "eggLength", value: -1, unit: "mm" });
    expect(negativeLength.status).toBe("rejected");
    expect(negativeLength.status === "rejected" && negativeLength.errors[0].code).toBe("non-positive-measurement");

    const zeroWeight = validateMeasurement({ field: "eggWeight", value: 0, unit: "g" });
    expect(zeroWeight.status === "rejected");
    expect(zeroWeight.status === "rejected" && zeroWeight.errors[0].code).toBe("non-positive-measurement");
  });

  it("refuses a zero or negative shell thickness", () => {
    const zero = validateLocatedMeasurement({
      field: "shellThickness",
      unit: "mm",
      readings: [{ location: "equator", value: 0 }],
    });
    expect(zero.status).toBe("rejected");
    expect(zero.status === "rejected" && zero.errors[0].code).toBe("non-positive-measurement");
  });

  it("refuses width greater than length", () => {
    const result = validateObservationDomain({ eggLength: 45, eggWidth: 57 });
    expect(result.errors.map((error) => error.code)).toContain("width-exceeds-length");
  });

  it("refuses a yolk taller than its diameter", () => {
    const result = validateObservationDomain({ yolkHeight: 20, yolkDiameter: 18 });
    expect(result.errors.map((error) => error.code)).toContain("yolk-height-exceeds-diameter");
  });

  it("refuses components heavier than the whole egg, singly and together", () => {
    const single = validateObservationDomain({ eggWeight: 60, albumenWeight: 61 });
    expect(single.errors.map((error) => error.code)).toContain("component-exceeds-whole-egg");

    const together = validateObservationDomain({ eggWeight: 60, albumenWeight: 35, yolkWeight: 18, shellWeight: 8 });
    const componentErrors = together.errors.filter((error) => error.code === "component-exceeds-whole-egg");
    expect(componentErrors.some((error) => error.field === "cross-field")).toBe(true);
  });

  it("refuses a submerged weight at or below zero with the density reason", () => {
    const result = validateObservationDomain({ submergedWeight: 0 });
    expect(result.errors).toHaveLength(1);
    expect(result.errors[0].code).toBe("non-positive-measurement");
    expect(result.errors[0].message).toContain("EQ-F-007");
  });

  it("refuses log-domain inputs of the Haugh unit once, without duplication", () => {
    const result = validateObservationDomain({ eggWeight: 0, albumenHeight: 8 });
    expect(result.errors).toHaveLength(1);
    expect(result.errors[0]).toMatchObject({ code: "log-domain-violation", field: "eggWeight" });

    expect(validateHaughUnitPreconditions({ albumenHeight: 0 })[0].code).toBe("log-domain-violation");
    expect(validateHaughUnitPreconditions({ albumenHeight: 8, eggWeight: 60 })).toHaveLength(0);
    expect(validateHaughUnitPreconditions({})).toHaveLength(0);
  });
});

describe("unusual values are accepted with a warning (A5)", () => {
  it("warns above a supplied bound instead of rejecting a very large egg", () => {
    const result = validateMeasurement({
      field: "eggWeight",
      value: 95,
      unit: "g",
      bounds: { eggWeight: { max: 80 } },
    });
    expect(result.status).toBe("accepted");
    if (result.status !== "accepted") return;
    expect(result.values).toEqual([95]);
    expect(result.warnings.map((warning) => warning.code)).toEqual(["above-plausibility-bound"]);
    expect(result.entry.quality).toBe("unusual");
    expect(result.entry.issues).toEqual(["above-plausibility-bound"]);
  });

  it("warns below a supplied bound for a thin shell", () => {
    const result = validateLocatedMeasurement({
      field: "shellThickness",
      unit: "mm",
      readings: [
        { location: "blunt", value: 0.2 },
        { location: "equator", value: 0.18 },
      ],
      bounds: { shellThickness: { min: 0.25 } },
    });
    expect(result.status).toBe("accepted");
    if (result.status !== "accepted") return;
    expect(result.values).toEqual([0.2, 0.18]);
    expect(result.entry.quality).toBe("unusual");
    expect(result.warnings.every((warning) => warning.code === "below-plausibility-bound")).toBe(true);
    expect(result.warnings.every((warning) => warning.bound.min === 0.25)).toBe(true);
  });

  it("keeps a measurement inside its bounds plain", () => {
    const result = validateMeasurement({ field: "eggWeight", value: 60, unit: "g", bounds: { eggWeight: { max: 80 } } });
    expect(result.status).toBe("accepted");
    expect(result.status === "accepted" && result.entry.quality).toBe("ok");
    expect(result.status === "accepted" && result.warnings).toHaveLength(0);
  });

  it("separates the two categories in code", () => {
    expect(UNUSUAL_CODES).toEqual(MEASUREMENT_ISSUE_CODES);
    expect(IMPOSSIBLE_CODES).not.toContain("above-plausibility-bound");
    expect(UNUSUAL_CODES).not.toContain("non-positive-measurement");
  });
});

describe("missing stays missing (A4)", () => {
  it("turns a blank into missing, never zero", () => {
    for (const blank of ["", "   ", null, undefined]) {
      const result = validateMeasurement({ field: "yolkWeight", value: blank, unit: "g" });
      expect(result.status).toBe("missing");
      expect(result.status === "accepted").toBe(false);
    }
  });

  it("drops blank thickness sites and reports the field missing when all are blank", () => {
    const partial = validateLocatedMeasurement({
      field: "shellThickness",
      unit: "mm",
      readings: [
        { location: "blunt", value: 0.32 },
        { location: "equator", value: "" },
      ],
    });
    expect(partial.status).toBe("accepted");
    if (partial.status !== "accepted") return;
    expect(partial.values).toEqual([0.32]);
    expect(partial.entry.readings).toHaveLength(1);

    const empty = validateLocatedMeasurement({
      field: "shellThickness",
      unit: "mm",
      readings: [{ location: "blunt", value: "" }],
    });
    expect(empty.status).toBe("missing");
  });

  it("builds a record with accepted values only and lists what was missing", () => {
    const built = buildMeasurementRecord([
      validateMeasurement({ field: "eggWeight", value: 60, unit: "g" }),
      validateMeasurement({ field: "yolkWeight", value: "", unit: "g" }),
      validateMeasurement({ field: "eggLength", value: -3, unit: "mm" }),
    ]);
    expect(Object.keys(built.record)).toEqual(["eggWeight"]);
    expect(built.missing).toEqual(["yolkWeight"]);
    expect(built.rejected.map((error) => error.code)).toEqual(["non-positive-measurement"]);
    const stored = built.record.eggWeight;
    expect(stored?.readings[0]?.value).toBe(60);
    expect(built.record.yolkWeight).toBeUndefined();
  });

  it("omits multi-reading and missing fields from canonical scalar values", () => {
    const values = canonicalValues({
      eggWeight: entry(60, "g"),
      shellThickness: thicknessEntry([
        { location: "blunt", value: 0.32 },
        { location: "equator", value: 0.36 },
      ]),
    });
    expect(values).toEqual({ eggWeight: 60 });
    expect(canonicalValues({})).toEqual({});
  });

  it("never yields NaN or Infinity for a data value", () => {
    const cases = [
      validateMeasurement({ field: "eggWeight", value: 60, unit: "g" }),
      validateMeasurement({ field: "eggWeight", value: Number.POSITIVE_INFINITY, unit: "g" }),
      validateMeasurement({ field: "eggLength", value: "abc", unit: "mm" }),
      validateLocatedMeasurement({ field: "shellThickness", unit: "mm", readings: [{ location: "blunt", value: 0.3 }] }),
    ];
    for (const result of cases) {
      if (result.status === "accepted") {
        expect(result.values.every((value) => Number.isFinite(value))).toBe(true);
      } else if (result.status === "rejected") {
        expect(result.errors.length).toBeGreaterThan(0);
        expect(result.errors.every((error) => error.code.length > 0)).toBe(true);
      } else {
        expect(result.unit).toBeNull();
      }
    }
  });
});

describe("conversion at the input layer (A3)", () => {
  it("converts an entered centimetre reading to millimetres and records the source unit", () => {
    const result = validateMeasurement({ field: "eggLength", value: 1.2, unit: "cm" });
    expect(result.status).toBe("accepted");
    if (result.status !== "accepted") return;
    expect(result.values[0]).toBeCloseTo(12, 12);
    expect(result.unit).toBe("mm");
    expect(result.entry.unit).toBe("mm");
    expect(result.entry.sourceUnit).toBe("cm");
    expect(result.conversion?.factor).toBe(10);
  });

  it("refuses kgf without election and converts it when elected", () => {
    const refused = validateMeasurement({ field: "breakingStrength", value: 40, unit: "kgf" });
    expect(refused.status).toBe("rejected");
    expect(refused.status === "rejected" && refused.errors[0].code).toBe("election-required");

    const elected = validateMeasurement({ field: "breakingStrength", value: 40, unit: "kgf", electKgfConversion: true });
    expect(elected.status).toBe("accepted");
    if (elected.status !== "accepted") return;
    expect(elected.unit).toBe("N");
    expect(elected.values[0]).toBeCloseTo(392.266, 10);
    expect(elected.entry.sourceUnit).toBe("kgf");
    expect(elected.conversion?.elected).toBe(true);
  });

  it("rejects a unit of the wrong dimension and an unsupported unit", () => {
    const wrongDimension = validateMeasurement({ field: "eggWeight", value: 60, unit: "mm" });
    expect(wrongDimension.status === "rejected" && wrongDimension.errors[0].code).toBe("dimension-mismatch");
    const unsupported = validateMeasurement({ field: "eggWeight", value: 2, unit: "lb" });
    expect(unsupported.status === "rejected" && unsupported.errors[0].code).toBe("unsupported-unit");
  });

  it("reports a mismatched field shape instead of guessing", () => {
    expect(validateMeasurement({ field: "shellThickness", value: 0.32, unit: "mm" }).status).toBe("rejected");
    expect(
      validateLocatedMeasurement({ field: "eggWeight", unit: "g", readings: [{ location: null, value: 60 }] }).status,
    ).toBe("rejected");
  });
});

describe("boundaries and representation slack", () => {
  it("accepts width equal to length and components exactly weighting the egg", () => {
    expect(validateObservationDomain({ eggLength: 45, eggWidth: 45 }).errors).toHaveLength(0);
    expect(validateObservationDomain({ eggWeight: 54, albumenWeight: 30, yolkWeight: 18, shellWeight: 6 }).errors).toHaveLength(0);
  });

  it("does not reject a decimal sum that only differs by binary rounding", () => {
    expect(validateObservationDomain({ eggWeight: 0.3, albumenWeight: 0.1, yolkWeight: 0.2 }).errors).toHaveLength(0);
  });

  it("still rejects a real excess", () => {
    const result = validateObservationDomain({ eggWeight: 54, albumenWeight: 30, yolkWeight: 18, shellWeight: 6.5 });
    expect(result.errors.some((error) => error.code === "component-exceeds-whole-egg")).toBe(true);
  });
});
