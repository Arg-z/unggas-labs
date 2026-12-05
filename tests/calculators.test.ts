import { describe, expect, it } from "vitest";
import { CALCULATORS, CATEGORIES, CATEGORY_BY_SLUG, SEARCH_INDEX } from "@/lib/calculations";
import { evaluate } from "@/lib/calculations/engine";
import { REFERENCE_BY_ID } from "@/data/references";
import type { CalculatorDefinition } from "@/types/calculator";

const asStrings = (values: Record<string, number>): Record<string, string> =>
  Object.fromEntries(Object.entries(values).map(([key, value]) => [key, String(value)]));

function run(calculator: CalculatorDefinition, values: Record<string, number>) {
  return evaluate(calculator, asStrings(values), {});
}

describe("registry", () => {
  it("ships exactly 40 calculators", () => {
    expect(CALCULATORS).toHaveLength(40);
  });

  it("covers 8 categories, each non-empty", () => {
    expect(CATEGORIES).toHaveLength(8);
    for (const category of CATEGORIES) {
      expect(CALCULATORS.filter((item) => item.category === category.id).length).toBeGreaterThan(0);
    }
  });

  it("has unique ids and slugs", () => {
    expect(new Set(CALCULATORS.map((item) => item.id)).size).toBe(CALCULATORS.length);
    expect(new Set(CALCULATORS.map((item) => item.slug)).size).toBe(CALCULATORS.length);
  });

  it("keeps registry and search index in sync", () => {
    expect(SEARCH_INDEX).toHaveLength(CALCULATORS.length);
    for (const entry of SEARCH_INDEX) {
      expect(CATEGORY_BY_SLUG[entry.categorySlug]).toBeTruthy();
    }
  });

  it.each(CALCULATORS.map((calculator) => [calculator.slug, calculator] as const))(
    "%s documents its method and sources",
    (_slug, calculator) => {
      expect(calculator.title.en.length).toBeGreaterThan(0);
      expect(calculator.title.id.length).toBeGreaterThan(0);
      expect(calculator.summary.en.length).toBeGreaterThan(0);
      expect(calculator.description.length).toBeGreaterThan(0);
      expect(calculator.formulaLatex.length).toBeGreaterThan(0);
      expect(calculator.interpretation.length).toBeGreaterThan(0);
      expect(calculator.methodVersion).toMatch(/^\d+\.\d+\.\d+$/);
      expect(calculator.assumptions.length).toBeGreaterThan(0);
      expect(calculator.limitations.length).toBeGreaterThan(0);
      expect(calculator.referenceIds.length).toBeGreaterThan(0);
      for (const id of calculator.referenceIds) {
        expect(REFERENCE_BY_ID[id], `missing reference ${id}`).toBeTruthy();
      }
      expect(calculator.outputs.length).toBeGreaterThan(0);
      expect(calculator.inputs.length).toBeGreaterThan(0);
    },
  );
});

describe("worked examples", () => {
  it.each(CALCULATORS.map((calculator) => [calculator.slug, calculator] as const))(
    "%s produces every declared output",
    (_slug, calculator) => {
      const outcome = run(calculator, calculator.example.inputs);
      expect(outcome.ok, JSON.stringify(outcome)).toBe(true);
      if (!outcome.ok) return;
      for (const field of calculator.outputs) {
        expect(Number.isFinite(outcome.values[field.id]), `missing output ${field.id}`).toBe(true);
      }
    },
  );
});

describe("input validation", () => {
  it("rejects blank fields instead of treating them as zero", () => {
    const fcr = CALCULATORS.find((item) => item.slug === "feed-conversion-ratio")!;
    const outcome = evaluate(fcr, { feed: "12000", gain: "" }, {});
    expect(outcome.ok).toBe(false);
    if (!outcome.ok) expect(outcome.errors.some((error) => error.code === "missing")).toBe(true);
  });

  it("rejects negative numbers", () => {
    const fcr = CALCULATORS.find((item) => item.slug === "feed-conversion-ratio")!;
    const outcome = evaluate(fcr, { feed: "-1", gain: "2" }, {});
    expect(outcome.ok).toBe(false);
    if (!outcome.ok) expect(outcome.errors.some((error) => error.code === "negative")).toBe(true);
  });

  it("rejects zero denominators", () => {
    const fcr = CALCULATORS.find((item) => item.slug === "feed-conversion-ratio")!;
    const outcome = evaluate(fcr, { feed: "12000", gain: "0" }, {});
    expect(outcome.ok).toBe(false);
    if (!outcome.ok) expect(outcome.errors.some((error) => error.code === "division-by-zero")).toBe(true);
  });

  it("rejects decimals in whole-number fields", () => {
    const mortality = CALCULATORS.find((item) => item.slug === "mortality-rate")!;
    const outcome = evaluate(mortality, { dead: "1.5", initial: "100" }, {});
    expect(outcome.ok).toBe(false);
    if (!outcome.ok) expect(outcome.errors.some((error) => error.code === "out-of-range")).toBe(true);
  });

  it("rejects biologically impossible counts", () => {
    const mortality = CALCULATORS.find((item) => item.slug === "mortality-rate")!;
    const outcome = evaluate(mortality, { dead: "101", initial: "100" }, {});
    expect(outcome.ok).toBe(false);
    if (!outcome.ok) expect(outcome.errors.some((error) => error.code === "biologically-impossible")).toBe(true);
  });

  it("converts units before computing", () => {
    const adg = CALCULATORS.find((item) => item.slug === "average-daily-gain")!;
    const grams = evaluate(adg, { initial: "42", final: "2400", days: "35" }, {});
    const kilos = evaluate(adg, { initial: "0.042", final: "2.4", days: "35" }, { initial: "kg", final: "kg" });
    expect(grams.ok && kilos.ok).toBe(true);
    if (grams.ok && kilos.ok) expect(grams.values.adg).toBeCloseTo(kilos.values.adg, 6);
  });
});

describe("known values", () => {
  const get = (slug: string) => CALCULATORS.find((item) => item.slug === slug)!;

  it("FCR = feed / gain", () => {
    const outcome = run(get("feed-conversion-ratio"), { feed: 12000, gain: 6000 });
    expect(outcome.ok && outcome.values.fcr).toBe(2);
  });

  it("hen-day production = eggs / live hens x 100", () => {
    const outcome = run(get("hen-day-production"), { eggs: 480, live: 600 });
    expect(outcome.ok && outcome.values.hdp).toBe(80);
  });

  it("IP and EPEF agree on the same inputs", () => {
    const inputs = { livability: 96, weight: 2400, fcr: 1.6, age: 35 };
    const ip = run(get("performance-index"), inputs);
    const epef = run(get("european-production-efficiency-factor"), inputs);
    expect(ip.ok && epef.ok).toBe(true);
    if (ip.ok && epef.ok) expect(ip.values.index).toBeCloseTo(epef.values.epef, 6);
  });

  it("mortality and livability sum to 100", () => {
    const mortality = run(get("mortality-rate"), { dead: 12, initial: 600 });
    const livability = run(get("livability-rate"), { initial: 600, dead: 12 });
    expect(mortality.ok && livability.ok).toBe(true);
    if (mortality.ok && livability.ok) {
      expect(mortality.values.rate + livability.values.rate).toBeCloseTo(100, 6);
    }
  });
});
