import { describe, expect, it } from "vitest";
import {
  INFERENCE_BLOCKED_NOTE,
  OUTLIER_RULE_ID,
  QUANTILE_CONVENTION,
  STATISTIC_DEFINITIONS,
  STATISTIC_IDS,
  compatibilityKeyFor,
  correlate,
  definedStatistic,
  midranks,
  quantileType7,
  statisticDefinition,
  summariseByTreatment,
  summariseNumeric,
  summarisePerEgg,
  valueOrNull,
} from "@/lib/egg-quality/stats";
import type {
  CorrelationRow,
  CorrelationResult,
  NumericSummary,
  OutlierRule,
  ParameterIdentity,
  StatisticDefined,
  StatisticId,
  StatisticValue,
  TreatmentGroupSummary,
  TreatmentObservationInput,
  VarianceBasis,
} from "@/lib/egg-quality/stats";
import type { SampleIdentity } from "@/lib/egg-quality/observation-contract";
import type { ObservationType } from "@/lib/egg-quality/schema";
import { treatment } from "./fixtures";

/**
 * Hand-computed expectations. Every number below is derived in the comment
 * beside it from the definition in `STATISTIC_DEFINITIONS`; nothing is copied
 * from a program run, so a wrong implementation cannot ratify itself.
 */

const EGG_WEIGHT: ParameterIdentity = {
  parameterKey: "measurement:eggWeight",
  label: "Egg weight",
  unit: "g",
  protocolKey: "whole-egg",
};

const EGG_LENGTH: ParameterIdentity = {
  parameterKey: "measurement:eggLength",
  label: "Egg length",
  unit: "mm",
  protocolKey: "whole-egg",
};

const HAUGH_UNIT: ParameterIdentity = {
  parameterKey: "derived:EQ-F-010",
  label: "Haugh unit",
  unit: "HU",
  protocolKey: "albumen-height-3pt",
};

const CONTEXT = { species: "chicken", protocolKey: "albumen-height-3pt", datasetVersion: 3 } as const;
const KEY = compatibilityKeyFor(CONTEXT);

function definedValue(statistic: StatisticValue): number {
  if (statistic.status !== "defined") {
    throw new Error(`Expected a defined statistic, received ${statistic.reason}: ${statistic.message}`);
  }
  return statistic.value;
}

function definedStatisticOf(statistic: StatisticValue): StatisticDefined {
  if (statistic.status !== "defined") {
    throw new Error(`Expected a defined statistic, received ${statistic.reason}: ${statistic.message}`);
  }
  return statistic;
}

function undefinedReason(statistic: StatisticValue): string {
  if (statistic.status !== "undefined") {
    throw new Error(`Expected an undefined statistic, received the value ${statistic.value}`);
  }
  return statistic.reason;
}

function summarise(
  values: ReadonlyArray<number | null | undefined>,
  options: { varianceBasis?: VarianceBasis; outlierRule?: OutlierRule } = {},
): NumericSummary {
  return summariseNumeric({ parameter: EGG_WEIGHT, values, ...options });
}

function row(rowId: string, x: number | null, y: number | null, key: string = KEY): CorrelationRow {
  return { rowId, x, y, compatibilityKey: key };
}

function summaryOf(group: TreatmentGroupSummary | undefined): NumericSummary {
  if (!group) throw new Error("Expected the treatment group to exist.");
  return group.summary;
}

function identity(
  id: string,
  treatmentId: string | null,
  flockId: string | null = "f1",
  replicate = 1,
): SampleIdentity {
  return { id, projectId: "p1", flockId, treatmentId, replicate };
}

function treatmentRow(
  observationId: string,
  sample: SampleIdentity,
  value: number | null,
  observationType: ObservationType = "individual",
): TreatmentObservationInput {
  return { observationId, observationType, sample, value };
}

/**
 * Input -> expected values, exported for the later NumPy cross-check on
 * InstaBox. `null` means "the statistic must be undefined", never 0.
 * NumPy reference: `np.std(values, ddof=1)`, `np.percentile(values, q)`
 * (default `method="linear"`), `np.median`, `np.corrcoef`.
 */
