import { describe, expect, it } from "vitest";
import { INGREDIENTS, INGREDIENT_BY_ID } from "@/data/feed/ingredients";
import { REQUIREMENT_PROFILES } from "@/data/feed/requirements";
import { FEED_REFERENCE_BY_ID } from "@/data/feed/references";
import { CORE_CONSTRAINT_NUTRIENTS } from "@/lib/nutrition/nutrients";
import { asFedToDryMatter, dryMatterToAsFed, displayToCanonical, canonicalToDisplay } from "@/lib/nutrition/conversions";

const CORE = CORE_CONSTRAINT_NUTRIENTS;

describe("feed ingredient data", () => {
  it("has unique ids", () => {
    expect(new Set(INGREDIENTS.map((item) => item.id)).size).toBe(INGREDIENTS.length);
  });

  it("has no missing core nutrients", () => {
    for (const ingredient of INGREDIENTS) {
      for (const nutrientId of CORE) {
        expect(ingredient.nutrients[nutrientId], `${ingredient.id}.${nutrientId}`).not.toBeNull();
        expect(ingredient.nutrients[nutrientId], `${ingredient.id}.${nutrientId}`).not.toBeUndefined();
      }
    }
  });

  it("points to a real reference", () => {
    for (const ingredient of INGREDIENTS) {
      expect(FEED_REFERENCE_BY_ID[ingredient.sourceRef], ingredient.id).toBeTruthy();
    }
  });

  it("does not mark secondary data as verified", () => {
    for (const ingredient of INGREDIENTS.filter((item) => item.verificationStatus === "verified")) {
      expect(ingredient.dataQuality).toBe("laboratory");
    }
  });
});

describe("requirement profiles", () => {
  it("has unique ids and valid references", () => {
    expect(new Set(REQUIREMENT_PROFILES.map((item) => item.id)).size).toBe(REQUIREMENT_PROFILES.length);
    for (const profile of REQUIREMENT_PROFILES) {
      expect(FEED_REFERENCE_BY_ID[profile.sourceRef], profile.id).toBeTruthy();
      expect(Object.keys(profile.constraints).length).toBeGreaterThan(0);
    }
  });

  it("does not invent a native chicken profile", () => {
    expect(REQUIREMENT_PROFILES.some((item) => item.species === "native")).toBe(false);
  });
});

describe("unit conversion", () => {
  it("round-trips percent and g/kg", () => {
    expect(displayToCanonical("cp", 20)).toBe(200);
    expect(canonicalToDisplay("cp", 200)).toBe(20);
  });

  it("round-trips dry matter", () => {
    const asFed = 440;
    const dm = asFedToDryMatter(asFed, 880);
    expect(dm).toBeCloseTo(500, 8);
    expect(dryMatterToAsFed(dm, 880)).toBeCloseTo(asFed, 8);
  });

  it("rejects zero dry matter", () => {
    expect(() => asFedToDryMatter(100, 0)).toThrow();
  });
});

describe("catalogue helpers", () => {
  it("resolves every id", () => {
    for (const ingredient of INGREDIENTS) expect(INGREDIENT_BY_ID[ingredient.id]).toBe(ingredient);
  });
});
