import type { CalculatorDefinition, CategoryId } from "@/types/calculator";
import { CATEGORIES, CATEGORY_BY_ID } from "./engine";
import { growthCalculators } from "./growth";
import { eggCalculators } from "./egg-production";
import { nutritionCalculators } from "./nutrition";
import { reproductionCalculators, populationCalculators } from "./reproduction-population";
import { housingCalculators, waterCalculators, economicsCalculators } from "./housing-water-economics";

export { CATEGORIES, CATEGORY_BY_ID, SPECIES, UNITS } from "./engine";

export const CALCULATORS: CalculatorDefinition[] = [
  ...growthCalculators,
  ...eggCalculators,
  ...nutritionCalculators,
  ...reproductionCalculators,
  ...populationCalculators,
  ...housingCalculators,
  ...waterCalculators,
  ...economicsCalculators,
];

export const CALCULATOR_BY_SLUG: Record<string, CalculatorDefinition> = Object.fromEntries(
  CALCULATORS.map((calculator) => [calculator.slug, calculator]),
);

export const CATEGORY_BY_SLUG: Record<string, (typeof CATEGORIES)[number]> = Object.fromEntries(
  CATEGORIES.map((category) => [category.slug, category]),
);

export function calculatorsInCategory(category: CategoryId): CalculatorDefinition[] {
  return CALCULATORS.filter((calculator) => calculator.category === category);
}

export function relatedCalculators(calculator: CalculatorDefinition, limit = 4): CalculatorDefinition[] {
  const named = (calculator.related ?? [])
    .map((slug) => CALCULATOR_BY_SLUG[slug])
    .filter((item): item is CalculatorDefinition => Boolean(item));
  if (named.length >= limit) return named.slice(0, limit);
  const sameCategory = calculatorsInCategory(calculator.category).filter(
    (item) => item.id !== calculator.id && !named.includes(item),
  );
  return [...named, ...sameCategory].slice(0, limit);
}

export interface SearchEntry {
  slug: string;
  name: string;
  category: string;
  categorySlug: string;
  summary: string;
}

export const SEARCH_INDEX: SearchEntry[] = CALCULATORS.map((calculator) => ({
  slug: calculator.slug,
  name: calculator.title.en,
  category: CATEGORY_BY_ID[calculator.category].name.en,
  categorySlug: CATEGORY_BY_ID[calculator.category].slug,
  summary: calculator.summary.en,
}));

export const POPULAR_SLUGS = [
  "feed-conversion-ratio",
  "hen-day-production",
  "european-production-efficiency-factor",
  "mortality-rate",
  "stocking-density-birds",
  "income-over-feed-cost",
];

export function popularCalculators(): CalculatorDefinition[] {
  return POPULAR_SLUGS.map((slug) => CALCULATOR_BY_SLUG[slug]).filter(Boolean);
}
