import { describe, expect, it } from "vitest";
import {
  FORMULATION_SCHEMA_VERSION,
  INGREDIENT_SCHEMA_VERSION,
  BACKUP_SCHEMA_VERSION,
  parseBackup,
  parseFormulationJson,
  parseIngredientsJson,
  serializeBackup,
  serializeFormulation,
  serializeIngredients,
} from "@/lib/nutrition/interchange";
import type { Ingredient, SolveResult } from "@/lib/nutrition/types";
import type { SavedFormulation } from "@/features/feed-formulation/db";

const ingredient: Ingredient = {
  id: "user-ingredient",
  name: { en: "User ingredient", id: "Bahan pengguna" },
  category: "energy",
  nutrients: { me: 3000, cp: 180, lys: 10 },
  pricePerKg: 1200,
  currency: "IDR",
  priceAsOf: null,
  minInclusionPct: 0,
  maxInclusionPct: 100,
  sourceRef: "local-user",
  dataQuality: "published",
  verificationStatus: "verified",
  lastVerified: "2026-12-01",
  datasetVersion: "user-1",
  official: false,
  scientific: { licenseStatus: "OPEN_COMMERCIAL", sourceUrl: "https://example.invalid/user", nutrientDefinitionsV2: { me: "energy_amen" } },
};

const result = {
  status: "optimal",
  message: "old",
  objectivePerKg: 1,
  composition: [],
  nutrients: [],
  verification: { passed: true },
  diagnostics: [],
  duals: null,
  solver: { name: "test", version: "1", wasm: false },
  timingMs: 1,
  model: { variables: 0, constraints: 0, nonZeros: 0 },
  batchKg: 100,
  input: { name: "x" },
} as unknown as SolveResult;

const formulation: SavedFormulation = {
  id: "formula-1",
  name: "Imported formula",
  createdAt: "2026-01-01T00:00:00.000Z",
  updatedAt: "2026-01-01T00:00:00.000Z",
  input: {
    name: "Imported formula",
    species: "broiler",
    profileId: "p1",
    batchKg: 100,
    mode: "least-cost",
    selections: [],
    constraints: [{ nutrientId: "lys", enabled: true, min: 9, max: null, target: null, hard: true, weight: 1 }],
    manualPct: {},
    dataPolicy: "production",
  },
  result,
};

describe("canonical interchange", () => {
  it("round-trips ingredient scientific content and normalizes trust", () => {
    const parsed = parseIngredientsJson(serializeIngredients([ingredient]));
    expect(parsed).toHaveLength(1);
    expect(parsed[0].nutrients).toEqual(ingredient.nutrients);
    expect(parsed[0].scientific?.nutrientDefinitionsV2).toEqual({ me: "energy_amen" });
    expect(parsed[0].verificationStatus).toBe("unverified");
    expect(parsed[0].official).toBe(false);
    expect(parsed[0].scientific?.licenseStatus).toBe("LICENSE_UNRESOLVED");
    expect(parsed[0].dataQuality).toBe("user");
  });

  it("round-trips a formulation while marking the result historical and untrusted", () => {
    const parsed = parseFormulationJson(serializeFormulation(formulation));
    expect(parsed.id).toBe(formulation.id);
    expect(parsed.name).toBe(formulation.name);
    expect(parsed.input.constraints[0].min).toBe(9);
    expect(parsed.input.dataPolicy).toBe("draft");
    expect(parsed.imported).toBe(true);
    expect(parsed.result.verification).toBeNull();
    expect(parsed.result.message).toContain("Imported historical result");
  });

  it("round-trips permitted backup data and normalizes profiles", () => {
    const text = serializeBackup({
      formulations: [formulation],
      history: [],
      ingredients: [ingredient],
      profiles: [],
      prices: [{ id: "p1", ingredientId: "user-ingredient", price: 1200, currency: "IDR", unit: "kg", date: "2026-01-01", source: "user" }],
    });
    const parsed = parseBackup(text);
    expect(parsed.formulations).toHaveLength(1);
    expect(parsed.ingredients[0].nutrients.cp).toBe(180);
    expect(parsed.prices[0].price).toBe(1200);
  });

  it("rejects invalid, malicious and spoofed interchange data", () => {
    expect(() => parseIngredientsJson(JSON.stringify({ schemaVersion: "wrong", ingredients: [] }))).toThrow(/schema/);
    expect(() => parseIngredientsJson('{"__proto__":{"x":1}}')).toThrow();
    expect(() => parseIngredientsJson(serializeIngredients([{ ...ingredient, nutrients: { me: -1 } }]))).toThrow(/finite/);
    expect(() => parseFormulationJson(JSON.stringify({ schemaVersion: FORMULATION_SCHEMA_VERSION, formulation: { ...formulation, input: { ...formulation.input, constraints: [{ nutrientId: "bogus" }] } } }))).toThrow(/nutrient/);
    const spoof = { ...formulation, input: { ...formulation.input, dataPolicy: "production" as const } };
    expect(parseFormulationJson(serializeFormulation(spoof)).input.dataPolicy).toBe("draft");
    expect(INGREDIENT_SCHEMA_VERSION).toBe("unggaslabs.ingredient/1.0.0");
    expect(BACKUP_SCHEMA_VERSION).toBe("unggaslabs.backup/1.0.0");
  });
});