export const NUMPY_COMPARISON_FIXTURE = {
  quantileConvention: { name: "type-7", position: "(n - 1) * p", interpolation: "linear" },
  summaries: [
    {
      id: "five-even",
      values: [10, 12, 14, 16, 18],
      expected: {
        n: 5,
        missing: 0,
        invalid: 0,
        mean: 14, // 70 / 5
        median: 14,
        variance: 10, // (16 + 4 + 0 + 4 + 16) / 4
        standardDeviation: 3.1622776601683795, // sqrt(10)
        standardError: 1.4142135623730951, // sqrt(10) / sqrt(5)
        min: 10,
        max: 18,
        range: 8,
        q1: 12, // h = 4 * 0.25 = 1 -> order statistic 2
        q3: 16, // h = 4 * 0.75 = 3 -> order statistic 4
        iqr: 4,
        cvPercent: 22.58769757263128, // sqrt(10) / 14 * 100
      },
    },
    {
      id: "quartet",
      values: [1, 2, 3, 4],
      expected: {
        n: 4,
        missing: 0,
        invalid: 0,
        mean: 2.5,
        median: 2.5, // h = 3 * 0.5 = 1.5 -> 2 + 0.5 * (3 - 2)
        variance: 1.6666666666666667, // ((1.5)^2 + (0.5)^2 + (0.5)^2 + (1.5)^2) / 3 = 5 / 3
        standardDeviation: 1.2909944487358056, // sqrt(5 / 3)
        standardError: 0.6454972243679028, // sqrt(5 / 3) / 2
        min: 1,
        max: 4,
        range: 3,
        q1: 1.75, // h = 0.75 -> 1 + 0.75 * (2 - 1)
        q3: 3.25, // h = 2.25 -> 3 + 0.25 * (4 - 3)
        iqr: 1.5,
        cvPercent: 51.63977794943222, // 1.2909944487358056 / 2.5 * 100
      },
    },
    {
      id: "zero-mean",
      values: [-2, -1, 1, 2],
      expected: {
        n: 4,
        missing: 0,
        invalid: 0,
        mean: 0,
        median: 0, // h = 1.5 -> -1 + 0.5 * (1 - -1)
        variance: 3.3333333333333335, // 10 / 3
        standardDeviation: 1.8257418583505538, // sqrt(10 / 3)
        standardError: 0.9128709291752769, // sqrt(10 / 3) / 2
        min: -2,
        max: 2,
        range: 4,
        q1: -1.25, // h = 0.75 -> -2 + 0.75
        q3: 1.25, // h = 2.25 -> 1 + 0.25
        iqr: 2.5,
        cvPercent: null, // mean is exactly 0
      },
    },
    {
      id: "missing-blanks",
      values: [10, null, 12, null, 14],
      expected: {
        n: 3,
        missing: 2,
        invalid: 0,
        mean: 12,
        median: 12,
        variance: 4, // (4 + 0 + 4) / 2
        standardDeviation: 2,
        standardError: 1.1547005383792517, // 2 / sqrt(3)
        min: 10,
        max: 14,
        range: 4,
        q1: 11, // h = 1 -> 11
        q3: 13, // h = 1 -> 13
        iqr: 2,
        cvPercent: 16.666666666666664, // 2 / 12 * 100
      },
    },
    {
      id: "outlier-review",
      values: [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 100],
      expected: {
        n: 11,
        missing: 0,
        invalid: 0,
        mean: 14.090909090909092, // 155 / 11
        median: 6, // h = 5 -> order statistic 6
        variance: 820.0909090909091, // sum of squares 8200.90909090909 / 10
        standardDeviation: 28.637229424141385, // sqrt(820.0909090909091)
        standardError: 8.634449548654764, // 28.637229424141385 / sqrt(11)
        min: 1,
        max: 100,
        range: 99,
        q1: 3.5, // h = 2.5 -> 3 + 0.5
        q3: 8.5, // h = 7.5 -> 8 + 0.5
        iqr: 5,
        cvPercent: 203.23195075197108,
      },
    },
  ],
  correlations: [
    {
      id: "pearson-hand",
      method: "pearson",
      x: [1, 2, 3],
      y: [1, 3, 2],
      expected: 0.5, // mean 2/2; covariance = 1; sumSquares = 2 each -> 1 / 2
    },
    {
      id: "spearman-ties",
      method: "spearman",
      x: [1, 1, 2, 3],
      y: [3, 1, 4, 2],
      expected: 0.21081851067789195, // midranks x = [1.5, 1.5, 3, 4]; ranks y = [3, 1, 4, 2]
    },
  ],
} as const;

describe("statistic definitions", () => {
  it("names a definition for every statistic id", () => {
    expect(STATISTIC_DEFINITIONS).toHaveLength(STATISTIC_IDS.length);
    expect(new Set(STATISTIC_DEFINITIONS.map((definition) => definition.id)).size).toBe(STATISTIC_IDS.length);
    for (const id of STATISTIC_IDS) {
      const definition = statisticDefinition(id);
      expect(definition, id).not.toBeNull();
      // A definition has to state the formula and its domain, not just a label
      // (dev-run 3: `iqr` was a 14-character stub).
      expect(definition?.definition.length, id).toBeGreaterThan(40);
      expect(definition?.unitRule.length, id).toBeGreaterThan(5);
      expect(definition?.undefinedWhen.length, id).toBeGreaterThan(5);
    }
  });

  it("defines the range as max - min and says when it is undefined", () => {
    const range = statisticDefinition("range");
    expect(range?.definition).toContain("max - min");
    expect(range?.definition.toLowerCase()).toContain("largest");
    expect(range?.definition.toLowerCase()).toContain("smallest");
    expect(range?.undefinedWhen).toContain("n = 0");
    expect(range?.minimumN).toBe(1);
  });

  it("defines the IQR as q3 - q1 on the type-7 quartiles and says when it is undefined", () => {
    const iqr = statisticDefinition("iqr");
    expect(iqr?.definition).toContain("q3 - q1");
    expect(iqr?.definition).toContain("type-7");
    expect(iqr?.definition.toLowerCase()).toContain("middle 50 %");
    expect(iqr?.definition).toContain("n ≥ 1");
    expect(iqr?.convention).toBe(QUANTILE_CONVENTION);
    expect(iqr?.minimumN).toBe(1);
    expect(iqr?.undefinedWhen).toContain("n = 0");
  });

  it("pins the quantile convention and the tie handling as named conventions", () => {
    expect(QUANTILE_CONVENTION).toBe("R-7 (type 7, linear interpolation)");
    expect(statisticDefinition("median")?.convention).toBe(QUANTILE_CONVENTION);
    expect(statisticDefinition("q1")?.convention).toBe(QUANTILE_CONVENTION);
    expect(statisticDefinition("spearman")?.convention).toContain("Midranks");
    expect(statisticDefinition("outlierReview")?.convention).toBe(OUTLIER_RULE_ID);
    expect(statisticDefinition("variance")?.definition).toContain("n - 1");
    expect(statisticDefinition("cvPercent")?.undefinedWhen).toContain("x̄ = 0");
  });

  it("publishes the minimum n each statistic needs", () => {
    expect(statisticDefinition("mean")?.minimumN).toBe(1);
    expect(statisticDefinition("median")?.minimumN).toBe(1);
    expect(statisticDefinition("variance")?.minimumN).toBe(2);
    expect(statisticDefinition("standardDeviation")?.minimumN).toBe(2);
    expect(statisticDefinition("standardError")?.minimumN).toBe(2);
    expect(statisticDefinition("cvPercent")?.minimumN).toBe(2);
    expect(statisticDefinition("pearson")?.minimumN).toBe(2);
    expect(statisticDefinition("spearman")?.minimumN).toBe(2);
  });

  it("returns null for an unknown statistic id", () => {
    expect(statisticDefinition("not-a-statistic" as StatisticId)).toBeNull();
  });
});

