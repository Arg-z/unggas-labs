import { describe, expect, it } from "vitest";
import {
  AMINO_ACID_NUTRIENTS,
  ENERGY_NUTRIENTS,
  NUTRIENT_BY_ID_V2,
  NUTRIENT_REGISTRY_V2,
  PHOSPHORUS_NUTRIENTS,
} from "@/lib/nutrition/registry-v2";
import { convertBasis, convertForNutrient, MissingDryMatterError, UnitConversionError } from "@/lib/nutrition/units-v2";
import { checkCompatibility, coefficientEligibility, type NutrientObservationV2 } from "@/lib/nutrition/compatibility";

function observation(overrides: Partial<NutrientObservationV2> = {}): NutrientObservationV2 {
  return {
    nutrientId: "crude_protein",
    value: 200,
    unit: "g/kg",
    basis: "as_fed",
    verificationStatus: "VERIFIED_REFERENCE_TABLE",
    licenseStatus: "OPEN_COMMERCIAL",
    species: "all",
    sourceId: "test-source",
    sourceUrl: "https://example.test/source",
    analyticalMethod: "test method",
    ingredientIdentity: "test ingredient",
    ...overrides,
  };
}

describe("Nutrient Registry V2", () => {
  it("has unique ids and schema version 2.0.0", () => {
    expect(new Set(NUTRIENT_REGISTRY_V2.map((item) => item.id)).size).toBe(NUTRIENT_REGISTRY_V2.length);
    expect(NUTRIENT_REGISTRY_V2.every((item) => item.schemaVersion === "2.0.0")).toBe(true);
  });

  it("keeps energy systems distinct", () => {
    expect(ENERGY_NUTRIENTS.map((item) => item.id)).toEqual(
      expect.arrayContaining(["energy_ame", "energy_amen", "energy_me_unspecified", "energy_tme", "energy_tmen", "energy_net"]),
    );
    expect(NUTRIENT_BY_ID_V2.energy_amen.definition).toContain("corrected to zero nitrogen retention");
  });

  it("supports all amino acid systems and phosphorus systems", () => {
    expect(AMINO_ACID_NUTRIENTS).toHaveLength(75);
    expect(new Set(AMINO_ACID_NUTRIENTS.map((item) => item.system))).toEqual(
      new Set(["total", "aid", "sid", "tid", "digestible_unspecified"]),
    );
    expect(PHOSPHORUS_NUTRIENTS.map((item) => item.id)).toEqual(
      expect.arrayContaining(["phosphorus_total", "phosphorus_available", "phosphorus_nonphytate", "phosphorus_phytate"]),
    );
  });

  it("converts physical units only within the registered definition", () => {
    expect(convertForNutrient("lysine_total", 1, "%", "g/kg")).toBe(10);
    expect(convertForNutrient("energy_me_unspecified", 10, "MJ/kg", "kcal/kg")).toBeCloseTo(2390.05736, 6);
    expect(() => convertForNutrient("lysine_total", 1, "kcal/kg", "g/kg")).toThrow(UnitConversionError);
  });

  it("converts basis only with dry matter and refuses missing dry matter", () => {
    expect(convertBasis(200, "as_fed", "dry_matter", 800)).toBe(250);
    expect(convertBasis(250, "dry_matter", "as_fed", 800)).toBe(200);
    expect(() => convertBasis(200, "as_fed", "dry_matter", null)).toThrow(MissingDryMatterError);
  });
});

