"use client";

import { useEffect, useMemo, useState } from "react";
import { Download, Trash2, Upload } from "lucide-react";
import type { Ingredient, IngredientCategory, NutrientId } from "@/lib/nutrition/types";
import { NUTRIENT_BY_ID } from "@/lib/nutrition/nutrients";
import { INGREDIENTS } from "@/data/feed/ingredients";
import { clearLastResultAsync, initFeedStorage, loadCustomIngredientsAsync, saveCustomIngredientsAsync } from "@/features/feed-formulation/db";
import { customIngredientTemplate } from "@/features/feed-formulation/defaults";
import { buildIngredientXlsx, downloadBytes, parseIngredientXlsx } from "@/lib/optimization/export";
import { parseIngredientsJson, serializeIngredients } from "@/lib/nutrition/interchange";
import { parseCsv } from "@/lib/nutrition/csv";
import { normalizeSourceUrl } from "@/lib/nutrition/source-url";
import { LEGACY_NUTRIENT_MAP } from "@/lib/nutrition/migration-v2";
import { filterIngredients, type IngredientSort } from "@/features/feed-formulation/ingredient-filter";
import { Button, Card, Field, Input, Select } from "@/components/ui";
import { ConfirmDialog } from "@/components/dialog";
import type { Locale } from "@/lib/i18n";

const CORE: NutrientId[] = ["me", "cp", "ca", "avP", "lys", "met", "mcy", "thr", "trp", "na", "cl"];
const CATEGORIES: IngredientCategory[] = ["energy", "plant-protein", "animal-protein", "mineral", "additive"];
const CANONICAL_DEFINITIONS = Object.fromEntries(CORE.map((nutrientId) => [nutrientId, LEGACY_NUTRIENT_MAP[nutrientId].id]));
const CANONICAL_UNITS = Object.fromEntries(CORE.map((nutrientId) => [nutrientId, NUTRIENT_BY_ID[nutrientId].canonicalUnit]));
const CANONICAL_BASES = Object.fromEntries(CORE.map((nutrientId) => [nutrientId, "as_fed" as const]));

function withScientificMetadata(ingredient: Ingredient): Ingredient {
  return {
    ...ingredient,
    official: false,
    dataQuality: "user",
    verificationStatus: "unverified",
    scientific: {
      ...ingredient.scientific,
      licenseStatus: "LICENSE_UNRESOLVED",
      sourceId: ingredient.scientific?.sourceId ?? "local-user",
      nutrientDefinitionsV2: { ...CANONICAL_DEFINITIONS, ...ingredient.scientific?.nutrientDefinitionsV2 },
      nutrientUnitsV2: { ...CANONICAL_UNITS, ...ingredient.scientific?.nutrientUnitsV2 },
      nutrientBasesV2: { ...CANONICAL_BASES, ...ingredient.scientific?.nutrientBasesV2 },
    },
  };
}

