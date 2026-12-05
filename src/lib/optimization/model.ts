import type {
  ConstraintSetting,
  FormulationInput,
  Ingredient,
  IngredientSelection,
  NutrientId,
  RequirementProfile,
  ScientificValidationResult,
} from "@/lib/nutrition/types";
import { NUTRIENT_BY_ID } from "@/lib/nutrition/nutrients";
import { formatScientificError, validateFormulation } from "@/lib/nutrition/validation-v2";

export interface LpVariable {
  index: number;
  role: "ingredient" | "deviation";
  ingredientId?: string;
  name: string;
  /** Objective coefficient after mode weighting. */
  costPerKg: number;
  /** Actual ingredient price, used for cost reporting and the cost cap. */
  pricePerKg: number;
  lowerFraction: number;
  upperFraction: number;
  minPct: number;
  maxPct: number;
  fixedPct: number | null;
  nutrientId?: NutrientId;
  target?: number;
  scale?: number;
}

export interface LpRow {
  id: string;
  label: string;
  kind: "mass" | "nutrient" | "soft" | "cost-cap";
  nutrientId?: NutrientId;
  coefficients: number[];
  lower: number | null;
  upper: number | null;
}

export interface BuildOptions {
  lexStage?: "cost" | "deviation";
  costCap?: number | null;
}

export interface BuiltModel {
  input: FormulationInput;
  ingredients: Ingredient[];
  variables: LpVariable[];
  ingredientVariables: LpVariable[];
  rows: LpRow[];
  warnings: string[];
  errors: string[];
  profile: RequirementProfile | null;
  scientific: ScientificValidationResult;
  objective: { costWeight: number; deviationWeight: number; costNormalizer: number };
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

export function buildModel(
  input: FormulationInput,
  catalogue: Ingredient[],
  options: BuildOptions = {},
  profile: RequirementProfile | null = null,
): BuiltModel {
  const warnings: string[] = [];
  const errors: string[] = [];
  const byId = Object.fromEntries(catalogue.map((ingredient) => [ingredient.id, ingredient]));

  if (!input.name.trim()) errors.push("Formulation name is required.");
  if (!Number.isFinite(input.batchKg) || input.batchKg <= 0) {
    errors.push("Batch weight must be a finite, positive mass.");
  }

  const scientific = validateFormulation(input, catalogue, profile);
  for (const error of scientific.errors) errors.push(formatScientificError(error));
  for (const warning of scientific.warnings) warnings.push(warning);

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
    if (ingredient.verificationStatus !== "verified") {
      warnings.push(`${ingredient.name.en}: nutrient data are ${ingredient.verificationStatus}; formulation is not production-validated data.`);
      if (input.dataPolicy === "production") {
        errors.push(`${ingredient.name.en}: production policy requires verified ingredient data, but status is ${ingredient.verificationStatus}.`);
      }
    }

    let maxPct = selection.maxPct;
    if (selection.stockKg !== null && selection.stockKg !== undefined && input.batchKg > 0) {
      maxPct = Math.min(maxPct, (selection.stockKg / input.batchKg) * 100);
    }
    const fixed = selection.fixedPct ?? null;
    const lowerPct = fixed ?? selection.minPct;
    const upperPct = fixed ?? maxPct;
    if (lowerPct > upperPct + EPS) {
      errors.push(`${ingredient.name.en}: stock or fixed inclusion makes the lower bound exceed the upper bound.`);
    }

    variables.push({
      index: variables.length,
      role: "ingredient",
      ingredientId: ingredient.id,
      name: ingredient.name.en,
      costPerKg: selection.pricePerKg,
      pricePerKg: selection.pricePerKg,
      lowerFraction: lowerPct / 100,
      upperFraction: upperPct / 100,
      minPct: selection.minPct,
      maxPct,
      fixedPct: fixed,
    });
    ingredients.push(ingredient);
    selected.push({ ...selection, maxPct });
  }

  const ingredientVariables = variables.slice();
  const includeSoft =
    input.mode === "target" ||
    input.mode === "multi-objective" ||
    (input.mode === "lexicographic" && options.lexStage === "deviation");
  const objective = {
    costWeight: input.objective?.costWeight ?? (input.mode === "target" ? 0 : 1),
    deviationWeight: input.objective?.deviationWeight ?? 1,
    costNormalizer: 1,
  };
  const enabledPrices = ingredientVariables.map((variable) => variable.costPerKg).filter((price) => price > 0);
  objective.costNormalizer =
    enabledPrices.length === 0 ? 1 : enabledPrices.reduce((sum, price) => sum + price, 0) / enabledPrices.length;

  for (const variable of ingredientVariables) {
    if (input.mode === "target" || options.lexStage === "deviation") variable.costPerKg = 0;
    else if (input.mode === "multi-objective") variable.costPerKg = (objective.costWeight * variable.costPerKg) / objective.costNormalizer;
  }

  const softTargets: { constraint: ConstraintSetting; deviationIndex: number }[] = [];
  if (includeSoft) {
    for (const constraint of input.constraints) {
      if (!constraint.enabled || constraint.hard) continue;
      if (constraint.target === null || constraint.target === undefined) continue;
      if (!Number.isFinite(constraint.target) || constraint.target < 0) {
        errors.push(`${NUTRIENT_BY_ID[constraint.nutrientId].short}: target must be finite and non-negative.`);
        continue;
      }
      const scale = Math.max(Math.abs(constraint.target), 1);
      const weight = constraint.weight ?? 1;
      if (!Number.isFinite(weight) || weight <= 0) {
        errors.push(`${NUTRIENT_BY_ID[constraint.nutrientId].short}: objective weight must be positive.`);
        continue;
      }
      const deviationIndex = variables.length;
variables.push({
        index: deviationIndex,
        role: "deviation",
        name: `${NUTRIENT_BY_ID[constraint.nutrientId].short} deviation`,
        costPerKg: (objective.deviationWeight * weight) / scale,
        pricePerKg: 0,
        lowerFraction: 0,
        upperFraction: 1_000_000,
        minPct: 0,
        maxPct: 100,
        fixedPct: null,
        nutrientId: constraint.nutrientId,
        target: constraint.target,
        scale,
      });
      softTargets.push({ constraint, deviationIndex });
    }
  }