describe("summariseNumeric on hand-computed series", () => {
  it("computes n, mean, median, extremes and range for five even values", () => {
    const summary = summarise([10, 12, 14, 16, 18]);
    expect(summary.n).toBe(5);
    expect(summary.missing).toBe(0);
    expect(summary.invalid).toBe(0);
    expect(definedValue(summary.mean)).toBe(14);
    expect(definedValue(summary.median)).toBe(14);
    expect(definedValue(summary.min)).toBe(10);
    expect(definedValue(summary.max)).toBe(18);
    expect(definedValue(summary.range)).toBe(8);
    expect(summary.parameter).toEqual(EGG_WEIGHT);
    expect(summary.notes.some((note) => note.includes("R-7"))).toBe(true);
    expect(summary.notes).toContain(INFERENCE_BLOCKED_NOTE);
  });

  it("uses the n - 1 sample denominator for variance, SD and SE", () => {
    const summary = summarise([10, 12, 14, 16, 18]);
    // deviations -4, -2, 0, 2, 4 -> sum of squares 40 -> 40 / 4 = 10
    expect(definedValue(summary.variance)).toBeCloseTo(10, 12);
    expect(definedStatisticOf(summary.variance).basis).toBe("sample");
    expect(definedValue(summary.standardDeviation)).toBeCloseTo(Math.sqrt(10), 12);
    expect(definedStatisticOf(summary.standardDeviation).value).toBeCloseTo(3.1622776601683795, 12);
    // SE = sqrt(10) / sqrt(5) = sqrt(2)
    expect(definedValue(summary.standardError)).toBeCloseTo(1.4142135623730951, 12);
    expect(definedValue(summary.cvPercent)).toBeCloseTo(22.58769757263128, 10);
  });

  it("computes the population variant only when asked and labels it", () => {
    const sample = summarise([10, 12, 14, 16, 18]);
    const population = summarise([10, 12, 14, 16, 18], { varianceBasis: "population" });
    // 40 / 5 = 8
    expect(definedValue(population.variance)).toBeCloseTo(8, 12);
    expect(definedStatisticOf(population.variance).basis).toBe("population");
    expect(definedValue(population.standardDeviation)).toBeCloseTo(2.8284271247461903, 12);
    expect(definedValue(population.cvPercent)).toBeCloseTo(20.203050891044217, 10);
    expect(sample.varianceBasis).toBe("sample");
    expect(population.varianceBasis).toBe("population");
    // The standard error belongs to the sample SD; it is not invented for the population basis.
    expect(undefinedReason(population.standardError)).toBe("not-applicable");
    expect(definedValue(sample.variance)).not.toBeCloseTo(definedValue(population.variance), 6);

    // Population variance is defined at n = 1 and is 0 by construction; the basis label says so.
    const single = summarise([5], { varianceBasis: "population" });
    expect(definedValue(single.variance)).toBe(0);
    expect(definedValue(single.standardDeviation)).toBe(0);
    expect(definedStatisticOf(single.variance).basis).toBe("population");
  });

  it("keeps range = 0 legitimate while spread statistics stay undefined at n = 1", () => {
    const summary = summarise([5]);
    expect(summary.n).toBe(1);
    expect(definedValue(summary.mean)).toBe(5);
    expect(definedValue(summary.median)).toBe(5);
    expect(definedValue(summary.min)).toBe(5);
    expect(definedValue(summary.max)).toBe(5);
    expect(definedValue(summary.range)).toBe(0); // one value genuinely has range 0
    expect(undefinedReason(summary.variance)).toBe("insufficient-n");
    expect(undefinedReason(summary.standardDeviation)).toBe("insufficient-n");
    expect(undefinedReason(summary.standardError)).toBe("insufficient-n");
    expect(undefinedReason(summary.cvPercent)).toBe("insufficient-n");
    expect("value" in summary.variance).toBe(false);
    expect("value" in summary.standardDeviation).toBe(false);
  });

  it("reports every statistic as undefined for an empty series, never as zero", () => {
    const summary = summarise([]);
    expect(summary.n).toBe(0);
    const statistics = [
      summary.mean,
      summary.median,
      summary.variance,
      summary.standardDeviation,
      summary.standardError,
      summary.min,
      summary.max,
      summary.range,
      summary.q1,
      summary.q3,
      summary.iqr,
      summary.cvPercent,
    ];
    for (const statistic of statistics) {
      expect(statistic.status).toBe("undefined");
      expect("value" in statistic).toBe(false);
      if (statistic.status === "undefined") expect(statistic.reason).toBe("no-observations");
    }
    expect(summary.outliers).toHaveLength(0);
  });

  it("treats blank input as missing and non-finite input as invalid, never as zero", () => {
    const blanks = summarise([10, null, 12, undefined, 14]);
    expect(blanks.n).toBe(3);
    expect(blanks.missing).toBe(2);
    expect(blanks.invalid).toBe(0);
    expect(definedValue(blanks.mean)).toBe(12); // 36 / 3, not 36 / 5
    expect(definedValue(blanks.standardDeviation)).toBe(2); // (4 + 0 + 4) / 2 = 4

    const invalid = summarise([10, Number.NaN, Number.POSITIVE_INFINITY, 12]);
    expect(invalid.n).toBe(2);
    expect(invalid.missing).toBe(0);
    expect(invalid.invalid).toBe(2);
    expect(definedValue(invalid.mean)).toBe(11); // 22 / 2
    expect(invalid.notes[0]).toContain("never read as zero");
  });

  it("refuses to divide by a zero mean for CV and keeps the SD", () => {
    const summary = summarise([-2, -1, 1, 2]);
    expect(definedValue(summary.mean)).toBe(0);
    expect(definedValue(summary.standardDeviation)).toBeCloseTo(1.8257418583505538, 12);
    expect(undefinedReason(summary.cvPercent)).toBe("mean-zero");
    expect(valueOrNull(summary.cvPercent)).toBeNull();
  });

  it("reports a negative CV for a negative mean instead of an absolute value", () => {
    const summary = summarise([-1, -2, -3]);
    // mean -2, deviations 1, 0, -1 -> sum of squares 2 -> variance 1 -> SD 1
    expect(definedValue(summary.mean)).toBe(-2);
    expect(definedValue(summary.standardDeviation)).toBe(1);
    expect(definedValue(summary.cvPercent)).toBeCloseTo(-50, 12);
  });
});

