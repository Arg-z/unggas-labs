export interface LeastSquaresResult {
  coefficients: number[];
  fitted: number[];
  residuals: number[];
  covariance: number[][] | null;
  rank: number;
  conditionHint: number;
}

export interface Metrics {
  n: number;
  mae: number | null;
  mse: number | null;
  rmse: number | null;
  r2: number | null;
  bias: number | null;
  mape: number | null;
}

const EPS = 1e-10;

/** Householder QR least squares with optional ridge penalty. No explicit normal-equation inversion. */
export function solveLeastSquares(x: number[][], y: number[], ridge: number | number[] = 0): LeastSquaresResult {
  if (x.length !== y.length || x.length === 0) throw new Error("Design matrix and response length mismatch.");
  const columns = x[0]?.length ?? 0;
  if (columns === 0) throw new Error("Design matrix has no columns.");
  if (x.some((row) => row.length !== columns)) throw new Error("Design matrix rows have inconsistent length.");
  if (y.some((value) => !Number.isFinite(value))) throw new Error("Response contains non-finite values.");
  if (x.some((row) => row.some((value) => !Number.isFinite(value)))) throw new Error("Design matrix contains non-finite values.");
  const penalties = Array.from({ length: columns }, (_, index) => {
    const value = Array.isArray(ridge) ? ridge[index] ?? 0 : ridge;
    if (!Number.isFinite(value) || value < 0) throw new Error("Ridge penalty must be a finite non-negative value.");
    return value;
  });
  const penaltyColumns = penalties.map((value, index) => ({ value, index })).filter((item) => item.value > 0);
  const rows = x.length + penaltyColumns.length;
  const a = Array.from({ length: rows }, (_, rowIndex) => {
    if (rowIndex < x.length) return [...x[rowIndex]];
    const penalty = penaltyColumns[rowIndex - x.length];
    return Array.from({ length: columns }, (_, column) => (column === penalty.index ? Math.sqrt(penalty.value) : 0));
  });
  const b = Array.from({ length: rows }, (_, rowIndex) => (rowIndex < y.length ? y[rowIndex] : 0));
  const originalA = a.map((row) => [...row]);

  for (let k = 0; k < columns; k += 1) {
    let norm = 0;
    for (let i = k; i < rows; i += 1) norm += a[i][k] ** 2;
    norm = Math.sqrt(norm);
    if (norm < EPS) throw new Error("Design matrix is rank deficient.");
    const alpha = a[k][k] > 0 ? -norm : norm;
    const v = Array.from({ length: rows }, (_, i) => (i < k ? 0 : a[i][k]));
    v[k] -= alpha;
    const vNorm = Math.sqrt(v.reduce((sum, value) => sum + value * value, 0));
    if (vNorm < EPS) throw new Error("Design matrix is rank deficient.");
    for (let i = k; i < rows; i += 1) v[i] /= vNorm;
    for (let j = k; j < columns; j += 1) {
      const dot = v.reduce((sum, value, i) => sum + value * a[i][j], 0);
      for (let i = k; i < rows; i += 1) a[i][j] -= 2 * v[i] * dot;
    }
    const dotB = v.reduce((sum, value, i) => sum + value * b[i], 0);
    for (let i = k; i < rows; i += 1) b[i] -= 2 * v[i] * dotB;
  }

  const coefficients = new Array<number>(columns).fill(0);
  for (let i = columns - 1; i >= 0; i -= 1) {
    let sum = b[i];
    for (let j = i + 1; j < columns; j += 1) sum -= a[i][j] * coefficients[j];
    if (Math.abs(a[i][i]) < EPS) throw new Error("Design matrix is rank deficient.");
    coefficients[i] = sum / a[i][i];
  }

  const fitted = originalA.slice(0, y.length).map((row) => row.reduce((sum, value, index) => sum + value * coefficients[index], 0));
  const residuals = y.map((value, index) => value - fitted[index]);
  const rss = residuals.reduce((sum, value) => sum + value * value, 0);
  const degrees = Math.max(0, y.length - columns);
  const sigma2 = degrees > 0 ? rss / degrees : null;
  let covariance: number[][] | null = null;
  if (sigma2 !== null) {
    const inverse = new Array<number[]>(columns);
    for (let i = columns - 1; i >= 0; i -= 1) {
      inverse[i] = new Array<number>(columns).fill(0);
      inverse[i][i] = 1 / a[i][i];
      for (let j = i + 1; j < columns; j += 1) {
        let sum = 0;
        for (let k = i + 1; k < columns; k += 1) sum += a[i][k] * inverse[k][j];
        inverse[i][j] = -sum / a[i][i];
      }
    }
    covariance = Array.from({ length: columns }, (_, i) => Array.from({ length: columns }, (_, j) => sigma2 * inverse.reduce((sum, row) => sum + row[i] * row[j], 0)));
  }
  let maxDiag = 0;
  let minDiag = Infinity;
  for (let i = 0; i < columns; i += 1) { maxDiag = Math.max(maxDiag, Math.abs(a[i][i])); minDiag = Math.min(minDiag, Math.abs(a[i][i])); }
  return { coefficients, fitted, residuals, covariance, rank: columns, conditionHint: minDiag > 0 ? maxDiag / minDiag : Infinity };
}

export function evaluate(y: number[], predicted: number[]): Metrics {
  if (y.length !== predicted.length) throw new Error("Metric arrays have different lengths.");
  if (y.length === 0) return { n: 0, mae: null, mse: null, rmse: null, r2: null, bias: null, mape: null };
  if (y.some((value) => !Number.isFinite(value)) || predicted.some((value) => !Number.isFinite(value))) return { n: y.length, mae: null, mse: null, rmse: null, r2: null, bias: null, mape: null };
  const n = y.length;
  const errors = y.map((value, index) => predicted[index] - value);
  const mae = errors.reduce((sum, value) => sum + Math.abs(value), 0) / n;
  const mse = errors.reduce((sum, value) => sum + value * value, 0) / n;
  const mean = y.reduce((sum, value) => sum + value, 0) / n;
  const total = y.reduce((sum, value) => sum + (value - mean) ** 2, 0);
  const r2 = total === 0 ? null : 1 - errors.reduce((sum, value) => sum + value * value, 0) / total;
  const bias = errors.reduce((sum, value) => sum + value, 0) / n;
  const mape = y.every((value) => value > 0) ? (100 / n) * errors.reduce((sum, value, index) => sum + Math.abs(value / y[index]), 0) : null;
  return { n, mae, mse, rmse: Math.sqrt(mse), r2, bias, mape };
}

/** Two-sided 95% Student t critical values; normal approximation after 30 df. */
export function tCritical95(df: number): number {
  const table = [12.706, 4.303, 3.182, 2.776, 2.571, 2.447, 2.365, 2.306, 2.262, 2.228, 2.201, 2.179, 2.160, 2.145, 2.131, 2.120, 2.110, 2.101, 2.093, 2.086, 2.080, 2.074, 2.069, 2.064, 2.060, 2.056, 2.052, 2.048, 2.045, 2.042];
  if (!Number.isFinite(df) || df < 1) return Number.NaN;
  return df <= table.length ? table[Math.floor(df) - 1] : 1.96;
}