  const zeros = variables.map(() => 0);
  const rows: LpRow[] = [];
  const massCoefficients = zeros.slice();
  for (const variable of ingredientVariables) massCoefficients[variable.index] = 1;
  rows.push({ id: "mass", label: "Mass balance (Σxᵢ = 1)", kind: "mass", coefficients: massCoefficients, lower: 1, upper: 1 });

  const minSum = ingredientVariables.reduce((total, variable) => total + variable.lowerFraction, 0);
  const maxSum = ingredientVariables.reduce((total, variable) => total + variable.upperFraction, 0);
  if (minSum > 1 + EPS) errors.push("Minimum inclusion constraints sum to more than 100% of the batch.");
  if (maxSum < 1 - EPS) errors.push("Maximum inclusion constraints cannot reach 100% of the batch.");

  for (const constraint of input.constraints) {
    if (!constraint.enabled) continue;
    if (!constraint.hard) {
      if (!includeSoft) {
        warnings.push(`${NUTRIENT_BY_ID[constraint.nutrientId].short}: soft target ignored in ${input.mode} mode.`);
      }
      continue;
    }
    let min = constraint.min ?? null;
    let max = constraint.max ?? null;
    if (min === null && max === null && (constraint.target ?? null) !== null) {
      min = constraint.target ?? null;
      max = constraint.target ?? null;
    }
    if (min === null && max === null) {
      errors.push(`${NUTRIENT_BY_ID[constraint.nutrientId].short}: active hard constraint has no minimum, maximum or target.`);
      continue;
    }
    if (min !== null && (!Number.isFinite(min) || min < 0)) {
      errors.push(`${NUTRIENT_BY_ID[constraint.nutrientId].short}: minimum must be finite and non-negative.`);
    }
    if (max !== null && (!Number.isFinite(max) || max < 0)) {
      errors.push(`${NUTRIENT_BY_ID[constraint.nutrientId].short}: maximum must be finite and non-negative.`);
    }
    if (min !== null && max !== null && min > max + EPS) {
      errors.push(`${NUTRIENT_BY_ID[constraint.nutrientId].short}: minimum exceeds maximum.`);
    }
    const rowCoefficients = zeros.slice();
    for (const variable of ingredientVariables) {
      const ingredient = ingredients[variable.index];
      const normalized = scientific.normalized[`${ingredient.id}:${constraint.nutrientId}`];
      const value = normalized ?? ingredient.nutrients[constraint.nutrientId];
      if (value === null || value === undefined) {
        errors.push(`${ingredients[variable.index].name.en}: no ${NUTRIENT_BY_ID[constraint.nutrientId].short} value. Disable the ingredient or remove the constraint.`);
      } else {
        rowCoefficients[variable.index] = value;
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

  for (const soft of softTargets) {
    const { constraint, deviationIndex } = soft;
    const target = constraint.target as number;
    const plus = zeros.slice();
    const minus = zeros.slice();
    for (const variable of ingredientVariables) {
      const ingredient = ingredients[variable.index];
      const normalized = scientific.normalized[`${ingredient.id}:${constraint.nutrientId}`];
      const value = normalized ?? ingredient.nutrients[constraint.nutrientId];
      if (value === null || value === undefined) {
        errors.push(`${ingredients[variable.index].name.en}: no ${NUTRIENT_BY_ID[constraint.nutrientId].short} value for a soft target.`);
        continue;
      }
      plus[variable.index] = value;
      minus[variable.index] = -value;
    }
    plus[deviationIndex] = -1;
    minus[deviationIndex] = -1;
    rows.push({
      id: `${constraint.nutrientId}_soft_plus_${rows.length}`,
      label: `${NUTRIENT_BY_ID[constraint.nutrientId].label.en} target upper`,
      kind: "soft",
      nutrientId: constraint.nutrientId,
      coefficients: plus,
      lower: null,
      upper: target,
    });
    rows.push({
      id: `${constraint.nutrientId}_soft_minus_${rows.length}`,
      label: `${NUTRIENT_BY_ID[constraint.nutrientId].label.en} target lower`,
      kind: "soft",
      nutrientId: constraint.nutrientId,
      coefficients: minus,
      lower: null,
      upper: -target,
    });
  }

  if (options.lexStage === "deviation" && options.costCap !== null && options.costCap !== undefined) {
    const costCoefficients = zeros.slice();
    for (const variable of ingredientVariables) costCoefficients[variable.index] = variable.pricePerKg;
    rows.push({
      id: "cost_cap",
      label: "Cost cap from lexicographic stage 1",
      kind: "cost-cap",
      coefficients: costCoefficients,
      lower: null,
      upper: options.costCap,
    });
  }

  return {
    input: { ...input, selections: selected },
    ingredients,
    variables,
    ingredientVariables,
    rows,
    warnings,
    errors,
    profile,
    scientific,
    objective,
  };
}

export function buildModelFromProfile(
  input: FormulationInput,
  catalogue: Ingredient[],
  profile: RequirementProfile | null,
  options: BuildOptions = {},
): BuiltModel {
  return buildModel(input, catalogue, options, profile);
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
      weight: 1,
    };
  });
}
