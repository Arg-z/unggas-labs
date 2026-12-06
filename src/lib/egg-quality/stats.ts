import {
  isIndependentExperimentalUnit,
  perEggEligibility,
  type ObservationContractReason,
  type SampleIdentity,
} from "./observation-contract";
import type { ExperimentalUnit, ObservationType, Treatment } from "./schema";

/**
 * Descriptive statistics for Product 004 (acceptance A13).
 *
 * Every definition is pinned here and exported so the UI can name it beside the
 * number it renders: a mean, a sample variance and a type-7 quartile are
 * conventions, not facts that speak for themselves.
 *
 * Three rules run through the whole module:
 *
 * 1. Missing input stays missing. A null or undefined value counts as missing
 *    and never enters a calculation; it is never read as zero (A4).
 * 2. An undefined statistic is reported as undefined, with a reason. Variance,
 *    SD and SE need n >= 2; CV needs a non-zero mean; a correlation needs two
 *    varying series. None of those is ever reported as 0, and no NaN or
 *    Infinity leaves this module as a value.
 * 3. Nothing here is inferential. No p-values, no significance labels, no
 *    standard errors used as confidence intervals: that is Product 006 scope.
 */

export const STATISTIC_IDS = [
  "n",
  "missing",
  "invalid",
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
  "pearson",
  "spearman",
  "outlierReview",
] as const;

export type StatisticId = (typeof STATISTIC_IDS)[number];

/** The one quantile convention this module uses, named so it can be checked. */
export const QUANTILE_CONVENTION = "R-7 (type 7, linear interpolation)" as const;

export const QUANTILE_CONVENTION_NOTE =
  "Quartiles and the median are R-7 type-7 quantiles: the sorted values are indexed at position h = (n - 1)p and the two neighbouring order statistics are linearly interpolated. This is the default of R's quantile(type = 7), NumPy's method=\"linear\" and Excel's QUANTILE.INC. Product 003's helper uses the same convention, so numbers stay comparable across products; Product 004 keeps its own module because it needs typed undefined results.";

export const OUTLIER_RULE_ID = "tukey-1.5-iqr" as const;

export const INFERENCE_BLOCKED_NOTE =
  "Descriptive statistics only. No p-value, significance label, confidence interval or model-based inference is computed from these numbers; inferential testing is Product 006 scope.";

export type OutlierRule = typeof OUTLIER_RULE_ID | "none";

export type VarianceBasis = "sample" | "population";

export interface StatisticDefinition {
  /** Identifier the UI renders with the value. */
  readonly id: StatisticId;
  readonly label: string;
  /** The equation or counting rule, exactly as computed. */
  readonly definition: string;
  /** How the unit of the input carries through. */
  readonly unitRule: string;
  /** Smallest valid n for which this statistic has a value. */
  readonly minimumN: number;
  /** When the statistic is reported as undefined instead of a number. */
  readonly undefinedWhen: string;
  /** Named convention where the definition depends on one; null when none applies. */
  readonly convention: string | null;
}

