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
import { formatScientificError, validateFormulation } from "@/lib/nutrition/validation-v2";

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

const SOLVER_OPTIONS = {
  output_flag: false,
  presolve: "on",
  solver: "simplex",
  time_limit: 10,
  primal_feasibility_tolerance: 1e-8,
  dual_feasibility_tolerance: 1e-8,
} as const;

function nutrientRowsFromLines(
  lines: { ingredient: Ingredient; pct: number }[],
  constraints: ConstraintSetting[],
  normalized: Record<string, number>,
): NutrientResultRow[] {
  return constraints.map((constraint) => {
    const value = lines.reduce((total, line) => {
      const nutrient = normalized[`${line.ingredient.id}:${constraint.nutrientId}`] ?? line.ingredient.nutrients[constraint.nutrientId];
      return nutrient === null || nutrient === undefined ? total : total + (nutrient * line.pct) / 100;
    }, 0);
    const min = constraint.min ?? undefined;
    const max = constraint.max ?? undefined;
    const target = constraint.target ?? undefined;
    let status: NutrientResultRow["status"] = "not-evaluated";
    if (constraint.enabled && min !== undefined && value < min - 1e-6) status = "below-min";
    else if (constraint.enabled && max !== undefined && value > max + 1e-6) status = "above-max";
    else if (constraint.enabled && (min !== undefined || max !== undefined || target !== undefined)) status = "within";
    return {
      nutrientId: constraint.nutrientId,
      value,
      unit: NUTRIENT_BY_ID[constraint.nutrientId].displayUnit,
      min,
      max,
      target,
      deviation: target === undefined ? undefined : value - target,
      status,
      sourceContribution: lines
        .map((line) => {
          const nutrient = normalized[`${line.ingredient.id}:${constraint.nutrientId}`] ?? line.ingredient.nutrients[constraint.nutrientId];
          if (nutrient === null || nutrient === undefined) return null;
          return { ingredientId: line.ingredient.id, value: (nutrient * line.pct) / 100 };
        })
        .filter((item): item is { ingredientId: string; value: number } => item !== null && item.value > 0)
        .sort((a, b) => b.value - a.value),
    };
  });
}

function manualResult(
  input: FormulationInput,
  catalogue: Ingredient[],
  profile: RequirementProfile | null,
  started: number,
): SolveResult {
  const scientific = validateFormulation(input, catalogue, profile);
  if (!scientific.ok) {
    return {
      status: "invalid-model",
      message: "Scientific validation blocked the manual formulation.",
      objectivePerKg: null,
      composition: [],
      nutrients: [],
      verification: null,
      diagnostics: scientific.errors.map(formatScientificError),
      duals: null,
      solver: { name: "manual", version: "1.0.0", wasm: false },
      stages: [{ name: "scientific-validation", status: "invalid-model", objective: null }],
      timingMs: performance.now() - started,
      model: { variables: 0, constraints: 0, nonZeros: 0 },
      batchKg: input.batchKg,
      input,
      scientific,
    };
  }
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
    sourceRef: line.ingredient.sourceRef,
    verificationStatus: line.ingredient.verificationStatus,
    licenseStatus: line.ingredient.scientific?.licenseStatus,
    scientificDefinitions: line.ingredient.scientific?.nutrientDefinitionsV2,
  }));
  const costPerKg = composition.reduce((total, row) => total + row.cost, 0);
  const nutrients = nutrientRowsFromLines(lines, input.constraints, scientific.normalized);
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
        ? "Manual formula balances to 100% and satisfies the selected hard constraints."
        : "Manual formula is not a valid least-cost solution; review the violations.",
    objectivePerKg: costPerKg,
    composition,
    nutrients,
    verification: {
      massBalancePct: mass,
      costPerKg,
      costTotal: costPerKg * input.batchKg,
      nutrientViolations: violations.filter((item) => !item.startsWith("Manual inclusion")),
      softDeviations: [],
      inclusionViolations: violations.filter((item) => item.startsWith("Manual inclusion")),
      passed: violations.length === 0,
    },
    diagnostics: violations,
    duals: null,
    solver: { name: "manual", version: "1.0.0", wasm: false },
    stages: [{ name: "manual-evaluation", status, objective: costPerKg }],
    timingMs: performance.now() - started,
    model: { variables: lines.length, constraints: input.constraints.filter((item) => item.enabled).length, nonZeros: 0 },
    batchKg: input.batchKg,
    input,
    scientific,
  };
}

