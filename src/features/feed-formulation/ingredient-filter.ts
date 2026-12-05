import type { Ingredient, IngredientCategory } from "@/lib/nutrition/types";

export type IngredientSort = "name" | "price" | "status";

export interface IngredientFilterOptions {
  query: string;
  category: IngredientCategory | "all";
  status: "all" | "verified" | "unverified";
  sort: IngredientSort;
}

export function filterIngredients(items: Ingredient[], options: IngredientFilterOptions): Ingredient[] {
  const needle = options.query.trim().toLowerCase();
  return items
    .filter((item) => options.category === "all" || item.category === options.category)
    .filter((item) => {
      if (options.status === "all") return true;
      const verified = item.verificationStatus !== "unverified";
      return options.status === "verified" ? verified : !verified;
    })
    .filter((item) => !needle || `${item.name.en} ${item.name.id} ${item.id}`.toLowerCase().includes(needle))
    .sort((a, b) => {
      if (options.sort === "price") return a.pricePerKg - b.pricePerKg;
      if (options.sort === "status") return a.verificationStatus.localeCompare(b.verificationStatus);
      return a.name.en.localeCompare(b.name.en);
    });
}
