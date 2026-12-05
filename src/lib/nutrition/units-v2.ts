import type { NutrientBasisV2, NutrientDimensionV2, UnitV2 } from "./registry-v2";
import { getNutrientV2 } from "./registry-v2";

export class UnitConversionError extends Error {}
export class MissingDryMatterError extends Error {}

const ENERGY_FACTORS: Partial<Record<UnitV2, number>> = { "kcal/kg": 1, "MJ/kg": 239.005736 };
const MASS_FRACTION_FACTORS: Partial<Record<UnitV2, number>> = {
  "%": 10,
  "g/kg": 1,
  "mg/kg": 0.001,
  "ug/kg": 0.000001,
  ppm: 0.001,
};
const MASS_CONCENTRATION_FACTORS: Partial<Record<UnitV2, number>> = {
  "mg/kg": 1,
  "ug/kg": 0.001,
  ppm: 1,
  "g/kg": 1000,
};

export function convertUnit(
  value: number,
  from: UnitV2,
  to: UnitV2,
  dimension: NutrientDimensionV2,
): number {
  if (!Number.isFinite(value)) throw new UnitConversionError("Value must be finite.");
  if (from === to) return value;
  const factors =
    dimension === "energy"
      ? ENERGY_FACTORS
      : dimension === "mass_concentration"
        ? MASS_CONCENTRATION_FACTORS
        : MASS_FRACTION_FACTORS;
  const fromFactor = factors[from];
  const toFactor = factors[to];
  if (fromFactor === undefined || toFactor === undefined) {
    throw new UnitConversionError(`Units ${from} and ${to} are not compatible for ${dimension}.`);
  }
  return (value * fromFactor) / toFactor;
}

/** Unit conversion is tied to a registered nutrient definition; it cannot change nutrient identity. */
export function convertForNutrient(id: string, value: number, from: UnitV2, to: UnitV2): number {
  const nutrient = getNutrientV2(id);
  return convertUnit(value, from, to, nutrient.dimension);
}

export function convertBasis(
  value: number,
  from: NutrientBasisV2,
  to: NutrientBasisV2,
  dryMatterGPerKg?: number | null,
): number {
  if (from === to) return value;
  if (
    dryMatterGPerKg === undefined ||
    dryMatterGPerKg === null ||
    !Number.isFinite(dryMatterGPerKg) ||
    dryMatterGPerKg <= 0 ||
    dryMatterGPerKg > 1000
  ) {
    throw new MissingDryMatterError("A dry matter value between 0 and 1000 g/kg is required.");
  }
  if (from === "as_fed" && to === "dry_matter") return (value / dryMatterGPerKg) * 1000;
  if (from === "dry_matter" && to === "as_fed") return (value * dryMatterGPerKg) / 1000;
  throw new UnitConversionError(`Unsupported basis conversion ${from} -> ${to}.`);
}
