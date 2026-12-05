import { describe, expect, it } from "vitest";
import type { FormulationInput, Ingredient, RequirementProfile } from "@/lib/nutrition/types";
import { validateFormulation, inspectWorkerPayload } from "@/lib/nutrition/validation-v2";
import { LEGACY_NUTRIENT_MAP, stampLegacyWorkflow } from "@/lib/nutrition/migration-v2";
import { solveFormulation } from "@/lib/optimization/solver";
import { buildModel } from "@/lib/optimization/model";
import { scientificExportRows } from "@/lib/optimization/export";

const meta = {
  licenseStatus: "OPEN_COMMERCIAL" as const,
  sourceId: "synthetic-fixture",
  sourceUrl: "https://example.invalid/synthetic-fixture",
  analyticalMethod: "synthetic fixture, not feed composition data",
};

function nutrientSet(cp: number): Ingredient["nutrients"] {
  return { me: 3000, cp, ca: 10, avP: 4.5, lys: 12, met: 5, mcy: 9, thr: 8, trp: 2, na: 2, cl: 2 };
}

function ingredient(
  id: string,
  cp: number,
  price: number,
  overrides: Partial<Ingredient> = {},
): Ingredient {
  return {
    id,
    name: { en: id, id },
    category: "energy",
    nutrients: nutrientSet(cp),
    pricePerKg: price,
    currency: "IDR",
    priceAsOf: null,
    minInclusionPct: 0,
    maxInclusionPct: 100,
    sourceRef: "local-user",
    dataQuality: "published",
    verificationStatus: "verified",
    lastVerified: "2026-12-05",
    datasetVersion: "synthetic-v1",
    official: false,
    scientific: { ...meta },
    ...overrides,
  };
}

const A = ingredient("A", 100, 1);
const B = ingredient("B", 500, 2);

function profile(overrides: Partial<RequirementProfile> = {}): RequirementProfile {
  return {
    id: "synthetic-profile",
    species: "broiler",
    phase: "test",
    label: { en: "Synthetic", id: "Sintetis" },
    ageRange: { en: "test", id: "tes" },
    constraints: { me: { min: 2800 }, cp: { min: 200 } },
    sourceRef: "synthetic-fixture",
    sourceDetail: "Synthetic engineering fixture. Never feed composition data.",
    version: "synthetic-v1",
    verificationStatus: "verified",
    notes: { en: "Synthetic", id: "Sintetis" },
    scientific: { ...meta },
    ...overrides,
  };
}

function input(overrides: Partial<FormulationInput> = {}): FormulationInput {
  return {
    name: "Synthetic",
    species: "broiler",
    profileId: "synthetic-profile",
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
    constraints: [
      { nutrientId: "me", enabled: true, min: 2800, max: null, hard: true },
      { nutrientId: "cp", enabled: true, min: 200, max: null, hard: true },
    ],
    manualPct: { A: 75, B: 25 },
    dataPolicy: "production",
    ...overrides,
  };
}

