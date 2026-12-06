export interface NumericSummary {
  count: number;
  missing: number;
  notApplicable: number;
  min: number | null;
  max: number | null;
  mean: number | null;
  median: number | null;
  standardDeviation: number | null;
  q1: number | null;
  q3: number | null;
  constant: boolean;
  nonFinite: number;
}

export interface CorrelationResult {
  r: number | null;
  n: number;
  reason: string | null;
}

function finite(values: (number | null | undefined)[]): number[] {
  return values.filter((value): value is number => typeof value === "number" && Number.isFinite(value));
}

/** Quantile with linear interpolation between order statistics (type 7). */
export function quantile(sorted: number[], probability: number): number | null {
  if (sorted.length === 0) return null;
  if (probability < 0 || probability > 1 || !Number.isFinite(probability)) throw new Error("Quantile probability must be between 0 and 1.");
  const position = (sorted.length - 1) * probability;
  const lower = Math.floor(position);
  const upper = Math.ceil(position);
  if (lower === upper) return sorted[lower];
  return sorted[lower] + (sorted[upper] - sorted[lower]) * (position - lower);
}

export function describeNumeric(values: (number | null | undefined)[], missingCount = 0, notApplicableCount = 0): NumericSummary {
  const nonFinite = values.filter((value) => typeof value === "number" && !Number.isFinite(value)).length;
  const numbers = finite(values).sort((a, b) => a - b);
  const count = numbers.length;
  if (count === 0) {
    return { count: 0, missing: missingCount, notApplicable: notApplicableCount, min: null, max: null, mean: null, median: null, standardDeviation: null, q1: null, q3: null, constant: false, nonFinite };
  }
  const mean = numbers.reduce((total, value) => total + value, 0) / count;
  const variance = count > 1 ? numbers.reduce((total, value) => total + (value - mean) ** 2, 0) / (count - 1) : null;
  return {
    count,
    missing: missingCount,
    notApplicable: notApplicableCount,
    min: numbers[0],
    max: numbers[count - 1],
    mean,
    median: quantile(numbers, 0.5),
    standardDeviation: variance === null ? null : Math.sqrt(variance),
    q1: quantile(numbers, 0.25),
    q3: quantile(numbers, 0.75),
    constant: numbers.every((value) => value === numbers[0]),
    nonFinite,
  };
}

/** Pearson correlation over complete pairs only. Correlation is not causation. */
export function pearsonCorrelation(x: (number | null | undefined)[], y: (number | null | undefined)[]): CorrelationResult {
  if (x.length !== y.length) return { r: null, n: 0, reason: "Paired arrays have different lengths." };
  const pairs: [number, number][] = [];
  for (let index = 0; index < x.length; index += 1) {
    const xv = x[index];
    const yv = y[index];
    if (typeof xv === "number" && typeof yv === "number" && Number.isFinite(xv) && Number.isFinite(yv)) pairs.push([xv, yv]);
  }
  if (pairs.length < 2) return { r: null, n: pairs.length, reason: "Fewer than two complete pairs." };
  const meanX = pairs.reduce((total, pair) => total + pair[0], 0) / pairs.length;
  const meanY = pairs.reduce((total, pair) => total + pair[1], 0) / pairs.length;
  let covariance = 0;
  let varianceX = 0;
  let varianceY = 0;
  for (const [xv, yv] of pairs) {
    covariance += (xv - meanX) * (yv - meanY);
    varianceX += (xv - meanX) ** 2;
    varianceY += (yv - meanY) ** 2;
  }
  if (varianceX === 0 || varianceY === 0) return { r: null, n: pairs.length, reason: "One or both variables are constant." };
  return { r: covariance / Math.sqrt(varianceX * varianceY), n: pairs.length, reason: null };
}

export function groupCounts(values: (string | null | undefined)[]): Record<string, number> {
  const counts: Record<string, number> = {};
  for (const value of values) {
    const key = value?.trim() || "unspecified";
    counts[key] = (counts[key] ?? 0) + 1;
  }
  return counts;
}
