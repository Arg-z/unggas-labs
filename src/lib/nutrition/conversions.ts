import { NUTRIENT_BY_ID } from "./nutrients";
import type { NutrientId } from "./types";

/**
 * Canonical storage is per kg as-fed: ME in kcal/kg, everything else in g/kg.
 * Display values are % for mass nutrients and kcal/kg for energy.
 */
export function displayToCanonical(nutrientId: NutrientId, value: number): number {
  const nutrient = NUTRIENT_BY_ID[nutrientId];
  if (nutrient.displayUnit === "kcal/kg") return value;
  if (nutrient.displayUnit === "%") return value * 10;
  return value;
}

export function canonicalToDisplay(nutrientId: NutrientId, value: number): number {
  const nutrient = NUTRIENT_BY_ID[nutrientId];
  if (nutrient.displayUnit === "kcal/kg") return value;
  if (nutrient.displayUnit === "%") return value / 10;
  return value;
}

export function percentOfBatch(pct: number, batchKg: number): number {
  return (pct / 100) * batchKg;
}

/** Converts a nutrient value from as-fed to dry-matter basis. */
export function asFedToDryMatter(value: number, dryMatterGPerKg: number): number {
  if (!Number.isFinite(dryMatterGPerKg) || dryMatterGPerKg <= 0) {
    throw new Error("Dry matter must be a positive number.");
  }
  return (value / dryMatterGPerKg) * 1000;
}

/** Converts a nutrient value from dry-matter to as-fed basis. */
export function dryMatterToAsFed(value: number, dryMatterGPerKg: number): number {
  if (!Number.isFinite(dryMatterGPerKg) || dryMatterGPerKg <= 0) {
    throw new Error("Dry matter must be a positive number.");
  }
  return (value * dryMatterGPerKg) / 1000;
}

export function kgToTon(kg: number): number {
  return kg / 1000;
}

export function formatMoney(value: number, currency = "IDR", maximumFractionDigits = 0): string {
  return new Intl.NumberFormat("id-ID", {
    style: "currency",
    currency,
    maximumFractionDigits,
  }).format(value);
}

export function formatNumber(value: number, precision = 2): string {
  return new Intl.NumberFormat("en-US", {
    minimumFractionDigits: precision,
    maximumFractionDigits: precision,
  }).format(value);
}
