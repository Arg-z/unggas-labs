import { mkdirSync, writeFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { INGREDIENTS } from "@/data/feed/ingredients";
import { REQUIREMENT_PROFILES } from "@/data/feed/requirements";
import { NUTRIENT_BY_ID } from "@/lib/nutrition/nutrients";
import type { NutrientId } from "@/lib/nutrition/types";

const OUT = "research/feed-formulation/dataset-inventory.json";

describe("research dataset inventory", () => {
  it("inventories every ingredient and profile nutrient record", () => {
    const ingredients = INGREDIENTS.map((ingredient) => {
      const records = (Object.entries(ingredient.nutrients) as [NutrientId, number | null][]).map(
        ([nutrientId, value]) => ({
          record_id: `${ingredient.id}:${nutrientId}`,
          ingredient_id: ingredient.id,
          ingredient_name: ingredient.name.en,
          nutrient_id: nutrientId,
          value,
          unit: NUTRIENT_BY_ID[nutrientId]?.canonicalUnit ?? "unknown",
          basis: "as-fed",
          source_ref: ingredient.sourceRef,
          verification_status: ingredient.verificationStatus,
          production_eligible: false,
          missing_provenance: [
            "no per-nutrient source table/page/row identifier",
            "no verified license/redistribution status",
          ],
        }),
      );
      return {
        ingredient_id: ingredient.id,
        name: ingredient.name.en,
        category: ingredient.category,
        source_ref: ingredient.sourceRef,
        verification_status: ingredient.verificationStatus,
        nutrient_records: records.length,
        non_null_records: records.filter((record) => record.value !== null).length,
        null_records: records.filter((record) => record.value === null).length,
        records,
      };
    });

    const profiles = REQUIREMENT_PROFILES.map((profile) => {
      const records = Object.entries(profile.constraints).map(([nutrientId, constraint]) => ({
        record_id: `${profile.id}:${nutrientId}`,
        profile_id: profile.id,
        profile_label: profile.label.en,
        species: profile.species,
        phase: profile.phase,
        nutrient_id: nutrientId,
        min: constraint.min ?? null,
        max: constraint.max ?? null,
        target: constraint.target ?? null,
        unit: NUTRIENT_BY_ID[nutrientId as NutrientId]?.canonicalUnit ?? "unknown",
        basis: "as-fed",
        source_ref: profile.sourceRef,
        verification_status: profile.verificationStatus,
        production_eligible: false,
        missing_provenance: [
          "NRC 1994 is a historical reference, not a modern commercial strain target",
          "no per-record page/table identifier",
        ],
      }));
      return {
        profile_id: profile.id,
        label: profile.label.en,
        species: profile.species,
        phase: profile.phase,
        source_ref: profile.sourceRef,
        verification_status: profile.verificationStatus,
        constraint_records: records.length,
        records,
      };
    });

    const ingredientRecords = ingredients.reduce((sum, item) => sum + item.nutrient_records, 0);
    const profileRecords = profiles.reduce((sum, item) => sum + item.constraint_records, 0);
    const inventory = {
      generated_at: new Date().toISOString(),
      dataset_version: "app-dataset-0.2.0",
      note: "Inventory of application data. All records remain non-production-eligible pending per-nutrient provenance and license verification.",
      summary: {
        ingredients: ingredients.length,
        ingredient_nutrient_records: ingredientRecords,
        profiles: profiles.length,
        profile_constraint_records: profileRecords,
        total_records: ingredientRecords + profileRecords,
      },
      ingredients,
      profiles,
    };

    mkdirSync("research/feed-formulation", { recursive: true });
    writeFileSync(OUT, `${JSON.stringify(inventory, null, 2)}\n`, "utf8");
    expect(ingredientRecords).toBeGreaterThan(0);
    expect(profileRecords).toBeGreaterThan(0);
  });
});
