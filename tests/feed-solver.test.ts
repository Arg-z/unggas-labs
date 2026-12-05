import { describe, expect, it } from "vitest";
import type { FormulationInput, Ingredient } from "@/lib/nutrition/types";
import { solveFormulation } from "@/lib/optimization/solver";
import { buildModel } from "@/lib/optimization/model";
import { toLp } from "@/lib/optimization/lp";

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
    name: "Test",
    species: "custom",
    profileId: null,
    batchKg: 100,
    mode: "least-cost",
    selections: [A, B].map((item) => ({ ingredientId: item.id, enabled: true, pricePerKg: item.pricePerKg, minPct: 0, maxPct: 100, fixedPct: null, stockKg: null })),
    constraints: [
      { nutrientId: "cp", enabled: true, min: 200, max: null, hard: true },
    ],
    manualPct: { A: 75, B: 25 },
    ...overrides,
  };
}

describe("LP model", () => {
  it("serializes mass, nutrient and bound rows", () => {
    const model = buildModel(input(), [A, B]);
    const lp = toLp(model);
    expect(lp).toContain("Minimize");
    expect(lp).toContain("= 1");
    expect(lp).toContain(">= 200");
    expect(lp).toContain("0 <= x0 <= 1");
  });

  it("rejects conflicting inclusion bounds", () => {
    const invalid = input({ selections: [{ ingredientId: "A", enabled: true, pricePerKg: 1, minPct: 80, maxPct: 20, fixedPct: null, stockKg: null }] });
    expect(buildModel(invalid, [A, B]).errors.length).toBeGreaterThan(0);
  });
});

describe("HiGHS solver", () => {
  it("finds the known least-cost solution", async () => {
    const result = await solveFormulation(input(), [A, B], null);
    expect(result.status).toBe("optimal");
    expect(result.verification?.passed).toBe(true);
    expect(result.objectivePerKg).toBeCloseTo(1.25, 8);
    const a = result.composition.find((row) => row.ingredientId === "A")?.pct ?? 0;
    const b = result.composition.find((row) => row.ingredientId === "B")?.pct ?? 0;
    expect(a).toBeCloseTo(75, 6);
    expect(b).toBeCloseTo(25, 6);
  });

  it("reports infeasible instead of inventing a ration", async () => {
    const result = await solveFormulation(input({ constraints: [{ nutrientId: "cp", enabled: true, min: 600, hard: true }] }), [A, B], null);
    expect(result.status).toBe("infeasible");
    expect(result.composition).toHaveLength(0);
    expect(result.diagnostics.length).toBeGreaterThan(0);
  });

  it("honours a locked ingredient", async () => {
    const locked = input();
    locked.selections[0] = { ...locked.selections[0], fixedPct: 50 };
    const result = await solveFormulation(locked, [A, B], null);
    expect(result.status).toBe("optimal");
    expect(result.composition.find((row) => row.ingredientId === "A")?.pct).toBeCloseTo(50, 6);
  });

  it("evaluates a manual formula without a solver", async () => {
    const result = await solveFormulation(input({ mode: "manual" }), [A, B], null);
    expect(result.status).toBe("feasible");
    expect(result.objectivePerKg).toBeCloseTo(1.25, 8);
    expect(result.verification?.massBalancePct).toBeCloseTo(100, 8);
  });

  it("rejects a manual formula that does not balance", async () => {
    const result = await solveFormulation(input({ mode: "manual", manualPct: { A: 50, B: 25 } }), [A, B], null);
    expect(result.status).toBe("infeasible");
  });
});

describe("advanced objectives", () => {
  const target = (value: number, hard = false): FormulationInput["constraints"] => [
    { nutrientId: "cp", enabled: true, min: null, max: null, target: value, hard, weight: 1 },
  ];

  it("target mode minimizes deviation from a soft target", async () => {
    const result = await solveFormulation(input({ mode: "target", constraints: target(300) }), [A, B], null);
    expect(result.status).toBe("optimal");
    const cp = result.nutrients.find((row) => row.nutrientId === "cp")?.value ?? 0;
    expect(cp).toBeCloseTo(300, 4);
    expect(result.verification?.passed).toBe(true);
  });

  it("never sacrifices a hard constraint for a soft target", async () => {
    const constraints: FormulationInput["constraints"] = [
      { nutrientId: "cp", enabled: true, min: 200, max: null, target: 50, hard: true, weight: 1 },
    ];
    const result = await solveFormulation(input({ mode: "target", constraints }), [A, B], null);
    expect(result.status).toBe("optimal");
    const cp = result.nutrients.find((row) => row.nutrientId === "cp")?.value ?? 0;
    expect(cp).toBeGreaterThanOrEqual(200 - 1e-6);
  });

  it("lexicographic mode fixes the least-cost optimum before minimizing deviation", async () => {
    const constraints: FormulationInput["constraints"] = [
      { nutrientId: "cp", enabled: true, min: 200, max: null, hard: true, weight: 1 },
      { nutrientId: "cp", enabled: true, min: null, max: null, target: 400, hard: false, weight: 1 },
    ];
    const result = await solveFormulation(input({ mode: "lexicographic", constraints }), [A, B], null);
    expect(result.status).toBe("optimal");
    expect(result.objectivePerKg).toBeCloseTo(1.25, 6);
    const cp = result.nutrients.find((row) => row.nutrientId === "cp")?.value ?? 0;
    expect(cp).toBeCloseTo(200, 4);
    expect(result.stages?.map((stage) => stage.name)).toContain("least-cost");
  });

  it("multi-objective mode trades cost against target deviation", async () => {
    const constraints: FormulationInput["constraints"] = [
      { nutrientId: "cp", enabled: true, min: 200, max: null, hard: true, weight: 1 },
      { nutrientId: "cp", enabled: true, min: null, max: null, target: 400, hard: false, weight: 1 },
    ];
    const result = await solveFormulation(
      input({ mode: "multi-objective", constraints, objective: { costWeight: 1, deviationWeight: 10000 } }),
      [A, B],
      null,
    );
    expect(result.status).toBe("optimal");
    const cp = result.nutrients.find((row) => row.nutrientId === "cp")?.value ?? 0;
    expect(cp).toBeGreaterThan(200);
    expect(cp).toBeLessThanOrEqual(400 + 1e-6);
  });
});
