"use client";

import { useMemo } from "react";
import { sampleCurve, type DiagnosticRow, type DiagnosticsResult } from "@/lib/prediction/diagnostics";
import type { ModelRuntime } from "@/lib/prediction/models";

const W = 640;
const H = 280;
const PAD = 42;

function extent(values: number[]): [number, number] {
  const finite = values.filter(Number.isFinite);
  if (finite.length === 0) return [0, 1];
  let min = Math.min(...finite);
  let max = Math.max(...finite);
  if (min === max) { min -= 1; max += 1; }
  return [min, max];
}

function scale(value: number, domain: [number, number], size: number): number {
  return PAD + ((value - domain[0]) / (domain[1] - domain[0])) * (size - PAD * 2);
}

function Axes({ xLabel, yLabel }: { xLabel: string; yLabel: string }) {
  return (
    <g>
      <line x1={PAD} y1={H - PAD} x2={W - PAD} y2={H - PAD} className="stroke-line" />
      <line x1={PAD} y1={PAD} x2={PAD} y2={H - PAD} className="stroke-line" />
      <text x={W / 2} y={H - 8} textAnchor="middle" className="fill-muted text-[11px]">{xLabel}</text>
      <text x={12} y={H / 2} textAnchor="middle" transform={`rotate(-90 12 ${H / 2})`} className="fill-muted text-[11px]">{yLabel}</text>
    </g>
  );
}

const SPLIT_COLORS: Record<DiagnosticRow["split"], string> = {
  train: "fill-accent",
  validation: "fill-amber-500",
  test: "fill-red-500",
};

export function ObservedVsPredictedChart({ diagnostics }: { diagnostics: DiagnosticsResult }) {
  const rows = diagnostics.rows;
  if (rows.length === 0) return <p className="text-xs text-muted">No held-out rows to chart.</p>;
  const domain = extent(rows.flatMap((row) => [row.observed, row.predicted]));
  const maxError = Math.max(...rows.map((row) => Math.abs(row.residual)));
  return (
    <figure>
      <svg viewBox={`0 0 ${W} ${H}`} role="img" aria-label="Observed versus predicted values" className="w-full">
        <Axes xLabel="Observed" yLabel="Predicted" />
        <line x1={scale(domain[0], domain, W)} y1={scale(domain[0], domain, H)} x2={scale(domain[1], domain, W)} y2={scale(domain[1], domain, H)} className="stroke-muted/40" strokeDasharray="4 4" />
        {rows.map((row) => <circle key={`${row.split}-${row.id}`} cx={scale(row.observed, domain, W)} cy={scale(row.predicted, domain, H)} r={3} className={SPLIT_COLORS[row.split]} />)}
      </svg>
      <figcaption className="mt-2 flex flex-wrap gap-3 text-xs text-muted">
        <span>Train / validation / test colours</span>
        <span>Max |residual|: {maxError.toFixed(3)}</span>
        <span>n = {rows.length}</span>
      </figcaption>
    </figure>
  );
}

export function ResidualChart({ diagnostics }: { diagnostics: DiagnosticsResult }) {
  const rows = diagnostics.rows;
  if (rows.length === 0) return <p className="text-xs text-muted">No residuals to chart.</p>;
  const xDomain = extent(rows.map((row) => row.predicted));
  const residuals = rows.map((row) => row.residual);
  const yDomain = extent([...residuals, 0]);
  return (
    <figure>
      <svg viewBox={`0 0 ${W} ${H}`} role="img" aria-label="Residuals versus predicted values" className="w-full">
        <Axes xLabel="Predicted" yLabel="Residual (observed − predicted)" />
        <line x1={PAD} y1={scale(0, yDomain, H)} x2={W - PAD} y2={scale(0, yDomain, H)} className="stroke-muted/50" strokeDasharray="4 4" />
        {rows.map((row) => <circle key={`${row.split}-${row.id}`} cx={scale(row.predicted, xDomain, W)} cy={scale(row.residual, yDomain, H)} r={3} className={SPLIT_COLORS[row.split]} />)}
      </svg>
      <figcaption className="mt-2 text-xs text-muted">Residual patterns indicate misspecification; they do not by themselves validate a model.</figcaption>
    </figure>
  );
}

