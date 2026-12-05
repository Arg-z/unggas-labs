import type {
  ConstraintSetting,
  FormulationInput,
  Ingredient,
  IngredientSelection,
  NutrientId,
  RequirementProfile,
} from "@/lib/nutrition/types";
import { NUTRIENT_BY_ID } from "@/lib/nutrition/nutrients";

export interface LpVariable {
  index: number;
  ingredientId: string;
  name: string;
  costPerKg: number;
  lowerFraction: number;
  upperFraction: number;
  minPct: number;
  maxPct: number;
  fixedPct: number | null;
}

export interface LpRow {
  id: string;
  label: string;
  kind: "mass" | "nutrient" | "manual";
  nutrientId?: NutrientId;
  coefficients: number[];
  lower: number | null;
  upper: number | null;
}

export interface BuiltModel {
  input: FormulationInput;
  ingredients: Ingredient[];
  variables: LpVariable[];
  rows: LpRow[];
  warnings: string[];
  errors: string[];
  profile: RequirementProfile | null;
}

const EPS = 1e-9;

export function isFiniteNonNegative(value: unknown): value is number {
  return typeof value === "number" && Number.isFinite(value) && value >= 0;
}

export function validateSelection(
  selection: IngredientSelection,
  ingredient: Ingredient,
  batchKg: number,
): string[] {
  const errors: string[] = [];
  if (!isFiniteNonNegative(selection.pricePerKg)) {
    errors.push(`${ingredient.name.en}: price must be a finite, non-negative number.`);
  }
  if (!Number.isFinite(selection.minPct) || selection.minPct < 0 || selection.minPct > 100) {
    errors.push(`${ingredient.name.en}: minimum inclusion must be between 0 and 100%.`);
  }
  if (!Number.isFinite(selection.maxPct) || selection.maxPct < 0 || selection.maxPct > 100) {
    errors.push(`${ingredient.name.en}: maximum inclusion must be between 0 and 100%.`);
  }
  if (selection.minPct > selection.maxPct + EPS) {
    errors.push(`${ingredient.name.en}: minimum inclusion exceeds maximum inclusion.`);
  }
  if (selection.fixedPct !== null && selection.fixedPct !== undefined) {
    if (!Number.isFinite(selection.fixedPct) || selection.fixedPct < 0 || selection.fixedPct > 100) {
      errors.push(`${ingredient.name.en}: fixed inclusion must be between 0 and 100%.`);
    } else if (
      selection.fixedPct < selection.minPct - EPS ||
      selection.fixedPct > selection.maxPct + EPS
    ) {
      errors.push(`${ingredient.name.en}: fixed inclusion is outside the minimum/maximum inclusion.`);
    }
  }
  if (selection.stockKg !== null && selection.stockKg !== undefined) {
    if (!isFiniteNonNegative(selection.stockKg)) {
      errors.push(`${ingredient.name.en}: stock must be a finite, non-negative mass.`);
    } else if (batchKg > 0 && selection.stockKg / batchKg < selection.minPct / 100 - EPS) {
      errors.push(`${ingredient.name.en}: stock is below the minimum inclusion for this batch.`);
    }
  }
  return errors;
}