describe("quantile convention", () => {
  it("interpolates type-7 quartiles on a quartet", () => {
    const summary = summarise([1, 2, 3, 4]);
    // h = (4 - 1) * p
    expect(definedValue(summary.q1)).toBeCloseTo(1.75, 12); // h = 0.75
    expect(definedValue(summary.median)).toBeCloseTo(2.5, 12); // h = 1.5
    expect(definedValue(summary.q3)).toBeCloseTo(3.25, 12); // h = 2.25
    expect(definedValue(summary.iqr)).toBeCloseTo(1.5, 12);
    expect(definedValue(quantileType7([1, 2, 3, 4], 0.1))).toBeCloseTo(1.3, 12); // h = 0.3
    expect(definedValue(quantileType7([1, 2, 3, 4], 0))).toBe(1);
    expect(definedValue(quantileType7([1, 2, 3, 4], 1))).toBe(4);
  });

  it("returns the single value for every probability at n = 1 and documents the artefact", () => {
    expect(definedValue(quantileType7([7], 0.25))).toBe(7);
    expect(definedValue(quantileType7([7], 0.75))).toBe(7);
    expect(statisticDefinition("q1")?.undefinedWhen).toContain("n = 1");
  });

  it("rejects a probability outside [0, 1] and an empty series as typed results", () => {
    expect(undefinedReason(quantileType7([1, 2], 1.5))).toBe("invalid-probability");
    expect(undefinedReason(quantileType7([1, 2], Number.NaN))).toBe("invalid-probability");
    expect(undefinedReason(quantileType7([], 0.5))).toBe("no-observations");
  });

  it("sorts a copy without mutating the caller's array", () => {
    const values = [3, 1, 2];
    expect(definedValue(quantileType7(values, 0.5))).toBe(2);
    expect(values).toEqual([3, 1, 2]);
  });
});

describe("outlier review flags", () => {
  it("flags the 1.5 x IQR fence crossers and leaves them in the statistics", () => {
    const values = [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 100];
    const summary = summarise(values);
    // q1 = 3.5, q3 = 8.5 -> IQR 5 -> upper fence 16, lower fence -4
    expect(definedValue(summary.q1)).toBe(3.5);
    expect(definedValue(summary.q3)).toBe(8.5);
    expect(definedValue(summary.iqr)).toBe(5);
    expect(summary.outliers).toHaveLength(1);
    expect(summary.outliers[0]).toEqual({ index: 10, value: 100, direction: "high", fence: 16 });
    // The flagged egg stays in n and in the mean: flagged, never deleted.
    expect(summary.n).toBe(11);
    expect(definedValue(summary.mean)).toBeCloseTo(14.090909090909092, 12);
  });

  it("flags a low value against the lower fence", () => {
    const summary = summarise([-100, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10]);
    expect(summary.outliers).toHaveLength(1);
    expect(summary.outliers[0]?.direction).toBe("low");
    expect(summary.outliers[0]?.value).toBe(-100);
    expect(summary.outliers[0]?.fence).toBeCloseTo(-5, 12); // 2.5 - 1.5 * 5
  });

  it("can be switched off explicitly without changing any statistic", () => {
    const on = summarise([1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 100]);
    const off = summarise([1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 100], { outlierRule: "none" });
    expect(off.outlierRule).toBe("none");
    expect(off.outliers).toHaveLength(0);
    expect(definedValue(off.mean)).toBe(definedValue(on.mean));
    expect(off.n).toBe(on.n);
  });

  it("flags nothing when the data are constant", () => {
    const summary = summarise([60, 60, 60, 60]);
    expect(definedValue(summary.iqr)).toBe(0);
    expect(summary.outliers).toHaveLength(0);
  });
});