export function ForecastChart({ history, forecast }: { history: { day: number; value: number }[]; forecast: { day: number; value: number; lower: number | null; upper: number | null }[] }) {
  if (history.length === 0 || forecast.length === 0) return <p className="text-xs text-muted">No forecast points to chart.</p>;
  const xDomain = extent([...history.map((row) => row.day), ...forecast.map((row) => row.day)]);
  const yDomain = extent([...history.map((row) => row.value), ...forecast.flatMap((row) => [row.value, row.lower ?? row.value, row.upper ?? row.value])]);
  const historyLine = history.map((row, index) => `${index === 0 ? "M" : "L"} ${scale(row.day, xDomain, W)} ${scale(row.value, yDomain, H)}`).join(" ");
  const forecastLine = forecast.map((row, index) => `${index === 0 ? "M" : "L"} ${scale(row.day, xDomain, W)} ${scale(row.value, yDomain, H)}`).join(" ");
  return (
    <figure>
      <svg viewBox={`0 0 ${W} ${H}`} role="img" aria-label="Historical series and short-horizon forecast" className="w-full">
        <Axes xLabel="Day" yLabel="Value" />
        <path d={historyLine} className="fill-none stroke-muted" strokeWidth={2} />
        <path d={forecastLine} className="fill-none stroke-accent" strokeWidth={2} strokeDasharray="6 4" />
        {history.map((row) => <circle key={`h-${row.day}`} cx={scale(row.day, xDomain, W)} cy={scale(row.value, yDomain, H)} r={2.5} className="fill-muted" />)}
        {forecast.map((row) => <circle key={`f-${row.day}`} cx={scale(row.day, xDomain, W)} cy={scale(row.value, yDomain, H)} r={3} className="fill-accent" />)}
      </svg>
      <figcaption className="mt-2 text-xs text-muted">Solid: historical observations. Dashed: forecast. Circles after the last observed day are forecasts, not observations.</figcaption>
    </figure>
  );
}

export function GrowthCurveChart({ runtime, diagnostics }: { runtime: ModelRuntime; diagnostics: DiagnosticsResult }) {
  const curve = useMemo(() => sampleCurve(runtime), [runtime]);
  if (curve.length === 0) return <p className="text-xs text-muted">No curve range to chart.</p>;
  const observed = diagnostics.rows;
  const xDomain = extent([...curve.map((point) => point.x), ...observed.map((row) => row.ageDays)]);
  const yDomain = extent([...curve.flatMap((point) => [point.y, point.lower ?? point.y, point.upper ?? point.y]), ...observed.map((row) => row.observed)]);
  const line = curve.map((point, index) => `${index === 0 ? "M" : "L"} ${scale(point.x, xDomain, W)} ${scale(point.y, yDomain, H)}`).join(" ");
  return (
    <figure>
      <svg viewBox={`0 0 ${W} ${H}`} role="img" aria-label="Fitted growth curve with observations" className="w-full">
        <Axes xLabel="Age (days)" yLabel="Observed value" />
        <path d={line} className="fill-none stroke-accent" strokeWidth={2} />
        {observed.map((row) => <circle key={`${row.split}-${row.id}`} cx={scale(row.ageDays, xDomain, W)} cy={scale(row.observed, yDomain, H)} r={3} className={SPLIT_COLORS[row.split]} />)}
      </svg>
      <figcaption className="mt-2 text-xs text-muted">Curve is sampled inside the fitted age range only. Growth models publish no uncertainty interval.</figcaption>
    </figure>
  );
}
