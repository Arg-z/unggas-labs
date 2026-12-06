"use client";

import Link from "next/link";
import { useMemo, useState } from "react";
import { Plus, Trash2 } from "lucide-react";
import type { Locale } from "@/lib/i18n";
import { Badge, Button, Card, Field, Input, PageHeader, Select } from "@/components/ui";
import { averageDailyGain, cumulativeFeedIntake, feedConversionRatio, type Interval } from "@/lib/prediction/derived";

type Tab = "intake" | "fcr";
type Basis = "as_fed" | "dry_matter";

interface IntakeRow {
  start: string;
  end: string;
  intake: string;
}

const initialRows: IntakeRow[] = [
  { start: "0", end: "7", intake: "" },
  { start: "7", end: "14", intake: "" },
];

export function DerivedWorkspace({ locale }: { locale: Locale }) {
  const id = locale === "id";
  const [tab, setTab] = useState<Tab>("intake");
  const [basis, setBasis] = useState<Basis>("as_fed");
  const [rows, setRows] = useState<IntakeRow[]>(initialRows);
  const [fcr, setFcr] = useState({ feed: "", startWeight: "", endWeight: "", startDay: "", endDay: "" });

  const intake = useMemo(() => {
    try {
      const entries = rows.map((row) => {
        const interval: Interval = { startDay: Number(row.start), endDay: Number(row.end) };
        const intakeG = Number(row.intake);
        if (!row.intake.trim()) throw new Error("Enter feed intake for every interval.");
        return { interval, intakeG };
      });
      const total = cumulativeFeedIntake(entries);
      const coveredDays = entries.reduce((sum, entry) => sum + (entry.interval.endDay - entry.interval.startDay), 0);
      const spanDays = entries.length > 0 ? Math.max(...entries.map((entry) => entry.interval.endDay)) - Math.min(...entries.map((entry) => entry.interval.startDay)) : 0;
      if (coveredDays <= 0) throw new Error("Covered interval length must be positive.");
      return { total, coveredDays, spanDays, daily: total / coveredDays, error: "" };
    } catch (error) {
      return { total: null, coveredDays: null, spanDays: null, daily: null, error: error instanceof Error ? error.message : "Feed intake could not be calculated." };
    }
  }, [rows]);

  const fcrResult = useMemo(() => {
    try {
      const interval: Interval = { startDay: Number(fcr.startDay), endDay: Number(fcr.endDay) };
      if (!fcr.feed.trim() || !fcr.startWeight.trim() || !fcr.endWeight.trim()) throw new Error("Enter feed intake and both body weights.");
      const gain = Number(fcr.endWeight) - Number(fcr.startWeight);
      const adg = averageDailyGain(Number(fcr.startWeight), Number(fcr.endWeight), interval);
      const ratio = feedConversionRatio({ feedG: Number(fcr.feed), gainG: gain, feedInterval: interval, gainInterval: interval, feedBasis: basis });
      return { adg, ratio, gain, error: "" };
    } catch (error) {
      return { adg: null, ratio: null, gain: null, error: error instanceof Error ? error.message : "FCR could not be calculated." };
    }
  }, [basis, fcr]);

  function updateRow(index: number, patch: Partial<IntakeRow>) {
    setRows((current) => current.map((row, rowIndex) => rowIndex === index ? { ...row, ...patch } : row));
  }

  return (
    <div className="mx-auto max-w-5xl px-4 py-10">
      <div className="flex flex-col gap-4 sm:flex-row sm:items-start sm:justify-between">
        <PageHeader eyebrow="Product 003 · Derived targets" title={id ? "Kalkulator turunan" : "Derived target calculators"} lead={id ? "Hitung DFI/CFI dan FCR dengan pemeriksaan interval, basis pakan, dan denominator yang eksplisit." : "Calculate DFI/CFI and FCR with explicit interval, feed-basis and population checks."} />
        <div className="flex flex-wrap gap-2"><Link href="/poultry-prediction/egg-production" className="inline-flex min-h-10 items-center rounded-md border border-line px-3 text-sm">Egg production</Link><Link href="/poultry-prediction/workspace" className="inline-flex min-h-10 items-center rounded-md border border-line px-3 text-sm">Prediction workspace</Link></div>
      </div>

      <div className="mt-6 flex flex-wrap gap-2"><Button variant={tab === "intake" ? "primary" : "outline"} onClick={() => setTab("intake")}>DFI / CFI</Button><Button variant={tab === "fcr" ? "primary" : "outline"} onClick={() => setTab("fcr")}>FCR</Button></div>

      <Card className="mt-4 p-5">
        <div className="flex flex-wrap items-center gap-3"><h2 className="text-sm font-semibold uppercase tracking-wider text-muted">Feed basis</h2><Badge>{basis === "as_fed" ? "as-fed" : "dry matter"}</Badge></div>
        <Field label="Declared feed basis" htmlFor="derived-basis"><Select id="derived-basis" value={basis} onChange={(event) => setBasis(event.target.value as Basis)}><option value="as_fed">As fed</option><option value="dry_matter">Dry matter</option></Select></Field>
        <p className="mt-3 rounded-md border border-line bg-surface-2 px-3 py-2 text-xs leading-relaxed text-muted">DFI and FCR are only interpretable when the feed basis is declared. Do not mix as-fed and dry-matter intervals. These are arithmetic derivations, not scientifically validated predictions.</p>
      </Card>

      {tab === "intake" ? (
        <Card className="mt-4 p-5">
          <div className="flex flex-wrap items-center justify-between gap-2"><h2 className="text-sm font-semibold uppercase tracking-wider text-muted">Daily and cumulative feed intake</h2><Button size="sm" variant="outline" onClick={() => setRows((current) => [...current, { start: "", end: "", intake: "" }])}><Plus className="h-3.5 w-3.5" aria-hidden /> Add interval</Button></div>
          <p className="mt-2 text-xs text-muted">Intervals must be continuous and non-overlapping. DFI is total intake divided by covered days; CFI is the sum of non-overlapping intake periods.</p>
          <div className="mt-4 space-y-3">
            {rows.map((row, index) => (
              <div key={index} className="grid gap-3 rounded-md border border-line p-3 sm:grid-cols-[1fr_1fr_1fr_auto]">
                <Field label={`Start day ${index + 1}`} htmlFor={`dfi-start-${index}`}><Input id={`dfi-start-${index}`} type="number" min={0} step="any" value={row.start} onChange={(event) => updateRow(index, { start: event.target.value })} /></Field>
                <Field label="End day" htmlFor={`dfi-end-${index}`}><Input id={`dfi-end-${index}`} type="number" min={0} step="any" value={row.end} onChange={(event) => updateRow(index, { end: event.target.value })} /></Field>
                <Field label="Feed intake (g)" htmlFor={`dfi-intake-${index}`}><Input id={`dfi-intake-${index}`} type="number" min={0} step="any" value={row.intake} onChange={(event) => updateRow(index, { intake: event.target.value })} /></Field>
                <Button className="self-end" variant="ghost" size="sm" aria-label={`Remove interval ${index + 1}`} onClick={() => setRows((current) => current.filter((_, rowIndex) => rowIndex !== index))} disabled={rows.length === 1}><Trash2 className="h-3.5 w-3.5" aria-hidden /></Button>
              </div>
            ))}
          </div>
          {intake.error ? <p role="alert" className="mt-4 rounded-md border border-red-500/30 bg-red-500/5 px-3 py-2 text-sm text-red-700 dark:text-red-300">{intake.error}</p> : (
            <div className="mt-4 grid gap-3 sm:grid-cols-4">
              <Result label="CFI" value={`${intake.total?.toFixed(2)} g`} />
              <Result label="DFI" value={`${intake.daily?.toFixed(2)} g/day`} />
              <Result label="Covered days" value={`${intake.coveredDays}`} />
              <Result label="Interval span" value={`${intake.spanDays} days`} />
            </div>
          )}
          <p className="mt-3 text-xs text-muted">Basis: {basis === "as_fed" ? "as fed" : "dry matter"}. Covered days are summed interval lengths; the span is the first start to final end and may include uncovered gaps.</p>
        </Card>
      ) : (
        <Card className="mt-4 p-5">
          <h2 className="text-sm font-semibold uppercase tracking-wider text-muted">Feed conversion ratio</h2>
          <p className="mt-2 text-xs text-muted">Feed intake and body-weight gain must cover exactly the same interval. FCR is undefined when gain is zero or negative.</p>
          <div className="mt-4 grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
            <Field label="Feed intake (g, same interval)" htmlFor="fcr-feed"><Input id="fcr-feed" type="number" min={0} step="any" value={fcr.feed} onChange={(event) => setFcr({ ...fcr, feed: event.target.value })} /></Field>
            <Field label="Start body weight (g)" htmlFor="fcr-start-w"><Input id="fcr-start-w" type="number" min={0} step="any" value={fcr.startWeight} onChange={(event) => setFcr({ ...fcr, startWeight: event.target.value })} /></Field>
            <Field label="End body weight (g)" htmlFor="fcr-end-w"><Input id="fcr-end-w" type="number" min={0} step="any" value={fcr.endWeight} onChange={(event) => setFcr({ ...fcr, endWeight: event.target.value })} /></Field>
            <Field label="Interval start (day)" htmlFor="fcr-start-d"><Input id="fcr-start-d" type="number" min={0} step="any" value={fcr.startDay} onChange={(event) => setFcr({ ...fcr, startDay: event.target.value })} /></Field>
            <Field label="Interval end (day)" htmlFor="fcr-end-d"><Input id="fcr-end-d" type="number" min={0} step="any" value={fcr.endDay} onChange={(event) => setFcr({ ...fcr, endDay: event.target.value })} /></Field>
          </div>
          {fcrResult.error ? <p role="alert" className="mt-4 rounded-md border border-red-500/30 bg-red-500/5 px-3 py-2 text-sm text-red-700 dark:text-red-300">{fcrResult.error}</p> : (
            <div className="mt-4 grid gap-3 sm:grid-cols-3"><Result label="FCR" value={`${fcrResult.ratio?.toFixed(3)} g/g`} /><Result label="ADG" value={`${fcrResult.adg?.toFixed(3)} g/day`} /><Result label="Weight gain" value={`${fcrResult.gain?.toFixed(1)} g`} /></div>
          )}
          <p className="mt-3 text-xs text-muted">Basis: {basis === "as_fed" ? "as fed" : "dry matter"}. Mortality, culling and feeder loss affect flock-level interpretation; this calculator does not adjust for them.</p>
        </Card>
      )}
    </div>
  );
}

function Result({ label, value }: { label: string; value: string }) {
  return <div className="rounded-md border border-line bg-surface-2 p-3"><p className="text-xs text-muted">{label}</p><p className="mt-1 text-lg font-semibold">{value}</p></div>;
}
