import type {
  CompositionRow,
  ConstraintSetting,
  DualInfo,
  FormulationInput,
  Ingredient,
  NutrientResultRow,
  RequirementProfile,
  SolveResult,
  SolverStatus,
} from "@/lib/nutrition/types";
import { NUTRIENT_BY_ID } from "@/lib/nutrition/nutrients";
import { canonicalToDisplay } from "@/lib/nutrition/conversions";
import { buildModel, type BuiltModel } from "./model";
import { toLp } from "./lp";
import { verifySolution } from "./verify";

interface HighsColumn {
  Primal?: number;
  Dual?: number;
}

interface HighsRawResult {
  Status: string;
  ObjectiveValue?: number;
  Columns?: Record<string, HighsColumn>;
  Rows?: Record<string, HighsColumn>;
}

interface HighsLike {
  solve(problem: string, options?: Record<string, unknown>): HighsRawResult;
  version?: { string?: string };
}

let highsPromise: Promise<HighsLike> | null = null;

async function getHighs(): Promise<HighsLike> {
  if (!highsPromise) {
    highsPromise = import("highs").then(async (module) => {
      const loader = (module as unknown as { default: () => Promise<HighsLike> }).default;
      return loader();
    });
  }
  return highsPromise;
}

function mapStatus(status: string): SolverStatus {
  const value = status.toLowerCase();
  if (value.includes("optimal")) return "optimal";
  if (value.includes("infeasible")) return "infeasible";
  if (value.includes("unbounded")) return "unbounded";
  if (value.includes("time")) return "time-limit";
  if (value.includes("feasible")) return "feasible";
  return "numerical-error";
}

function manualResult(
  input: FormulationInput,
  catalogue: Ingredient[],
  profile: RequirementProfile | null,
  started: number,
): SolveResult {
  const byId = Object.fromEntries(catalogue.map((ingredient) => [ingredient.id, ingredient]));
  const lines = input.selections
    .filter((selection) => selection.enabled)
    .map((selection) => ({ ingredient: byId[selection.ingredientId], pct: input.manualPct[selection.ingredientId] ?? 0 }))
    .filter((line): line is { ingredient: Ingredient; pct: number } => Boolean(line.ingredient));

  const mass = lines.reduce((total, line) => total + line.pct, 0);
  const composition: CompositionRow[] = lines.map((line) => ({
    ingredientId: line.ingredient.id,
    name: line.ingredient.name,
    pct: line.pct,
    kg: (line.pct / 100) * input.batchKg,
    pricePerKg: byId[line.ingredient.id].pricePerKg,
    cost: (line.pct / 100) * byId[line.ingredient.id].pricePerKg,
  }));
  const costPerKg = composition.reduce((total, row) => total + row.cost, 0);
  const nutrients = nutrientRowsFromLines(lines, input.constraints);
  const violations: string[] = [];
  if (Math.abs(mass - 100) > 1e-6) violations.push(`Manual inclusion sums to ${mass.toFixed(4)}%, not 100%.`);
  for (const row of nutrients) {
    if (row.status === "below-min") violations.push(`${NUTRIENT_BY_ID[row.nutrientId].short} below minimum.`);
    if (row.status === "above-max") violations.push(`${NUTRIENT_BY_ID[row.nutrientId].short} above maximum.`);
  }
  const status: SolverStatus = violations.length === 0 ? "feasible" : "infeasible";
  return {
    status,
    message:
      violations.length === 0
        ? "Manual formula balances to 100% and satisfies the selected constraints."
        : "Manual formula is not a valid least-cost solution; review the violations.",
    objectivePerKg: costPerKg,
    composition,
    nutrients,
    verification: {
      massBalancePct: mass,
      costPerKg,
      costTotal: costPerKg * input.batchKg,
      nutrientViolations: violations.filter((item) => !item.startsWith("Manual inclusion")),
      inclusionViolations: violations.filter((item) => item.startsWith("Manual inclusion")),
      passed: violations.length === 0,
    },
    diagnostics: violations,
    duals: null,
    solver: { name: "manual", version: "1.0.0", wasm: false },
    timingMs: performance.now() - started,
    model: { variables: lines.length, constraints: input.constraints.filter((item) => item.enabled).length, nonZeros: 0 },
    batchKg: input.batchKg,
    input,
  };
}