export const STATISTIC_DEFINITIONS: readonly StatisticDefinition[] = [
  {
    id: "n",
    label: "Valid n",
    definition: "Count of observations that are present and finite. This is the n of every statistic below.",
    unitRule: "A count; unitless.",
    minimumN: 0,
    undefinedWhen: "Never: a count is always a number, 0 for an empty series.",
    convention: null,
  },
  {
    id: "missing",
    label: "Missing n",
    definition: "Count of inputs that are null or undefined. A blank input is missing, never zero.",
    unitRule: "A count; unitless.",
    minimumN: 0,
    undefinedWhen: "Never.",
    convention: null,
  },
  {
    id: "invalid",
    label: "Invalid n",
    definition:
      "Count of inputs that are present numbers but not finite (NaN, Infinity, -Infinity). They never enter a calculation and are never coerced to a number.",
    unitRule: "A count; unitless.",
    minimumN: 0,
    undefinedWhen: "Never.",
    convention: null,
  },
  {
    id: "mean",
    label: "Mean",
    definition:
      "The arithmetic mean x̄ = Σxᵢ / n over the valid observations, summed in the input order. Defined for n ≥ 1 and reported in the same unit as the input.",
    unitRule: "Same unit as the input; no conversion is applied.",
    minimumN: 1,
    undefinedWhen: "n = 0.",
    convention: null,
  },
  {
    id: "median",
    label: "Median",
    definition:
      "The type-7 quantile at p = 0.50: the middle value for an odd n, and the linearly interpolated midpoint of the two middle values for an even n. Defined for n ≥ 1.",
    unitRule: "Same unit as the input.",
    minimumN: 1,
    undefinedWhen: "n = 0.",
    convention: QUANTILE_CONVENTION,
  },
  {
    id: "variance",
    label: "Variance",
    definition:
      'Sample variance s² = Σ(xᵢ - x̄)² / (n - 1). A population variance with denominator n is available only when the caller asks for it explicitly, and every result then carries basis "population".',
    unitRule: "Squared input unit; reported as a number in squared units.",
    minimumN: 2,
    undefinedWhen:
      "n < 2 for the sample basis (a single value has no sample spread, and 0 would be a fabricated value). The population basis is defined from n = 1 and is labelled as such.",
    convention: "n - 1 sample denominator (Bessel-corrected).",
  },
  {
    id: "standardDeviation",
    label: "Standard deviation",
    definition: "s = √s², using the same denominator as the variance.",
    unitRule: "Same unit as the input.",
    minimumN: 2,
    undefinedWhen: "n < 2 for the sample basis; otherwise inherited from the variance.",
    convention: "Sample standard deviation (n - 1).",
  },
  {
    id: "standardError",
    label: "Standard error of the mean",
    definition: "SE = s / √n, using the sample standard deviation.",
    unitRule: "Same unit as the input.",
    minimumN: 2,
    undefinedWhen:
      "n < 2, or a population basis was requested (the standard error is a property of the sample SD).",
    convention: null,
  },
  {
    id: "min",
    label: "Minimum",
    definition:
      "The smallest finite value in the series, reported in the input unit. Defined for n ≥ 1; a blank input is missing and never becomes the minimum.",
    unitRule: "Same unit as the input.",
    minimumN: 1,
    undefinedWhen: "n = 0.",
    convention: null,
  },
  {
    id: "max",
    label: "Maximum",
    definition:
      "The largest finite value in the series, reported in the input unit. Defined for n ≥ 1; a blank input is missing and never becomes the maximum.",
    unitRule: "Same unit as the input.",
    minimumN: 1,
    undefinedWhen: "n = 0.",
    convention: null,
  },
  {
    id: "range",
    label: "Range",
    definition:
      "The range is the difference between the largest and the smallest valid observation: range = max - min. With a single observation max and min are that same value, so the range is 0 rather than undefined.",
    unitRule: "Same unit as the input; no conversion is applied.",
    minimumN: 1,
    undefinedWhen:
      "n = 0, because there is no extreme to subtract; with n = 1 the range is 0 by construction.",
    convention: null,
  },
  {
    id: "q1",
    label: "First quartile",
    definition:
      "The lower quartile, also the 25th percentile: the type-7 quantile at p = 0.25, linearly interpolated between the two neighbouring order statistics. Defined for n ≥ 1.",
    unitRule: "Same unit as the input.",
    minimumN: 1,
    undefinedWhen:
      "n = 0. With n = 1 every quantile equals that single value; that is an interpolation artefact, not evidence of spread.",
    convention: QUANTILE_CONVENTION,
  },
  {
    id: "q3",
    label: "Third quartile",
    definition:
      "The upper quartile, also the 75th percentile: the type-7 quantile at p = 0.75, linearly interpolated between the two neighbouring order statistics. Defined for n ≥ 1.",
    unitRule: "Same unit as the input.",
    minimumN: 1,
    undefinedWhen: "n = 0. See q1 on the n = 1 case.",
    convention: QUANTILE_CONVENTION,
  },
  {
    id: "iqr",
    label: "Interquartile range",
    definition:
      "The interquartile range is the distance between the third and the first quartile: IQR = q3 - q1, both taken from the type-7 convention. It spans the middle 50 % of the observations, carries the input unit, and is defined for n ≥ 1; with n = 1 the quartiles coincide, so the IQR is 0.",
    unitRule: "Same unit as the input.",
    minimumN: 1,
    undefinedWhen: "n = 0.",
    convention: QUANTILE_CONVENTION,
  },
  {
    id: "cvPercent",
    label: "Coefficient of variation",
    definition: "CV % = (s / x̄) × 100, using the sample standard deviation.",
    unitRule: "Percent; unitless ratio of two values in the same unit.",
    minimumN: 2,
    undefinedWhen:
      "n < 2, or x̄ = 0 (division by zero: CV is undefined, never 0 or infinite). A negative mean yields a negative CV %; no absolute value is applied silently.",
    convention: null,
  },
  {
    id: "pearson",
    label: "Pearson correlation",
    definition: "r = Σ(xᵢ - x̄)(yᵢ - ȳ) / √(Σ(xᵢ - x̄)² · Σ(yᵢ - ȳ)²) over the pairwise-complete rows.",
    unitRule: "Unitless; the variables may carry different units.",
    minimumN: 2,
    undefinedWhen:
      "Fewer than 2 complete pairs, or either variable has zero variance (constant). Never 0 by default.",
    convention: "Pairwise-complete deletion; not clamped to ±1.",
  },
  {
    id: "spearman",
    label: "Spearman rank correlation",
    definition: "ρ = Pearson correlation of the midranks of x and the midranks of y.",
    unitRule: "Unitless; computed on ranks.",
    minimumN: 2,
    undefinedWhen: "Fewer than 2 complete pairs, or every value of a variable is tied (zero rank variance).",
    convention:
      "Midranks: a tie group spanning positions i..j receives the average rank (i + j) / 2 with 1-based positions.",
  },
  {
    id: "outlierReview",
    label: "Outlier review candidates",
    definition:
      "Observations below Q1 - 1.5·IQR or above Q3 + 1.5·IQR (Tukey's inner fences). They are flagged for review and stay in every statistic above; nothing is removed or reweighted.",
    unitRule: "Reported with the value and the fence it crossed, in the input unit.",
    minimumN: 1,
    undefinedWhen:
      "Never: the flag list is empty when no value crosses a fence or when the rule is disabled.",
    convention: OUTLIER_RULE_ID,
  },
];

const DEFINITION_BY_ID: ReadonlyMap<StatisticId, StatisticDefinition> = new Map(
  STATISTIC_DEFINITIONS.map((definition) => [definition.id, definition]),
);

/** Definition record for one statistic, or null for an unknown id. */
export function statisticDefinition(id: StatisticId): StatisticDefinition | null {
  return DEFINITION_BY_ID.get(id) ?? null;
}