function csvEscape(value: string | number): string {
  const text = String(value);
  return `"${(/^[=+\-@\t\r]/.test(text) ? `'${text}` : text).replaceAll('"', '""')}"`;
}

export function IngredientManager({ locale }: { locale: Locale }) {
  const [custom, setCustom] = useState<Ingredient[]>([]);
  const [message, setMessage] = useState("");
  const [draft, setDraft] = useState(() => customIngredientTemplate());
  const [editingId, setEditingId] = useState<string | null>(null);
  const [pendingDelete, setPendingDelete] = useState<Ingredient | null>(null);
  const [query, setQuery] = useState("");
  const [category, setCategory] = useState<IngredientCategory | "all">("all");
  const [status, setStatus] = useState<"all" | "verified" | "unverified">("all");
  const [sort, setSort] = useState<IngredientSort>("name");
  const catalogue = useMemo(() => [...INGREDIENTS, ...custom], [custom]);
  const filtered = useMemo(
    () => filterIngredients(catalogue, { query, category, status, sort }),
    [catalogue, query, category, status, sort],
  );

  useEffect(() => {
    void (async () => {
      await initFeedStorage();
      setCustom(await loadCustomIngredientsAsync());
    })();
  }, []);

  async function persist(next: Ingredient[]) {
    await saveCustomIngredientsAsync(next);
    setCustom(next);
    await clearLastResultAsync().catch(() => undefined);
  }

  function edit(ingredient: Ingredient) {
    setEditingId(ingredient.id);
    setDraft(JSON.parse(JSON.stringify(ingredient)) as Ingredient);
    setMessage(`Editing ${ingredient.name.en}.`);
  }

  function cancelEdit() {
    setEditingId(null);
    setDraft(customIngredientTemplate());
    setMessage("Edit cancelled.");
  }

  async function saveDraft() {
    if (!draft.name.en.trim() || !Number.isFinite(draft.pricePerKg) || draft.pricePerKg < 0) {
      setMessage("Name and a finite, non-negative price are required.");
      return;
    }
    if (!Number.isFinite(draft.minInclusionPct) || !Number.isFinite(draft.maxInclusionPct) || draft.minInclusionPct < 0 || draft.maxInclusionPct > 100 || draft.minInclusionPct > draft.maxInclusionPct) {
      setMessage("Inclusion limits must satisfy 0 ≤ minimum ≤ maximum ≤ 100.");
      return;
    }
    let sourceUrl: string | undefined;
    try {
      sourceUrl = normalizeSourceUrl(draft.scientific?.sourceUrl);
    } catch (error) {
      setMessage(error instanceof Error ? error.message : "Source URL is invalid.");
      return;
    }
    const normalized = withScientificMetadata({ ...draft, scientific: { ...draft.scientific, sourceUrl } });
    if (editingId) {
      const next = custom.map((item) => (item.id === editingId ? { ...normalized, id: editingId } : item));
      await persist(next);
      setEditingId(null);
      setDraft(customIngredientTemplate());
      setMessage("Custom ingredient updated; the last solved result was invalidated.");
      return;
    }
    if (custom.some((item) => item.id === draft.id)) {
      setMessage("Duplicate custom ingredient id.");
      return;
    }
    await persist([...custom, normalized]);
    setDraft(customIngredientTemplate());
    setMessage("Custom ingredient saved locally; the last solved result was invalidated.");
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
    if (/^\s*<|<\s*(script|iframe|object|embed)\b|javascript:|data:text\/html/i.test(text)) {
      setMessage("CSV contains an HTML document or script content and was rejected.");
      return;
    }
    let table;
    try {
      table = parseCsv(text, { maxRows: 2_001, maxColumns: 100, maxCellLength: 2_000 });
    } catch (error) {
      setMessage(error instanceof Error ? error.message : "CSV could not be parsed.");
      return;
    }
    const header = table.header;
    const required = ["name_en", "price_per_kg"];
    if (!required.every((key) => header.includes(key))) {
      setMessage("CSV must include name_en and price_per_kg headers.");
      return;
    }
    const allowed = new Set(["id", "name_en", "name_id", "category", "price_per_kg", "source", "data_quality", "verification", ...CORE]);
    const unknown = header.filter((key) => !allowed.has(key));
    const added: Ingredient[] = [];
    let rejected = 0;
    for (const cells of table.rows) {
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
        sourceRef: record.source || "local-user",
        sourceDetail: "Imported from user CSV.",
      });
    }
    await persist([...custom, ...added]);
    setMessage(`Imported ${added.length} ingredient(s); rejected ${rejected} row(s).${unknown.length ? ` Ignored unsupported columns: ${unknown.join(", ")}.` : ""}`);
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
          <Field label="Min inclusion %" htmlFor="ci-min"><Input id="ci-min" type="number" min={0} max={100} step="any" value={draft.minInclusionPct} onChange={(event) => setDraft({ ...draft, minInclusionPct: Number(event.target.value) })} /></Field>
          <Field label="Max inclusion %" htmlFor="ci-max"><Input id="ci-max" type="number" min={0} max={100} step="any" value={draft.maxInclusionPct} onChange={(event) => setDraft({ ...draft, maxInclusionPct: Number(event.target.value) })} /></Field>
          <Field label="Source reference" htmlFor="ci-source"><Input id="ci-source" value={draft.sourceRef} onChange={(event) => setDraft({ ...draft, sourceRef: event.target.value })} /></Field>
          <div className="sm:col-span-2 lg:col-span-3">
            <details className="rounded-md border border-line p-3">
              <summary className="cursor-pointer text-sm font-medium">Scientific metadata (optional)</summary>
              <div className="mt-3 grid gap-3 sm:grid-cols-2">
                <Field label="Source URL (https)" htmlFor="ci-source-url" hint="http/https only; credentials and other protocols are rejected."><Input id="ci-source-url" type="url" inputMode="url" value={draft.scientific?.sourceUrl ?? ""} onChange={(event) => setDraft({ ...draft, scientific: { ...draft.scientific, sourceUrl: event.target.value } })} /></Field>
                <Field label="Analytical method" htmlFor="ci-method"><Input id="ci-method" value={draft.scientific?.analyticalMethod ?? ""} onChange={(event) => setDraft({ ...draft, scientific: { ...draft.scientific, analyticalMethod: event.target.value } })} /></Field>
              </div>
              <p className="mt-3 text-xs leading-relaxed text-muted">Custom nutrients are stored as unverified, as-fed user data with canonical definitions (ME, CP, fat, CF, Ca, total/available P, Na, Cl and total amino acids). The other 95 registry definitions are registry-only and cannot be used as solver variables. Verification and licence status remain unverified/unresolved.</p>
            </details>
          </div>
          {CORE.map((nutrientId) => {
            const nutrient = NUTRIENT_BY_ID[nutrientId];
            return (
              <Field key={nutrientId} label={`${nutrient.short} (${nutrient.displayUnit})`} htmlFor={`ci-${nutrientId}`}>
                <Input id={`ci-${nutrientId}`} type="number" min={0} step="any" value={draft.nutrients[nutrientId] ?? ""} onChange={(event) => setDraft({ ...draft, nutrients: { ...draft.nutrients, [nutrientId]: event.target.value === "" ? null : Number(event.target.value) } })} />
              </Field>
            );
          })}
        </div>
        <div className="mt-3 flex flex-wrap gap-2">
          <Button onClick={() => void saveDraft()}>{editingId ? "Save changes" : "Add custom ingredient"}</Button>
          {editingId ? <Button variant="outline" onClick={cancelEdit}>Cancel edit</Button> : null}
        </div>
      </Card>

      <Card className="overflow-hidden">
        <div className="border-b border-line p-4">
          <h2 className="text-sm font-semibold uppercase tracking-wider text-muted">Ingredient catalogue</h2>
          <div className="mt-3 grid gap-2 sm:grid-cols-2 lg:grid-cols-4">
            <Input aria-label="Search ingredients" placeholder="Search name or ID" value={query} onChange={(event) => setQuery(event.target.value)} />
            <Select aria-label="Filter by category" value={category} onChange={(event) => setCategory(event.target.value as IngredientCategory | "all")}>
              <option value="all">All categories</option>
              {CATEGORIES.map((item) => <option key={item} value={item}>{item}</option>)}
            </Select>
            <Select aria-label="Filter by scientific status" value={status} onChange={(event) => setStatus(event.target.value as "all" | "verified" | "unverified")}>
              <option value="all">All statuses</option>
              <option value="verified">Verified / licensed data</option>
              <option value="unverified">Unverified user data</option>
            </Select>
            <Select aria-label="Sort ingredients" value={sort} onChange={(event) => setSort(event.target.value as IngredientSort)}>
              <option value="name">Sort by name</option>
              <option value="price">Sort by price</option>
              <option value="status">Sort by status</option>
            </Select>
          </div>
          <p className="mt-2 text-xs text-muted">{filtered.length} of {catalogue.length} ingredients · reference ingredients remain read-only.</p>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full min-w-[760px] text-sm">
            <thead className="bg-surface-2 text-left text-xs text-muted"><tr><th scope="col" className="p-2">Name</th><th scope="col" className="p-2">Category</th><th scope="col" className="p-2">Price/kg</th><th scope="col" className="p-2">Inclusion</th><th scope="col" className="p-2">Source</th><th scope="col" className="p-2">Status</th><th scope="col" className="p-2">Action</th></tr></thead>
            <tbody>
              {filtered.map((ingredient) => (
                <tr key={ingredient.id} className="border-t border-line/70">
                  <td className="p-2"><span className="block font-medium">{ingredient.name[locale]}</span><span className="block text-xs text-muted">{ingredient.id}</span></td>
                  <td className="p-2 text-muted">{ingredient.category}</td>
                  <td className="p-2 font-mono">{ingredient.pricePerKg.toLocaleString("id-ID")}</td>
                  <td className="p-2 font-mono text-xs">{ingredient.minInclusionPct}–{ingredient.maxInclusionPct}%</td>
                  <td className="p-2 text-xs text-muted">{ingredient.official ? ingredient.sourceRef : "local-user"}</td>
                  <td className="p-2 text-xs text-muted"><span className="block">{ingredient.verificationStatus}</span><span className="block">{ingredient.scientific?.licenseStatus ?? "LICENSE_UNRESOLVED"}</span></td>
                  <td className="p-2">{!ingredient.official ? <div className="flex flex-wrap gap-1"><Button size="sm" variant="outline" onClick={() => edit(ingredient)}>Edit</Button><Button size="sm" variant="ghost" onClick={() => setPendingDelete(ingredient)}><Trash2 className="h-3.5 w-3.5" /> Delete</Button></div> : <span className="text-xs text-muted">read-only</span>}</td>
                </tr>
              ))}
              {filtered.length === 0 ? <tr><td colSpan={7} className="p-4 text-center text-sm text-muted">No ingredients match these filters.</td></tr> : null}
            </tbody>
          </table>
        </div>
      </Card>
      <ConfirmDialog
        open={pendingDelete !== null}
        title="Delete custom ingredient?"
        description={pendingDelete ? `${pendingDelete.name.en} will be removed from this browser. Saved formulations and historical snapshots keep their own copies.` : ""}
        confirmLabel="Delete ingredient"
        onCancel={() => setPendingDelete(null)}
        onConfirm={() => {
          const target = pendingDelete;
          setPendingDelete(null);
          if (target) void persist(custom.filter((item) => item.id !== target.id));
        }}
      />
    </div>
  );
}