async function diagnoseInfeasible(model: BuiltModel, highs: HighsLike): Promise<string[]> {
  const messages: string[] = [];
  const nutrientRows = model.rows.filter((row) => row.kind === "nutrient").slice(0, 12);
  for (const row of nutrientRows) {
    const relaxed: BuiltModel = { ...model, rows: model.rows.filter((item) => item.id !== row.id) };
    try {
      const result = highs.solve(toLp(relaxed), SOLVER_OPTIONS);
      if (mapStatus(result.Status) === "optimal") {
        messages.push(`Removing the ${row.label} constraint makes the model feasible; it is part of the conflict.`);
      }
    } catch {
      // Never turn a diagnostic failure into a solution.
    }
  }
  if (messages.length === 0) {
    messages.push("No single nutrient constraint explains the conflict. Check ingredient availability, inclusion bounds and the mass balance.");
  }
  return messages;
}

function failure(
  status: SolverStatus,
  message: string,
  diagnostics: string[],
  solver: SolveResult["solver"],
  model: BuiltModel,
  started: number,
  input: FormulationInput,
  stages?: SolveResult["stages"],
): SolveResult {
  return {
    status,
    message,
    objectivePerKg: null,
    composition: [],
    nutrients: [],
    verification: null,
    diagnostics,
    duals: null,
    solver,
    stages,
    timingMs: performance.now() - started,
    model: { variables: model.variables.length, constraints: model.rows.length, nonZeros: 0 },
    batchKg: input.batchKg,
    input,
    scientific: model.scientific,
  };
}