export type StatisticUndefinedReason =
  /** No usable observation at all. */
  | "no-observations"
  /** Fewer observations than the statistic needs (n < 2 for spread). */
  | "insufficient-n"
  /** A ratio whose denominator is zero. */
  | "mean-zero"
  /** The statistic does not exist for the requested configuration, e.g. SE on a population basis. */
  | "not-applicable"
  /** A variable is constant, so a correlation has no direction to measure. */
  | "zero-variance"
  /** The arithmetic produced NaN or ±Infinity; no value is reported instead. */
  | "non-finite-result"
  /** A probability outside [0, 1] was requested. */
  | "invalid-probability";

export interface StatisticDefined {
  readonly status: "defined";
  readonly value: number;
  /** Set for statistics that depend on the variance denominator. */
  readonly basis: VarianceBasis | null;
}

export interface StatisticUndefined {
  readonly status: "undefined";
  readonly reason: StatisticUndefinedReason;
  readonly message: string;
}

export type StatisticValue = StatisticDefined | StatisticUndefined;

/** Builds a defined statistic, refusing to carry a non-finite value. */
export function definedStatistic(value: number, basis: VarianceBasis | null = null): StatisticValue {
  if (!Number.isFinite(value)) {
    return {
      status: "undefined",
      reason: "non-finite-result",
      message: `The computation produced ${String(value)}, which is not a finite number, so no value is reported.`,
    };
  }
  return { status: "defined", value, basis };
}

export function undefinedStatistic(reason: StatisticUndefinedReason, message: string): StatisticUndefined {
  return { status: "undefined", reason, message };
}

/** Number for a chart, or null when the statistic is undefined. Never 0 as a stand-in. */
export function valueOrNull(statistic: StatisticValue): number | null {
  return statistic.status === "defined" ? statistic.value : null;
}

interface PartitionedValues {
  readonly numbers: readonly number[];
  readonly missing: number;
  readonly invalid: number;
}

function partitionValues(values: readonly (number | null | undefined)[]): PartitionedValues {
  const numbers: number[] = [];
  let missing = 0;
  let invalid = 0;
  for (const value of values) {
    if (value === null || value === undefined) {
      missing += 1;
      continue;
    }
    if (!Number.isFinite(value)) {
      invalid += 1;
      continue;
    }
    numbers.push(value);
  }
  return { numbers, missing, invalid };
}

function arithmeticMean(values: readonly number[]): number {
  let total = 0;
  for (const value of values) total += value;
  return total / values.length;
}

/** Copy of the values in ascending order; the input array is never mutated. */
export function sortNumeric(values: readonly number[]): readonly number[] {
  return [...values].sort((left, right) => left - right);
}

/**
 * Type-7 quantile (see QUANTILE_CONVENTION). Accepts blanks: they are missing
 * and dropped, never read as zero. Defined for n >= 1; with n = 1 every
 * probability returns that value.
 */
export function quantileType7(
  values: readonly (number | null | undefined)[],
  probability: number,
): StatisticValue {
  const label = `Quantile (p = ${String(probability)})`;
  if (!Number.isFinite(probability) || probability < 0 || probability > 1) {
    return undefinedStatistic(
      "invalid-probability",
      `${label}: the probability must be a finite number between 0 and 1.`,
    );
  }
  const { numbers } = partitionValues(values);
  if (numbers.length === 0) {
    return undefinedStatistic(
      "no-observations",
      `${label}: there is no valid observation to interpolate between.`,
    );
  }
  const sorted = sortNumeric(numbers);
  const position = (sorted.length - 1) * probability;
  const lower = Math.floor(position);
  const upper = Math.ceil(position);
  if (lower === upper) return definedStatistic(sorted[lower]);
  const low = sorted[lower];
  const high = sorted[upper];
  return definedStatistic(low + (high - low) * (position - lower));
}

export type MidrankResult =
  | { readonly status: "defined"; readonly ranks: readonly number[] }
  | { readonly status: "undefined"; readonly reason: StatisticUndefinedReason; readonly message: string };

/**
 * Ranks with midranks for ties: the tie group spanning the 1-based positions
 * i..j receives (i + j) / 2, so the ranks still sum to n(n + 1)/2.
 */
export function midranks(values: readonly number[]): MidrankResult {
  if (values.length === 0) {
    return { status: "undefined", reason: "no-observations", message: "Ranks need at least one value." };
  }
  if (values.some((value) => !Number.isFinite(value))) {
    return {
      status: "undefined",
      reason: "non-finite-result",
      message: "Ranks need finite values; a non-finite value has no order position.",
    };
  }
  const ordered = values
    .map((value, index) => ({ value, index }))
    .sort((left, right) => left.value - right.value);
  const ranks: number[] = new Array<number>(values.length).fill(0);
  let cursor = 0;
  while (cursor < ordered.length) {
    let end = cursor;
    while (end + 1 < ordered.length && ordered[end + 1].value === ordered[cursor].value) end += 1;
    const rank = (cursor + end) / 2 + 1;
    for (let position = cursor; position <= end; position += 1) {
      ranks[ordered[position].index] = rank;
    }
    cursor = end + 1;
  }
  return { status: "defined", ranks };
}

