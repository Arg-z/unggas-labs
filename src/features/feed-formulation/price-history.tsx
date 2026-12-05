"use client";

import Link from "next/link";
import { useEffect, useMemo, useRef, useState } from "react";
import { Save, Trash2 } from "lucide-react";
import {
  allIngredientsAsync,
  appendPriceAsync,
  deletePriceAsync,
  initFeedStorage,
  loadPricesAsync,
  updatePriceAsync,
  type PriceEntry,
} from "@/features/feed-formulation/db";
import { filterPrices, percentageChange, trendPoints } from "@/lib/nutrition/price-history";
import type { Ingredient } from "@/lib/nutrition/types";
import { Badge, Button, Card, Field, Input, Select } from "@/components/ui";

function TrendChart({ entry, prices }: { entry?: PriceEntry; prices: PriceEntry[] }) {
  const [chartWidth, setChartWidth] = useState(640);
  const chartRef = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const element = chartRef.current;
    if (!element) return;
    const observer = new ResizeObserver(([observed]) => setChartWidth(Math.max(280, Math.floor(observed.contentRect.width))));
    observer.observe(element);
    return () => observer.disconnect();
  }, []);
  const points = trendPoints(entry, prices);
  if (!entry || points.length === 0) {
    return <p className="mt-4 text-sm text-muted">No price records in this range to chart.</p>;
  }
  const width = chartWidth;
  const height = chartWidth < 480 ? 200 : 220;
  const pad = chartWidth < 480 ? 36 : 44;
  const values = points.map((point) => point.price);
  const min = Math.min(...values);
  const max = Math.max(...values);
  const spread = max - min || Math.max(1, max * 0.1);
  const low = max === min ? Math.max(0, min - spread / 2) : min;
  const high = max === min ? min + spread / 2 : max;
  const x = (index: number) => (points.length === 1 ? width / 2 : pad + (index * (width - 2 * pad)) / (points.length - 1));
  const y = (value: number) => height - pad - ((value - low) / (high - low || 1)) * (height - 2 * pad);
  const polyline = points.map((point, index) => `${x(index)},${y(point.price)}`).join(" ");
  const first = points[0];
  const last = points[points.length - 1];

  return (
    <figure ref={chartRef} className="mt-4">
      <figcaption id="price-trend-caption" className="text-sm font-medium">
        Trend · {entry.ingredientId} · {entry.currency}/{entry.unit}
      </figcaption>
      <svg
        role="img"
        aria-labelledby="price-trend-title price-trend-caption"
        viewBox={`0 0 ${width} ${height}`}
        className="mt-2 h-auto w-full max-w-2xl"
      >
        <title id="price-trend-title">Price trend for {entry.ingredientId}</title>
        <desc>{points.map((point) => `${point.date}: ${point.price} ${entry.currency}/${entry.unit}`).join("; ")}</desc>
        <line x1={pad} y1={height - pad} x2={width - pad} y2={height - pad} stroke="currentColor" opacity="0.25" />
        <line x1={pad} y1={pad} x2={pad} y2={height - pad} stroke="currentColor" opacity="0.25" />
        <text x={pad} y={y(max) - 6} fontSize="12" fill="currentColor" opacity="0.7">{max.toLocaleString("id-ID")}</text>
        <text x={pad} y={y(min) + 14} fontSize="12" fill="currentColor" opacity="0.7">{min.toLocaleString("id-ID")}</text>
        <polyline fill="none" stroke="currentColor" strokeWidth="2" points={polyline} />
        {points.map((point, index) => (
          <circle key={`${point.date}-${index}`} cx={x(index)} cy={y(point.price)} r="3.5" fill="currentColor">
            <title>{`${point.date}: ${point.price.toLocaleString("id-ID")} ${entry.currency}/${entry.unit}`}</title>
          </circle>
        ))}
        <text x={pad} y={height - 12} fontSize="12" fill="currentColor" opacity="0.7">{first.date}</text>
        <text x={width - pad} y={height - 12} fontSize="12" fill="currentColor" opacity="0.7" textAnchor="end">{last.date}</text>
      </svg>
      <p className="mt-2 text-xs text-muted">Latest {last.price.toLocaleString("id-ID")} {entry.currency}/{entry.unit}; range {min.toLocaleString("id-ID")}–{max.toLocaleString("id-ID")} over {points.length} record(s).</p>
      <ul className="sr-only">
        {points.map((point, index) => (
          <li key={`${point.date}-${index}`}>{point.date}: {point.price} {entry.currency} per {entry.unit}</li>
        ))}
      </ul>
    </figure>
  );
}

