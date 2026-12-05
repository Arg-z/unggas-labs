import { describe, expect, it } from "vitest";
import type { Ingredient, FormulationInput } from "@/lib/nutrition/types";
import type { PriceEntry } from "@/features/feed-formulation/db";
import { applyHistoricalPrice } from "@/lib/nutrition/price-application";
import { filterPrices, percentageChange, trendPoints } from "@/lib/nutrition/price-history";

const price = (over: Partial<PriceEntry> = {}): PriceEntry => ({
  id: "p1",
  ingredientId: "corn",
  price: 1000,
  currency: "IDR",
  unit: "kg",
  date: "2026-01-01T00:00:00.000Z",
  source: "user",
  ...over,
});

const input = (): FormulationInput => ({
  name: "Test",
  species: "broiler",
  profileId: null,
  batchKg: 100,
  mode: "least-cost",
  selections: [
    { ingredientId: "corn", enabled: true, pricePerKg: 900, minPct: 0, maxPct: 100 },
    { ingredientId: "soy", enabled: true, pricePerKg: 1200, minPct: 0, maxPct: 100 },
  ],
  constraints: [],
  manualPct: {},
});

const ingredient = {
  id: "corn",
  name: { en: "Corn", id: "Jagung" },
  category: "energy",
  pricePerKg: 900,
  minInclusionPct: 0,
  maxInclusionPct: 100,
} as Ingredient;

describe("price history helpers", () => {
  it("filters by ingredient and inclusive date range", () => {
    const prices = [
      price({ id: "a", date: "2026-01-01T00:00:00.000Z" }),
      price({ id: "b", date: "2026-02-01T00:00:00.000Z", ingredientId: "soy" }),
      price({ id: "c", date: "2026-03-01T00:00:00.000Z" }),
    ];
    expect(filterPrices(prices, { ingredientId: "all", from: "", to: "" })).toHaveLength(3);
    expect(filterPrices(prices, { ingredientId: "corn", from: "2026-01-01", to: "2026-03-01" })).toHaveLength(2);
    expect(filterPrices(prices, { ingredientId: "all", from: "2026-02-01", to: "2026-02-28" })).toHaveLength(1);
  });

  it("compares only the same ingredient, currency and unit", () => {
    const previous = price({ id: "a", price: 1000, date: "2026-01-01T00:00:00.000Z" });
    const current = price({ id: "b", price: 1100, date: "2026-02-01T00:00:00.000Z" });
    expect(percentageChange(current, [previous, current])).toBeCloseTo(10);
    expect(percentageChange(current, [previous, current, price({ id: "c", price: 5000, date: "2026-01-15T00:00:00.000Z", currency: "IDR", unit: "kg", ingredientId: "soy" })])).toBeCloseTo(10);
    expect(percentageChange(current, [price({ id: "zero", price: 0, date: "2026-01-01T00:00:00.000Z" })])).toBeNull();
  });

  it("returns trend points in ascending date order", () => {
    const points = trendPoints(price(), [
      price({ id: "b", date: "2026-02-01T00:00:00.000Z" }),
      price({ id: "a", date: "2026-01-01T00:00:00.000Z" }),
      price({ id: "other", date: "2026-01-15T00:00:00.000Z", ingredientId: "soy" }),
    ]);
    expect(points).toEqual([
      { date: "2026-01-01", price: 1000 },
      { date: "2026-02-01", price: 1000 },
    ]);
  });
});

describe("applyHistoricalPrice", () => {
  it("updates one selection with provenance and leaves the rest untouched", () => {
    const original = input();
    const next = applyHistoricalPrice(original, {
      ingredientId: "corn",
      price: 1350,
      currency: "IDR",
      unit: "kg",
      date: "2026-02-01T00:00:00.000Z",
      source: "Supplier A",
    }, ingredient);
    expect(next.selections[0]).toMatchObject({
      ingredientId: "corn",
      pricePerKg: 1350,
      priceSource: "Supplier A",
      priceEffectiveDate: "2026-02-01T00:00:00.000Z",
      priceCurrency: "IDR",
      priceUnit: "kg",
    });
    expect(next.selections[1]).toEqual(original.selections[1]);
    expect(original.selections[0].pricePerKg).toBe(900);
  });

  it("rejects invalid prices and unknown ingredients", () => {
    expect(() => applyHistoricalPrice(input(), { ingredientId: "corn", price: -1, currency: "IDR", unit: "kg", date: "", source: "" }, ingredient)).toThrow();
    expect(() => applyHistoricalPrice(input(), { ingredientId: "missing", price: 10, currency: "IDR", unit: "kg", date: "", source: "" })).toThrow();
  });
});
