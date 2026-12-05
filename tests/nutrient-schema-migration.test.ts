import { mkdirSync, writeFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { INGREDIENTS } from "@/data/feed/ingredients";
import { REQUIREMENT_PROFILES } from "@/data/feed/requirements";
import { migrateLegacyDataset } from "@/lib/nutrition/migration-v2";

describe("legacy nutrient schema migration", () => {
  it("maps the 402 legacy records with auditable ambiguity and no production promotion", () => {
    const migration = migrateLegacyDataset(INGREDIENTS, REQUIREMENT_PROFILES);
    expect(migration.schemaVersion).toBe("2.0.0");
    expect(migration.summary.totalRecords).toBe(402);
    expect(migration.summary.ingredientRecords).toBe(270);
    expect(migration.summary.profileRecords).toBe(132);
    expect(migration.summary.mapped).toBe(372);
    expect(migration.summary.ambiguous).toBe(30);
    expect(migration.summary.unmapped).toBe(0);
    expect(migration.summary.productionEligible).toBe(0);
    expect(migration.records.every((record) => record.productionEligible === false)).toBe(true);
    expect(migration.records.find((record) => record.legacyNutrientId === "me")?.nutrientIdV2).toBe(
      "energy_me_unspecified",
    );
    expect(migration.records.find((record) => record.legacyNutrientId === "lys")?.nutrientIdV2).toBe(
      "lysine_total",
    );
    expect(migration.records.find((record) => record.legacyNutrientId === "avP")?.nutrientIdV2).toBe(
      "phosphorus_available",
    );
    expect(migration.records.some((record) => record.legacyValue !== null)).toBe(true);
    mkdirSync("research/feed-formulation", { recursive: true });
    writeFileSync(
      "research/feed-formulation/NUTRIENT_SCHEMA_MIGRATION.json",
      `${JSON.stringify(migration, null, 2)}\n`,
      "utf8",
    );
  });
});