describe("correlation", () => {
  it("computes Pearson r by hand", () => {
    const result = correlate({
      rows: [row("o1", 1, 1), row("o2", 2, 3), row("o3", 3, 2)],
      method: "pearson",
      xParameter: EGG_WEIGHT,
      yParameter: HAUGH_UNIT,
    });
    expect(result.status).toBe("defined");
    if (result.status !== "defined") return;
    // mean 2 and 2; covariance 1; sum of squares 2 and 2 -> 1 / 2
    expect(result.coefficient).toBeCloseTo(0.5, 12);
    expect(result.pairsUsed).toBe(3);
    expect(result.rowsTotal).toBe(3);
  });

  it("reaches +1 for a perfect line without clamping", () => {
    const result = correlate({
      rows: [row("o1", 1, 2), row("o2", 2, 4), row("o3", 3, 6), row("o4", 4, 8)],
      method: "pearson",
      xParameter: EGG_WEIGHT,
      yParameter: EGG_LENGTH,
    });
    expect(result.status).toBe("defined");
    if (result.status !== "defined") return;
    expect(result.coefficient).toBeCloseTo(1, 12);
  });

  it("drops incomplete pairs pairwise and counts what it used", () => {
    const result = correlate({
      rows: [row("o1", 1, 2), row("o2", 2, null), row("o3", null, 6), row("o4", 4, 8), row("o5", 5, 10)],
      method: "pearson",
      xParameter: EGG_WEIGHT,
      yParameter: HAUGH_UNIT,
    });
    expect(result.status).toBe("defined");
    if (result.status !== "defined") return;
    expect(result.rowsTotal).toBe(5);
    expect(result.pairsUsed).toBe(3); // o1, o4, o5
    expect(result.xMissing).toBe(1); // o3
    expect(result.yMissing).toBe(1); // o2
    expect(result.coefficient).toBeCloseTo(1, 12); // y = 2x on the complete pairs
  });

  it("refuses to correlate rows from different measurement contexts", () => {
    const result = correlate({
      rows: [row("o1", 1, 2), row("o2", 2, 4, compatibilityKeyFor({ ...CONTEXT, datasetVersion: 4 }))],
      method: "pearson",
      xParameter: EGG_WEIGHT,
      yParameter: HAUGH_UNIT,
    });
    expect(result.status).toBe("refused");
    if (result.status !== "refused") return;
    expect(result.code).toBe("incompatible-groups");
    expect(result.keysSeen).toEqual([KEY, `${KEY.split("::").slice(0, 2).join("::")}::v4`]);
    expect("coefficient" in result).toBe(false);
  });

  it("refuses a missing compatibility key and a duplicated pairing", () => {
    const missingKey = correlate({
      rows: [row("o1", 1, 2), row("o2", 2, 4, "")],
      method: "pearson",
      xParameter: EGG_WEIGHT,
      yParameter: HAUGH_UNIT,
    });
    expect(missingKey.status).toBe("refused");
    if (missingKey.status === "refused") expect(missingKey.code).toBe("empty-compatibility-key");

    const duplicate = correlate({
      rows: [row("o1", 1, 2), row("o1", 2, 4)],
      method: "pearson",
      xParameter: EGG_WEIGHT,
      yParameter: HAUGH_UNIT,
    });
    expect(duplicate.status).toBe("refused");
    if (duplicate.status === "refused") {
      expect(duplicate.code).toBe("duplicate-row");
      expect(duplicate.keysSeen).toEqual(["o1"]);
    }
  });

  it("uses midranks so ties do not inflate the coefficient to 1", () => {
    const result = correlate({
      rows: [row("o1", 1, 10), row("o2", 2, 20), row("o3", 2, 30), row("o4", 3, 40)],
      method: "spearman",
      xParameter: EGG_WEIGHT,
      yParameter: HAUGH_UNIT,
    });
    expect(result.status).toBe("defined");
    if (result.status !== "defined") return;
    // ranks x = [1, 2.5, 2.5, 4]; ranks y = [1, 2, 3, 4]
    expect(result.coefficient).toBeCloseTo(0.9486832980505138, 12);
    expect(result.coefficient).not.toBeCloseTo(1, 6);
  });

  it("computes midranks as the average of the tied positions", () => {
    const ranks = midranks([2, 2, 3]);
    expect(ranks.status).toBe("defined");
    if (ranks.status !== "defined") return;
    expect(ranks.ranks).toEqual([1.5, 1.5, 3]);
    const tied = midranks([5, 4, 4, 1]);
    if (tied.status !== "defined") return;
    expect(tied.ranks).toEqual([4, 2.5, 2.5, 1]);
    expect(midranks([]).status).toBe("undefined");
    expect(midranks([1, Number.NaN]).status).toBe("undefined");
  });

  it("separates Pearson from Spearman where the tie structure matters", () => {
    const rows = [row("o1", 1, 3), row("o2", 1, 1), row("o3", 2, 4), row("o4", 3, 2)];
    const pearson = correlate({ rows, method: "pearson", xParameter: EGG_WEIGHT, yParameter: HAUGH_UNIT });
    const spearman = correlate({ rows, method: "spearman", xParameter: EGG_WEIGHT, yParameter: HAUGH_UNIT });
    expect(pearson.status).toBe("defined");
    expect(spearman.status).toBe("defined");
    if (pearson.status !== "defined" || spearman.status !== "defined") return;
    expect(pearson.coefficient).toBeCloseTo(0.13483997249264842, 12);
    // midranks x = [1.5, 1.5, 3, 4]; ranks y = [3, 1, 4, 2] -> 1 / sqrt(22.5)
    expect(spearman.coefficient).toBeCloseTo(0.21081851067789195, 12);
  });

  it("reports undefined correlations with a reason, never 0", () => {
    const constant = correlate({
      rows: [row("o1", 1, 5), row("o2", 2, 5), row("o3", 3, 5)],
      method: "pearson",
      xParameter: EGG_WEIGHT,
      yParameter: HAUGH_UNIT,
    });
    expect(constant.status).toBe("undefined");
    if (constant.status === "undefined") {
      expect(constant.reason).toBe("zero-variance");
      expect(constant.pairsUsed).toBe(3);
    }
    expect("coefficient" in constant).toBe(false);

    const onePair = correlate({
      rows: [row("o1", 1, 2), row("o2", 2, null), row("o3", null, 3)],
      method: "pearson",
      xParameter: EGG_WEIGHT,
      yParameter: HAUGH_UNIT,
    });
    expect(onePair.status).toBe("undefined");
    if (onePair.status === "undefined") {
      expect(onePair.reason).toBe("insufficient-n");
      expect(onePair.pairsUsed).toBe(1);
    }

    const empty = correlate({ rows: [], method: "spearman", xParameter: EGG_WEIGHT, yParameter: HAUGH_UNIT });
    expect(empty.status).toBe("undefined");
    if (empty.status === "undefined") expect(empty.reason).toBe("no-observations");

    const allTied = correlate({
      rows: [row("o1", 5, 1), row("o2", 5, 2), row("o3", 5, 3)],
      method: "spearman",
      xParameter: EGG_WEIGHT,
      yParameter: HAUGH_UNIT,
    });
    expect(allTied.status).toBe("undefined");
    if (allTied.status === "undefined") expect(allTied.reason).toBe("zero-variance");
  });
});

