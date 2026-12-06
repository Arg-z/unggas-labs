"use client";

import Link from "next/link";
import { useMemo, useState } from "react";
import { AlertTriangle, Download } from "lucide-react";
import type { Locale } from "@/lib/i18n";
import { Badge, Button, Card, Field, Input, PageHeader, Select } from "@/components/ui";
import { eggCount, eggMass, henDayRate, henHousedRate } from "@/lib/prediction/derived";
import { forecastSeries, parseForecastSeries, type ForecastResult } from "@/lib/prediction/forecast";
import { ForecastChart } from "./charts";
import { escapeCsvCell } from "@/lib/csv-safety";

type Denominator = "hen_day" | "hen_housed";
type ForecastKind = "rate" | "count";
type RateUnit = "fraction" | "percent";

export function EggWorkspace({ locale }: { locale: Locale }) {
  const id = locale === "id";
  const [denominator, setDenominator] = useState<Denominator>("hen_day");
  const [calc, setCalc] = useState({ eggs: "", periodDays: "1", hensAlive: "", initialHens: "", eggWeight: "" });
  const [seriesText, setSeriesText] = useState("");
  const [horizon, setHorizon] = useState<7 | 14>(7);
  const [kind, setKind] = useState<ForecastKind>("rate");
  const [rateUnit, setRateUnit] = useState<RateUnit>("percent");
  const [forecast, setForecast] = useState<ForecastResult | null>(null);
  const [forecastError, setForecastError] = useState("");
  const [history, setHistory] = useState<{ day: number; value: number }[]>([]);

  const calculation = useMemo(() => {
    try {
      const eggs = Number(calc.eggs);
      const days = Number(calc.periodDays);
      const alive = Number(calc.hensAlive);
      const initial = Number(calc.initialHens);
      const weight = Number(calc.eggWeight);
      if (!Number.isFinite(days) || days <= 0) throw new Error("Period days must be positive.");
      if (!Number.isFinite(eggs) || eggs < 0) throw new Error("Egg count must be a finite non-negative value.");
      const dailyEggs = eggs / days;
      const rate = denominator === "hen_day" ? henDayRate(dailyEggs, alive) : henHousedRate(dailyEggs, initial);
      const dailyCount = eggCount(rate, denominator === "hen_day" ? alive : initial);
      const mass = eggMass(rate, weight);
      return { rate, dailyCount, totalCount: dailyCount * days, mass, error: "" };
    } catch (error) {
      return { rate: null, dailyCount: null, totalCount: null, mass: null, error: error instanceof Error ? error.message : "Egg production could not be calculated." };
    }
  }, [calc, denominator]);

  function runForecast() {
    setForecastError(""); setForecast(null); setHistory([]);
    const parsed = parseForecastSeries(seriesText);
    if (parsed.errors.length > 0) { setForecastError(parsed.errors.join(" ")); return; }
    const converted = parsed.series.map((row) => ({ day: row.day, value: kind === "rate" && rateUnit === "percent" ? row.value / 100 : row.value }));
    try {
      const result = forecastSeries({ series: converted, horizon, kind });
      setForecast(result); setHistory(converted);
    } catch (error) {
      setForecastError(error instanceof Error ? error.message : "Forecast failed.");
    }
  }

  function exportForecast() {
    if (!forecast) return;
    const header = kind === "rate" ? `day,forecast,lower,upper,${rateUnit}` : "day,forecast,lower,upper";
    const factor = kind === "rate" && rateUnit === "percent" ? 100 : 1;
    const rows = forecast.points.map((point) => [point.day, (point.value * factor).toFixed(6), point.lower === null ? "" : (point.lower * factor).toFixed(6), point.upper === null ? "" : (point.upper * factor).toFixed(6)].map((value) => escapeCsvCell(value)).join(","));
    const blob = new Blob([[header, ...rows].join("\n")], { type: "text/csv" });
    const url = URL.createObjectURL(blob);
    const anchor = document.createElement("a"); anchor.href = url; anchor.download = `egg-forecast-${kind}.csv`; anchor.click(); URL.revokeObjectURL(url);
  }

  const factor = kind === "rate" && rateUnit === "percent" ? 100 : 1;
  const displayHistory = history.map((row) => ({ ...row, value: row.value * factor }));
  const displayForecast = forecast ? forecast.points.map((row) => ({ ...row, value: row.value * factor, lower: row.lower === null ? null : row.lower * factor, upper: row.upper === null ? null : row.upper * factor })) : [];

  return (
    <div className="mx-auto max-w-6xl px-4 py-10">
      <div className="flex flex-col gap-4 sm:flex-row sm:items-start sm:justify-between">
        <PageHeader eyebrow="Product 003 · Egg production" title={id ? "Produksi telur" : "Egg production and short-horizon forecast"} lead={id ? "Hitung laju telur, jumlah telur, dan massa telur dengan denominator eksplisit. Forecast dibatasi 7–14 hari." : "Calculate egg rate, count and mass with an explicit denominator. Forecasts are limited to 7–14 days."} />
        <div className="flex flex-wrap gap-2"><Link href="/poultry-prediction/derived" className="inline-flex min-h-10 items-center rounded-md border border-line px-3 text-sm">DFI / FCR</Link><Link href="/poultry-prediction/workspace" className="inline-flex min-h-10 items-center rounded-md border border-line px-3 text-sm">Prediction workspace</Link></div>
      </div>

      <Card className="mt-6 p-5">
        <div className="flex flex-wrap items-center gap-3"><h2 className="text-sm font-semibold uppercase tracking-wider text-muted">Production calculation</h2><Badge>{denominator === "hen_day" ? "hen-day" : "hen-housed"}</Badge></div>
        <div className="mt-4 grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
          <Field label="Denominator" htmlFor="egg-denominator"><Select id="egg-denominator" value={denominator} onChange={(event) => setDenominator(event.target.value as Denominator)}><option value="hen_day">Hen-day</option><option value="hen_housed">Hen-housed</option></Select></Field>
          <Field label="Eggs collected in period" htmlFor="egg-count"><Input id="egg-count" type="number" min={0} step="any" value={calc.eggs} onChange={(event) => setCalc({ ...calc, eggs: event.target.value })} /></Field>
          <Field label="Period days" htmlFor="egg-days"><Input id="egg-days" type="number" min={1} step={1} value={calc.periodDays} onChange={(event) => setCalc({ ...calc, periodDays: event.target.value })} /></Field>
          <Field label="Hens alive in production" htmlFor="egg-alive"><Input id="egg-alive" type="number" min={1} step={1} value={calc.hensAlive} onChange={(event) => setCalc({ ...calc, hensAlive: event.target.value })} /></Field>
          <Field label="Initial hens housed" htmlFor="egg-initial"><Input id="egg-initial" type="number" min={1} step={1} value={calc.initialHens} onChange={(event) => setCalc({ ...calc, initialHens: event.target.value })} /></Field>
          <Field label="Mean egg weight (g)" htmlFor="egg-weight"><Input id="egg-weight" type="number" min={0} step="any" value={calc.eggWeight} onChange={(event) => setCalc({ ...calc, eggWeight: event.target.value })} /></Field>
        </div>
        {calculation.error ? <p role="alert" className="mt-4 rounded-md border border-red-500/30 bg-red-500/5 px-3 py-2 text-sm text-red-700 dark:text-red-300">{calculation.error}</p> : (
          <div className="mt-4 grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
            <Result label="Production rate" value={calculation.rate === null ? "—" : `${(calculation.rate * 100).toFixed(2)}%`} />
            <Result label="Eggs per day" value={calculation.dailyCount === null ? "—" : `${calculation.dailyCount.toFixed(1)} eggs/day`} />
            <Result label="Eggs in period" value={calculation.totalCount === null ? "—" : `${calculation.totalCount.toFixed(0)} eggs`} />
            <Result label="Egg mass" value={calculation.mass === null ? "—" : `${calculation.mass.toFixed(2)} g/hen/day`} />
          </div>
        )}
        <p className="mt-3 rounded-md border border-line bg-surface-2 px-3 py-2 text-xs leading-relaxed text-muted">Hen-day and hen-housed denominators are not interchangeable. The period egg count is divided by period days before applying the rate. These are arithmetic derivations, not scientifically validated forecasts.</p>
      </Card>

      <Card className="mt-4 p-5">
        <div className="flex flex-wrap items-center gap-2"><h2 className="text-sm font-semibold uppercase tracking-wider text-muted">Short-horizon forecast</h2><Badge>7–14 days</Badge></div>
        <p className="mt-2 text-xs leading-relaxed text-muted">Paste real historical observations as day,value. The linear trend is used only with at least eight points; otherwise a mean baseline is shown. Backtest metrics are computed on held-out tail observations. No causal or long-horizon claim is made.</p>
        <div className="mt-4 grid gap-3 sm:grid-cols-3">
          <Field label="Series kind" htmlFor="egg-kind"><Select id="egg-kind" value={kind} onChange={(event) => setKind(event.target.value as ForecastKind)}><option value="rate">Production rate</option><option value="count">Egg count per day</option></Select></Field>
          <Field label="Horizon" htmlFor="egg-horizon"><Select id="egg-horizon" value={horizon} onChange={(event) => setHorizon(Number(event.target.value) as 7 | 14)}><option value={7}>7 days</option><option value={14}>14 days</option></Select></Field>
          {kind === "rate" ? <Field label="Rate unit" htmlFor="egg-rate-unit"><Select id="egg-rate-unit" value={rateUnit} onChange={(event) => setRateUnit(event.target.value as RateUnit)}><option value="percent">Percent (%)</option><option value="fraction">Fraction (0–1)</option></Select></Field> : null}
        </div>
        <label className="mt-3 block text-sm font-medium" htmlFor="egg-series">Historical day,value rows</label>
        <textarea id="egg-series" className="mt-1 min-h-32 w-full rounded-md border border-line bg-surface px-3 py-2 font-mono text-xs" value={seriesText} onChange={(event) => setSeriesText(event.target.value)} placeholder={"day,value\n1,72\n2,74\n3,73\n4,75"} />
        <div className="mt-2 flex flex-wrap gap-2"><Button onClick={runForecast}>Run forecast</Button>{forecast ? <Button variant="outline" onClick={exportForecast}><Download className="h-4 w-4" aria-hidden /> Export CSV</Button> : null}</div>
        {forecastError ? <p role="alert" className="mt-3 rounded-md border border-red-500/30 bg-red-500/5 px-3 py-2 text-sm text-red-700 dark:text-red-300">{forecastError}</p> : null}
        {forecast ? (
          <div className="mt-4">
            <div className="flex flex-wrap items-center gap-2"><Badge tone={forecast.model === "linear" ? "accent" : "warn"}>{forecast.model === "linear" ? "linear trend" : "mean baseline"}</Badge><Badge>backtest n={forecast.metrics.n}</Badge>{forecast.metrics.mae !== null ? <Badge>MAE {forecast.metrics.mae.toFixed(3)}</Badge> : null}{forecast.metrics.rmse !== null ? <Badge>RMSE {forecast.metrics.rmse.toFixed(3)}</Badge> : null}{forecast.metrics.r2 !== null ? <Badge>R² {forecast.metrics.r2.toFixed(3)}</Badge> : null}</div>
            {forecast.warnings.length > 0 ? <ul className="mt-3 list-disc space-y-1 pl-5 text-xs text-amber-700 dark:text-amber-300">{forecast.warnings.map((warning) => <li key={warning}>{warning}</li>)}</ul> : null}
            <div className="mt-3"><ForecastChart history={displayHistory} forecast={displayForecast} /></div>
            <div className="mt-3 overflow-x-auto"><table className="w-full min-w-[520px] text-left text-xs"><thead className="border-b border-line text-muted"><tr><th className="py-2">Day</th><th>Type</th><th>Value</th><th>Interval</th></tr></thead><tbody>{displayHistory.map((row) => <tr key={`hist-${row.day}`} className="border-b border-line/60"><td className="py-2">{row.day}</td><td>observed</td><td>{row.value.toFixed(3)}</td><td>—</td></tr>)}{displayForecast.map((row) => <tr key={`fc-${row.day}`} className="border-b border-line/60"><td className="py-2">{row.day}</td><td>forecast</td><td>{row.value.toFixed(3)}</td><td>{row.lower === null ? "not claimed" : `${row.lower.toFixed(3)}–${row.upper?.toFixed(3)}`}</td></tr>)}</tbody></table></div>
            <p className="mt-3 flex items-start gap-2 text-xs text-muted"><AlertTriangle className="mt-0.5 h-3.5 w-3.5 shrink-0" aria-hidden /> Forecast intervals are asymptotic and supported only for the linear model. The mean baseline has no interval. Use only for short operational planning, not scientific validation.</p>
          </div>
        ) : null}
      </Card>
    </div>
  );
}

function Result({ label, value }: { label: string; value: string }) {
  return <div className="rounded-md border border-line bg-surface-2 p-3"><p className="text-xs text-muted">{label}</p><p className="mt-1 text-lg font-semibold">{value}</p></div>;
}
