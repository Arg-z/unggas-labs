import { describe, expect, it } from "vitest";
import { filterIngredients } from "@/features/feed-formulation/ingredient-filter";
import type { Ingredient } from "@/lib/nutrition/types";

function ingredient(id: string, name: string, category: Ingredient["category"], price: number, verified: boolean): Ingredient {
  return {
    id,
    name: { en: name, id: name },
    category,
    nutrients: { me: 3000 },
    pricePerKg: price,
    currency: "IDR",
    priceAsOf: null,
    minInclusionPct: 0,
    maxInclusionPct: 100,
    sourceRef: "local-user",
    dataQuality: "user",
    verificationStatus: verified ? "verified" : "unverified",
    lastVerified: null,
    datasetVersion: "test",
    official: false,
  };
}

const items = [
  ingredient("maize", "Maize", "energy", 5000, false),
  ingredient("soy", "Soybean meal", "plant-protein", 9000, true),
  ingredient("fish", "Fish meal", "animal-protein", 15000, true),
];

describe("ingredient directory filtering", () => {
  it("combines query, category and scientific status filters", () => {
    expect(filterIngredients(items, { query: "soy", category: "all", status: "all", sort: "name" }).map((item) => item.id)).toEqual(["soy"]);
    expect(filterIngredients(items, { query: "", category: "plant-protein", status: "verified", sort: "name" }).map((item) => item.id)).toEqual(["soy"]);
    expect(filterIngredients(items, { query: "", category: "all", status: "unverified", sort: "name" }).map((item) => item.id)).toEqual(["maize"]);
  });

  it("sorts by price and name without mutating the input", () => {
    expect(filterIngredients(items, { query: "", category: "all", status: "all", sort: "price" }).map((item) => item.id)).toEqual(["maize", "soy", "fish"]);
    expect(items.map((item) => item.id)).toEqual(["maize", "soy", "fish"]);
  });
});