export function buildModel(input: FormulationInput, catalogue: Ingredient[]): BuiltModel {
  const warnings: string[] = [];
  const errors: string[] = [];
  const byId = Object.fromEntries(catalogue.map((ingredient) => [ingredient.id, ingredient]));

  if (!input.name.trim()) errors.push("Formulation name is required.");
  if (!Number.isFinite(input.batchKg) || input.batchKg <= 0) {
    errors.push("Batch weight must be a finite, positive mass.");
  }

  const enabled = input.selections.filter((selection) => selection.enabled);
  if (enabled.length === 0) errors.push("Select at least one ingredient.");

  const seen = new Set<string>();
  const ingredients: Ingredient[] = [];
  const variables: LpVariable[] = [];
  const selected: IngredientSelection[] = [];

  for (const selection of enabled) {
    if (seen.has(selection.ingredientId)) {
      errors.push(`Ingredient ${selection.ingredientId} is selected twice.`);
      continue;
    }
    seen.add(selection.ingredientId);
    const ingredient = byId[selection.ingredientId];
    if (!ingredient) {
      errors.push(`Ingredient ${selection.ingredientId} is not in the ingredient catalogue.`);
      continue;
    }
    errors.push(...validateSelection(selection, ingredient, input.batchKg));
    if (ingredient.verificationStatus === "unverified") {
      warnings.push(`${ingredient.name.en}: nutrient data are unverified.`);
    }

    let maxPct = selection.maxPct;
    if (selection.stockKg !== null && selection.stockKg !== undefined && input.batchKg > 0) {
      maxPct = Math.min(maxPct, (selection.stockKg / input.batchKg) * 100);
    }
    const fixed = selection.fixedPct ?? null;
    const lowerPct = fixed ?? selection.minPct;
    const upperPct = fixed ?? maxPct;
    if (lowerPct > upperPct + EPS) {
      errors.push(
        `${ingredient.name.en}: available stock or fixed inclusion makes the lower bound exceed the upper bound.`,
      );
    }

    variables.push({
      index: variables.length,
      ingredientId: ingredient.id,
      name: ingredient.name.en,
      costPerKg: selection.pricePerKg,
      lowerFraction: lowerPct / 100,
      upperFraction: upperPct / 100,
      minPct: selection.minPct,
      maxPct,
      fixedPct: fixed,
    });
    ingredients.push(ingredient);
    selected.push({ ...selection, maxPct });
  }

  const rows: LpRow[] = [];
  const coefficients = variables.map(() => 1);
  rows.push({
    id: "mass",
    label: "Mass balance (Σxᵢ = 1)",
    kind: "mass",
    coefficients,
    lower: 1,
    upper: 1,
  });

  const minSum = variables.reduce((total, variable) => total + variable.lowerFraction, 0);
  const maxSum = variables.reduce((total, variable) => total + variable.upperFraction, 0);
  if (minSum > 1 + EPS) {
    errors.push("Minimum inclusion constraints sum to more than 100% of the batch.");
  }
  if (maxSum < 1 - EPS) {
    errors.push("Maximum inclusion constraints cannot reach 100% of the batch.");
  }

  for (const constraint of input.constraints) {
    if (!constraint.enabled) continue;
    if (!constraint.hard) {
      warnings.push(
        `${NUTRIENT_BY_ID[constraint.nutrientId].short}: soft constraints are not supported in least-cost mode and were ignored.`,
      );
      continue;
    }
    const min = constraint.min ?? null;
    const max = constraint.max ?? null;
    if (min === null && max === null) continue;
    if (min !== null && (!Number.isFinite(min) || min < 0)) {
      errors.push(`${NUTRIENT_BY_ID[constraint.nutrientId].short}: minimum must be finite and non-negative.`);
    }
    if (max !== null && (!Number.isFinite(max) || max < 0)) {
      errors.push(`${NUTRIENT_BY_ID[constraint.nutrientId].short}: maximum must be finite and non-negative.`);
    }
    if (min !== null && max !== null && min > max + EPS) {
      errors.push(`${NUTRIENT_BY_ID[constraint.nutrientId].short}: minimum exceeds maximum.`);
    }

    const rowCoefficients: number[] = [];
    for (let index = 0; index < variables.length; index += 1) {
      const value = ingredients[index].nutrients[constraint.nutrientId];
      if (value === null || value === undefined) {
        errors.push(
          `${ingredients[index].name.en}: no ${NUTRIENT_BY_ID[constraint.nutrientId].short} value. Disable the ingredient or remove the constraint.`,
        );
        rowCoefficients.push(0);
      } else {
        rowCoefficients.push(value);
      }
    }
    rows.push({
      id: `${constraint.nutrientId}_${rows.length}`,
      label: NUTRIENT_BY_ID[constraint.nutrientId].label.en,
      kind: "nutrient",
      nutrientId: constraint.nutrientId,
      coefficients: rowCoefficients,
      lower: min,
      upper: max,
    });
  }

  return {
    input: { ...input, selections: selected },
    ingredients,
    variables,
    rows,
    warnings,
    errors,
    profile: null,
  };
}

export function buildModelFromProfile(
  input: FormulationInput,
  catalogue: Ingredient[],
  profile: RequirementProfile | null,
): BuiltModel {
  const model = buildModel(input, catalogue);
  return { ...model, profile };
}

export function defaultConstraintsForProfile(profile: RequirementProfile | null): ConstraintSetting[] {
  return (Object.keys(NUTRIENT_BY_ID) as NutrientId[]).map((nutrientId) => {
    const constraint = profile?.constraints[nutrientId];
    return {
      nutrientId,
      enabled: Boolean(constraint),
      min: constraint?.min ?? null,
      max: constraint?.max ?? null,
      target: constraint?.target ?? null,
      hard: true,
    };
  });
}
