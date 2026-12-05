import { describe, expect, it } from "vitest";
import { FORMULATION_SCHEMA_VERSION, parseFormulationJson } from "@/lib/nutrition/interchange";

const legacy = {
  schemaVersion: FORMULATION_SCHEMA_VERSION,
  registryVersion: "2.0.0",
  exportedAt: "2026-01-01T00:00:00.000Z",
  formulation: {
    id: "legacy-form",
    name: "Legacy formula",
    createdAt: "2025-01-01T00:00:00.000Z",
    updatedAt: "2025-01-01T00:00:00.000Z",
    input: {
      name: "Legacy formula",
      species: "broiler",
      profileId: null,
      batchKg: 100,
      mode: "least-cost",
      selections: [],
      constraints: [],
      manualPct: {},
      dataPolicy: "production",
    },
    result: {
      status: "optimal",
      message: "old",
      composition: [],
      nutrients: [],
      verification: { passed: true },
      input: { name: "partial legacy result input" },
    },
  },
};

describe("historical result trust", () => {
  it("imports a legacy result without granting verification or production policy", () => {
    const parsed = parseFormulationJson(JSON.stringify(legacy));
    expect(parsed.input.dataPolicy).toBe("draft");
    expect(parsed.result.verification).toBeNull();
    expect(parsed.result.scientific).toBeNull();
    expect(parsed.result.message).toContain("Imported historical result");
  });
});
