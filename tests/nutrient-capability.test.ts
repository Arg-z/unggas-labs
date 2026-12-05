import { describe, expect, it } from "vitest";
import { NUTRIENT_REGISTRY_V2 } from "@/lib/nutrition/registry-v2";
import {
  emptyConstraint,
  emptyProfile,
  legacyForV2,
  selectableDefinitionIds,
  validateCustomProfile,
} from "@/lib/nutrition/profiles";
import { buildModel } from "@/lib/optimization/model";
import type { FormulationInput, Ingredient } from "@/lib/nutrition/types";

function ingredient(id: string, cp: number, price: number): Ingredient {
  return {
    id,
    name: { en: id, id },
    category: "energy",
    nutrients: { me: 3000, cp, ca: 1, avP: 0.5, lys: 5, met: 2, mcy: 4, thr: 5, trp: 1, na: 1, cl: 1 },
    pricePerKg: price,
    currency: "IDR",
    priceAsOf: null,
    minInclusionPct: 0,
    maxInclusionPct: 100,
    sourceRef: "local-user",
    dataQuality: "user",
    verificationStatus: "unverified",
    lastVerified: null,
    datasetVersion: "test",
    official: false,
  };
}

const A = ingredient("A", 100, 1);
const B = ingredient("B", 500, 2);

function input(overrides: Partial<FormulationInput> = {}): FormulationInput {
  return {
    name: "Test",
    species: "custom",
    profileId: null,
    batchKg: 100,
    mode: "least-cost",
    selections: [A, B].map((item) => ({
      ingredientId: item.id,
      enabled: true,
      pricePerKg: item.pricePerKg,
      minPct: 0,
      maxPct: 100,
      fixedPct: null,
      stockKg: null,
    })),
    constraints: [{ nutrientId: "cp", enabled: true, min: 200, max: null, hard: true }],
    manualPct: { A: 75, B: 25 },
    ...overrides,
  };
}

describe("nutrient capability mapping", () => {
  it("keeps the registry at 116 definitions but exposes only 21 canonical solver slots", () => {
    expect(NUTRIENT_REGISTRY_V2).toHaveLength(116);
    expect(selectableDefinitionIds()).toHaveLength(21);
    expect(selectableDefinitionIds()).toContain("energy_me_unspecified");
    expect(selectableDefinitionIds()).not.toContain("energy_amen");
    expect(selectableDefinitionIds()).not.toContain("lysine_sid");
  });

  it("rejects scientifically distinct definitions instead of collapsing them", () => {
    expect(legacyForV2("energy_me_unspecified")).toBe("me");
    expect(legacyForV2("energy_amen")).toBeNull();
    expect(legacyForV2("phosphorus_phytate")).toBeNull();
    expect(legacyForV2("lysine_sid")).toBeNull();
    expect(() => emptyConstraint("energy_amen", 0)).toThrow(/no formulation slot/);
  });

  it("rejects an unsupported active definition in a custom profile", () => {
    const profile = emptyProfile("profile-test");
    profile.name = "Test profile";
    profile.phase = "starter";
    profile.constraints = [
      {
        ...emptyConstraint("energy_me_unspecified", 0),
        nutrientIdV2: "energy_amen",
        min: 2900,
      },
    ];
    const validation = validateCustomProfile(profile);
    expect(validation.valid).toBe(false);
    expect(validation.errors.join(" ")).toMatch(/unsupported nutrient identifier|does not match/);
  });

  it("rejects two constraints that would overwrite the same solver slot", () => {
    const profile = emptyProfile("profile-slot");
    profile.name = "Slot profile";
    profile.phase = "starter";
    profile.constraints = [
      { ...emptyConstraint("lysine_total", 0), min: 10 },
      { ...emptyConstraint("lysine_total", 1), max: 12 },
    ];
    const validation = validateCustomProfile(profile);
    expect(validation.valid).toBe(false);
    expect(validation.errors.join(" ")).toMatch(/duplicate constraint|already uses the lys formulation slot/);
  });
});

describe("hard target-only constraints", () => {
  it("builds an equality row instead of silently dropping the constraint", () => {
    const model = buildModel(
      input({ constraints: [{ nutrientId: "cp", enabled: true, min: null, max: null, target: 210, hard: true }] }),
      [A, B],
    );
    const row = model.rows.find((item) => item.kind === "nutrient" && item.nutrientId === "cp");
    expect(model.errors).toEqual([]);
    expect(row?.lower).toBe(210);
    expect(row?.upper).toBe(210);
  });
});