export function PriceHistory() {
  const [prices, setPrices] = useState<PriceEntry[]>([]);
  const [ingredients, setIngredients] = useState<Ingredient[]>([]);
  const [ingredientId, setIngredientId] = useState("");
  const [price, setPrice] = useState("");
  const [date, setDate] = useState(new Date().toISOString().slice(0, 10));
  const [source, setSource] = useState("");
  const [note, setNote] = useState("");
  const [filter, setFilter] = useState("all");
  const [from, setFrom] = useState("");
  const [to, setTo] = useState("");
  const [trendId, setTrendId] = useState("");
  const [message, setMessage] = useState("");

  async function refresh() {
    await initFeedStorage();
    setPrices(await loadPricesAsync());
    const list = await allIngredientsAsync();
    setIngredients(list);
    setIngredientId((current) => current || list[0]?.id || "");
  }

  // eslint-disable-next-line react-hooks/set-state-in-effect -- IndexedDB data is read after mount
  useEffect(() => { void refresh(); }, []);

  const filtered = useMemo(
    () => filterPrices(prices, { ingredientId: filter, from, to }),
    [prices, filter, from, to],
  );
  const trendEntry = useMemo(
    () => filtered.find((entry) => entry.ingredientId === trendId) ?? filtered[0],
    [filtered, trendId],
  );
  const trendOptions = useMemo(
    () => [...new Map(filtered.map((entry) => [entry.ingredientId, entry.ingredientId])).keys()],
    [filtered],
  );

  async function add() {
    const value = Number(price);
    if (!ingredientId || !Number.isFinite(value) || value < 0) {
      setMessage("Choose an ingredient and enter a finite, non-negative price.");
      return;
    }
    await appendPriceAsync({ ingredientId, price: value, currency: "IDR", unit: "kg", date: new Date(date).toISOString(), source: source || "user", note });
    setPrice(""); setSource(""); setNote("");
    await refresh();
    setMessage("Price record added. It is user-provided, not a market quote.");
  }

  async function correct(entry: PriceEntry, patch: Partial<PriceEntry>) {
    await updatePriceAsync({ ...entry, ...patch });
    await refresh();
  }

  function nameFor(id: string) {
    return ingredients.find((item) => item.id === id)?.name.en ?? id;
  }

  return (
    <div className="space-y-6">
      <Card className="p-5">
        <h2 className="text-sm font-semibold uppercase tracking-wider text-muted">Add price record</h2>
        <div className="mt-4 grid gap-4 md:grid-cols-5">
          <Field label="Ingredient" htmlFor="ph-ingredient"><Select id="ph-ingredient" value={ingredientId} onChange={(event) => setIngredientId(event.target.value)}>{ingredients.map((item) => <option key={item.id} value={item.id}>{item.name.en}</option>)}</Select></Field>
          <Field label="Price per kg (IDR)" htmlFor="ph-price"><Input id="ph-price" type="number" min={0} step="any" value={price} onChange={(event) => setPrice(event.target.value)} /></Field>
          <Field label="Effective date" htmlFor="ph-date"><Input id="ph-date" type="date" value={date} onChange={(event) => setDate(event.target.value)} /></Field>
          <Field label="Supplier or source" htmlFor="ph-source"><Input id="ph-source" value={source} onChange={(event) => setSource(event.target.value)} /></Field>
          <Field label="Note" htmlFor="ph-note"><Input id="ph-note" value={note} onChange={(event) => setNote(event.target.value)} /></Field>
        </div>
        <Button className="mt-3" onClick={() => void add()}><Save className="h-4 w-4" /> Add price</Button>
        {message ? <p className="mt-2 text-sm text-muted">{message}</p> : null}
      </Card>

      <div className="flex flex-wrap items-end gap-3">
        <Field label="Ingredient filter" htmlFor="ph-filter">
          <Select id="ph-filter" className="h-10 w-56" value={filter} onChange={(event) => setFilter(event.target.value)}>
            <option value="all">All ingredients</option>
            {ingredients.map((item) => <option key={item.id} value={item.id}>{item.name.en}</option>)}
          </Select>
        </Field>
        <Field label="From date" htmlFor="ph-from"><Input id="ph-from" className="h-10 w-40" type="date" value={from} onChange={(event) => setFrom(event.target.value)} /></Field>
        <Field label="To date" htmlFor="ph-to"><Input id="ph-to" className="h-10 w-40" type="date" value={to} onChange={(event) => setTo(event.target.value)} /></Field>
        <Field label="Trend ingredient" htmlFor="ph-trend">
          <Select id="ph-trend" className="h-10 w-56" value={trendEntry?.ingredientId ?? ""} onChange={(event) => setTrendId(event.target.value)}>
            {trendOptions.map((id) => <option key={id} value={id}>{nameFor(id)}</option>)}
          </Select>
        </Field>
      </div>
      <p className="text-xs text-muted">User-entered planning prices. Compare only records with the same currency and quantity unit (IDR per kg here).</p>

      <Card className="p-5">
        <TrendChart entry={trendEntry} prices={filtered} />
      </Card>

      <div className="overflow-x-auto">
        <table className="w-full min-w-[860px] text-sm">
          <thead className="bg-surface-2 text-left text-xs text-muted"><tr><th className="p-2">Ingredient</th><th className="p-2">Date</th><th className="p-2">Price</th><th className="p-2">Change</th><th className="p-2">Source</th><th className="p-2">Status</th><th className="p-2">Actions</th></tr></thead>
          <tbody>
            {filtered.map((entry) => {
              const delta = percentageChange(entry, prices);
              return (
                <tr key={entry.id} className="border-t border-line/70">
                  <td className="p-2">{nameFor(entry.ingredientId)}</td>
                  <td className="p-2"><Input aria-label={`Date ${entry.id}`} className="h-8 w-36" type="date" value={entry.date.slice(0, 10)} onChange={(event) => void correct(entry, { date: new Date(event.target.value).toISOString() })} /></td>
                  <td className="p-2"><Input aria-label={`Price ${entry.id}`} className="h-8 w-28" type="number" min={0} step="any" value={entry.price} onChange={(event) => void correct(entry, { price: Number(event.target.value) })} /> <span className="text-xs text-muted">{entry.currency}/{entry.unit}</span></td>
                  <td className="p-2 text-xs">{delta === null ? "—" : `${delta >= 0 ? "+" : ""}${delta.toFixed(1)}%`}</td>
                  <td className="p-2">{entry.source}</td>
                  <td className="p-2"><Badge tone="neutral">USER_PROVIDED</Badge></td>
                  <td className="p-2">
                    <div className="flex items-center gap-1">
                      <Link
                        className="inline-flex h-8 items-center rounded-md border border-line px-2 text-xs hover:bg-surface-2"
                        href={`/feed-formulation/workspace?applyPrice=${entry.id}`}
                        aria-label={`Apply price from ${entry.date.slice(0, 10)} to workspace`}
                      >
                        Apply
                      </Link>
                      <Button size="sm" variant="ghost" aria-label={`Delete price ${entry.id}`} onClick={() => void deletePriceAsync(entry.id).then(refresh)}><Trash2 className="h-3.5 w-3.5" /></Button>
                    </div>
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
      {filtered.length === 0 ? <Card className="p-5 text-sm text-muted">{prices.length === 0 ? "No price records yet." : "No price records match the selected filters."}</Card> : null}
    </div>
  );
}