interface ParameterIdentityShape {
  /** Stable key of what was measured, e.g. "derived:EQ-F-010" or "measurement:eggWeight". */
  readonly parameterKey: string;
  /** Human label for the axis and the table header. */
  readonly label: string;
  /** Canonical unit of every value in the series; no conversion happens in this module. */
  readonly unit: string;
  /** Protocol variant the values share, e.g. "albumen-height-3pt"; values with different protocol keys are not comparable. */
  readonly protocolKey: string;
}

export type ParameterIdentity = ParameterIdentityShape;

export interface NumericSummaryInput {
  readonly parameter: ParameterIdentity;
  readonly values: readonly (number | null | undefined)[];
  /** Defaults to "sample" (n - 1). Population must be asked for and is labelled on every result. */
  readonly varianceBasis?: VarianceBasis;
  /** Defaults to Tukey's 1.5 × IQR review flags. */
  readonly outlierRule?: OutlierRule;
}

export interface OutlierFlag {
  /** Index in the values array as supplied, so the UI can highlight that egg. */
  readonly index: number;
  readonly value: number;
  readonly direction: "low" | "high";
  readonly fence: number;
}

export interface NumericSummary {
  readonly parameter: ParameterIdentity;
  readonly varianceBasis: VarianceBasis;
  readonly outlierRule: OutlierRule;
  readonly n: number;
  readonly missing: number;
  readonly invalid: number;
  readonly mean: StatisticValue;
  readonly median: StatisticValue;
  readonly variance: StatisticValue;
  readonly standardDeviation: StatisticValue;
  readonly standardError: StatisticValue;
  readonly min: StatisticValue;
  readonly max: StatisticValue;
  readonly range: StatisticValue;
  readonly q1: StatisticValue;
  readonly q3: StatisticValue;
  readonly iqr: StatisticValue;
  readonly cvPercent: StatisticValue;
  readonly outliers: readonly OutlierFlag[];
  readonly notes: readonly string[];
}

function fromDependencies(
  message: string,
  dependencies: readonly StatisticValue[],
  compute: (values: readonly number[]) => number,
  basis: VarianceBasis | null = null,
): StatisticValue {
  const values: number[] = [];
  for (const dependency of dependencies) {
    if (dependency.status === "undefined") {
      return undefinedStatistic(dependency.reason, `${message} ${dependency.message}`);
    }
    values.push(dependency.value);
  }
  return definedStatistic(compute(values), basis);
}

function varianceOf(numbers: readonly number[], basis: VarianceBasis): StatisticValue {
  const n = numbers.length;
  if (n === 0) {
    return undefinedStatistic("no-observations", "The variance needs at least one valid observation.");
  }
  if (basis === "sample" && n < 2) {
    return undefinedStatistic(
      "insufficient-n",
      "The sample variance needs at least 2 valid observations because its denominator is n - 1; with one value it is undefined, not 0.",
    );
  }
  const mean = arithmeticMean(numbers);
  let sumSquares = 0;
  for (const value of numbers) sumSquares += (value - mean) ** 2;
  const denominator = basis === "sample" ? n - 1 : n;
  return definedStatistic(sumSquares / denominator, basis);
}

function minimumAndMaximum(
  numbers: readonly number[],
): { readonly min: number; readonly max: number } | null {
  if (numbers.length === 0) return null;
  let min = numbers[0];
  let max = numbers[0];
  for (const value of numbers) {
    if (value < min) min = value;
    if (value > max) max = value;
  }
  return { min, max };
}

function outlierFlags(
  values: readonly (number | null | undefined)[],
  q1: StatisticValue,
  q3: StatisticValue,
  rule: OutlierRule,
): readonly OutlierFlag[] {
  if (rule === "none") return [];
  if (q1.status !== "defined" || q3.status !== "defined") return [];
  const spread = q3.value - q1.value;
  const lowerFence = q1.value - 1.5 * spread;
  const upperFence = q3.value + 1.5 * spread;
  const flags: OutlierFlag[] = [];
  values.forEach((value, index) => {
    if (value === null || value === undefined || !Number.isFinite(value)) return;
    if (value < lowerFence) {
      flags.push({ index, value, direction: "low", fence: lowerFence });
    } else if (value > upperFence) {
      flags.push({ index, value, direction: "high", fence: upperFence });
    }
  });
  return flags;
}

/**
 * Descriptive summary of one numeric series (A13).
 *
 * The caller supplies values already expressed in the canonical unit named by
 * `parameter.unit`; this module never converts a unit, so it cannot hide one.
 */
