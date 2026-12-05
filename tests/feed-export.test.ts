import { describe, expect, it } from "vitest";
import ExcelJS from "exceljs";
import { buildPdf, buildXlsx } from "@/lib/optimization/export";
import type { SolveResult } from "@/lib/nutrition/types";

const result: SolveResult = {
  status: "optimal",
  message: "test",
  objectivePerKg: 1000,
  composition: [
    { ingredientId: "a", name: { en: "Ingredient A", id: "A" }, pct: 60, kg: 600, pricePerKg: 800, cost: 480 },
    { ingredientId: "b", name: { en: "Ingredient B", id: "B" }, pct: 40, kg: 400, pricePerKg: 1300, cost: 520 },
  ],
  nutrients: [
    { nutrientId: "cp", value: 200, unit: "%", min: 180, max: 250, target: 200, deviation: 0, status: "within", sourceContribution: [] },
    { nutrientId: "me", value: 3000, unit: "kcal/kg", min: 2900, status: "within", sourceContribution: [] },
  ],
  verification: { massBalancePct: 100, costPerKg: 1000, costTotal: 1_000_000, nutrientViolations: [], softDeviations: [], inclusionViolations: [], passed: true },
  diagnostics: [],
  duals: null,
  solver: { name: "HiGHS", version: "test", wasm: true },
  stages: [{ name: "least-cost", status: "optimal", objective: 1000 }],
  timingMs: 12,
  model: { variables: 2, constraints: 2, nonZeros: 4 },
  batchKg: 1000,
  input: {
    name: "Test formulation",
    species: "broiler",
    profileId: "broiler-starter",
    batchKg: 1000,
    mode: "least-cost",
    selections: [],
    constraints: [
      { nutrientId: "cp", enabled: true, min: 180, max: 250, target: 200, hard: true, weight: 1 },
      { nutrientId: "me", enabled: true, min: 2900, max: null, target: null, hard: true, weight: 1 },
    ],
    manualPct: {},
  },
};

describe("native exports", () => {
  it("generates a valid PDF file", async () => {
    const bytes = await buildPdf(result);
    expect(new TextDecoder().decode(bytes.slice(0, 5))).toBe("%PDF-");
    expect(bytes.byteLength).toBeGreaterThan(1000);
  });

  it("generates a valid XLSX with seven worksheets", async () => {
    const bytes = await buildXlsx(result);
    const workbook = new ExcelJS.Workbook();
    await workbook.xlsx.load(Buffer.from(bytes) as unknown as Parameters<typeof workbook.xlsx.load>[0]);
    expect(workbook.worksheets.map((sheet) => sheet.name)).toEqual([
      "Formulation Summary",
      "Ingredient Composition",
      "Nutrient Composition",
      "Ingredient Costs",
      "Nutrient Constraints",
      "Scientific References",
      "Solver Metadata",
    ]);
    expect(workbook.getWorksheet("Ingredient Composition")?.rowCount).toBe(3);
  });
});
