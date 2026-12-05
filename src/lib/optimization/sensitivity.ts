import type { FormulationInput, Ingredient, RequirementProfile, SolveResult } from "@/lib/nutrition/types";
import { solveFormulation } from "@/lib/optimization/solver";

export interface SensitivityScenario {
  label: string;
  priceChangePct: number;
  scope: string;
  status: SolveResult["status"];
  costPerKg: number | null;
  deltaPerKg: number | null;
  changes: { ingredientId: string; fromPct: number; toPct: number; deltaPct: number }[];
  message: string;
}

export interface SensitivityReport {
  baseline: SolveResult;
  scenarios: SensitivityScenario[];
  note: string;
}

const PRICE_CHANGES = [-20, -10, 10, 20];
const FOCUS_IDS = ["maize-yellow", "soybean-meal-48", "fish-meal-65"];

function shiftPrices(input: FormulationInput, ids: Set<string>, pct: number): FormulationInput {
  return {
    ...input,
    selections: input.selections.map((selection) =>
      ids.has(selection.ingredientId)
        ? { ...selection, pricePerKg: selection.pricePerKg * (1 + pct / 100) }
        : selection,
    ),
  };
}

function compositionMap(result: SolveResult): Map<string, number> {
  return new Map(result.composition.map((row) => [row.ingredientId, row.pct]));
}

export async function runSensitivity(
  input: FormulationInput,
  catalogue: Ingredient[],
  profile: RequirementProfile | null,
): Promise<SensitivityReport> {
  const baseline = await solveFormulation(input, catalogue, profile);
  if (baseline.status !== "optimal") {
    return {
      baseline,
      scenarios: [],
      note: "Sensitivity requires a verified optimal baseline. The current model is not optimal.",
    };
  }
  const scenarios: SensitivityScenario[] = [];
  const enabled = new Set(input.selections.filter((selection) => selection.enabled).map((selection) => selection.ingredientId));

  const run = async (label: string, scope: string, ids: Set<string>, pct: number) => {
    const scenarioInput = shiftPrices(input, ids, pct);
    const result = await solveFormulation(scenarioInput, catalogue, profile);
    const baseMap = compositionMap(baseline);
    const nextMap = compositionMap(result);
    const changes = [...new Set([...baseMap.keys(), ...nextMap.keys()])]
      .map((ingredientId) => {
        const fromPct = baseMap.get(ingredientId) ?? 0;
        const toPct = nextMap.get(ingredientId) ?? 0;
        return { ingredientId, fromPct, toPct, deltaPct: toPct - fromPct };
      })
      .filter((item) => Math.abs(item.deltaPct) > 0.01)
      .sort((a, b) => Math.abs(b.deltaPct) - Math.abs(a.deltaPct));
    scenarios.push({
      label,
      priceChangePct: pct,
      scope,
      status: result.status,
      costPerKg: result.objectivePerKg,
      deltaPerKg:
        result.objectivePerKg === null || baseline.objectivePerKg === null
          ? null
          : result.objectivePerKg - baseline.objectivePerKg,
      changes,
      message: result.message,
    });
  };

  for (const pct of PRICE_CHANGES) {
    await run(`${pct > 0 ? "+" : ""}${pct}% all selected ingredients`, "all", enabled, pct);
  }
  for (const ingredientId of FOCUS_IDS) {
    if (!enabled.has(ingredientId)) continue;
    const name = catalogue.find((item) => item.id === ingredientId)?.name.en ?? ingredientId;
    for (const pct of [-10, 10]) {
      await run(`${pct > 0 ? "+" : ""}${pct}% ${name}`, ingredientId, new Set([ingredientId]), pct);
    }
  }

  return {
    baseline,
    scenarios,
    note: "Scenario analysis re-solves the same model with changed prices. Cost changes are linear in this model. Shadow prices, when shown, are local dual values from the simplex solution, not a guarantee of the next formulation.",
  };
}