export function summariseNumeric(input: NumericSummaryInput): NumericSummary {
  const varianceBasis = input.varianceBasis ?? "sample";
  const outlierRule = input.outlierRule ?? OUTLIER_RULE_ID;
  const { numbers, missing, invalid } = partitionValues(input.values);
  const n = numbers.length;

  const mean =
    n === 0
      ? undefinedStatistic("no-observations", "The mean needs at least one valid observation.")
      : definedStatistic(arithmeticMean(numbers));

  const median = quantileType7(numbers, 0.5);
  const q1 = quantileType7(numbers, 0.25);
  const q3 = quantileType7(numbers, 0.75);
  const variance = varianceOf(numbers, varianceBasis);
  const standardDeviation = fromDependencies(
    "The standard deviation is undefined because the variance is undefined.",
    [variance],
    ([value]) => Math.sqrt(value),
    varianceBasis,
  );
  const standardError =
    varianceBasis === "population"
      ? undefinedStatistic(
          "not-applicable",
          "The standard error divides the sample standard deviation by √n; it is not defined for a population basis.",
        )
      : fromDependencies(
          "The standard error is undefined because the standard deviation is undefined.",
          [standardDeviation],
          ([value]) => value / Math.sqrt(n),
          varianceBasis,
        );
  const cvPercent =
    mean.status === "defined" && mean.value === 0
      ? undefinedStatistic(
          "mean-zero",
          "The coefficient of variation divides by the mean; the mean is exactly 0, so CV is undefined rather than 0 or infinite.",
        )
      : fromDependencies(
          "The coefficient of variation is undefined because the standard deviation is undefined.",
          [standardDeviation, mean],
          ([deviation, average]) => (deviation / average) * 100,
          varianceBasis,
        );

  const extremes = minimumAndMaximum(numbers);
  const min = extremes
    ? definedStatistic(extremes.min)
    : undefinedStatistic("no-observations", "The minimum needs at least one valid observation.");
  const max = extremes
    ? definedStatistic(extremes.max)
    : undefinedStatistic("no-observations", "The maximum needs at least one valid observation.");
  const range = fromDependencies(
    "The range is undefined because an extreme is undefined.",
    [min, max],
    ([lowest, highest]) => highest - lowest,
  );
  const iqr = fromDependencies(
    "The interquartile range is undefined because a quartile is undefined.",
    [q1, q3],
    ([lower, upper]) => upper - lower,
  );
  const outliers = outlierFlags(input.values, q1, q3, outlierRule);

  return {
    parameter: input.parameter,
    varianceBasis,
    outlierRule,
    n,
    missing,
    invalid,
    mean,
    median,
    variance,
    standardDeviation,
    standardError,
    min,
    max,
    range,
    q1,
    q3,
    iqr,
    cvPercent,
    outliers,
    notes: [
      `n counts valid observations only: ${missing} blank and ${invalid} non-finite input(s) are excluded, never read as zero.`,
      QUANTILE_CONVENTION_NOTE,
      INFERENCE_BLOCKED_NOTE,
    ],
  };
}

export type CorrelationMethod = "pearson" | "spearman";

/** Measurement context a pair of values belongs to; rows with different keys are never correlated. */
export interface CorrelationContext {
  readonly species: string;
  /** Protocol variant both variables were measured under, e.g. "albumen-height-3pt". */
  readonly protocolKey: string;
  readonly datasetVersion: number;
}

/** Canonical key builder so callers do not invent their own comparison format. */
export function compatibilityKeyFor(context: CorrelationContext): string {
  return [context.species, context.protocolKey, `v${context.datasetVersion}`].join("::");
}

export interface CorrelationRow {
  /** Identity of the paired observation; duplicates are refused so a bad join cannot double-count. */
  readonly rowId: string;
  readonly x: number | null | undefined;
  readonly y: number | null | undefined;
  /** Result of compatibilityKeyFor(...) for this row. */
  readonly compatibilityKey: string;
}

export interface CorrelationInput {
  readonly rows: readonly CorrelationRow[];
  readonly method: CorrelationMethod;
  readonly xParameter: ParameterIdentity;
  readonly yParameter: ParameterIdentity;
}

export interface CorrelationCounts {
  readonly rowsTotal: number;
  readonly pairsUsed: number;
  /** Rows where x is blank, regardless of y. */
  readonly xMissing: number;
  readonly yMissing: number;
  /** Rows where x is present but not finite, regardless of y. */
  readonly xInvalid: number;
  readonly yInvalid: number;
}

interface MutableCorrelationCounts {
  rowsTotal: number;
  pairsUsed: number;
  xMissing: number;
  yMissing: number;
  xInvalid: number;
  yInvalid: number;
}

export interface CorrelationDefined extends CorrelationCounts {
  readonly status: "defined";
  readonly method: CorrelationMethod;
  readonly coefficient: number;
  readonly compatibilityKey: string;
  readonly xParameter: ParameterIdentity;
  readonly yParameter: ParameterIdentity;
}

export interface CorrelationUndefined extends CorrelationCounts {
  readonly status: "undefined";
  readonly method: CorrelationMethod;
  readonly reason: StatisticUndefinedReason;
  readonly message: string;
}

export type CorrelationRefusalCode = "incompatible-groups" | "duplicate-row" | "empty-compatibility-key";

export interface CorrelationRefused {
  readonly status: "refused";
  readonly method: CorrelationMethod;
  readonly code: CorrelationRefusalCode;
  readonly message: string;
  /** Distinct keys or duplicated row ids that caused the refusal. */
  readonly keysSeen: readonly string[];
}

export type CorrelationResult = CorrelationDefined | CorrelationUndefined | CorrelationRefused;

/** Pearson r over two equally long, already-paired numeric arrays. */
function pearsonCoefficient(xs: readonly number[], ys: readonly number[]): StatisticValue {
  const n = xs.length;
  if (n < 2) {
    return undefinedStatistic(
      "insufficient-n",
      `A correlation needs at least 2 complete pairs; ${n} pair(s) are available.`,
    );
  }
  const meanX = arithmeticMean(xs);
  const meanY = arithmeticMean(ys);
  let covariance = 0;
  let sumSquaresX = 0;
  let sumSquaresY = 0;
  for (let index = 0; index < n; index += 1) {
    const dx = xs[index] - meanX;
    const dy = ys[index] - meanY;
    covariance += dx * dy;
    sumSquaresX += dx * dx;
    sumSquaresY += dy * dy;
  }
  if (sumSquaresX === 0 || sumSquaresY === 0) {
    return undefinedStatistic(
      "zero-variance",
      "One of the two variables is constant, so it has no direction to covary; the correlation is undefined, not 0.",
    );
  }
  const denominator = Math.sqrt(sumSquaresX * sumSquaresY);
  if (!(denominator > 0) || !Number.isFinite(denominator)) {
    return undefinedStatistic(
      "non-finite-result",
      "The correlation denominator is not a positive finite number, so no coefficient is reported.",
    );
  }
  return definedStatistic(covariance / denominator);
}

