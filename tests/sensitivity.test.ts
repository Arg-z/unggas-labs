import { describe, expect, it } from "vitest";
import { deriveFocusIngredients } from "@/lib/optimization/sensitivity";
import type { Ingredient, SolveResult } from "@/lib/nutrition/types";

const ingredient = (id: string, price: number): Ingredient => ({
  id,
  name: { en: id, id },
  category: "energy",
  nutrients: { me: 3000 },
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
});

const baseline = {
  input: {
    selections: [
      { ingredientId: "cheap", enabled: true, pricePerKg: 1, minPct: 0, maxPct: 100 },
      { ingredientId: "expensive", enabled: true, pricePerKg: 10, minPct: 0, maxPct: 100 },
      { ingredientId: "disabled", enabled: false, pricePerKg: 99, minPct: 0, maxPct: 100 },
    ],
  },
  composition: [
    { ingredientId: "cheap", pct: 80, pricePerKg: 1 },
    { ingredientId: "expensive", pct: 20, pricePerKg: 10 },
    { ingredientId: "disabled", pct: 0, pricePerKg: 99 },
  ],
} as unknown as SolveResult;

describe("sensitivity scenario selection", () => {
  it("derives focus ingredients from baseline cost, not a hardcoded list", () => {
    expect(deriveFocusIngredients(baseline, [ingredient("cheap", 1), ingredient("expensive", 10)], 2)).toEqual(["expensive", "cheap"]);
  });

  it("ignores disabled ingredients and respects the limit", () => {
    expect(deriveFocusIngredients(baseline, [ingredient("cheap", 1)], 1)).toEqual(["expensive"]);
  });
});