describe("treatment-level summaries", () => {
  const control = treatment({ id: "t1", projectId: "p1", label: "Control", experimentalUnit: "egg" });
  const methionine = treatment({ id: "t2", projectId: "p1", label: "Methionine", experimentalUnit: "flock" });
  const treatments = [methionine, control];

  // Control: four eggs, each its own experimental unit. 60, 61, 59, 62 -> mean 60.5.
  const controlRows = [
    treatmentRow("o1", identity("s1", "t1"), 60),
    treatmentRow("o2", identity("s2", "t1"), 61),
    treatmentRow("o3", identity("s3", "t1"), 59),
    treatmentRow("o4", identity("s4", "t1"), 62),
  ];
  // Methionine: three eggs from one flock, so they share the flock cluster. 50, 51, 52.
  const flockRows = [
    treatmentRow("o5", identity("s5", "t2", "f1", 1), 50),
    treatmentRow("o6", identity("s6", "t2", "f1", 2), 51),
    treatmentRow("o7", identity("s7", "t2", "f1", 3), 52),
  ];

  it("counts independent eggs and excludes a shared cluster by default", () => {
    const result = summariseByTreatment({
      projectId: "p1",
      parameter: EGG_WEIGHT,
      treatments,
      observations: [...controlRows, ...flockRows],
    });
    expect(result.inferentialClaimsBlocked).toBe(true);
    expect(result.policy).toBe("independent-units-only");
    expect(result.groups).toHaveLength(2);
    const [first, second] = result.groups;
    expect(first?.treatmentId).toBe("t1");
    expect(first?.summary.n).toBe(4);
    expect(definedValue(summaryOf(first).mean)).toBe(60.5);
    expect(definedValue(summaryOf(first).standardDeviation)).toBeCloseTo(1.2909944487358056, 12);
    expect(first?.independence).toEqual({
      experimentalUnit: "egg",
      independentCount: 4,
      nonIndependentCount: 0,
      unknownUnitCount: 0,
      includedNonIndependent: 0,
      pseudoreplicationWarning: null,
    });

    expect(second?.treatmentId).toBe("t2");
    expect(second?.observationsInGroup).toBe(3);
    expect(second?.summary.n).toBe(0);
    expect(second?.summary.mean.status).toBe("undefined");
    if (second?.summary.mean.status === "undefined")
      expect(second.summary.mean.reason).toBe("no-observations");
    expect(second?.independence.nonIndependentCount).toBe(3);
    expect(second?.independence.pseudoreplicationWarning).toContain("not independent experimental units");
    expect(second?.excludedFromGroup).toHaveLength(3);
    expect(second?.excludedFromGroup.every((exclusion) => exclusion.reason === "non-independent-unit")).toBe(
      true,
    );
    expect(result.groups.every((group) => group.inferentialClaimsBlocked)).toBe(true);
  });

  it("counts the cluster only under the explicit include-with-warning policy", () => {
    const result = summariseByTreatment({
      projectId: "p1",
      parameter: EGG_WEIGHT,
      treatments,
      observations: [...controlRows, ...flockRows],
      policy: "include-with-warning",
    });
    const flockGroup = result.groups.find((group) => group.treatmentId === "t2");
    expect(flockGroup?.summary.n).toBe(3);
    expect(definedValue(summaryOf(flockGroup).mean)).toBe(51);
    expect(definedValue(summaryOf(flockGroup).standardDeviation)).toBe(1);
    expect(flockGroup?.independence.includedNonIndependent).toBe(3);
    // The warning must state both facts verbatim: the eggs are not independent
    // replicates, and the numbers are descriptive only.
    expect(flockGroup?.independence.pseudoreplicationWarning).toContain("not independent replicates");
    expect(flockGroup?.independence.pseudoreplicationWarning).toContain("no inferential claim");
    expect(flockGroup?.independence.pseudoreplicationWarning).toContain("descriptive statistics");
    expect(flockGroup?.inferentialClaimsBlocked).toBe(true);
    expect(flockGroup?.excludedFromGroup).toHaveLength(0);
  });

  it("keeps aggregates, synthetic observations and other projects out of every group", () => {
    const result = summariseByTreatment({
      projectId: "p1",
      parameter: EGG_WEIGHT,
      treatments,
      observations: [
        ...controlRows,
        treatmentRow("agg1", identity("s8", "t1"), 60, "aggregate"),
        treatmentRow("syn1", identity("s9", "t1"), 60, "synthetic"),
        { ...treatmentRow("other1", { ...identity("s10", "t1"), projectId: "p2" }, 60) },
      ],
    });
    const reasons = result.excluded.map((exclusion) => `${exclusion.observationId}:${exclusion.reason}`);
    expect(reasons).toEqual([
      "agg1:aggregate-not-per-egg",
      "syn1:synthetic-not-per-egg",
      "other1:other-project",
    ]);
    expect(result.groups).toHaveLength(1);
    expect(result.groups[0]?.summary.n).toBe(4);
  });

  it("puts eggs with no treatment last and refuses to claim independence for them", () => {
    const result = summariseByTreatment({
      projectId: "p1",
      parameter: EGG_WEIGHT,
      treatments,
      observations: [...controlRows, treatmentRow("o9", identity("s9", null), 55)],
    });
    expect(result.groups.map((group) => group.treatmentId)).toEqual(["t1", null]);
    const unassigned = result.groups[1];
    expect(unassigned?.treatmentLabel).toBe("No treatment assigned");
    expect(unassigned?.independence.experimentalUnit).toBe("unknown");
    expect(unassigned?.independence.unknownUnitCount).toBe(1);
    expect(unassigned?.summary.n).toBe(0);
  });

  it("summarises every per-egg observation of a project and warns about the cluster", () => {
    const result = summarisePerEgg({
      projectId: "p1",
      parameter: EGG_WEIGHT,
      treatments,
      observations: [
        ...controlRows,
        ...flockRows,
        treatmentRow("agg1", identity("s8", "t1"), 60, "aggregate"),
      ],
    });
    expect(result.summary.n).toBe(7);
    // 395 / 7
    expect(definedValue(result.summary.mean)).toBeCloseTo(56.42857142857143, 12);
    expect(result.excluded.map((exclusion) => exclusion.observationId)).toEqual(["agg1"]);
    expect(result.nonIndependentCount).toBe(3);
    expect(result.pseudoreplicationWarning).not.toBeNull();
    expect(result.inferentialClaimsBlocked).toBe(true);
  });

  it("flags eggs that share a bird or cage cluster as non-independent", () => {
    const birdLevel = treatment({ id: "t3", projectId: "p1", label: "Bird level", experimentalUnit: "bird" });
    const result = summariseByTreatment({
      projectId: "p1",
      parameter: EGG_WEIGHT,
      treatments: [birdLevel],
      // Two eggs of the same flock and treatment: the record carries no bird id, so the
      // finest cluster the guard can prove is flock x treatment.
      observations: [
        treatmentRow("b1", identity("sb1", "t3", "f2", 1), 55),
        treatmentRow("b2", identity("sb2", "t3", "f2", 2), 57),
      ],
    });
    expect(result.groups).toHaveLength(1);
    expect(result.groups[0]?.independence.experimentalUnit).toBe("bird");
    expect(result.groups[0]?.independence.nonIndependentCount).toBe(2);
    expect(result.groups[0]?.summary.n).toBe(0);
  });

  it("keeps a lone egg of a clustered unit as an independent replicate", () => {
    const cageLevel = treatment({ id: "t4", projectId: "p1", label: "Cage level", experimentalUnit: "cage" });
    const result = summariseByTreatment({
      projectId: "p1",
      parameter: EGG_WEIGHT,
      treatments: [cageLevel],
      observations: [treatmentRow("c1", identity("sc1", "t4", "f3", 1), 58)],
    });
    expect(result.groups[0]?.independence.independentCount).toBe(1);
    expect(result.groups[0]?.independence.pseudoreplicationWarning).toBeNull();
    expect(definedValue(summaryOf(result.groups[0]).mean)).toBe(58);
  });

  it("is deterministic: identical input gives byte-identical output", () => {
    const input = {
      projectId: "p1",
      parameter: EGG_WEIGHT,
      treatments,
      observations: [...controlRows, ...flockRows],
    } as const;
    const first = JSON.stringify(summariseByTreatment(input));
    const second = JSON.stringify(summariseByTreatment(input));
    expect(second).toBe(first);
    const summaryInput = { parameter: EGG_WEIGHT, values: [10, 12, 14, 16, 18] } as const;
    expect(JSON.stringify(summariseNumeric(summaryInput))).toBe(
      JSON.stringify(summariseNumeric(summaryInput)),
    );
  });
});

