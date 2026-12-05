import { describe, expect, it } from "vitest";
import { solveFormulation } from "@/lib/optimization/solver";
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
    name: "Analytical case",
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
    constraints: [{ nutrientId: "cp", enabled: true, min: 200, max: null, hard: true, weight: 1 }],
    manualPct: { A: 75, B: 25 },
    ...overrides,
  };
}

function pct(result: Awaited<ReturnType<typeof solveFormulation>>, id: string): number {
  return result.composition.find((row) => row.ingredientId === id)?.pct ?? 0;
}

describe("independent analytical verification", () => {
  it("least-cost blend: 75% A + 25% B meets 200 g/kg CP at 1.25/kg", async () => {
    const result = await solveFormulation(input(), [A, B], null);
    expect(result.status).toBe("optimal");
    expect(result.objectivePerKg).toBeCloseTo(1.25, 8);
    expect(pct(result, "A")).toBeCloseTo(75, 6);
    expect(pct(result, "B")).toBeCloseTo(25, 6);
    expect(result.verification?.passed).toBe(true);
  });

  it("inclusion maximum permits only the 5% B needed to meet 120 g/kg CP", async () => {
    const selections = input().selections.map((selection) => selection.ingredientId === "B" ? { ...selection, maxPct: 10 } : selection);
    const result = await solveFormulation(input({ selections, constraints: [{ nutrientId: "cp", enabled: true, min: 120, max: null, hard: true, weight: 1 }] }), [A, B], null);
    expect(result.status).toBe("optimal");
    expect(pct(result, "B")).toBeCloseTo(5, 6);
    expect(result.objectivePerKg).toBeCloseTo(1.05, 8);
  });

  it("hard target equality fixes CP at 210 g/kg", async () => {
    const result = await solveFormulation(input({ constraints: [{ nutrientId: "cp", enabled: true, min: null, max: null, target: 210, hard: true, weight: 1 }] }), [A, B], null);
    expect(result.status).toBe("optimal");
    expect(pct(result, "B")).toBeCloseTo(27.5, 6);
    expect(result.objectivePerKg).toBeCloseTo(1.275, 8);
    const cp = result.nutrients.find((row) => row.nutrientId === "cp");
    expect(cp?.value).toBeCloseTo(210, 4);
  });

  it("manual formulation computes cost without re-optimising", async () => {
    const result = await solveFormulation(input({ mode: "manual" }), [A, B], null);
    expect(result.status).toBe("feasible");
    expect(result.objectivePerKg).toBeCloseTo(1.25, 8);
    expect(result.verification?.massBalancePct).toBeCloseTo(100, 6);
  });

  it("infeasible CP requirement is reported, not silently solved", async () => {
    const result = await solveFormulation(input({ constraints: [{ nutrientId: "cp", enabled: true, min: 600, max: null, hard: true, weight: 1 }] }), [A, B], null);
    expect(result.status).toBe("infeasible");
    expect(result.objectivePerKg).toBeNull();
  });

  it("batch scaling multiplies per-kg cost by batch mass", async () => {
    const result = await solveFormulation(input({ batchKg: 1000 }), [A, B], null);
    expect(result.verification?.costTotal).toBeCloseTo((result.objectivePerKg ?? 0) * 1000, 6);
  });

  it("minimum inclusion constraints are respected", async () => {
    const selections = input().selections.map((selection) => ({ ...selection, minPct: 40 }));
    const result = await solveFormulation(input({ selections }), [A, B], null);
    expect(result.status).toBe("optimal");
    expect(pct(result, "A")).toBeGreaterThanOrEqual(39.999);
    expect(pct(result, "B")).toBeGreaterThanOrEqual(39.999);
  });

  it("impossible minimum-inclusion totals are rejected before solving", async () => {
    const selections = input().selections.map((selection) => ({ ...selection, minPct: 60 }));
    const result = await solveFormulation(input({ selections }), [A, B], null);
    expect(result.status).toBe("invalid-model");
    expect(result.diagnostics.join(" ").toLowerCase()).toContain("minimum");
  });
});
