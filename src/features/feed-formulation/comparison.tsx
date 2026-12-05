"use client";

import { useEffect, useMemo, useState } from "react";
import { loadSaved, type SavedFormulation } from "@/features/feed-formulation/storage";
import { NUTRIENT_BY_ID } from "@/lib/nutrition/nutrients";
import { canonicalToDisplay, formatMoney, formatNumber } from "@/lib/nutrition/conversions";
import { Card, Select } from "@/components/ui";
import type { Locale } from "@/lib/i18n";

export function Comparison({ locale }: { locale: Locale }) {
  const [items, setItems] = useState<SavedFormulation[]>([]);
  const [a, setA] = useState("");
  const [b, setB] = useState("");
  useEffect(() => {
    const saved = loadSaved();
    // eslint-disable-next-line react-hooks/set-state-in-effect -- localStorage is read after mount
    setItems(saved);
    const params = new URLSearchParams(window.location.search);
     
    setA(params.get("a") ?? saved[0]?.id ?? "");
     
    setB(params.get("b") ?? saved[1]?.id ?? "");
  }, []);

  const left = useMemo(() => items.find((item) => item.id === a), [items, a]);
  const right = useMemo(() => items.find((item) => item.id === b), [items, b]);

  if (items.length < 2) {
    return <Card className="p-5 text-sm text-muted">Save at least two formulations before comparing them.</Card>;
  }

  const nutrientIds = new Set([
    ...(left?.result.nutrients.map((row) => row.nutrientId) ?? []),
    ...(right?.result.nutrients.map((row) => row.nutrientId) ?? []),
  ]);
  const ingredients = new Set([
    ...(left?.result.composition.map((row) => row.ingredientId) ?? []),
    ...(right?.result.composition.map((row) => row.ingredientId) ?? []),
  ]);

  return (
    <div className="space-y-4">
      <div className="grid gap-3 sm:grid-cols-2">
        <Select aria-label="Formulation A" value={a} onChange={(event) => setA(event.target.value)}>{items.map((item) => <option key={item.id} value={item.id}>{item.name}</option>)}</Select>
        <Select aria-label="Formulation B" value={b} onChange={(event) => setB(event.target.value)}>{items.map((item) => <option key={item.id} value={item.id}>{item.name}</option>)}</Select>
      </div>
      {left && right ? (
        <Card className="overflow-x-auto">
          <table className="w-full min-w-[620px] text-sm">
            <thead className="bg-surface-2 text-left text-xs text-muted"><tr><th className="p-2">Metric</th><th className="p-2">{left.name}</th><th className="p-2">{right.name}</th></tr></thead>
            <tbody>
              <tr className="border-t border-line/70"><td className="p-2 text-muted">Status</td><td className="p-2">{left.result.status}</td><td className="p-2">{right.result.status}</td></tr>
              <tr className="border-t border-line/70"><td className="p-2 text-muted">Cost / kg</td><td className="p-2 font-mono">{left.result.objectivePerKg === null ? "—" : formatMoney(left.result.objectivePerKg)}</td><td className="p-2 font-mono">{right.result.objectivePerKg === null ? "—" : formatMoney(right.result.objectivePerKg)}</td></tr>
              <tr className="border-t border-line/70"><td className="p-2 text-muted">Batch</td><td className="p-2">{left.input.batchKg} kg</td><td className="p-2">{right.input.batchKg} kg</td></tr>
              {[...ingredients].map((id) => {
                const l = left.result.composition.find((row) => row.ingredientId === id);
                const r = right.result.composition.find((row) => row.ingredientId === id);
                return <tr key={id} className="border-t border-line/70"><td className="p-2 text-muted">{l?.name[locale] ?? r?.name[locale] ?? id}</td><td className="p-2 font-mono">{formatNumber(l?.pct ?? 0, 3)}%</td><td className="p-2 font-mono">{formatNumber(r?.pct ?? 0, 3)}%</td></tr>;
              })}
              {[...nutrientIds].map((nutrientId) => {
                const nutrient = NUTRIENT_BY_ID[nutrientId];
                const l = left.result.nutrients.find((row) => row.nutrientId === nutrientId);
                const r = right.result.nutrients.find((row) => row.nutrientId === nutrientId);
                return <tr key={nutrientId} className="border-t border-line/70"><td className="p-2 text-muted">{nutrient.label[locale]}</td><td className="p-2 font-mono">{formatNumber(canonicalToDisplay(nutrientId, l?.value ?? 0), nutrient.precision)} {nutrient.displayUnit}</td><td className="p-2 font-mono">{formatNumber(canonicalToDisplay(nutrientId, r?.value ?? 0), nutrient.precision)} {nutrient.displayUnit}</td></tr>;
              })}
            </tbody>
          </table>
        </Card>
      ) : null}
      <p className="text-xs leading-relaxed text-muted">A lower cost does not make a formulation biologically better. Compare nutrient basis, ingredient analyses, health status and local constraints before choosing.</p>
    </div>
  );
}
