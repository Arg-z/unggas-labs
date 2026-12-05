"use client";

import Link from "next/link";
import { useEffect, useMemo, useState } from "react";
import { AlertTriangle, Download, Loader2, Play, RotateCcw, Save, Search } from "lucide-react";
import type { FormulationInput, Ingredient, NutrientId, SolveResult } from "@/lib/nutrition/types";
import { NUTRIENT_BY_ID, CORE_CONSTRAINT_NUTRIENTS } from "@/lib/nutrition/nutrients";
import { definitionFor } from "@/lib/nutrition/validation-v2";
import { getNutrientV2 } from "@/lib/nutrition/registry-v2";
import { canonicalToDisplay, displayToCanonical, formatMoney, formatNumber } from "@/lib/nutrition/conversions";
import { REQUIREMENT_PROFILES, profilesForSpecies, SPECIES_OPTIONS } from "@/data/feed/requirements";
import { createDefaultInput, applyProfile } from "@/features/feed-formulation/defaults";
import { profileFromInput } from "@/features/feed-formulation/storage";
import { allIngredientsAsync, getHistoryAsync, initFeedStorage, loadCustomProfilesAsync, loadPricesAsync, loadSavedAsync, saveFormulationAsync, saveLastResultAsync } from "@/features/feed-formulation/db";
import { profileToFormulationInput, toRequirementProfile, type CustomProfile } from "@/lib/nutrition/profiles";
import { applyHistoricalPrice } from "@/lib/nutrition/price-application";
import { useOptimizer } from "@/features/feed-formulation/use-optimizer";
import { resultToCsv, resultToJson, downloadText } from "@/lib/optimization/report";
import { Badge, Button, Card, Field, Input, Select } from "@/components/ui";
import type { Locale } from "@/lib/i18n";

const STATUS_LABEL: Record<SolveResult["status"], string> = {
  optimal: "Optimal",
  feasible: "Feasible",
  infeasible: "Infeasible",
  unbounded: "Unbounded",
  "numerical-error": "Numerical error",
  "invalid-model": "Invalid model",
  "time-limit": "Time limit",
  "solver-unavailable": "Solver unavailable",
};

function statusTone(status: SolveResult["status"]): "accent" | "warn" | "neutral" {
  if (status === "optimal" || status === "feasible") return "accent";
  if (status === "invalid-model" || status === "solver-unavailable") return "neutral";
  return "warn";
}

function emptySelection(ingredient: Ingredient) {
  return {
    ingredientId: ingredient.id,
    enabled: ingredient.category !== "additive",
    pricePerKg: ingredient.pricePerKg,
    minPct: ingredient.minInclusionPct,
    maxPct: ingredient.maxInclusionPct,
    fixedPct: null,
    stockKg: null,
  };
}