/**
 * Pearson or Spearman correlation with pairwise-complete deletion (A13).
 *
 * Incompatibility is refused rather than averaged: if the rows carry more than
 * one compatibility key, or a row id repeats, the result is `refused` and no
 * coefficient is produced. A blank value is dropped pairwise and counted; it is
 * never read as zero. The coefficient is not clamped to ±1: rounding can leave
 * a perfect correlation at 1 ± 1e-16, and the tests assert with a tolerance
 * rather than hiding that.
 */
export function correlate(input: CorrelationInput): CorrelationResult {
  const counts: MutableCorrelationCounts = {
    rowsTotal: input.rows.length,
    pairsUsed: 0,
    xMissing: 0,
    yMissing: 0,
    xInvalid: 0,
    yInvalid: 0,
  };

  const keys = Array.from(new Set(input.rows.map((row) => row.compatibilityKey))).sort();
  if (keys.some((key) => key.trim().length === 0)) {
    return {
      status: "refused",
      method: input.method,
      code: "empty-compatibility-key",
      message:
        "Every row needs a compatibility key (species, protocol and dataset version); without it comparability cannot be established.",
      keysSeen: keys,
    };
  }
  if (keys.length > 1) {
    return {
      status: "refused",
      method: input.method,
      code: "incompatible-groups",
      message: `The rows mix ${keys.length} measurement contexts (${keys.join(", ")}). Correlating across different units, protocols or dataset versions is refused.`,
      keysSeen: keys,
    };
  }

  const seenRowIds = new Set<string>();
  const duplicatedRowIds = new Set<string>();
  for (const row of input.rows) {
    if (seenRowIds.has(row.rowId)) duplicatedRowIds.add(row.rowId);
    seenRowIds.add(row.rowId);
  }
  if (duplicatedRowIds.size > 0) {
    const duplicated = Array.from(duplicatedRowIds).sort();
    return {
      status: "refused",
      method: input.method,
      code: "duplicate-row",
      message: `The same observation is paired more than once (${duplicated.join(", ")}). A duplicated join would double-count those eggs.`,
      keysSeen: duplicated,
    };
  }

  if (input.rows.length === 0) {
    return {
      status: "undefined",
      method: input.method,
      reason: "no-observations",
      message: "There is no row to correlate.",
      ...counts,
    };
  }

  const xs: number[] = [];
  const ys: number[] = [];
  for (const row of input.rows) {
    const xMissing = row.x === null || row.x === undefined;
    const yMissing = row.y === null || row.y === undefined;
    if (xMissing) counts.xMissing += 1;
    if (yMissing) counts.yMissing += 1;
    if (!xMissing && row.x !== null && row.x !== undefined && !Number.isFinite(row.x)) counts.xInvalid += 1;
    if (!yMissing && row.y !== null && row.y !== undefined && !Number.isFinite(row.y)) counts.yInvalid += 1;
    if (xMissing || yMissing) continue;
    if (row.x === null || row.x === undefined || row.y === null || row.y === undefined) continue;
    if (!Number.isFinite(row.x) || !Number.isFinite(row.y)) continue;
    xs.push(row.x);
    ys.push(row.y);
  }
  const pairsUsed: CorrelationCounts = { ...counts, pairsUsed: xs.length };
  const compatibilityKey = keys[0] ?? "";

  if (xs.length < 2) {
    return {
      status: "undefined",
      method: input.method,
      reason: "insufficient-n",
      message: `A correlation needs at least 2 complete pairs; ${xs.length} pair(s) are available after dropping blanks pairwise.`,
      ...pairsUsed,
    };
  }

  if (input.method === "pearson") {
    const coefficient = pearsonCoefficient(xs, ys);
    if (coefficient.status === "undefined") {
      return {
        status: "undefined",
        method: "pearson",
        reason: coefficient.reason,
        message: coefficient.message,
        ...pairsUsed,
      };
    }
    return {
      status: "defined",
      method: "pearson",
      coefficient: coefficient.value,
      compatibilityKey,
      xParameter: input.xParameter,
      yParameter: input.yParameter,
      ...pairsUsed,
    };
  }

  const rankX = midranks(xs);
  const rankY = midranks(ys);
  if (rankX.status === "undefined") {
    return {
      status: "undefined",
      method: "spearman",
      reason: rankX.reason,
      message: rankX.message,
      ...pairsUsed,
    };
  }
  if (rankY.status === "undefined") {
    return {
      status: "undefined",
      method: "spearman",
      reason: rankY.reason,
      message: rankY.message,
      ...pairsUsed,
    };
  }
  const coefficient = pearsonCoefficient(rankX.ranks, rankY.ranks);
  if (coefficient.status === "undefined") {
    return {
      status: "undefined",
      method: "spearman",
      reason: coefficient.reason,
      message: coefficient.message,
      ...pairsUsed,
    };
  }
  return {
    status: "defined",
    method: "spearman",
    coefficient: coefficient.value,
    compatibilityKey,
    xParameter: input.xParameter,
    yParameter: input.yParameter,
    ...pairsUsed,
  };
}