describe("scientific validation pipeline", () => {
  it("accepts a compatible production AMEn scenario and executes the solver", async () => {
    const amen = { nutrientDefinitionsV2: { me: "energy_amen" } };
    const ingredients = [
      ingredient("A", 100, 1, { scientific: { ...meta, ...amen } }),
      ingredient("B", 500, 2, { scientific: { ...meta, ...amen } }),
    ];
    const p = profile({ scientific: { ...meta, ...amen } });
    const result = validateFormulation(input(), ingredients, p);
    expect(result.ok).toBe(true);
    expect(result.eligibleCoefficients).toBe(result.totalCoefficients);
    const solved = await solveFormulation(input(), ingredients, p);
    expect(solved.status).toBe("optimal");
    expect(solved.scientific?.ok).toBe(true);
  });

  it("rejects generic ME when AMEn is required", () => {
    const amen = { nutrientDefinitionsV2: { me: "energy_amen" } };
    const ingredients = [ingredient("A", 100, 1, { scientific: { ...meta, ...amen } })];
    const result = validateFormulation(input(), ingredients, profile());
    expect(result.ok).toBe(false);
    expect(result.errors.some((error) => error.code === "SCIENTIFIC_DEFINITION_MISMATCH")).toBe(true);
  });

  it("rejects total amino acids when SID lysine is required", () => {
    const sid = { nutrientDefinitionsV2: { lys: "lysine_sid" } };
    const p = profile({ scientific: { ...meta, ...sid } });
    const result = validateFormulation(input({ constraints: [{ nutrientId: "lys", enabled: true, min: 10, hard: true }] }), [A, B], p);
    expect(result.errors.some((error) => error.code === "SCIENTIFIC_DEFINITION_MISMATCH")).toBe(true);
  });

  it("rejects AID when SID is required", () => {
    const aid = { nutrientDefinitionsV2: { lys: "lysine_aid" } };
    const sid = { nutrientDefinitionsV2: { lys: "lysine_sid" } };
    const result = validateFormulation(
      input({ constraints: [{ nutrientId: "lys", enabled: true, min: 10, hard: true }] }),
      [ingredient("A", 100, 1, { scientific: { ...meta, ...aid } }), B],
      profile({ scientific: { ...meta, ...sid } }),
    );
    expect(result.errors.some((error) => error.code === "SCIENTIFIC_DEFINITION_MISMATCH")).toBe(true);
  });

  it("rejects total phosphorus when available phosphorus is required", () => {
    const totalP = { nutrientDefinitionsV2: { avP: "phosphorus_total" } };
    const result = validateFormulation(
      input({ constraints: [{ nutrientId: "avP", enabled: true, min: 4, hard: true }] }),
      [ingredient("A", 100, 1, { scientific: { ...meta, ...totalP } }), B],
      profile(),
    );
    expect(result.errors.some((error) => error.code === "SCIENTIFIC_DEFINITION_MISMATCH")).toBe(true);
  });

  it("converts compatible physical units inside the same definition", () => {
    const mj = { nutrientUnitsV2: { me: "MJ/kg" as const } };
    const ingredients = [
      ingredient("A", 100, 1, { nutrients: { ...nutrientSet(100), me: 12.5 }, scientific: { ...meta, ...mj } }),
      B,
    ];
    const result = validateFormulation(input({ dataPolicy: "draft" }), ingredients, profile());
    expect(result.ok).toBe(true);
    expect(result.checks.some((check) => check.status === "UNIT_CONVERSION_REQUIRED")).toBe(true);
  });

  it("converts a valid dry-matter basis and rejects missing dry matter", () => {
    const dry = { nutrientBasesV2: { me: "dry_matter" as const }, dryMatterGPerKg: 880 };
    const ingredients = [
      ingredient("A", 100, 1, { nutrients: { ...nutrientSet(100), me: 3400 }, scientific: { ...meta, ...dry } }),
      B,
    ];
    const ok = validateFormulation(input({ dataPolicy: "draft" }), ingredients, profile());
    expect(ok.ok).toBe(true);
    expect(ok.checks.some((check) => check.status === "BASIS_CONVERSION_REQUIRED")).toBe(true);

    const missing = validateFormulation(
      input({ dataPolicy: "draft" }),
      [ingredient("A", 100, 1, { nutrients: { ...nutrientSet(100), me: 3400 }, scientific: { ...meta, nutrientBasesV2: { me: "dry_matter" } } }), B],
      profile(),
    );
    expect(missing.errors.some((error) => error.code === "MISSING_CONVERSION_DATA")).toBe(true);
  });

  it("rejects a missing active coefficient instead of treating it as zero", () => {
    const ingredients = [
      ingredient("A", 100, 1, { nutrients: { ...nutrientSet(100), cp: null } }),
      B,
    ];
    const result = validateFormulation(input(), ingredients, profile());
    expect(result.errors.some((error) => error.code === "MISSING_NUTRIENT_DATA")).toBe(true);
  });

  it("blocks unverified coefficients and profiles in production, warns in draft", () => {
    const unverified = [ingredient("A", 100, 1, { verificationStatus: "unverified" }), B];
    expect(validateFormulation(input(), unverified, profile()).ok).toBe(false);
    expect(validateFormulation(input({ dataPolicy: "draft" }), unverified, profile()).warnings.length).toBeGreaterThan(0);

    const unverifiedProfile = profile({ verificationStatus: "unverified" });
    expect(validateFormulation(input(), [A, B], unverifiedProfile).ok).toBe(false);
    expect(validateFormulation(input({ dataPolicy: "draft" }), [A, B], unverifiedProfile).errors.length).toBe(0);
  });

  it("blocks unresolved licensing in production", () => {
    const restricted = [ingredient("A", 100, 1, { scientific: { ...meta, licenseStatus: "LICENSE_UNRESOLVED" } }), B];
    expect(validateFormulation(input(), restricted, profile()).ok).toBe(false);
  });

  it("keeps legacy ambiguous ME ambiguous and stamps migration idempotently", () => {
    expect(LEGACY_NUTRIENT_MAP.me.id).toBe("energy_me_unspecified");
    expect(LEGACY_NUTRIENT_MAP.me.status).toBe("AMBIGUOUS");
    const first = stampLegacyWorkflow({ id: "formula-1", schemaVersion: undefined as string | undefined });
    expect(first.migrated).toBe(true);
    const second = stampLegacyWorkflow(first.record);
    expect(second.migrated).toBe(false);
  });

  it("validates worker payloads and blocks unknown nutrient identifiers", () => {
    expect(inspectWorkerPayload({ action: "solve", input: input(), catalogue: [A, B] })).toBeNull();
    const bad = input({ constraints: [{ nutrientId: "bogus" as never, enabled: true, min: 1, hard: true }] });
    expect(inspectWorkerPayload({ action: "solve", input: bad, catalogue: [A, B] })).not.toBeNull();
  });

  it("constructs the model only after validation and blocks invalid models", async () => {
    const amen = { nutrientDefinitionsV2: { me: "energy_amen" } };
    const model = buildModel(input(), [ingredient("A", 100, 1, { scientific: { ...meta, ...amen } }), B], {}, profile());
    expect(model.errors.length).toBeGreaterThan(0);
    expect(model.scientific.ok).toBe(false);
    const solved = await solveFormulation(input(), [ingredient("A", 100, 1, { scientific: { ...meta, ...amen } }), B], profile());
    expect(solved.status).toBe("invalid-model");
    expect(solved.scientific?.errors.length).toBeGreaterThan(0);
  });

  it("runs every optimization mode through the same pipeline", async () => {
    const amen = { nutrientDefinitionsV2: { me: "energy_amen" } };
    const ingredients = [
      ingredient("A", 100, 1, { scientific: { ...meta, ...amen } }),
      ingredient("B", 500, 2, { scientific: { ...meta, ...amen } }),
    ];
    const p = profile({ scientific: { ...meta, ...amen } });
    for (const mode of ["least-cost", "target", "lexicographic", "multi-objective"] as const) {
      const result = await solveFormulation(input({ mode }), ingredients, p);
      expect(result.status).toBe("optimal");
      expect(result.scientific?.ok).toBe(true);
    }
    const manual = await solveFormulation(input({ mode: "manual" }), ingredients, p);
    expect(["feasible", "optimal", "infeasible"]).toContain(manual.status);
    expect(manual.scientific?.mode).toBe("production");
  });

  it("preserves scientific metadata in exports", async () => {
    const solved = await solveFormulation(input(), [A, B], profile());
    const rows = scientificExportRows(solved);
    expect(rows.some((row) => row.field === "nutrientRegistryVersion" && row.value === "2.0.0")).toBe(true);
    expect(rows.some((row) => row.field === "nutrient.cp.canonicalId" && row.value === "crude_protein")).toBe(true);
    expect(rows.some((row) => row.field === "nutrient.cp.basis")).toBe(true);
  });
});