describe("typed values instead of NaN, Infinity or zero", () => {
  it("refuses to package a non-finite arithmetic result as a value", () => {
    expect(definedStatistic(Number.NaN).status).toBe("undefined");
    expect(undefinedReason(definedStatistic(Number.POSITIVE_INFINITY))).toBe("non-finite-result");
    expect(undefinedReason(definedStatistic(Number.NEGATIVE_INFINITY))).toBe("non-finite-result");
    expect(definedValue(definedStatistic(0))).toBe(0);
  });

  it("maps valueOrNull to null, never to 0", () => {
    expect(valueOrNull(definedStatistic(0))).toBe(0);
    expect(valueOrNull(summarise([]).mean)).toBeNull();
    expect(valueOrNull(summarise([1]).variance)).toBeNull();
  });

  it("carries no NaN or Infinity in any summary value", () => {
    const summary = summarise([10, Number.NaN, 12, 14]);
    for (const statistic of [
      summary.mean,
      summary.median,
      summary.variance,
      summary.standardDeviation,
      summary.standardError,
      summary.min,
      summary.max,
      summary.range,
      summary.q1,
      summary.q3,
      summary.iqr,
      summary.cvPercent,
    ]) {
      if (statistic.status === "defined") expect(Number.isFinite(statistic.value)).toBe(true);
    }
  });
});

