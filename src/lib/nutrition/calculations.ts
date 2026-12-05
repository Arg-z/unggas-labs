import { NUTRIENT_BY_ID } from "./nutrients";
import { canonicalToDisplay } from "./conversions";
import type {
  CompositionRow,
  ConstraintSetting,
  Ingredient,
  NutrientId,
  NutrientResultRow,
} from "./types";

export interface CompositionLine {
  ingredient: Ingredient;
  pct: number;
}

export function compositionFromPct(
  lines: CompositionLine[],
  priceOf: (ingredientId: string) => number,
): CompositionRow[] {
  return lines.map(({ ingredient, pct }) => {
    const pricePerKg = priceOf(ingredient.id);
    return {
      ingredientId: ingredient.id,
      name: ingredient.name,
      pct,
      kg: pct, // caller converts with batch; pct is used as kg per 100 kg
      pricePerKg,
      cost: (pct / 100) * pricePerKg,
    };
  });
}

export function aggregateNutrient(
  nutrientId: NutrientId,
  lines: CompositionLine[],
): number {
  return lines.reduce((total, line) => {
    const value = line.ingredient.nutrients[nutrientId];
    if (value === null || value === undefined) return total;
    return total + (value * line.pct) / 100;
  }, 0);
}

export function nutrientContributions(
  nutrientId: NutrientId,
  lines: CompositionLine[],
): { ingredientId: string; value: number }[] {
  return lines
    .map((line) => {
      const value = line.ingredient.nutrients[nutrientId];
      if (value === null || value === undefined) return null;
      return { ingredientId: line.ingredient.id, value: (value * line.pct) / 100 };
    })
    .filter((item): item is { ingredientId: string; value: number } => item !== null && item.value > 0)
    .sort((a, b) => b.value - a.value);
}

export function nutrientRows(
  lines: CompositionLine[],
  constraints: ConstraintSetting[],
): NutrientResultRow[] {
  return constraints.map((constraint) => {
    const nutrient = NUTRIENT_BY_ID[constraint.nutrientId];
    const value = aggregateNutrient(constraint.nutrientId, lines);
    const min = constraint.min ?? undefined;
    const max = constraint.max ?? undefined;
    let status: NutrientResultRow["status"] = "not-evaluated";
    if (constraint.enabled && min !== undefined && value < min - 1e-6) status = "below-min";
    else if (constraint.enabled && max !== undefined && value > max + 1e-6) status = "above-max";
    else if (constraint.enabled) status = "within";
    return {
      nutrientId: constraint.nutrientId,
      value,
      unit: nutrient.displayUnit,
      min,
      max,
      target: constraint.target ?? undefined,
      status,
      sourceContribution: nutrientContributions(constraint.nutrientId, lines),
    };
  });
}

export function costPerKg(lines: CompositionLine[], priceOf: (id: string) => number): number {
  return lines.reduce((total, line) => total + (line.pct / 100) * priceOf(line.ingredient.id), 0);
}

export function totalCost(lines: CompositionLine[], priceOf: (id: string) => number, batchKg: number): number {
  return costPerKg(lines, priceOf) * batchKg;
}

export function displayNutrientValue(nutrientId: NutrientId, canonical: number): number {
  return canonicalToDisplay(nutrientId, canonical);
}
