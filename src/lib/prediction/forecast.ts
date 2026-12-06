import { evaluate, solveLeastSquares, tCritical95, type Metrics } from "./numerics";

export type ForecastKind = "rate" | "count";
export type ForecastModel = "linear" | "mean_baseline";

export interface ForecastPoint {
  day: number;
  value: number;
  lower: number | null;
  upper: number | null;
}

export interface ForecastResult {
  model: ForecastModel;
  points: ForecastPoint[];
  metrics: Metrics;
  slope: number | null;
  intercept: number | null;
  residualStdError: number | null;
  df: number;
  warnings: string[];
}

export interface ForecastInput {
  series: { day: number; value: number }[];
  horizon: number;
  kind: ForecastKind;
}

function cleanSeries(series: { day: number; value: number }[]): { day: number; value: number }[] {
  const seen = new Set<number>();
  const cleaned = series.filter((row) => {
    if (!Number.isFinite(row.day) || !Number.isFinite(row.value) || row.day < 0 || row.value < 0) return false;
    if (seen.has(row.day)) return false;
    seen.add(row.day);
    return true;
  }).sort((a, b) => a.day - b.day);
  return cleaned;
}

function clip(value: number, kind: ForecastKind): number {
  if (kind === "rate") return Math.max(0, Math.min(1, value));
  return Math.max(0, value);
}

/**
 * Short-horizon trend forecast with rolling-origin backtest. A linear model is
 * used only when at least eight historical points exist; otherwise the mean
 * baseline is reported. Intervals are asymptotic and are not claimed for the
 * mean baseline or for very small samples.
 */
export function forecastSeries(input: ForecastInput): ForecastResult {
  const warnings: string[] = [];
  if (!Number.isInteger(input.horizon) || input.horizon < 1 || input.horizon > 14) throw new Error("Forecast horizon must be between 1 and 14 days.");
  const series = cleanSeries(input.series);
  if (series.length < 4) throw new Error("At least four distinct historical points are required.");
  if (series.length < 8) warnings.push("Fewer than eight historical points; a mean baseline is used and no trend claim is made.");
  const values = series.map((row) => row.value);
  const mean = values.reduce((sum, value) => sum + value, 0) / values.length;
  const useLinear = series.length >= 8;
  let slope: number | null = null;
  let intercept: number | null = null;
  let residualStdError: number | null = null;
  let df = Math.max(0, series.length - 1);
  let metrics: Metrics = { n: 0, mae: null, mse: null, rmse: null, r2: null, bias: null, mape: null };
  let predict: (day: number) => number = () => mean;
  let intervalAt: ((day: number, value: number) => [number, number] | null) = () => null;

  if (useLinear) {
    const x = series.map((row) => [1, row.day]);
    const fit = solveLeastSquares(x, values);
    slope = fit.coefficients[1];
    intercept = fit.coefficients[0];
    df = Math.max(1, series.length - 2);
    residualStdError = Math.sqrt(fit.residuals.reduce((sum, value) => sum + value * value, 0) / df);
    predict = (day) => intercept! + slope! * day;
    const meanDay = series.reduce((sum, row) => sum + row.day, 0) / series.length;
    const sxx = series.reduce((sum, row) => sum + (row.day - meanDay) ** 2, 0);
    const t = tCritical95(df);
    intervalAt = (day, value) => {
      if (!Number.isFinite(t) || residualStdError === null || sxx <= 0) return null;
      const se = residualStdError * Math.sqrt(1 + 1 / series.length + (day - meanDay) ** 2 / sxx);
      return [clip(value - t * se, input.kind), clip(value + t * se, input.kind)];
    };
    const holdout = Math.min(Math.max(3, Math.floor(series.length * 0.25)), series.length - 3);
    const train = series.slice(0, series.length - holdout);
    const test = series.slice(series.length - holdout);
    const backtest = solveLeastSquares(train.map((row) => [1, row.day]), train.map((row) => row.value));
    metrics = evaluate(test.map((row) => row.value), test.map((row) => clip(backtest.coefficients[0] + backtest.coefficients[1] * row.day, input.kind)));
    if (metrics.n < 3) warnings.push("Backtest holdout is very small; error metrics are unstable.");
    if (Math.abs(slope) < 1e-12) warnings.push("Estimated trend is effectively flat.");
  } else {
    const holdout = Math.min(3, series.length - 1);
    const trainValues = values.slice(0, series.length - holdout);
    const trainMean = trainValues.reduce((sum, value) => sum + value, 0) / trainValues.length;
    // The fallback must use only the pre-holdout mean; using the full-series mean
    // would leak held-out observations into the forecast.
    predict = () => trainMean;
    metrics = evaluate(values.slice(series.length - holdout), values.slice(series.length - holdout).map(() => trainMean));
  }

  const lastDay = series[series.length - 1].day;
  const points: ForecastPoint[] = [];
  for (let offset = 1; offset <= input.horizon; offset += 1) {
    const day = lastDay + offset;
    const value = clip(predict(day), input.kind);
    const interval = intervalAt(day, value);
    points.push({ day, value, lower: interval?.[0] ?? null, upper: interval?.[1] ?? null });
  }
  return { model: useLinear ? "linear" : "mean_baseline", points, metrics, slope, intercept, residualStdError, df, warnings };
}

export function parseForecastSeries(text: string): { series: { day: number; value: number }[]; errors: string[] } {
  const lines = text.split(/\r?\n/).map((line) => line.trim()).filter(Boolean);
  if (lines.length === 0) return { series: [], errors: ["Paste at least four day,value rows."] };
  const start = /day/i.test(lines[0]) ? 1 : 0;
  const series: { day: number; value: number }[] = [];
  const errors: string[] = [];
  lines.slice(start).forEach((line, index) => {
    const [dayText, valueText] = line.split(/[,\t;]/).map((part) => part.trim());
    const day = Number(dayText);
    const value = Number(valueText);
    if (!Number.isFinite(day) || !Number.isFinite(value)) errors.push(`Row ${index + start + 1}: day and value must be numbers.`);
    else series.push({ day, value });
  });
  return { series, errors };
}
