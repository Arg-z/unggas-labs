"use client";

import { useEffect, useState } from "react";
import { Download, Trash2, Upload } from "lucide-react";
import type { Ingredient, IngredientCategory, NutrientId } from "@/lib/nutrition/types";
import { NUTRIENT_BY_ID } from "@/lib/nutrition/nutrients";
import { INGREDIENTS } from "@/data/feed/ingredients";
import { initFeedStorage, loadCustomIngredientsAsync, saveCustomIngredientsAsync } from "@/features/feed-formulation/db";
import { customIngredientTemplate } from "@/features/feed-formulation/defaults";
import { buildIngredientXlsx, downloadBytes, parseIngredientXlsx } from "@/lib/optimization/export";
import { parseIngredientsJson, serializeIngredients } from "@/lib/nutrition/interchange";
import { Button, Card, Field, Input, Select } from "@/components/ui";
import type { Locale } from "@/lib/i18n";

const CORE: NutrientId[] = ["me", "cp", "ca", "avP", "lys", "met", "mcy", "thr", "trp", "na", "cl"];
const CATEGORIES: IngredientCategory[] = ["energy", "plant-protein", "animal-protein", "mineral", "additive"];

function csvEscape(value: string | number): string {
  const text = String(value);
  return `"${(/^[=+\-@\t\r]/.test(text) ? `'${text}` : text).replaceAll('"', '""')}"`;
}

export function IngredientManager({ locale }: { locale: Locale }) {
  const [custom, setCustom] = useState<Ingredient[]>([]);
  const [message, setMessage] = useState("");
  const [draft, setDraft] = useState(() => customIngredientTemplate());

  useEffect(() => {
    void (async () => {
      await initFeedStorage();
      setCustom(await loadCustomIngredientsAsync());
    })();
  }, []);

  async function persist(next: Ingredient[]) {
    await saveCustomIngredientsAsync(next);
    setCustom(next);
  }

  async function add() {
    if (!draft.name.en.trim() || !Number.isFinite(draft.pricePerKg) || draft.pricePerKg < 0) {
      setMessage("Name and a finite, non-negative price are required.");
      return;
    }
    if (custom.some((item) => item.id === draft.id)) {
      setMessage("Duplicate custom ingredient id.");
      return;
    }
    await persist([...custom, { ...draft, official: false }]);
    setDraft(customIngredientTemplate());
    setMessage("Custom ingredient saved locally.");
  }

  function exportCsv() {
    const rows = [...INGREDIENTS, ...custom].map((ingredient) => [
      ingredient.id, ingredient.name.en, ingredient.name.id, ingredient.category, ingredient.pricePerKg,
      ...CORE.map((nutrientId) => ingredient.nutrients[nutrientId] ?? ""),
      ingredient.sourceRef, ingredient.dataQuality, ingredient.verificationStatus,
    ]);
    const header = ["id", "name_en", "name_id", "category", "price_per_kg", ...CORE, "source", "data_quality", "verification"];
    const csv = [header, ...rows].map((row) => row.map(csvEscape).join(",")).join("\r\n");
    const blob = new Blob([csv], { type: "text/csv;charset=utf-8" });
    const url = URL.createObjectURL(blob);
    const anchor = document.createElement("a");
    anchor.href = url;
    anchor.download = "unggaslabs-ingredients.csv";
    anchor.click();
    URL.revokeObjectURL(url);
  }

  async function exportXlsx() {
    const bytes = await buildIngredientXlsx([...INGREDIENTS, ...custom]);
    downloadBytes("unggaslabs-ingredients.xlsx", bytes, "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet");
  }

  function exportJson() {
    const blob = new Blob([serializeIngredients(custom)], { type: "application/json" });
    const url = URL.createObjectURL(blob);
    const anchor = document.createElement("a");
    anchor.href = url;
    anchor.download = "unggaslabs-custom-ingredients.json";
    anchor.click();
    URL.revokeObjectURL(url);
  }

  async function importJson(file: File) {
    try {
      if (file.size > 5_000_000) throw new Error("Ingredient JSON is larger than 5 MB.");
      const parsed = parseIngredientsJson(await file.text());
      const used = new Set(custom.map((item) => item.id));
      const added = parsed.map((item) => {
        const id = used.has(item.id) ? `${item.id}-imported-${Date.now().toString(36)}` : item.id;
        used.add(id);
        return { ...item, id };
      });
      await persist([...custom, ...added]);
      setMessage(`Imported ${added.length} ingredient(s) as unverified user data.`);
    } catch (error) {
      setMessage(error instanceof Error ? error.message : "Ingredient JSON import failed.");
    }
  }

  async function importXlsx(file: File) {
    try {
      const parsed = await parseIngredientXlsx(file);
      await persist([...custom, ...parsed.ingredients]);
      setMessage(`Imported ${parsed.ingredients.length} ingredient(s) from XLSX; rejected ${parsed.rejected} row(s).`);
    } catch (error) {
      setMessage(error instanceof Error ? error.message : "XLSX import failed.");
    }
  }

  async function importCsv(file: File) {
    if (file.size > 1_000_000) {
      setMessage("File is larger than 1 MB and was rejected.");
      return;
    }
    const text = await file.text();
    if (/<\s*(script|html|iframe|img|svg|object|embed)\b|on[a-z]+\s*=|javascript:|data:text\/html/i.test(text) || text.trimStart().startsWith("<")) {
      setMessage("CSV contains markup or script content and was rejected.");
      return;
    }
    const lines = text.split(/\r?\n/).filter((line) => line.trim().length > 0);
    if (lines.length < 2) {
      setMessage("CSV has no data rows.");
      return;
    }
    if (lines.length - 1 > 2_000) {
      setMessage("CSV has more than 2000 data rows and was rejected.");
      return;
    }
    const header = lines[0].split(",").map((cell) => cell.replace(/^"|"$/g, "").trim());
    if (new Set(header.filter(Boolean)).size !== header.filter(Boolean).length) {
      setMessage("CSV has duplicate headers and was rejected.");
      return;
    }
    const required = ["name_en", "price_per_kg"];
    if (!required.every((key) => header.includes(key))) {
      setMessage("CSV must include name_en and price_per_kg headers.");
      return;
    }
    const added: Ingredient[] = [];
    let rejected = 0;
    for (const line of lines.slice(1)) {
      const cells = line.match(/("([^"]|"")*"|[^,]*)(,|$)/g)?.map((cell) => cell.replace(/,$/, "").replace(/^"|"$/g, "").replaceAll('""', '"')) ?? [];
      const record = Object.fromEntries(header.map((key, index) => [key, cells[index] ?? ""]));
      const price = Number(record.price_per_kg);
      if (!record.name_en?.trim() || /^[=+\-@\t\r]/.test(record.name_en.trim()) || !Number.isFinite(price) || price < 0) {
        rejected += 1;
        continue;
      }
      const template = customIngredientTemplate();
      const nutrients: Ingredient["nutrients"] = {};
      let invalidNutrient = false;
      for (const nutrientId of CORE) {
        const value = record[nutrientId]?.trim();
        if (!value) {
          nutrients[nutrientId] = null;
        } else {
          const parsed = Number(value);
          if (!Number.isFinite(parsed) || parsed < 0) {
            invalidNutrient = true;
            break;
          }
          nutrients[nutrientId] = parsed;
        }
      }
      if (invalidNutrient) {
        rejected += 1;
        continue;
      }
      added.push({
        ...template,
        id: `custom-${Date.now().toString(36)}-${added.length}`,
        name: { en: record.name_en, id: record.name_id || record.name_en },
        category: CATEGORIES.includes(record.category as IngredientCategory) ? (record.category as IngredientCategory) : "energy",
        pricePerKg: price,
        nutrients,
        sourceDetail: "Imported from user CSV.",
      });
    }
    await persist([...custom, ...added]);
    setMessage(`Imported ${added.length} ingredient(s); rejected ${rejected} row(s).`);
  }

  return (
    <div className="space-y-6">
      {message ? <p className="rounded-md border border-line bg-surface-2 px-3 py-2 text-sm text-muted">{message}</p> : null}
      <div className="flex flex-wrap gap-2">
        <Button variant="outline" onClick={exportCsv}><Download className="h-4 w-4" /> Export CSV</Button>
        <Button variant="outline" onClick={() => void exportXlsx()}><Download className="h-4 w-4" /> Export XLSX</Button>
        <Button variant="outline" onClick={exportJson}><Download className="h-4 w-4" /> Export custom JSON</Button>
        <label className="inline-flex cursor-pointer items-center gap-2 rounded-md border border-line bg-surface px-3 text-sm">
          <Upload className="h-4 w-4" /> Import custom JSON
          <input type="file" accept=".json,application/json" aria-label="Import ingredient JSON" className="sr-only" onChange={(event) => { const file = event.target.files?.[0]; if (file) void importJson(file); event.target.value = ""; }} />
        </label>
        <label className="inline-flex cursor-pointer items-center gap-2 rounded-md border border-line bg-surface px-3 text-sm">
          <Upload className="h-4 w-4" /> Import CSV
          <input type="file" accept=".csv,text/csv" className="sr-only" onChange={(event) => { const file = event.target.files?.[0]; if (file) void importCsv(file); event.target.value = ""; }} />
        </label>
        <label className="inline-flex cursor-pointer items-center gap-2 rounded-md border border-line bg-surface px-3 text-sm">
          <Upload className="h-4 w-4" /> Import XLSX
          <input type="file" accept=".xlsx,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet" className="sr-only" onChange={(event) => { const file = event.target.files?.[0]; if (file) void importXlsx(file); event.target.value = ""; }} />
        </label>
      </div>

      <Card className="p-4">
        <h2 className="text-sm font-semibold uppercase tracking-wider text-muted">Add custom ingredient</h2>
        <div className="mt-3 grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
          <Field label="Name (English)" htmlFor="ci-name"><Input id="ci-name" value={draft.name.en} onChange={(event) => setDraft({ ...draft, name: { ...draft.name, en: event.target.value } })} /></Field>
          <Field label="Name (Indonesian)" htmlFor="ci-name-id"><Input id="ci-name-id" value={draft.name.id} onChange={(event) => setDraft({ ...draft, name: { ...draft.name, id: event.target.value } })} /></Field>
          <Field label="Category" htmlFor="ci-category"><Select id="ci-category" value={draft.category} onChange={(event) => setDraft({ ...draft, category: event.target.value as IngredientCategory })}>{CATEGORIES.map((category) => <option key={category} value={category}>{category}</option>)}</Select></Field>
          <Field label="Price per kg (IDR)" htmlFor="ci-price"><Input id="ci-price" type="number" min={0} step="any" value={draft.pricePerKg} onChange={(event) => setDraft({ ...draft, pricePerKg: Number(event.target.value) })} /></Field>
          {CORE.map((nutrientId) => {
            const nutrient = NUTRIENT_BY_ID[nutrientId];
            return (
              <Field key={nutrientId} label={`${nutrient.short} (${nutrient.displayUnit})`} htmlFor={`ci-${nutrientId}`}>
                <Input id={`ci-${nutrientId}`} type="number" min={0} step="any" value={draft.nutrients[nutrientId] ?? ""} onChange={(event) => setDraft({ ...draft, nutrients: { ...draft.nutrients, [nutrientId]: event.target.value === "" ? null : Number(event.target.value) } })} />
              </Field>
            );
          })}
        </div>
        <Button className="mt-3" onClick={add}>Save custom ingredient</Button>
      </Card>

      <Card className="overflow-hidden">
        <div className="border-b border-line p-4"><h2 className="text-sm font-semibold uppercase tracking-wider text-muted">Ingredient catalogue</h2></div>
        <div className="overflow-x-auto">
          <table className="w-full min-w-[760px] text-sm">
            <thead className="bg-surface-2 text-left text-xs text-muted"><tr><th className="p-2">Name</th><th className="p-2">Category</th><th className="p-2">Price/kg</th><th className="p-2">Source</th><th className="p-2">Quality</th><th className="p-2">Action</th></tr></thead>
            <tbody>
              {[...INGREDIENTS, ...custom].map((ingredient) => (
                <tr key={ingredient.id} className="border-t border-line/70">
                  <td className="p-2"><span className="block font-medium">{ingredient.name[locale]}</span><span className="block text-xs text-muted">{ingredient.id}</span></td>
                  <td className="p-2 text-muted">{ingredient.category}</td>
                  <td className="p-2 font-mono">{ingredient.pricePerKg.toLocaleString("id-ID")}</td>
                  <td className="p-2 text-xs text-muted">{ingredient.official ? ingredient.sourceRef : "local-user"}</td>
                  <td className="p-2 text-xs text-muted">{ingredient.verificationStatus}</td>
                  <td className="p-2">{!ingredient.official ? <Button size="sm" variant="ghost" onClick={() => void persist(custom.filter((item) => item.id !== ingredient.id))}><Trash2 className="h-3.5 w-3.5" /> Delete</Button> : <span className="text-xs text-muted">read-only</span>}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </Card>
    </div>
  );
}