export async function solveFormulation(
  input: FormulationInput,
  catalogue: Ingredient[],
  profile: RequirementProfile | null,
): Promise<SolveResult> {
  const started = performance.now();
  if (input.mode === "manual") return manualResult(input, catalogue, profile, started);

  const costModel = buildModel(input, catalogue, { lexStage: "cost" }, profile);
  if (costModel.errors.length > 0) {
    return failure("invalid-model", "The model is invalid. Fix the listed input errors before solving.", costModel.errors, { name: "HiGHS", version: "unknown", wasm: true }, costModel, started, input);
  }

  let highs: HighsLike;
  try {
    highs = await getHighs();
  } catch {
    return failure("solver-unavailable", "The HiGHS WebAssembly solver could not be loaded in this browser.", ["Reload the page or use a modern browser with WebAssembly enabled."], { name: "HiGHS", version: "unavailable", wasm: true }, costModel, started, input);
  }
  const solver = { name: "HiGHS", version: highs.version?.string ?? "unknown", wasm: true };
  const stages: NonNullable<SolveResult["stages"]> = [];
  let model = costModel;
  let raw: HighsRawResult;

  if (input.mode === "lexicographic") {
    try {
      raw = highs.solve(toLp(costModel), SOLVER_OPTIONS);
    } catch (error) {
      return failure("numerical-error", error instanceof Error ? error.message : "The solver rejected the model.", ["The solver could not parse or solve the generated model."], solver, costModel, started, input);
    }
    const costStatus = mapStatus(raw.Status);
    stages.push({ name: "least-cost", status: costStatus, objective: raw.ObjectiveValue ?? null });
    if (costStatus !== "optimal") {
      const diagnostics = costStatus === "infeasible" ? await diagnoseInfeasible(costModel, highs) : ["The least-cost stage returned no usable primal solution."];
      return failure(costStatus, "The hard constraints are infeasible before target deviation minimization.", diagnostics, solver, costModel, started, input, stages);
    }
    const costOptimum = raw.ObjectiveValue ?? 0;
    const cap = costOptimum + 1e-8 * Math.max(1, Math.abs(costOptimum));
    model = buildModel(input, catalogue, { lexStage: "deviation", costCap: cap }, profile);
    if (model.errors.length > 0) {
      return failure("invalid-model", "The target-deviation stage is invalid.", model.errors, solver, model, started, input, stages);
    }
    try {
      raw = highs.solve(toLp(model), SOLVER_OPTIONS);
    } catch (error) {
      return failure("numerical-error", error instanceof Error ? error.message : "The solver rejected the target model.", ["The solver could not parse or solve the generated model."], solver, model, started, input, stages);
    }
  } else {
    try {
      raw = highs.solve(toLp(costModel), SOLVER_OPTIONS);
    } catch (error) {
      return failure("numerical-error", error instanceof Error ? error.message : "The solver rejected the model.", ["The solver could not parse or solve the generated model."], solver, costModel, started, input);
    }
  }

  const status = mapStatus(raw.Status);
  stages.push({
    name: input.mode === "target" ? "target-deviation" : input.mode === "multi-objective" ? "weighted-objective" : input.mode,
    status,
    objective: raw.ObjectiveValue ?? null,
  });
  if (status !== "optimal") {
    const diagnostics = status === "infeasible" ? await diagnoseInfeasible(model, highs) : ["The solver returned no usable primal solution."];
    return failure(status, status === "infeasible" ? "The selected nutrient and ingredient constraints cannot be satisfied simultaneously." : `Solver status: ${raw.Status}.`, diagnostics, solver, model, started, input, stages);
  }

  const values = model.variables.map((variable) => raw.Columns?.[`x${variable.index}`]?.Primal ?? 0);
  const verification = verifySolution(model, values, input.batchKg);
  if (!verification.passed) {
    return {
      ...failure("numerical-error", "Solver output failed independent verification and is not shown as a valid formulation.", [...verification.nutrientViolations, ...verification.inclusionViolations], solver, model, started, input, stages),
      objectivePerKg: verification.costPerKg,
      verification,
    };
  }

  const lines = model.ingredientVariables.map((variable) => ({
    ingredient: model.ingredients[variable.index],
    pct: values[variable.index] * 100,
  }));
  const composition = lines
    .filter((line) => line.pct > 1e-8)
    .map((line) => {
      const variable = model.ingredientVariables.find((item) => item.ingredientId === line.ingredient.id);
      const price = variable?.pricePerKg ?? 0;
      return {
        ingredientId: line.ingredient.id,
        name: line.ingredient.name,
        pct: line.pct,
        kg: (line.pct / 100) * input.batchKg,
        pricePerKg: price,
        cost: (line.pct / 100) * price,
        sourceRef: line.ingredient.sourceRef,
        verificationStatus: line.ingredient.verificationStatus,
        licenseStatus: line.ingredient.scientific?.licenseStatus,
        scientificDefinitions: line.ingredient.scientific?.nutrientDefinitionsV2,
      };
    });
  const nutrients = nutrientRowsFromLines(lines, input.constraints, model.scientific.normalized);
  const duals: DualInfo[] = [];
  for (const row of model.rows) {
    const keys = row.lower !== null && row.upper !== null && Math.abs(row.lower - row.upper) < 1e-12 ? [row.id] : [`${row.id}_min`, `${row.id}_max`];
    for (const key of keys) {
      const value = raw.Rows?.[key]?.Dual;
      if (typeof value === "number" && Number.isFinite(value)) duals.push({ row: row.label, value });
    }
  }

  return {
    status: "optimal",
    message:
      input.mode === "target"
        ? "Target-deviation optimum found with hard constraints enforced and independently verified."
        : input.mode === "lexicographic"
          ? "Lexicographic result: least-cost optimum fixed, then target deviations minimized."
          : input.mode === "multi-objective"
            ? "Weighted cost/deviation optimum found and independently verified."
            : "Optimal least-cost formulation found and independently verified.",
    objectivePerKg: verification.costPerKg,
    composition,
    nutrients,
    verification,
    diagnostics: model.warnings,
    duals: duals.length > 0 ? duals : null,
    solver,
    stages,
    timingMs: performance.now() - started,
    model: {
      variables: model.variables.length,
      constraints: model.rows.length,
      nonZeros: model.rows.reduce((total, row) => total + row.coefficients.filter((value) => Math.abs(value) > 1e-12).length, 0),
    },
    batchKg: input.batchKg,
    input,
    scientific: model.scientific,
  };
}

export function nutrientDisplayValue(nutrientId: keyof typeof NUTRIENT_BY_ID, canonical: number): number {
  return canonicalToDisplay(nutrientId, canonical);
}
