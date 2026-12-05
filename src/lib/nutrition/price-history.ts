import type { PriceEntry } from "@/features/feed-formulation/db";

export interface PriceFilters {
  ingredientId: string;
  from: string;
  to: string;
}

/** Filters by ingredient and inclusive ISO date range. Empty filters mean no bound. */
export function filterPrices(prices: PriceEntry[], filters: PriceFilters): PriceEntry[] {
  return prices.filter((entry) => {
    if (filters.ingredientId !== "all" && entry.ingredientId !== filters.ingredientId) return false;
    const day = entry.date.slice(0, 10);
    if (filters.from && day < filters.from) return false;
    if (filters.to && day > filters.to) return false;
    return true;
  });
}

/**
 * Percentage change against the previous record of the same ingredient, currency and unit.
 * Returns null when no comparable earlier record exists or its price is zero.
 */
export function percentageChange(entry: PriceEntry, prices: PriceEntry[]): number | null {
  const previous = prices
    .filter(
      (item) =>
        item.ingredientId === entry.ingredientId &&
        item.currency === entry.currency &&
        item.unit === entry.unit &&
        item.date < entry.date,
    )
    .sort((a, b) => b.date.localeCompare(a.date))[0];
  if (!previous || previous.price === 0) return null;
  return ((entry.price - previous.price) / previous.price) * 100;
}

export interface TrendPoint {
  date: string;
  price: number;
}

/** Sorted ascending, same-currency/unit points for one ingredient. */
export function trendPoints(entry: PriceEntry | undefined, prices: PriceEntry[]): TrendPoint[] {
  if (!entry) return [];
  return prices
    .filter(
      (item) =>
        item.ingredientId === entry.ingredientId &&
        item.currency === entry.currency &&
        item.unit === entry.unit,
    )
    .sort((a, b) => a.date.localeCompare(b.date))
    .map((item) => ({ date: item.date.slice(0, 10), price: item.price }));
}