function nutrientRowsFromLines(
  lines: { ingredient: Ingredient; pct: number }[],
  constraints: ConstraintSetting[],
): NutrientResultRow[] {
  return constraints.map((constraint) => {
    const value = lines.reduce((total, line) => {
      const nutrient = line.ingredient.nutrients[constraint.nutrientId];
      return nutrient === null || nutrient === undefined ? total : total + (nutrient * line.pct) / 100;
    }, 0);
    const min = constraint.min ?? undefined;
    const max = constraint.max ?? undefined;
    let status: NutrientResultRow["status"] = "not-evaluated";
    if (constraint.enabled && min !== undefined && value < min - 1e-6) status = "below-min";
    else if (constraint.enabled && max !== undefined && value > max + 1e-6) status = "above-max";
    else if (constraint.enabled) status = "within";
    return {
      nutrientId: constraint.nutrientId,
      value,
      unit: NUTRIENT_BY_ID[constraint.nutrientId].displayUnit,
      min,
      max,
      target: constraint.target ?? undefined,
      status,
      sourceContribution: lines
        .map((line) => {
          const nutrient = line.ingredient.nutrients[constraint.nutrientId];
          if (nutrient === null || nutrient === undefined) return null;
          return { ingredientId: line.ingredient.id, value: (nutrient * line.pct) / 100 };
        })
        .filter((item): item is { ingredientId: string; value: number } => item !== null && item.value > 0)
        .sort((a, b) => b.value - a.value),
    };
  });
}

async function diagnoseInfeasible(model: BuiltModel, highs: HighsLike): Promise<string[]> {
  const messages: string[] = [];
  const nutrientRows = model.rows.filter((row) => row.kind === "nutrient").slice(0, 12);
  for (const row of nutrientRows) {
    const relaxed: BuiltModel = { ...model, rows: model.rows.filter((item) => item.id !== row.id) };
    try {
      const result = highs.solve(toLp(relaxed), { output_flag: false, presolve: "on", time_limit: 2 });
      if (mapStatus(result.Status) === "optimal") {
        messages.push(`Removing the ${row.label} constraint makes the model feasible; it is part of the conflict.`);
      }
    } catch {
      // Diagnostics must never masquerade as a solution.
    }
  }
  if (messages.length === 0) {
    messages.push(
      "No single nutrient constraint explains the conflict. Check ingredient availability, inclusion bounds and the mass balance.",
    );
  }
  return messages;
}

