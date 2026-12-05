import type {
  CalculationError,
  CalculationOutcome,
  CalculatorDefinition,
  CalculatorInput,
  CalculatorResultField,
  CategoryId,
  SpeciesId,
  UnitDef,
} from "@/types/calculator";

export const UNITS: Record<string, UnitDef> = {
  g: { id: "g", dimension: "mass", label: "g", factor: 1 },
  kg: { id: "kg", dimension: "mass", label: "kg", factor: 1000 },
  mg: { id: "mg", dimension: "mass", label: "mg", factor: 0.001 },
  bird: { id: "bird", dimension: "population", label: "birds", factor: 1 },
  egg: { id: "egg", dimension: "eggs", label: "eggs", factor: 1 },
  pcs: { id: "pcs", dimension: "count", label: "pcs", factor: 1 },
  day: { id: "day", dimension: "time", label: "day", factor: 1 },
  week: { id: "week", dimension: "time", label: "week", factor: 7 },
  cm: { id: "cm", dimension: "length", label: "cm", factor: 1 },
  m: { id: "m", dimension: "length", label: "m", factor: 100 },
  m2: { id: "m2", dimension: "area", label: "m²", factor: 1 },
  L: { id: "L", dimension: "volume", label: "L", factor: 1 },
  mL: { id: "mL", dimension: "volume", label: "mL", factor: 0.001 },
  kcal: { id: "kcal", dimension: "energy", label: "kcal", factor: 1 },
  MJ: { id: "MJ", dimension: "energy", label: "MJ", factor: 239.0057 },
  ratio: { id: "ratio", dimension: "ratio", label: "ratio", factor: 1 },
  pct: { id: "pct", dimension: "percent", label: "%", factor: 1 },
  currency: { id: "currency", dimension: "currency", label: "currency", factor: 1 },
};

export const SPECIES: { id: SpeciesId; label: { en: string; id: string } }[] = [
  { id: "broiler", label: { en: "Broiler chicken", id: "Ayam broiler" } },
  { id: "layer", label: { en: "Layer chicken", id: "Ayam petelur" } },
  { id: "native", label: { en: "Native chicken", id: "Ayam kampung" } },
  { id: "quail", label: { en: "Quail", id: "Puyuh" } },
  { id: "duck", label: { en: "Duck", id: "Itik" } },
];

export const CATEGORIES: {
  id: CategoryId;
  slug: string;
  name: { en: string; id: string };
  description: { en: string; id: string };
}[] = [
  {
    id: "growth-performance",
    slug: "growth-performance",
    name: { en: "Growth & Performance", id: "Pertumbuhan & Performa" },
    description: {
      en: "Feed efficiency, weight gain and flock uniformity.",
      id: "Efisiensi pakan, pertambahan bobot, dan keseragaman flock.",
    },
  },
  {
    id: "egg-production",
    slug: "egg-production",
    name: { en: "Egg Production", id: "Produksi Telur" },
    description: {
      en: "Laying rate, egg mass and shell-quality indicators.",
      id: "Laju bertelur, massa telur, dan indikator kualitas kerabang.",
    },
  },
  {
    id: "feed-nutrition",
    slug: "feed-nutrition",
    name: { en: "Feed & Nutrition", id: "Pakan & Nutrisi" },
    description: {
      en: "Intake, nutrient supply and energy-to-protein balance.",
      id: "Konsumsi, suplai nutrien, dan keseimbangan energi-protein.",
    },
  },
  {
    id: "hatchery-reproduction",
    slug: "hatchery-reproduction",
    name: { en: "Hatchery & Reproduction", id: "Hatchery & Reproduksi" },
    description: {
      en: "Fertility, hatchability and breeder ratios.",
      id: "Fertilitas, daya tetas, dan rasio breeding.",
    },
  },
  {
    id: "mortality-population",
    slug: "mortality-population",
    name: { en: "Mortality & Population", id: "Mortalitas & Populasi" },
    description: {
      en: "Mortality, livability, culling and final population.",
      id: "Mortalitas, livability, afkir, dan populasi akhir.",
    },
  },
  {
    id: "housing-environment",
    slug: "housing-environment",
    name: { en: "Housing & Environment", id: "Kandang & Lingkungan" },
    description: {
      en: "Stocking density, floor area, ventilation and litter.",
      id: "Kepadatan kandang, luas lantai, ventilasi, dan litter.",
    },
  },
  {
    id: "water-management",
    slug: "water-management",
    name: { en: "Water Management", id: "Manajemen Air" },
    description: {
      en: "Water intake, water-to-feed ratio and flock demand.",
      id: "Konsumsi air, rasio air-pakan, dan kebutuhan flock.",
    },
  },
  {
    id: "economics",
    slug: "economics",
    name: { en: "Economics", id: "Ekonomi" },
    description: {
      en: "Income over feed cost and feed cost per unit of product.",
      id: "Pendapatan atas biaya pakan dan biaya pakan per satuan produk.",
    },
  },
];