/** How non-independent eggs are treated in a treatment-level summary. */
export type PseudoreplicationPolicy = "independent-units-only" | "include-with-warning";

export interface TreatmentObservationInput {
  readonly observationId: string;
  readonly observationType: ObservationType;
  readonly sample: SampleIdentity;
  /** null = missing measurement (A4); never 0. */
  readonly value: number | null;
}

export type StatisticsExclusionReason =
  ObservationContractReason | "non-independent-unit" | "unknown-experimental-unit" | "other-project";

export interface StatisticsExclusion {
  readonly observationId: string;
  readonly reason: StatisticsExclusionReason;
  readonly message: string;
}

export interface TreatmentSummaryInput {
  readonly projectId: string;
  readonly parameter: ParameterIdentity;
  readonly treatments: readonly Pick<Treatment, "id" | "projectId" | "label" | "experimentalUnit">[];
  readonly observations: readonly TreatmentObservationInput[];
  /** Defaults to "independent-units-only", the conservative reading. */
  readonly policy?: PseudoreplicationPolicy;
  readonly varianceBasis?: VarianceBasis;
  readonly outlierRule?: OutlierRule;
}

export interface TreatmentIndependence {
  readonly experimentalUnit: ExperimentalUnit | "unknown";
  readonly independentCount: number;
  readonly nonIndependentCount: number;
  readonly unknownUnitCount: number;
  readonly includedNonIndependent: number;
  /** Set whenever the group contains samples that are not independent units. */
  readonly pseudoreplicationWarning: string | null;
}

export interface TreatmentGroupSummary {
  readonly treatmentId: string | null;
  readonly treatmentLabel: string;
  readonly observationsInGroup: number;
  readonly summary: NumericSummary;
  readonly independence: TreatmentIndependence;
  readonly excludedFromGroup: readonly StatisticsExclusion[];
  readonly inferentialClaimsBlocked: true;
}

export interface TreatmentSummaryResult {
  readonly projectId: string;
  readonly parameter: ParameterIdentity;
  readonly policy: PseudoreplicationPolicy;
  readonly groups: readonly TreatmentGroupSummary[];
  readonly excluded: readonly StatisticsExclusion[];
  readonly inferentialClaimsBlocked: true;
  readonly notes: readonly string[];
}

const UNASSIGNED_GROUP_KEY = "\uffff";

interface GroupedRows {
  readonly treatmentId: string | null;
  readonly rows: readonly TreatmentObservationInput[];
}

function groupedByTreatment(rows: readonly TreatmentObservationInput[]): readonly GroupedRows[] {
  const buckets = new Map<string, GroupedRows>();
  for (const row of rows) {
    const key = row.sample.treatmentId ?? UNASSIGNED_GROUP_KEY;
    const existing = buckets.get(key);
    if (existing) {
      buckets.set(key, { treatmentId: existing.treatmentId, rows: [...existing.rows, row] });
      continue;
    }
    buckets.set(key, { treatmentId: row.sample.treatmentId, rows: [row] });
  }
  return Array.from(buckets.entries())
    .sort(([left], [right]) => (left < right ? -1 : left > right ? 1 : 0))
    .map(([, group]) => group);
}

function topLevelExclusions(input: TreatmentSummaryInput): {
  readonly eligible: readonly TreatmentObservationInput[];
  readonly excluded: readonly StatisticsExclusion[];
} {
  const eligible: TreatmentObservationInput[] = [];
  const excluded: StatisticsExclusion[] = [];
  for (const observation of input.observations) {
    if (observation.sample.projectId !== input.projectId) {
      excluded.push({
        observationId: observation.observationId,
        reason: "other-project",
        message: `The sample belongs to project ${observation.sample.projectId}, not ${input.projectId}.`,
      });
      continue;
    }
    const eligibility = perEggEligibility(observation);
    if (!eligibility.allowed) {
      excluded.push({
        observationId: observation.observationId,
        reason: eligibility.reason,
        message: eligibility.message,
      });
      continue;
    }
    eligible.push(observation);
  }
  return { eligible, excluded };
}

