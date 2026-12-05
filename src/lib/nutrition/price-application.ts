import type { FormulationInput, Ingredient } from "./types";

export interface AppliedPriceRecord {
  ingredientId: string;
  price: number;
  currency: "IDR";
  unit: "kg";
  date: string;
  source: string;
}

/**
 * Applies one user-entered historical price to one ingredient selection.
 * The input is not mutated; other selections and all historical snapshots stay untouched.
 */
export function applyHistoricalPrice(
  input: FormulationInput,
  entry: AppliedPriceRecord,
  ingredient?: Ingredient,
): FormulationInput {
  if (!Number.isFinite(entry.price) || entry.price < 0) {
    throw new Error("Historical price must be a finite, non-negative number.");
  }
  if (!entry.ingredientId) throw new Error("Historical price has no ingredient.");
  const existing = input.selections.find((selection) => selection.ingredientId === entry.ingredientId);
  if (!existing && !ingredient) {
    throw new Error("The priced ingredient is not available in the current formulation.");
  }
  const provenance = {
    pricePerKg: entry.price,
    priceSource: entry.source,
    priceEffectiveDate: entry.date,
    priceCurrency: entry.currency,
    priceUnit: entry.unit,
  };
  if (existing) {
    return {
      ...input,
      selections: input.selections.map((selection) =>
        selection.ingredientId === entry.ingredientId ? { ...selection, ...provenance } : selection,
      ),
    };
  }
  const base: FormulationInput["selections"][number] = {
    ingredientId: entry.ingredientId,
    enabled: ingredient!.category !== "additive",
    pricePerKg: ingredient!.pricePerKg,
    minPct: ingredient!.minInclusionPct,
    maxPct: ingredient!.maxInclusionPct,
    fixedPct: null,
    stockKg: null,
  };
  return { ...input, selections: [...input.selections, { ...base, ...provenance }] };
}
