import { describe, expect, it } from "vitest";
import { INGREDIENT_SCHEMA_VERSION, parseIngredientsJson } from "@/lib/nutrition/interchange";

function payload(ingredients: unknown[]) {
  return JSON.stringify({
    schemaVersion: INGREDIENT_SCHEMA_VERSION,
    registryVersion: "2.0.0",
    exportedAt: "2026-01-01T00:00:00.000Z",
    ingredients,
  });
}

const ingredient = (id: string) => ({
  id,
  name: { en: id, id },
  category: "energy",
  nutrients: { me: 3000 },
  pricePerKg: 900,
});

describe("ingredient JSON import security", () => {
  it("rejects duplicate identifiers in one payload", () => {
    expect(() => parseIngredientsJson(payload([ingredient("dup"), ingredient("dup")]))).toThrow(/duplicate ID dup/);
  });

  it("accepts unique identifiers and normalizes trust", () => {
    const [parsed] = parseIngredientsJson(payload([ingredient("unique")]));
    expect(parsed.id).toBe("unique");
    expect(parsed.official).toBe(false);
    expect(parsed.verificationStatus).toBe("unverified");
    expect(parsed.scientific?.licenseStatus).toBe("LICENSE_UNRESOLVED");
  });

  it("rejects prototype-pollution keys", () => {
    const malicious = payload([ingredient("safe")]).replace('"nutrients":', '"__proto__":{"x":1},"nutrients":');
    expect(() => parseIngredientsJson(malicious)).toThrow(/forbidden object key/);
  });
});
