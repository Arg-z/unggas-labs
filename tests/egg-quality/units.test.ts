import { describe, expect, it } from "vitest";
import {
  CANONICAL_UNITS,
  EGG_UNITS,
  KGF_TO_NEWTON_FACTOR,
  RECORDED_UNITS,
  UNIT_DEFINITIONS,
  canonicalUnitFor,
  conversionRecord,
  convert,
  dimensionOf,
  isCanonicalUnit,
  isStorageUnit,
  parseNumberInput,
  requireCanonicalUnit,
  toCanonical,
  unitDefinition,
} from "@/lib/egg-quality/units";

describe("canonical units (A3)", () => {
  it("fixes exactly the registry canonical units", () => {
    expect([...CANONICAL_UNITS]).toEqual(["g", "mm", "cm3", "cm2", "g/cm3", "N"]);
    expect([...RECORDED_UNITS]).toEqual(["degC"]);
    expect(new Set(EGG_UNITS).size).toBe(EGG_UNITS.length);
    for (const unit of EGG_UNITS) {
      expect(UNIT_DEFINITIONS[unit].unit).toBe(unit);
    }
  });

  it("maps every unit to one dimension and one canonical unit", () => {
    expect(canonicalUnitFor("kg")).toBe("g");
    expect(canonicalUnitFor("cm")).toBe("mm");
    expect(canonicalUnitFor("mm3")).toBe("cm3");
    expect(canonicalUnitFor("g/L")).toBe("g/cm3");
    expect(canonicalUnitFor("kgf")).toBe("N");
    expect(dimensionOf("degC")).toBe("temperature");
    expect(canonicalUnitFor("lb")).toBeNull();
    expect(unitDefinition("  cm  ")?.unit).toBe("cm");
  });

  it("stores only canonical units and refuses input units at the storage boundary", () => {
    expect(isCanonicalUnit("g")).toBe(true);
    expect(isCanonicalUnit("kg")).toBe(false);
    expect(isStorageUnit("g")).toBe(true);
    expect(isStorageUnit("degC")).toBe(true);
    expect(isStorageUnit("kgf")).toBe(false);
    expect(isStorageUnit("g/L")).toBe(false);
    expect(requireCanonicalUnit("mm")).toBe("mm");
    expect(() => requireCanonicalUnit("cm")).toThrow(/not canonical/);
  });
});

describe("documented conversions", () => {
  it("converts kg to g, cm to mm and mm3 to cm3", () => {
    const mass = toCanonical(2.5, "kg");
    expect(mass.status).toBe("ok");
    if (mass.status !== "ok") return;
    expect(mass.value).toBe(2500);
    expect(mass.toUnit).toBe("g");
    expect(mass.factor).toBe(1000);

    const length = toCanonical(1.2, "cm");
    expect(length.status === "ok" && length.value).toBeCloseTo(12, 12);
    expect(length.status === "ok" && length.toUnit).toBe("mm");

    const volume = toCanonical(1000, "mm3");
    expect(volume.status === "ok" && volume.value).toBe(1);
    expect(volume.status === "ok" && volume.toUnit).toBe("cm3");

    const density = toCanonical(1071, "g/L");
    expect(density.status === "ok" && density.value).toBeCloseTo(1.071, 12);
  });

  it("refuses kgf to N without an explicit election, then applies 9.80665", () => {
    const refused = toCanonical(40, "kgf");
    expect(refused.status).toBe("rejected");
    if (refused.status !== "rejected") return;
    expect(refused.code).toBe("election-required");

    const elected = toCanonical(40, "kgf", { electKgfConversion: true });
    expect(elected.status).toBe("ok");
    if (elected.status !== "ok") return;
    expect(elected.toUnit).toBe("N");
    expect(elected.elected).toBe(true);
    expect(elected.factor).toBe(KGF_TO_NEWTON_FACTOR);
    expect(elected.value).toBeCloseTo(392.266, 10);
  });

  it("round-trips every unit through its canonical unit", () => {
    const values = [0.5, 1, 2.5, 10, 57, 1000];
    for (const unit of EGG_UNITS) {
      const canonical = unitDefinition(unit)?.canonicalUnit;
      expect(canonical).toBeDefined();
      if (!canonical) continue;
      for (const value of values) {
        const forward = convert(value, unit, canonical, { electKgfConversion: true });
        expect(forward.status).toBe("ok");
        if (forward.status !== "ok") continue;
        expect(Number.isFinite(forward.value)).toBe(true);
        const back = convert(forward.value, canonical, unit);
        expect(back.status).toBe("ok");
        if (back.status !== "ok") continue;
        expect(back.value).toBeCloseTo(value, 9);
      }
    }
  });
});

describe("missing is missing, invalid is rejected", () => {
  it("returns missing for blank input and never zero", () => {
    for (const blank of [null, undefined, "", "   "]) {
      const outcome = toCanonical(blank, "g");
      expect(outcome.status).toBe("missing");
      expect(outcome.status === "ok").toBe(false);
    }
  });

  it("rejects text that is not a plain decimal number", () => {
    for (const bad of ["abc", "1,5", "12 g", "1e", "--2"]) {
      const parsed = parseNumberInput(bad);
      expect(parsed.status).toBe("rejected");
    }
    for (const nonFinite of [Number.NaN, Number.POSITIVE_INFINITY, Number.NEGATIVE_INFINITY]) {
      const parsed = parseNumberInput(nonFinite);
      expect(parsed.status === "rejected" && parsed.code).toBe("non-finite");
    }
  });

  it("parses zero and negative numbers as real values", () => {
    expect(parseNumberInput("0")).toEqual({ status: "value", value: 0 });
    expect(parseNumberInput(-3)).toEqual({ status: "value", value: -3 });
    expect(parseNumberInput(" 2.5 ")).toEqual({ status: "value", value: 2.5 });
    expect(parseNumberInput("1e3")).toEqual({ status: "value", value: 1000 });
  });

  it("rejects unsupported units and dimension mismatches by code", () => {
    const unsupported = convert(1, "lb", "g");
    expect(unsupported.status === "rejected" && unsupported.code).toBe("unsupported-unit");
    const mismatch = convert(1, "g", "mm");
    expect(mismatch.status === "rejected" && mismatch.code).toBe("dimension-mismatch");
    const unknownTarget = convert(1, "g", "stone");
    expect(unknownTarget.status === "rejected" && unknownTarget.code).toBe("unsupported-unit");
  });

  it("never produces NaN or Infinity", () => {
    for (const unit of EGG_UNITS) {
      for (const value of [0, 1e308, 1e-308, -5]) {
        const outcome = toCanonical(value, unit, { electKgfConversion: true });
        if (outcome.status === "ok") expect(Number.isFinite(outcome.value)).toBe(true);
        else expect(outcome.status === "missing" || outcome.status === "rejected").toBe(true);
      }
    }
  });
});

describe("recorded conversions", () => {
  it("records factor and election, and returns null when nothing converted", () => {
    const converted = conversionRecord(toCanonical(40, "kgf", { electKgfConversion: true }));
    expect(converted).toEqual({
      fromUnit: "kgf",
      toUnit: "N",
      factor: KGF_TO_NEWTON_FACTOR,
      elected: true,
      status: "converted",
    });

    const identity = conversionRecord(toCanonical(60, "g"));
    expect(identity?.status).toBe("identity");
    expect(identity?.factor).toBe(1);

    expect(conversionRecord(toCanonical(60, "lb"))).toBeNull();
    expect(conversionRecord({ status: "missing", fromUnit: "g", toUnit: "g" })).toBeNull();
  });
});
