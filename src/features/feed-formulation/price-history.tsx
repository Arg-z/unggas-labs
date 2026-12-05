"use client";

import { useEffect, useMemo, useState } from "react";
import { Save, Trash2 } from "lucide-react";
import { allIngredientsAsync, appendPriceAsync, deletePriceAsync, initFeedStorage, loadPricesAsync, updatePriceAsync, type PriceEntry } from "@/features/feed-formulation/db";
import type { Ingredient } from "@/lib/nutrition/types";
import { Badge, Button, Card, Field, Input, Select } from "@/components/ui";

export function PriceHistory() {
  const [prices, setPrices] = useState<PriceEntry[]>([]);
  const [ingredients, setIngredients] = useState<Ingredient[]>([]);
  const [ingredientId, setIngredientId] = useState("");
  const [price, setPrice] = useState("");
  const [date, setDate] = useState(new Date().toISOString().slice(0, 10));
  const [source, setSource] = useState("");
  const [note, setNote] = useState("");
  const [filter, setFilter] = useState("all");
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

  const filtered = useMemo(() => prices.filter((entry) => filter === "all" || entry.ingredientId === filter), [prices, filter]);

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

  function change(entry: PriceEntry) {
    const previous = prices.filter((item) => item.ingredientId === entry.ingredientId && item.date < entry.date).sort((a, b) => b.date.localeCompare(a.date))[0];
    if (!previous || previous.price === 0) return null;
    return ((entry.price - previous.price) / previous.price) * 100;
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
      <div className="flex flex-wrap items-center gap-2">
        <Select aria-label="Filter price ingredient" className="h-10 w-64" value={filter} onChange={(event) => setFilter(event.target.value)}>
          <option value="all">All ingredients</option>
          {ingredients.map((item) => <option key={item.id} value={item.id}>{item.name.en}</option>)}
        </Select>
        <span className="text-xs text-muted">User-entered planning prices. Compare only in IDR per kg.</span>
      </div>
      <div className="overflow-x-auto">
        <table className="w-full min-w-[760px] text-sm">
          <thead className="bg-surface-2 text-left text-xs text-muted"><tr><th className="p-2">Ingredient</th><th className="p-2">Date</th><th className="p-2">Price/kg</th><th className="p-2">Change</th><th className="p-2">Source</th><th className="p-2">Status</th><th className="p-2" /></tr></thead>
          <tbody>
            {filtered.map((entry) => {
              const delta = change(entry);
              return (
                <tr key={entry.id} className="border-t border-line/70">
                  <td className="p-2">{nameFor(entry.ingredientId)}</td>
                  <td className="p-2"><Input aria-label={`Date ${entry.id}`} className="h-8 w-36" type="date" value={entry.date.slice(0, 10)} onChange={(event) => void correct(entry, { date: new Date(event.target.value).toISOString() })} /></td>
                  <td className="p-2"><Input aria-label={`Price ${entry.id}`} className="h-8 w-28" type="number" min={0} step="any" value={entry.price} onChange={(event) => void correct(entry, { price: Number(event.target.value) })} /></td>
                  <td className="p-2 text-xs">{delta === null ? "—" : `${delta >= 0 ? "+" : ""}${delta.toFixed(1)}%`}</td>
                  <td className="p-2">{entry.source}</td>
                  <td className="p-2"><Badge tone="neutral">USER_PROVIDED</Badge></td>
                  <td className="p-2"><Button size="sm" variant="ghost" aria-label={`Delete price ${entry.id}`} onClick={() => void deletePriceAsync(entry.id).then(refresh)}><Trash2 className="h-3.5 w-3.5" /></Button></td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
      {filtered.length === 0 ? <Card className="p-5 text-sm text-muted">No price records yet.</Card> : null}
    </div>
  );
}
