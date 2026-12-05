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
  method: "scenario-reoptimization";
  limitations: string[];
  note: string;
}

const PRICE_CHANGES = [-20, -10, 10, 20];

/**
 * Selects the ingredients with the largest cost contribution in the baseline.
 * Scenario analysis is data-driven; no ingredient list is hardcoded.
 */
export function deriveFocusIngredients(baseline: SolveResult, catalogue: Ingredient[], limit = 3): string[] {
  const enabled = new Set(baseline.input.selections.filter((selection) => selection.enabled).map((selection) => selection.ingredientId));
  const priceById = new Map(catalogue.map((ingredient) => [ingredient.id, ingredient.pricePerKg]));
  return baseline.composition
    .filter((row) => enabled.has(row.ingredientId))
    .map((row) => ({ id: row.ingredientId, cost: (row.pct / 100) * (priceById.get(row.ingredientId) ?? row.pricePerKg) }))
    .sort((a, b) => b.cost - a.cost)
    .slice(0, limit)
    .map((row) => row.id);
}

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
      method: "scenario-reoptimization",
      limitations: ["Sensitivity requires an optimal baseline."],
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
  for (const ingredientId of deriveFocusIngredients(baseline, catalogue)) {
    if (!enabled.has(ingredientId)) continue;
    const name = catalogue.find((item) => item.id === ingredientId)?.name.en ?? ingredientId;
    for (const pct of [-10, 10]) {
      await run(`${pct > 0 ? "+" : ""}${pct}% ${name}`, ingredientId, new Set([ingredientId]), pct);
    }
  }

  return {
    baseline,
    scenarios,
    method: "scenario-reoptimization",
    limitations: [
      "Each scenario re-solves the full optimization model with changed prices; results are not LP duals or allowable ranges.",
      "No shadow prices, reduced costs or ranging information are fabricated or reported.",
      "Scenario results apply only to the selected ingredient set and constraints.",
    ],
    note: "Scenario re-optimization: each row re-solves the same model with the stated price change. These are not LP shadow prices, reduced costs or allowable ranges, and they do not guarantee the next formulation.",
  };
}
