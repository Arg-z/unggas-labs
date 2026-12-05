import { describe, expect, it } from "vitest";
import {
  emptyConstraint,
  emptyProfile,
  parseProfileJson,
  profileFromRequirement,
  profileToFormulationInput,
  serializeProfile,
  toRequirementProfile,
  validateCustomProfile,
  type CustomProfile,
} from "@/lib/nutrition/profiles";
import { REQUIREMENT_PROFILES } from "@/data/feed/requirements";
import { createDefaultInput } from "@/features/feed-formulation/defaults";

function validProfile(): CustomProfile {
  const profile = emptyProfile("profile-test");
  profile.name = "Test profile";
  profile.phase = "starter";
  profile.constraints = [emptyConstraint("lysine_total", 0)];
  profile.constraints[0].min = 9;
  profile.constraints[0].sourceRef = "user analysis";
  return profile;
}

describe("custom nutrient profiles", () => {
  it("validates a scientifically structured user profile", () => {
    const result = validateCustomProfile(validProfile());
    expect(result.valid).toBe(true);
    expect(result.errors).toEqual([]);
  });

  it("rejects invalid numbers, conflicts, duplicates and incompatible definitions", () => {
    const profile = validProfile();
    profile.constraints[0].min = Number.NaN;
    expect(validateCustomProfile(profile).errors.some((error) => error.includes("minimum"))).toBe(true);

    profile.constraints[0].min = 12;
    profile.constraints[0].max = 10;
    expect(validateCustomProfile(profile).errors.some((error) => error.includes("minimum exceeds maximum"))).toBe(true);

    profile.constraints.push(emptyConstraint("lysine_total", 1));
    expect(validateCustomProfile(profile).errors.some((error) => error.includes("duplicate"))).toBe(true);

    const incompatible = validProfile();
    incompatible.constraints[0].nutrientId = "met";
    expect(validateCustomProfile(incompatible).errors.some((error) => error.includes("formulation slot"))).toBe(true);

    const badWeight = validProfile();
    badWeight.constraints[0].target = 10;
    badWeight.constraints[0].weight = 0;
    expect(validateCustomProfile(badWeight).errors.some((error) => error.includes("weight"))).toBe(true);

    const badAge = validProfile();
    badAge.ageMin = 10;
    badAge.ageMax = 5;
    expect(validateCustomProfile(badAge).errors.some((error) => error.includes("age"))).toBe(true);
  });

  it("serializes and parses canonical JSON without losing scientific content", () => {
    const profile = validProfile();
    const parsed = parseProfileJson(serializeProfile(profile));
    expect(parsed.id).toBe(profile.id);
    expect(parsed.constraints).toHaveLength(1);
    expect(parsed.constraints[0].nutrientIdV2).toBe("lysine_total");
    expect(parsed.constraints[0].min).toBe(9);
    expect(parsed.constraints[0].unit).toBe("g/kg");
    expect(parsed.constraints[0].basis).toBe("as_fed");
    expect(parsed.verificationStatus).toBe("USER_PROVIDED");
    expect(parsed.productionEligible).toBe(false);
  });

  it("does not trust imported verification, licensing or production eligibility claims", () => {
    const raw = JSON.parse(serializeProfile(validProfile()));
    raw.verificationStatus = "VERIFIED_PRIMARY";
    raw.licenseStatus = "OPEN_COMMERCIAL";
    raw.productionEligible = true;
    const parsed = parseProfileJson(JSON.stringify(raw));
    expect(parsed.verificationStatus).toBe("USER_PROVIDED");
    expect(parsed.licenseStatus).toBe("LICENSE_UNRESOLVED");
    expect(parsed.productionEligible).toBe(false);
  });

  it("rejects malicious or structurally invalid JSON", () => {
    expect(() => parseProfileJson('{"__proto__":{"polluted":true}}')).toThrow();
    expect(() => parseProfileJson('{"schemaVersion":"9.0.0","constraints":[]}')).toThrow(/schema/);
    expect(() => parseProfileJson('{"schemaVersion":"1.0.0","constraints":[{"nutrientIdV2":"bogus"}],"name":"x"}')).toThrow(/nutrient/i);
    expect(() => parseProfileJson('{"schemaVersion":"1.0.0","constraints":[{"nutrientIdV2":"lysine_total","min":-1}],"name":"x"}')).toThrow();
    expect(() => parseProfileJson(JSON.stringify({ schemaVersion: "1.0.0", constraints: [], name: "<script>alert(1)</script>" }))).toThrow(/script/);
  });

  it("converts to a USER_PROVIDED requirement profile and formulation constraints", () => {
    const profile = validProfile();
    profile.constraints[0].max = 12;
    profile.constraints[0].target = 10;
    profile.constraints[0].hard = false;
    profile.constraints[0].weight = 2;
    const requirement = toRequirementProfile(profile);
    expect(requirement.verificationStatus).toBe("unverified");
    expect(requirement.scientific?.licenseStatus).toBe("LICENSE_UNRESOLVED");
    expect(requirement.id).toBe(profile.id);
    expect(requirement.constraints.lys?.min).toBe(9);
    const input = profileToFormulationInput(profile, createDefaultInput());
    const lys = input.constraints.find((item) => item.nutrientId === "lys");
    expect(lys?.enabled).toBe(true);
    expect(lys?.max).toBe(12);
    expect(lys?.target).toBe(10);
    expect(lys?.hard).toBe(false);
    expect(lys?.weight).toBe(2);
  });

  it("copies an official profile without inheriting verification", () => {
    const copy = profileFromRequirement(REQUIREMENT_PROFILES[0]);
    expect(copy.verificationStatus).toBe("USER_PROVIDED");
    expect(copy.productionEligible).toBe(false);
    expect(copy.constraints.length).toBeGreaterThan(0);
    expect(copy.name).toContain("copy");
  });

  it("keeps a formulation constraint snapshot independent of later profile edits", () => {
    const profile = validProfile();
    const snapshot = profileToFormulationInput(profile, createDefaultInput());
    const saved = JSON.parse(JSON.stringify(snapshot));
    profile.name = "Edited later";
    profile.constraints[0].min = 99;
    profile.constraints[0].max = 100;
    expect(saved.constraints.find((item: { nutrientId: string }) => item.nutrientId === "lys").min).toBe(9);
    expect(saved.profileId).toBe("profile-test");
  });
});