export async function solveFormulation(
  input: FormulationInput,
  catalogue: Ingredient[],
  profile: RequirementProfile | null,
): Promise<SolveResult> {
  const started = performance.now();
  if (input.mode === "manual") return manualResult(input, catalogue, profile, started);

  const model = buildModel(input, catalogue);
  if (model.errors.length > 0) {
    return {
      status: "invalid-model",
      message: "The model is invalid. Fix the listed input errors before solving.",
      objectivePerKg: null,
      composition: [],
      nutrients: [],
      verification: null,
      diagnostics: model.errors,
      duals: null,
      solver: { name: "HiGHS", version: "unknown", wasm: true },
      timingMs: performance.now() - started,
      model: { variables: model.variables.length, constraints: model.rows.length, nonZeros: 0 },
      batchKg: input.batchKg,
      input,
    };
  }

  let highs: HighsLike;
  try {
    highs = await getHighs();
  } catch {
    return {
      status: "solver-unavailable",
      message: "The HiGHS WebAssembly solver could not be loaded in this browser.",
      objectivePerKg: null,
      composition: [],
      nutrients: [],
      verification: null,
      diagnostics: ["Reload the page or use a modern browser with WebAssembly enabled."],
      duals: null,
      solver: { name: "HiGHS", version: "unavailable", wasm: true },
      timingMs: performance.now() - started,
      model: { variables: model.variables.length, constraints: model.rows.length, nonZeros: 0 },
      batchKg: input.batchKg,
      input,
    };
  }

  let raw: HighsRawResult;
  try {
    raw = highs.solve(toLp(model), {
      output_flag: false,
      presolve: "on",
      solver: "simplex",
      time_limit: 10,
      primal_feasibility_tolerance: 1e-8,
      dual_feasibility_tolerance: 1e-8,
    });
  } catch (error) {
    return {
      status: "numerical-error",
      message: error instanceof Error ? error.message : "The solver rejected the model.",
      objectivePerKg: null,
      composition: [],
      nutrients: [],
      verification: null,
      diagnostics: ["The solver could not parse or solve the generated model."],
      duals: null,
      solver: { name: "HiGHS", version: highs.version?.string ?? "unknown", wasm: true },
      timingMs: performance.now() - started,
      model: { variables: model.variables.length, constraints: model.rows.length, nonZeros: 0 },
      batchKg: input.batchKg,
      input,
    };
  }

  const status = mapStatus(raw.Status);
  const solver = { name: "HiGHS", version: highs.version?.string ?? "unknown", wasm: true };
  if (status !== "optimal") {
    const diagnostics =
      status === "infeasible" ? await diagnoseInfeasible(model, highs) : ["The solver returned no usable primal solution."];
    return {
      status,
      message:
        status === "infeasible"
          ? "The selected nutrient and ingredient constraints cannot be satisfied simultaneously."
          : `Solver status: ${raw.Status}.`,
      objectivePerKg: null,
      composition: [],
      nutrients: [],
      verification: null,
      diagnostics,
      duals: null,
      solver,
      timingMs: performance.now() - started,
      model: { variables: model.variables.length, constraints: model.rows.length, nonZeros: 0 },
      batchKg: input.batchKg,
      input,
    };
  }

  const fractions = model.variables.map((variable) => raw.Columns?.[`x${variable.index}`]?.Primal ?? 0);
  const verification = verifySolution(model, fractions, input.batchKg);
  if (!verification.passed) {
    return {
      status: "numerical-error",
      message: "Solver output failed independent verification and is not shown as a valid formulation.",
      objectivePerKg: verification.costPerKg,
      composition: [],
      nutrients: [],
      verification,
      diagnostics: [...verification.nutrientViolations, ...verification.inclusionViolations],
      duals: null,
      solver,
      timingMs: performance.now() - started,
      model: { variables: model.variables.length, constraints: model.rows.length, nonZeros: 0 },
      batchKg: input.batchKg,
      input,
    };
  }

  const lines = model.variables.map((variable, index) => ({
    ingredient: model.ingredients[index],
    pct: fractions[index] * 100,
  }));
  const composition = lines
    .filter((line) => line.pct > 1e-8)
    .map((line) => ({
      ingredientId: line.ingredient.id,
      name: line.ingredient.name,
      pct: line.pct,
      kg: (line.pct / 100) * input.batchKg,
      pricePerKg: model.variables.find((variable) => variable.ingredientId === line.ingredient.id)?.costPerKg ?? 0,
      cost: (line.pct / 100) * (model.variables.find((variable) => variable.ingredientId === line.ingredient.id)?.costPerKg ?? 0),
    }));
  const nutrients = nutrientRowsFromLines(lines, input.constraints);
  const duals: DualInfo[] = [];
  for (const row of model.rows) {
    const key = row.lower !== null && row.upper !== null && Math.abs(row.lower - row.upper) < 1e-12 ? row.id : `${row.id}_min`;
    const value = raw.Rows?.[key]?.Dual;
    if (typeof value === "number" && Number.isFinite(value)) duals.push({ row: row.label, value });
  }

  return {
    status: "optimal",
    message: "Optimal least-cost formulation found and independently verified.",
    objectivePerKg: verification.costPerKg,
    composition,
    nutrients,
    verification,
    diagnostics: model.warnings,
    duals: duals.length > 0 ? duals : null,
    solver,
    timingMs: performance.now() - started,
    model: { variables: model.variables.length, constraints: model.rows.length, nonZeros: 0 },
    batchKg: input.batchKg,
    input,
  };
}

export function nutrientDisplayValue(nutrientId: keyof typeof NUTRIENT_BY_ID, canonical: number): number {
  return canonicalToDisplay(nutrientId, canonical);
}