function summariseGroup(
  group: GroupedRows,
  input: TreatmentSummaryInput,
  policy: PseudoreplicationPolicy,
  treatment: Pick<Treatment, "id" | "label" | "experimentalUnit"> | null,
  siblings: readonly SampleIdentity[],
): TreatmentGroupSummary {
  const excludedFromGroup: StatisticsExclusion[] = [];
  const included: TreatmentObservationInput[] = [];
  let independentCount = 0;
  let nonIndependentCount = 0;
  let unknownUnitCount = 0;
  let includedNonIndependent = 0;

  for (const row of group.rows) {
    const assessment = isIndependentExperimentalUnit(row.sample, { treatment, siblings });
    if (assessment.independent) {
      independentCount += 1;
    } else if (assessment.reason === "unknown-experimental-unit") {
      unknownUnitCount += 1;
    } else {
      nonIndependentCount += 1;
    }

    const includeRow = policy === "include-with-warning" || assessment.independent;
    if (!includeRow) {
      excludedFromGroup.push({
        observationId: row.observationId,
        reason:
          assessment.reason === "unknown-experimental-unit"
            ? "unknown-experimental-unit"
            : "non-independent-unit",
        message: assessment.note,
      });
      continue;
    }
    if (!assessment.independent) includedNonIndependent += 1;
    included.push(row);
  }

  const experimentalUnit = treatment ? treatment.experimentalUnit : "unknown";
  const clusterCount = nonIndependentCount + unknownUnitCount;
  let pseudoreplicationWarning: string | null = null;
  if (clusterCount > 0) {
    pseudoreplicationWarning =
      policy === "include-with-warning"
        ? `${clusterCount} egg(s) in this group are not independent experimental units (experimental unit: ${experimentalUnit}). They are included in the numbers above, but they are not independent replicates: these are descriptive statistics of eggs, and no inferential claim may be made from them.`
        : `${clusterCount} egg(s) in this group are not independent experimental units (experimental unit: ${experimentalUnit}) and are excluded from the numbers above. Only eggs that are independent units are counted.`;
  }

  return {
    treatmentId: group.treatmentId,
    treatmentLabel: treatment ? treatment.label : "No treatment assigned",
    observationsInGroup: group.rows.length,
    summary: summariseNumeric({
      parameter: input.parameter,
      values: included.map((row) => row.value),
      varianceBasis: input.varianceBasis,
      outlierRule: input.outlierRule,
    }),
    independence: {
      experimentalUnit,
      independentCount,
      nonIndependentCount,
      unknownUnitCount,
      includedNonIndependent,
      pseudoreplicationWarning,
    },
    excludedFromGroup,
    inferentialClaimsBlocked: true,
  };
}

/**
 * Treatment-level descriptive summaries of one parameter within one project.
 *
 * Aggregates and synthetic observations never enter (A8). Independence is
 * assessed with the pseudoreplication guard over the supplied observations, so
 * the sibling set is exactly the data being summarised. Under the default
 * policy a non-independent egg is excluded from the numbers and listed in
 * `excludedFromGroup`; under `include-with-warning` it is counted and the group
 * carries an explicit warning. Inferential claims stay blocked under both.
 */
export function summariseByTreatment(input: TreatmentSummaryInput): TreatmentSummaryResult {
  const policy = input.policy ?? "independent-units-only";
  const { eligible, excluded } = topLevelExclusions(input);
  const siblings = eligible.map((row) => row.sample);
  const treatments = new Map(
    input.treatments
      .filter((treatment) => treatment.projectId === input.projectId)
      .map((treatment) => [treatment.id, treatment] as const),
  );

  const groups = groupedByTreatment(eligible).map((group) =>
    summariseGroup(
      group,
      input,
      policy,
      group.treatmentId ? (treatments.get(group.treatmentId) ?? null) : null,
      siblings,
    ),
  );

  return {
    projectId: input.projectId,
    parameter: input.parameter,
    policy,
    groups,
    excluded,
    inferentialClaimsBlocked: true,
    notes: [
      "Groups are ordered by treatment id, with eggs that carry no treatment last.",
      "Independence is judged from the treatment's declared experimental unit and the supplied observations only; a bird-level unit cannot be proven from records that carry no bird identifier.",
      QUANTILE_CONVENTION_NOTE,
      INFERENCE_BLOCKED_NOTE,
    ],
  };
}

export interface PerEggSummaryInput {
  readonly projectId: string;
  readonly parameter: ParameterIdentity;
  readonly observations: readonly TreatmentObservationInput[];
  readonly treatments?: readonly Pick<Treatment, "id" | "projectId" | "label" | "experimentalUnit">[];
  readonly varianceBasis?: VarianceBasis;
  readonly outlierRule?: OutlierRule;
}

export interface PerEggSummaryResult {
  readonly projectId: string;
  readonly parameter: ParameterIdentity;
  readonly summary: NumericSummary;
  readonly excluded: readonly StatisticsExclusion[];
  /** Count of included eggs that share a cluster and are therefore not independent replicates. */
  readonly nonIndependentCount: number;
  readonly pseudoreplicationWarning: string | null;
  readonly inferentialClaimsBlocked: true;
}

/** Descriptive summary of every per-egg observation of a project for one parameter. */
export function summarisePerEgg(input: PerEggSummaryInput): PerEggSummaryResult {
  const { eligible, excluded } = topLevelExclusions({
    projectId: input.projectId,
    parameter: input.parameter,
    treatments: input.treatments ?? [],
    observations: input.observations,
  });
  const siblings = eligible.map((row) => row.sample);
  const treatments = new Map(
    (input.treatments ?? [])
      .filter((treatment) => treatment.projectId === input.projectId)
      .map((treatment) => [treatment.id, treatment] as const),
  );
  let nonIndependentCount = 0;
  for (const row of eligible) {
    const treatment = row.sample.treatmentId ? (treatments.get(row.sample.treatmentId) ?? null) : null;
    const assessment = isIndependentExperimentalUnit(row.sample, { treatment, siblings });
    if (!assessment.independent) nonIndependentCount += 1;
  }

  return {
    projectId: input.projectId,
    parameter: input.parameter,
    summary: summariseNumeric({
      parameter: input.parameter,
      values: eligible.map((row) => row.value),
      varianceBasis: input.varianceBasis,
      outlierRule: input.outlierRule,
    }),
    excluded,
    nonIndependentCount,
    pseudoreplicationWarning:
      nonIndependentCount > 0
        ? `${nonIndependentCount} egg(s) in this series share a bird, cage or flock cluster and are not independent replicates; the numbers describe the eggs, not independent experimental units.`
        : null,
    inferentialClaimsBlocked: true,
  };
}