describe("NumPy comparison fixture", () => {
  it("matches the engine for every summary case", () => {
    for (const testCase of NUMPY_COMPARISON_FIXTURE.summaries) {
      const summary = summarise(testCase.values);
      expect(summary.n, testCase.id).toBe(testCase.expected.n);
      expect(summary.missing, testCase.id).toBe(testCase.expected.missing);
      expect(summary.invalid, testCase.id).toBe(testCase.expected.invalid);
      for (const field of [
        "mean",
        "median",
        "variance",
        "standardDeviation",
        "standardError",
        "min",
        "max",
        "range",
        "q1",
        "q3",
        "iqr",
        "cvPercent",
      ] as const) {
        const expected = testCase.expected[field];
        const actual = summary[field];
        if (expected === null) {
          expect(actual.status, `${testCase.id}.${field}`).toBe("undefined");
          continue;
        }
        expect(definedValue(actual), `${testCase.id}.${field}`).toBeCloseTo(expected, 10);
      }
    }
  });

  it("matches the engine for every correlation case", () => {
    for (const testCase of NUMPY_COMPARISON_FIXTURE.correlations) {
      const rows = testCase.x.map((x, index) => row(`o${index + 1}`, x, testCase.y[index]));
      const result = correlate({
        rows,
        method: testCase.method,
        xParameter: EGG_WEIGHT,
        yParameter: HAUGH_UNIT,
      });
      expect(result.status, testCase.id).toBe("defined");
      if (result.status !== "defined") continue;
      expect(result.coefficient, testCase.id).toBeCloseTo(testCase.expected, 10);
    }
  });

  it("serialises to a stable JSON artefact for the verification harness", () => {
    const json = JSON.stringify(NUMPY_COMPARISON_FIXTURE);
    expect(JSON.parse(json)).toEqual(NUMPY_COMPARISON_FIXTURE);
    expect(JSON.stringify(NUMPY_COMPARISON_FIXTURE)).toBe(json);
    const ids = NUMPY_COMPARISON_FIXTURE.summaries.map((testCase) => testCase.id);
    expect(new Set(ids).size).toBe(ids.length);
  });
});

describe("correlation result shape", () => {
  it("names the method, context and the pair count on success", () => {
    const result: CorrelationResult = correlate({
      rows: [row("o1", 1, 2), row("o2", 2, 4), row("o3", 3, 6)],
      method: "spearman",
      xParameter: EGG_WEIGHT,
      yParameter: EGG_LENGTH,
    });
    expect(result.status).toBe("defined");
    if (result.status !== "defined") return;
    expect(result.method).toBe("spearman");
    expect(result.compatibilityKey).toBe(KEY);
    expect(result.xParameter).toEqual(EGG_WEIGHT);
    expect(result.yParameter).toEqual(EGG_LENGTH);
    expect(result.pairsUsed).toBe(3);
    expect(result.xInvalid).toBe(0);
    expect(result.yInvalid).toBe(0);
  });

  it("counts a non-finite value as invalid rather than using it", () => {
    const result = correlate({
      rows: [row("o1", 1, 2), row("o2", Number.NaN, 4), row("o3", 3, 6)],
      method: "pearson",
      xParameter: EGG_WEIGHT,
      yParameter: HAUGH_UNIT,
    });
    expect(result.status).toBe("defined");
    if (result.status !== "defined") return;
    expect(result.pairsUsed).toBe(2);
    expect(result.xInvalid).toBe(1);
  });
});