describe("Nutrient compatibility engine", () => {
  it("rejects ME and AMEn as equivalent", () => {
    const result = checkCompatibility(
      observation({ nutrientId: "energy_me_unspecified", value: 3000, unit: "kcal/kg" }),
      observation({ nutrientId: "energy_amen", value: 3000, unit: "kcal/kg" }),
    );
    expect(result.status).toBe("SCIENTIFIC_DEFINITION_MISMATCH");
    expect(result.compatible).toBe(false);
  });

  it("rejects AME and AMEn as equivalent", () => {
    const result = checkCompatibility(
      observation({ nutrientId: "energy_ame" }),
      observation({ nutrientId: "energy_amen" }),
    );
    expect(result.status).toBe("SCIENTIFIC_DEFINITION_MISMATCH");
  });

  it("rejects total and SID lysine", () => {
    const result = checkCompatibility(
      observation({ nutrientId: "lysine_total" }),
      observation({ nutrientId: "lysine_sid" }),
    );
    expect(result.status).toBe("SCIENTIFIC_DEFINITION_MISMATCH");
  });

  it("rejects AID and SID lysine", () => {
    const result = checkCompatibility(
      observation({ nutrientId: "lysine_aid" }),
      observation({ nutrientId: "lysine_sid" }),
    );
    expect(result.status).toBe("SCIENTIFIC_DEFINITION_MISMATCH");
  });

  it("rejects unspecified digestibility where SID is required", () => {
    const result = checkCompatibility(
      observation({ nutrientId: "lysine_digestible_unspecified" }),
      observation({ nutrientId: "lysine_sid" }),
    );
    expect(result.status).toBe("SCIENTIFIC_DEFINITION_MISMATCH");
  });

  it("rejects total and available phosphorus", () => {
    const result = checkCompatibility(
      observation({ nutrientId: "phosphorus_total", value: 5 }),
      observation({ nutrientId: "phosphorus_available", value: 2 }),
    );
    expect(result.status).toBe("SCIENTIFIC_DEFINITION_MISMATCH");
  });

  it("allows valid physical unit conversion within one definition", () => {
    const result = checkCompatibility(
      observation({ nutrientId: "energy_metabolizable", value: 2390.05736, unit: "kcal/kg" }),
      observation({ nutrientId: "energy_metabolizable", value: 10, unit: "MJ/kg" }),
    );
    expect(result.status).toBe("UNIT_CONVERSION_REQUIRED");
    expect(result.compatible).toBe(true);
    expect(result.coefficientValue).toBeCloseTo(10, 6);
  });

  it("allows basis conversion with dry matter", () => {
    const result = checkCompatibility(
      observation({ value: 200, basis: "as_fed" }),
      observation({ value: 250, basis: "dry_matter" }),
      { dryMatterGPerKg: 800 },
    );
    expect(result.status).toBe("BASIS_CONVERSION_REQUIRED");
    expect(result.compatible).toBe(true);
  });

  it("rejects basis conversion without dry matter", () => {
    const result = checkCompatibility(
      observation({ basis: "as_fed" }),
      observation({ basis: "dry_matter" }),
    );
    expect(result.status).toBe("MISSING_CONVERSION_DATA");
  });

  it("rejects missing nutrient data", () => {
    const result = checkCompatibility(observation({ value: null }), observation());
    expect(result.status).toBe("MISSING_NUTRIENT_DATA");
  });

  it("rejects species mismatch", () => {
    const result = checkCompatibility(observation({ species: ["layer"] }), observation({ species: "all" }), {
      species: "broiler",
    });
    expect(result.status).toBe("SPECIES_MISMATCH");
  });

  it("rejects unverified, license-unresolved and license-restricted data", () => {
    expect(checkCompatibility(observation({ verificationStatus: "UNVERIFIED" }), observation()).status).toBe("UNVERIFIED_DATA");
    expect(checkCompatibility(observation({ licenseStatus: "LICENSE_UNRESOLVED" }), observation()).status).toBe("LICENSE_UNRESOLVED");
    expect(checkCompatibility(observation({ licenseStatus: "OPEN_NONCOMMERCIAL" }), observation()).status).toBe("LICENSE_RESTRICTED");
  });

  it("returns COMPATIBLE only when every check passes", () => {
    const result = checkCompatibility(observation(), observation());
    expect(result.status).toBe("COMPATIBLE");
    expect(result.compatible).toBe(true);
  });

  it("applies coefficient-level eligibility separately from numerical verification", () => {
    expect(coefficientEligibility(observation()).eligible).toBe(true);
    expect(coefficientEligibility(observation({ verificationStatus: "USER_PROVIDED" })).eligible).toBe(false);
    expect(coefficientEligibility(observation({ verificationStatus: "UNVERIFIED" })).eligible).toBe(false);
    expect(coefficientEligibility(observation({ licenseStatus: "LICENSE_UNRESOLVED" })).eligible).toBe(false);
    expect(coefficientEligibility(observation({ sourceUrl: undefined })).eligible).toBe(false);
    expect(coefficientEligibility(observation({ nutrientId: "energy_me_unspecified" })).eligible).toBe(false);
  });
});