export function FeedWorkspace({ locale }: { locale: Locale }) {
  const [input, setInput] = useState<FormulationInput>(() => createDefaultInput());
  const [catalogue, setCatalogue] = useState<Ingredient[]>([]);
  const [customProfiles, setCustomProfiles] = useState<CustomProfile[]>([]);
  const [toast, setToast] = useState("");
  const [storageError, setStorageError] = useState("");
  const [priceNotice, setPriceNotice] = useState("");
  const [nutrientQuery, setNutrientQuery] = useState("");
  const [showAllNutrients, setShowAllNutrients] = useState(false);
  const optimizer = useOptimizer();

  useEffect(() => {
    void (async () => {
      try {
        await initFeedStorage();
      } catch (error) {
        setStorageError(error instanceof Error ? error.message : "Local storage could not be opened.");
        return;
      }
      const loaded = await allIngredientsAsync();
      setCatalogue(loaded);
      setCustomProfiles(await loadCustomProfilesAsync());
      setInput((current) => ({
        ...current,
        selections: [
          ...current.selections,
          ...loaded.filter((item) => !current.selections.some((selection) => selection.ingredientId === item.id)).map(emptySelection),
        ],
      }));
      const id = new URLSearchParams(window.location.search).get("id");
      if (id) {
        const saved = (await loadSavedAsync()).find((item) => item.id === id);
        if (saved) setInput(saved.input);
      }
      const historyId = new URLSearchParams(window.location.search).get("history");
      if (historyId) {
        const snapshot = await getHistoryAsync(historyId);
        if (snapshot) setInput(JSON.parse(JSON.stringify(snapshot.snapshot.input)));
      }
      const applyPriceId = new URLSearchParams(window.location.search).get("applyPrice");
      if (applyPriceId) {
        const price = (await loadPricesAsync()).find((item) => item.id === applyPriceId);
        if (!price) {
          setPriceNotice("The selected historical price no longer exists.");
        } else {
          const ingredient = loaded.find((item) => item.id === price.ingredientId);
          try {
            setInput((current) => applyHistoricalPrice(current, price, ingredient));
            setPriceNotice(
              `Applied ${price.currency} ${formatNumber(price.price, 0)}/${price.unit} from ${price.source || "user"} (effective ${price.date.slice(0, 10)}) to ${ingredient?.name.en ?? price.ingredientId}. Recalculate to refresh the result.`,
            );
          } catch (error) {
            setPriceNotice(error instanceof Error ? error.message : "The historical price could not be applied.");
          }
        }
      }
    })();
  }, []);

  useEffect(() => {
    if (optimizer.result) void saveLastResultAsync(optimizer.result);
  }, [optimizer.result]);

  useEffect(() => {
    optimizer.invalidate();
    // eslint-disable-next-line react-hooks/exhaustive-deps -- invalidate is stable and input changes invalidate results
  }, [input, optimizer.invalidate]);

  const customRequirements = useMemo(() => customProfiles.map(toRequirementProfile), [customProfiles]);
  const profile = input.profileId
    ? customRequirements.find((item) => item.id === input.profileId) ?? profileFromInput(input)
    : null;
  const speciesProfiles = useMemo(() => {
    const official = profilesForSpecies(input.species);
    return [...official, ...customRequirements.filter((item) => item.species === input.species)];
  }, [input.species, customRequirements]);
  const selections = useMemo(() => new Map(input.selections.map((selection) => [selection.ingredientId, selection])), [input.selections]);
  const displayConstraints = useMemo(() => {
    const query = nutrientQuery.trim().toLowerCase();
    if (query) {
      return input.constraints.filter((constraint) => {
        const nutrient = NUTRIENT_BY_ID[constraint.nutrientId];
        const definition = getNutrientV2(definitionFor(profile ?? {}, constraint.nutrientId));
        return (
          nutrient.label.en.toLowerCase().includes(query) ||
          nutrient.label.id.toLowerCase().includes(query) ||
          constraint.nutrientId.includes(query) ||
          definition.id.includes(query) ||
          definition.scientificName.toLowerCase().includes(query)
        );
      });
    }
    if (showAllNutrients) return input.constraints;
    return input.constraints.filter((constraint) => CORE_CONSTRAINT_NUTRIENTS.includes(constraint.nutrientId));
  }, [input.constraints, nutrientQuery, showAllNutrients, profile]);

  function updateSelection(ingredientId: string, patch: Partial<FormulationInput["selections"][number]>) {
    setInput((current) => {
      const existing = current.selections.find((selection) => selection.ingredientId === ingredientId);
      const ingredient = catalogue.find((item) => item.id === ingredientId);
      if (!ingredient) return current;
      const next = existing ?? emptySelection(ingredient);
      return {
        ...current,
        selections: existing
          ? current.selections.map((selection) => (selection.ingredientId === ingredientId ? { ...selection, ...patch } : selection))
          : [...current.selections, { ...next, ...patch }],
      };
    });
  }

  function updateConstraint(nutrientId: NutrientId, patch: Partial<FormulationInput["constraints"][number]>) {
    setInput((current) => ({
      ...current,
      constraints: current.constraints.map((constraint) =>
        constraint.nutrientId === nutrientId ? { ...constraint, ...patch } : constraint,
      ),
    }));
  }

  function setConstraintNumber(nutrientId: NutrientId, field: "min" | "max" | "target", raw: string) {
    const parsed = raw.trim() === "" ? null : Number(raw);
    const canonical = parsed === null || !Number.isFinite(parsed) ? null : displayToCanonical(nutrientId, parsed);
    updateConstraint(nutrientId, { [field]: canonical });
  }

  function run() {
    optimizer.run(input, catalogue, profile);
  }

  async function save() {
    if (!optimizer.result) return;
    try {
      const record = await saveFormulationAsync(input, optimizer.result, profile);
      setToast(`Saved “${record.name}” locally.`);
    } catch {
      setToast("Could not save locally.");
    }
    window.setTimeout(() => setToast(""), 3000);
  }

  function exportJson() {
    if (!optimizer.result) return;
    downloadText(`${input.name.replace(/\W+/g, "-").toLowerCase()}.json`, resultToJson(optimizer.result), "application/json");
  }

  function exportCsv() {
    if (!optimizer.result) return;
    downloadText(`${input.name.replace(/\W+/g, "-").toLowerCase()}.csv`, resultToCsv(optimizer.result), "text/csv;charset=utf-8");
  }

  async function exportPdf() {
    if (!optimizer.result) return;
    const { buildPdf, downloadBytes } = await import("@/lib/optimization/export");
    const bytes = await buildPdf(optimizer.result);
    downloadBytes(`${input.name.replace(/\W+/g, "-").toLowerCase()}.pdf`, bytes, "application/pdf");
  }

  async function exportXlsx() {
    if (!optimizer.result) return;
    const { buildXlsx, downloadBytes } = await import("@/lib/optimization/export");
    const bytes = await buildXlsx(optimizer.result);
    downloadBytes(`${input.name.replace(/\W+/g, "-").toLowerCase()}.xlsx`, bytes, "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet");
  }

  const result = optimizer.result;

  return (
    <div className="space-y-8">
      {storageError ? (
        <Card className="border-red-300 p-4 text-sm text-red-700 dark:text-red-300" role="alert">
          Local storage could not be opened: {storageError} Existing data was left untouched. Close other tabs and reload.
        </Card>
      ) : null}
      {priceNotice ? (
        <Card className="border-accent/40 p-4 text-sm" role="status">
          {priceNotice}{" "}
          <Link className="text-accent underline" href="/feed-formulation/price-history">Back to price history</Link>
        </Card>
      ) : null}
      <Card className="p-5">
        <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-4">
          <Field label="Formulation name" htmlFor="ff-name">
            <Input id="ff-name" value={input.name} onChange={(event) => setInput({ ...input, name: event.target.value })} />
          </Field>
          <Field label="Species" htmlFor="ff-species">
            <Select
              id="ff-species"
              value={input.species}
              onChange={(event) => {
                const species = event.target.value as FormulationInput["species"];
                const nextProfile = species === "custom" ? null : profilesForSpecies(species)[0] ?? null;
                setInput((current) => {
                  const switched = { ...current, species };
                  return nextProfile ? applyProfile(switched, nextProfile.id) : { ...switched, profileId: null, constraints: createDefaultInput().constraints.map((item) => ({ ...item, enabled: false })) };
                });
              }}
            >
              {SPECIES_OPTIONS.map((option) => (
                <option key={option.id} value={option.id}>{option.label[locale]}</option>
              ))}
              <option value="custom">Custom</option>
            </Select>
          </Field>
          <Field label="Nutrient profile" htmlFor="ff-profile" hint={input.species === "native" ? "No verified native-chicken profile is included. Use manual constraints." : undefined}>
            <Select
              id="ff-profile"
              value={input.profileId ?? ""}
              onChange={(event) => {
                const value = event.target.value;
                const custom = customProfiles.find((item) => item.id === value);
                setInput((current) => (custom ? profileToFormulationInput(custom, current) : applyProfile(current, value)));
                optimizer.reset();
              }}
            >
              <option value="">Custom constraints</option>
              {(speciesProfiles.length > 0 ? speciesProfiles : REQUIREMENT_PROFILES).map((item) => (
                <option key={item.id} value={item.id}>{customRequirements.some((custom) => custom.id === item.id) ? `Custom · ${item.label[locale]}` : item.label[locale]}</option>
              ))}
            </Select>
          </Field>
          <Field label="Batch weight (kg)" htmlFor="ff-batch">
            <Input id="ff-batch" type="number" min={1} value={input.batchKg} onChange={(event) => setInput({ ...input, batchKg: Number(event.target.value) })} />
          </Field>
          <Field label="Mode" htmlFor="ff-mode">
            <Select id="ff-mode" value={input.mode} onChange={(event) => setInput({ ...input, mode: event.target.value as FormulationInput["mode"] })}>
              <option value="least-cost">Least-cost optimization</option>
              <option value="target">Target nutrient optimization</option>
              <option value="lexicographic">Lexicographic: cost then targets</option>
              <option value="multi-objective">Multi-objective weighted</option>
              <option value="manual">Manual formulation</option>
            </Select>
          </Field>
          <Field label="Data policy" htmlFor="ff-policy" hint={input.dataPolicy === "production" ? "Only verified ingredient data can be used. Current reference data are secondary, so production mode will reject them." : undefined}>
            <Select id="ff-policy" value={input.dataPolicy ?? "draft"} onChange={(event) => setInput({ ...input, dataPolicy: event.target.value as FormulationInput["dataPolicy"] })}>
              <option value="draft">Draft (secondary data allowed)</option>
              <option value="production">Production (verified data only)</option>
            </Select>
          </Field>
          <Field label="Cost weight" htmlFor="ff-cost-weight">
            <Input id="ff-cost-weight" type="number" min={0} step="any" value={input.objective?.costWeight ?? 1} onChange={(event) => setInput({ ...input, objective: { costWeight: Number(event.target.value), deviationWeight: input.objective?.deviationWeight ?? 1 } })} />
          </Field>
          <Field label="Deviation weight" htmlFor="ff-dev-weight">
            <Input id="ff-dev-weight" type="number" min={0} step="any" value={input.objective?.deviationWeight ?? 1} onChange={(event) => setInput({ ...input, objective: { costWeight: input.objective?.costWeight ?? 1, deviationWeight: Number(event.target.value) } })} />
          </Field>
          <div className="flex flex-wrap items-end gap-2 md:col-span-2">
            <Button className="w-full sm:w-auto" onClick={run} disabled={optimizer.running || catalogue.length === 0}>
              {optimizer.running ? <Loader2 className="h-4 w-4 animate-spin" /> : <Play className="h-4 w-4" />}
              {input.mode === "manual" ? "Evaluate manual formula" : "Run optimization"}
            </Button>
            <Button variant="outline" onClick={() => optimizer.cancel()} disabled={!optimizer.running}>Cancel</Button>
            <Button variant="ghost" onClick={() => { optimizer.reset(); setInput(createDefaultInput()); }}>
              <RotateCcw className="h-4 w-4" /> Reset
            </Button>
          </div>
        </div>
        <p className="mt-3 text-xs leading-relaxed text-muted">
          {profile ? `${profile.label[locale]} · ${profile.sourceDetail}` : "No requirement profile selected. Edit the nutrient constraints manually."}
        </p>
      </Card>

      <Card className="overflow-hidden">
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-line p-4">
          <h2 className="text-sm font-semibold uppercase tracking-wider text-muted">Ingredients</h2>
          <Link className="text-xs text-accent hover:underline" href="/feed-formulation/ingredients">Manage custom ingredients</Link>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full min-w-[760px] text-sm">
            <thead className="bg-surface-2 text-left text-xs text-muted">
              <tr>
                <th scope="col" className="sticky left-0 z-10 bg-surface-2 p-2">Use</th>
                <th scope="col" className="p-2">Ingredient</th>
                <th scope="col" className="p-2">Price/kg</th>
                <th scope="col" className="p-2">Min %</th>
                <th scope="col" className="p-2">Max %</th>
                <th scope="col" className="p-2">Fixed %</th>
                <th scope="col" className="p-2">Stock kg</th>
              </tr>
            </thead>
            <tbody>
              {catalogue.map((ingredient) => {
                const selection = selections.get(ingredient.id) ?? emptySelection(ingredient);
                return (
                  <tr key={ingredient.id} className="border-t border-line/70">
                    <td className="sticky left-0 z-10 bg-surface p-2"><label className="inline-flex min-h-11 min-w-11 items-center justify-center"><input className="h-5 w-5" type="checkbox" aria-label={`Use ${ingredient.name.en}`} checked={selection.enabled} onChange={(event) => updateSelection(ingredient.id, { enabled: event.target.checked })} /></label></td>
                    <td className="p-2">
                      <span className="block font-medium">{ingredient.name[locale]}</span>
                      <span className="block text-xs text-muted">{ingredient.category} · {ingredient.verificationStatus}</span>
                    </td>
                    <td className="p-2"><Input className="h-8 w-24" type="number" min={0} step="any" value={selection.pricePerKg} onChange={(event) => updateSelection(ingredient.id, { pricePerKg: Number(event.target.value) })} /></td>
                    <td className="p-2"><Input className="h-8 w-20" type="number" min={0} max={100} step="any" value={selection.minPct} onChange={(event) => updateSelection(ingredient.id, { minPct: Number(event.target.value) })} /></td>
                    <td className="p-2"><Input className="h-8 w-20" type="number" min={0} max={100} step="any" value={selection.maxPct} onChange={(event) => updateSelection(ingredient.id, { maxPct: Number(event.target.value) })} /></td>
                    <td className="p-2"><Input className="h-8 w-20" type="number" min={0} max={100} step="any" value={selection.fixedPct ?? ""} placeholder="—" onChange={(event) => updateSelection(ingredient.id, { fixedPct: event.target.value === "" ? null : Number(event.target.value) })} /></td>
                    <td className="p-2"><Input className="h-8 w-24" type="number" min={0} step="any" value={selection.stockKg ?? ""} placeholder="—" onChange={(event) => updateSelection(ingredient.id, { stockKg: event.target.value === "" ? null : Number(event.target.value) })} /></td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </Card>

      {input.mode === "manual" ? (
        <Card className="overflow-hidden">
          <div className="border-b border-line p-4"><h2 className="text-sm font-semibold uppercase tracking-wider text-muted">Manual inclusion (%)</h2></div>
          <div className="grid gap-3 p-4 sm:grid-cols-2 lg:grid-cols-3">
            {input.selections.filter((selection) => selection.enabled).map((selection) => (
              <Field key={selection.ingredientId} label={catalogue.find((item) => item.id === selection.ingredientId)?.name[locale] ?? selection.ingredientId} htmlFor={`manual-${selection.ingredientId}`}>
                <Input id={`manual-${selection.ingredientId}`} type="number" min={0} max={100} step="any" value={input.manualPct[selection.ingredientId] ?? 0} onChange={(event) => setInput({ ...input, manualPct: { ...input.manualPct, [selection.ingredientId]: Number(event.target.value) } })} />
              </Field>
            ))}
          </div>
        </Card>
      ) : null}

      <Card className="p-4">
        <div className="flex flex-wrap items-center gap-2">
          <h2 className="text-sm font-semibold uppercase tracking-wider text-muted">Scientific definitions — Nutrient Registry V2</h2>
          <Badge tone={(input.dataPolicy ?? "draft") === "production" ? "warn" : "neutral"}>{input.dataPolicy ?? "draft"} mode</Badge>
        </div>
        <p className="mt-2 text-xs leading-relaxed text-muted">
          Each active constraint is validated against its registered scientific definition, basis and unit before the model is built. Generic ME is not AMEn, total amino acids are not SID, and total phosphorus is not available phosphorus.
        </p>
        <div className="mt-3 flex flex-wrap gap-2 text-xs">
          <Badge tone="neutral">profile: {profile?.verificationStatus ?? "custom"}</Badge>
          <Badge tone="neutral">license: {profile?.scientific?.licenseStatus ?? "LICENSE_UNRESOLVED"}</Badge>
          <Badge tone="neutral">registry 2.0.0</Badge>
          {result?.scientific ? (
            <Badge tone={result.scientific.ok ? "accent" : "warn"}>
              coefficients eligible {result.scientific.eligibleCoefficients}/{result.scientific.totalCoefficients}
            </Badge>
          ) : null}
        </div>
      </Card>

      <Card className="overflow-hidden">
        <div className="flex flex-wrap items-center gap-2 border-b border-line p-4">
          <h2 className="text-sm font-semibold uppercase tracking-wider text-muted">Nutrient constraints</h2>
          <div className="ml-auto flex flex-wrap items-center gap-3">
            <div className="relative">
              <Search className="pointer-events-none absolute left-2 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-muted" />
              <Input aria-label="Search nutrients" className="h-8 w-56 pl-7" placeholder="Search nutrient or definition" value={nutrientQuery} onChange={(event) => setNutrientQuery(event.target.value)} />
            </div>
            <label className="flex items-center gap-2 text-xs text-muted">
              <input type="checkbox" aria-label="Show all nutrients" checked={showAllNutrients} onChange={(event) => setShowAllNutrients(event.target.checked)} />
              Show all
            </label>
          </div>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full min-w-[680px] text-sm">
            <thead className="bg-surface-2 text-left text-xs text-muted">
              <tr><th scope="col" className="sticky left-0 z-10 bg-surface-2 p-2">Use</th><th className="p-2">Nutrient</th><th className="p-2">Unit</th><th className="p-2">Minimum</th><th className="p-2">Maximum</th><th className="p-2">Target</th><th className="p-2">Hard</th><th className="p-2">Weight</th></tr>
            </thead>
            <tbody>
              {displayConstraints.map((constraint) => {
                const nutrient = NUTRIENT_BY_ID[constraint.nutrientId];
                return (
                  <tr key={constraint.nutrientId} className="border-t border-line/70">
                    <td className="sticky left-0 z-10 bg-surface p-2"><label className="inline-flex min-h-11 min-w-11 items-center justify-center"><input className="h-5 w-5" type="checkbox" aria-label={`Constrain ${nutrient.label.en}`} checked={constraint.enabled} onChange={(event) => updateConstraint(constraint.nutrientId, { enabled: event.target.checked })} /></label></td>
                    <td className="p-2 font-medium">
                      <span className="block">{nutrient.label[locale]}</span>
                      {(() => {
                        const definition = getNutrientV2(definitionFor(profile ?? {}, constraint.nutrientId));
                        return (
                          <span className="block text-xs font-normal text-muted">
                            <span className="font-mono">{definition.id}</span> · {definition.scientificName} · {definition.basis} · {definition.canonicalUnit}
                          </span>
                        );
                      })()}
                    </td>
                    <td className="p-2 text-muted">{nutrient.displayUnit}</td>
                    <td className="p-2"><Input className="h-8 w-24" type="number" min={0} step="any" value={constraint.min === null || constraint.min === undefined ? "" : canonicalToDisplay(constraint.nutrientId, constraint.min)} onChange={(event) => setConstraintNumber(constraint.nutrientId, "min", event.target.value)} /></td>
                    <td className="p-2"><Input className="h-8 w-24" type="number" min={0} step="any" value={constraint.max === null || constraint.max === undefined ? "" : canonicalToDisplay(constraint.nutrientId, constraint.max)} onChange={(event) => setConstraintNumber(constraint.nutrientId, "max", event.target.value)} /></td>
                    <td className="p-2"><Input className="h-8 w-24" type="number" min={0} step="any" value={constraint.target === null || constraint.target === undefined ? "" : canonicalToDisplay(constraint.nutrientId, constraint.target)} onChange={(event) => setConstraintNumber(constraint.nutrientId, "target", event.target.value)} /></td>
                    <td className="p-2"><label className="inline-flex min-h-11 min-w-11 items-center justify-center"><input className="h-5 w-5" type="checkbox" aria-label={`Hard ${nutrient.label.en}`} checked={constraint.hard} onChange={(event) => updateConstraint(constraint.nutrientId, { hard: event.target.checked })} /></label></td>
                    <td className="p-2"><Input className="h-8 w-20" type="number" min={0} step="any" value={constraint.weight ?? 1} onChange={(event) => updateConstraint(constraint.nutrientId, { weight: Number(event.target.value) })} /></td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </Card>

      {optimizer.error ? (
        <Card className="flex items-start gap-2 border-amber-500/40 p-4 text-sm text-amber-700 dark:text-amber-300"><AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" />{optimizer.error}</Card>
      ) : null}

      {result ? (
        <div className="space-y-4">
          <Card className="p-5">
            <div className="flex flex-wrap items-center gap-3">
              <Badge tone={statusTone(result.status)}>{STATUS_LABEL[result.status]}</Badge>
              <h2 className="font-semibold">Optimization result</h2>
              <span className="text-xs text-muted">{result.solver.name} {result.solver.version} · {result.timingMs.toFixed(1)} ms</span>
              <div className="ml-auto flex flex-wrap gap-2">
                <Button size="sm" variant="outline" onClick={save} disabled={result.status !== "optimal" && result.status !== "feasible"}><Save className="h-3.5 w-3.5" /> Save</Button>
                <Button size="sm" variant="outline" onClick={exportJson}><Download className="h-3.5 w-3.5" /> JSON</Button>
                <Button size="sm" variant="outline" onClick={exportCsv}><Download className="h-3.5 w-3.5" /> CSV</Button>
                <Button size="sm" variant="outline" onClick={() => void exportXlsx()}><Download className="h-3.5 w-3.5" /> XLSX</Button>
                <Button size="sm" variant="outline" onClick={() => void exportPdf()}><Download className="h-3.5 w-3.5" /> PDF</Button>
                <Button size="sm" variant="outline" onClick={() => window.print()}>Print</Button>
              </div>
            </div>
            {toast ? <p className="mt-2 text-xs text-accent">{toast}</p> : null}
            <p className="mt-3 text-sm leading-relaxed text-muted">{result.message}</p>
          {result.scientific && result.scientific.errors.length > 0 ? (
            <div className="mt-3 rounded-md border border-amber-300 bg-amber-50 p-3 text-sm dark:border-amber-500/40 dark:bg-amber-500/10">
              <p className="font-semibold text-amber-800 dark:text-amber-300">Scientific validation blocked this formulation</p>
              <ul className="mt-2 list-disc space-y-1.5 pl-5 text-amber-900 dark:text-amber-200">
                {result.scientific.errors.slice(0, 8).map((error, index) => (
                  <li key={`${error.code}-${error.nutrientId}-${error.ingredientId ?? index}`}>
                    <span className="font-mono text-xs">{error.code}</span> {error.explanation} {error.correctiveAction}
                  </li>
                ))}
              </ul>
            </div>
          ) : null}
            {result.verification ? (
              <div className="mt-4 grid gap-2 sm:grid-cols-4">
                <div className="rounded-md border border-line p-3"><p className="text-xs text-muted">Cost / kg</p><p className="font-mono text-lg font-semibold">{formatMoney(result.verification.costPerKg)}</p></div>
                <div className="rounded-md border border-line p-3"><p className="text-xs text-muted">Batch cost ({result.batchKg} kg)</p><p className="font-mono text-lg font-semibold">{formatMoney(result.verification.costTotal)}</p></div>
                <div className="rounded-md border border-line p-3"><p className="text-xs text-muted">Mass balance</p><p className="font-mono text-lg font-semibold">{result.verification.massBalancePct.toFixed(3)}%</p></div>
                <div className="rounded-md border border-line p-3"><p className="text-xs text-muted">Verified</p><p className={`text-lg font-semibold ${result.verification.passed ? "text-accent" : "text-amber-600"}`}>{result.verification.passed ? "Passed" : "Failed"}</p></div>
              </div>
            ) : null}
          </Card>

          {result.composition.length > 0 ? (
            <Card className="overflow-hidden">
              <div className="border-b border-line p-4"><h2 className="text-sm font-semibold uppercase tracking-wider text-muted">Composition</h2></div>
              <div className="overflow-x-auto"><table className="w-full min-w-[560px] text-sm"><thead className="bg-surface-2 text-left text-xs text-muted"><tr><th scope="col" className="p-2">Ingredient</th><th className="p-2">%</th><th className="p-2">kg</th><th scope="col" className="p-2">Price/kg</th><th className="p-2">Cost</th></tr></thead><tbody>{result.composition.map((row) => (<tr key={row.ingredientId} className="border-t border-line/70"><td className="sticky left-0 z-10 bg-surface p-2">{row.name[locale]}</td><td className="p-2 font-mono">{formatNumber(row.pct, 3)}</td><td className="p-2 font-mono">{formatNumber(row.kg, 2)}</td><td className="p-2 font-mono">{formatMoney(row.pricePerKg)}</td><td className="p-2 font-mono">{formatMoney(row.cost)}</td></tr>))}</tbody></table></div>
            </Card>
          ) : null}

          {result.nutrients.length > 0 ? (
            <Card className="overflow-hidden">
              <div className="border-b border-line p-4"><h2 className="text-sm font-semibold uppercase tracking-wider text-muted">Nutrient analysis</h2></div>
              <div className="overflow-x-auto"><table className="w-full min-w-[620px] text-sm"><thead className="bg-surface-2 text-left text-xs text-muted"><tr><th scope="col" className="sticky left-0 z-10 bg-surface-2 p-2">Nutrient</th><th scope="col" className="p-2">Value</th><th className="p-2">Min</th><th className="p-2">Max</th><th className="p-2">Status</th></tr></thead><tbody>{result.nutrients.map((row) => { const nutrient = NUTRIENT_BY_ID[row.nutrientId]; return (<tr key={row.nutrientId} className="border-t border-line/70"><td className="sticky left-0 z-10 bg-surface p-2">{nutrient.label[locale]}</td><td className="p-2 font-mono">{formatNumber(canonicalToDisplay(row.nutrientId, row.value), nutrient.precision)} {row.unit}</td><td className="p-2 font-mono">{row.min === undefined ? "—" : formatNumber(canonicalToDisplay(row.nutrientId, row.min), nutrient.precision)}</td><td className="p-2 font-mono">{row.max === undefined ? "—" : formatNumber(canonicalToDisplay(row.nutrientId, row.max), nutrient.precision)}</td><td className="p-2"><Badge tone={row.status === "within" ? "accent" : row.status === "not-evaluated" ? "neutral" : "warn"}>{row.status}</Badge></td></tr>); })}</tbody></table></div>
            </Card>
          ) : null}

          {result.diagnostics.length > 0 ? (
            <Card className="p-4"><h2 className="text-sm font-semibold uppercase tracking-wider text-muted">Diagnostics and warnings</h2><ul className="mt-2 list-disc space-y-1.5 pl-5 text-sm text-muted">{result.diagnostics.map((item) => <li key={item}>{item}</li>)}</ul></Card>
          ) : null}

          {result.duals && result.duals.length > 0 ? (
            <Card className="p-4"><h2 className="text-sm font-semibold uppercase tracking-wider text-muted">Shadow prices (local dual values)</h2><ul className="mt-2 space-y-1 text-sm text-muted">{result.duals.map((dual) => <li key={dual.row} className="flex justify-between gap-4"><span>{dual.row}</span><span className="font-mono">{formatNumber(dual.value, 4)}</span></li>)}</ul><p className="mt-2 text-xs text-muted">Local sensitivity only. Not a recommendation to change a safety or welfare limit.</p></Card>
          ) : null}
        </div>
      ) : null}

      <div className="flex flex-wrap gap-4 text-sm">
        <Link className="text-accent hover:underline" href="/feed-formulation/ingredients">Ingredient database</Link>
        <Link className="text-accent hover:underline" href="/feed-formulation/nutrient-requirements">Nutrient requirements</Link>
        <Link className="text-accent hover:underline" href="/feed-formulation/saved-formulas">Saved formulas</Link>
        <Link className="text-accent hover:underline" href="/feed-formulation/comparison">Compare</Link>
        <Link className="text-accent hover:underline" href="/feed-formulation/sensitivity">Sensitivity</Link>
      </div>
    </div>
  );
}