export const CATEGORY_BY_ID: Record<CategoryId, (typeof CATEGORIES)[number]> = Object.fromEntries(
  CATEGORIES.map((category) => [category.id, category]),
) as Record<CategoryId, (typeof CATEGORIES)[number]>;

export function ok(values: Record<string, number>): CalculationOutcome {
  return { ok: true, values };
}

export function fail(
  code: CalculationError["code"],
  message: string,
  inputId?: string,
): CalculationOutcome {
  return { ok: false, errors: [{ code, message, inputId }] };
}

/** Guards a denominator and reports it against the input that caused it. */
export function divide(
  numerator: number,
  denominator: number,
  outputId: string,
  inputId: string,
): CalculationOutcome {
  if (denominator === 0) {
    return fail("division-by-zero", "Denominator must not be zero.", inputId);
  }
  const value = numerator / denominator;
  if (!Number.isFinite(value)) {
    return fail("non-finite", "Result is not a finite number.", inputId);
  }
  return ok({ [outputId]: value });
}

/** Rounds to the number of decimals the scientific method expects. Not for display. */
export function roundTo(value: number, decimals: number): number {
  const factor = 10 ** decimals;
  return Math.round((value + Number.EPSILON) * factor) / factor;
}

export function evaluate(
  definition: CalculatorDefinition,
  rawValues: Record<string, string>,
  selectedUnits: Record<string, string>,
): CalculationOutcome {
  const errors: CalculationError[] = [];
  const converted: Record<string, number> = {};

  for (const input of definition.inputs) {
    const unitId = selectedUnits[input.id] ?? input.defaultUnit;
    const unit = UNITS[unitId];
    if (!unit || !input.units.includes(unitId)) {
      errors.push({
        code: "inconsistent-units",
        inputId: input.id,
        message: "Selected unit is not supported for this field.",
      });
      continue;
    }
    const raw = rawValues[input.id]?.trim() ?? "";
    if (raw === "") {
      errors.push({ code: "missing", inputId: input.id, message: "This field is required." });
      continue;
    }
    const parsed = Number(raw.replace(",", "."));
    if (!Number.isFinite(parsed)) {
      errors.push({ code: "not-a-number", inputId: input.id, message: "Enter a valid number." });
      continue;
    }
    const value = parsed * unit.factor;
    if (!Number.isFinite(value)) {
      errors.push({ code: "non-finite", inputId: input.id, message: "Number is too large." });
      continue;
    }
    if (value < 0) {
      errors.push({
        code: "negative",
        inputId: input.id,
        message: "Negative values are not valid for this input.",
      });
      continue;
    }
    if (input.integer && !Number.isInteger(value)) {
      errors.push({ code: "out-of-range", inputId: input.id, message: "Enter a whole number." });
      continue;
    }
    if (input.min !== undefined && value < input.min) {
      errors.push({ code: "out-of-range", inputId: input.id, message: "Value is below the accepted minimum." });
      continue;
    }
    if (input.max !== undefined && value > input.max) {
      errors.push({ code: "out-of-range", inputId: input.id, message: "Value is above the accepted maximum." });
      continue;
    }
    converted[input.id] = value;
  }

  if (errors.length > 0) return { ok: false, errors };

  let result: CalculationOutcome;
  try {
    result = definition.compute(converted);
  } catch {
    return fail("division-by-zero", "Calculation failed. Check for zero denominators.");
  }

  if (!result.ok) return result;

  for (const field of definition.outputs) {
    const value = result.values[field.id];
    if (!Number.isFinite(value)) {
      return fail("division-by-zero", "Result is not a finite number.", field.id);
    }
  }
  return result;
}

export function formatNumber(value: number, precision: number): string {
  return value.toLocaleString("en-US", {
    minimumFractionDigits: precision,
    maximumFractionDigits: precision,
  });
}

export function input(
  id: string,
  en: string,
  idLabel: string,
  units: string[],
  extra: Partial<CalculatorInput> = {},
): CalculatorInput {
  return { id, label: { en, id: idLabel }, units, defaultUnit: units[0], ...extra };
}

export function output(
  id: string,
  en: string,
  idLabel: string,
  unit: string,
  precision = 2,
): CalculatorResultField {
  return { id, label: { en, id: idLabel }, unit, precision };
}

export const ALL_SPECIES: SpeciesId[] = ["broiler", "layer", "native", "quail", "duck"];

export function define(
  definition: Omit<
    CalculatorDefinition,
    "methodVersion" | "validationStatus" | "species" | "assumptions" | "limitations"
  > &
    Partial<
      Pick<
        CalculatorDefinition,
        "methodVersion" | "validationStatus" | "species" | "assumptions" | "limitations"
      >
    >,
): CalculatorDefinition {
  return {
    methodVersion: "1.0.0",
    validationStatus: "verified",
    species: ALL_SPECIES,
    assumptions: [],
    limitations: [],
    ...definition,
  };
}

export const CTX = {
  input,
  output,
  ok,
  fail,
  divide,
};
