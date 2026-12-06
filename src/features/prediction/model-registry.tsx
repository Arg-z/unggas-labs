"use client";

import Link from "next/link";
import { useEffect, useMemo, useState } from "react";
import { Download, Trash2 } from "lucide-react";
import type { Locale } from "@/lib/i18n";
import { Badge, Button, Card, Input, PageHeader } from "@/components/ui";
import { ConfirmDialog } from "@/components/dialog";
import { deleteModelArtifact, initPredictionStorage, listModelArtifacts } from "@/lib/prediction/db";
import type { ModelArtifact } from "@/lib/prediction/schema";
import { TARGETS } from "@/lib/prediction/targets";
import { p } from "./i18n";

export function ModelRegistry({ locale }: { locale: Locale }) {
  const [models, setModels] = useState<ModelArtifact[]>([]);
  const [query, setQuery] = useState("");
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [pendingDelete, setPendingDelete] = useState<ModelArtifact | null>(null);

  async function refresh() {
    try { await initPredictionStorage(); setModels(await listModelArtifacts()); }
    catch (err) { setError(err instanceof Error ? err.message : "Model registry could not load."); }
    finally { setLoading(false); }
  }
  // eslint-disable-next-line react-hooks/set-state-in-effect -- IndexedDB is read after mount
  useEffect(() => { void refresh(); }, []);

  const filtered = useMemo(() => {
    const needle = query.trim().toLowerCase();
    return models.filter((model) => !needle || `${model.modelId} ${model.modelFamily} ${model.targetId} ${model.scientificStatus}`.toLowerCase().includes(needle));
  }, [models, query]);

  function exportModel(model: ModelArtifact) {
    const blob = new Blob([JSON.stringify(model, null, 2)], { type: "application/json" });
    const url = URL.createObjectURL(blob);
    const anchor = document.createElement("a");
    anchor.href = url; anchor.download = `${model.modelId}-${model.modelVersion}.json`; anchor.click();
    URL.revokeObjectURL(url);
  }

  async function remove() {
    if (!pendingDelete) return;
    const target = pendingDelete;
    setPendingDelete(null);
    try { await deleteModelArtifact(`${target.modelId}@${target.modelVersion}`); await refresh(); }
    catch (err) { setError(err instanceof Error ? err.message : "Model could not be deleted."); }
  }

  return (
    <div className="mx-auto max-w-6xl px-4 py-10">
      <div className="flex flex-col gap-4 sm:flex-row sm:items-start sm:justify-between">
        <PageHeader eyebrow="Product 003 · Model registry" title="Model artifacts" lead="Immutable user-fitted artifacts. A valid hash proves integrity, not scientific validity." />
        <div className="flex gap-2"><Link href="/poultry-prediction/workspace" className="inline-flex min-h-10 items-center rounded-md bg-accent px-4 text-sm font-medium text-accent-foreground">Training workspace</Link><Link href="/poultry-prediction/datasets" className="inline-flex min-h-10 items-center rounded-md border border-line px-3 text-sm">Datasets</Link></div>
      </div>
      <div className="mt-6 flex items-center gap-3"><Input aria-label="Search models" placeholder="Search models" value={query} onChange={(event) => setQuery(event.target.value)} /><Badge>{filtered.length} / {models.length}</Badge></div>
      {error ? <p role="alert" className="mt-4 rounded-md border border-red-500/30 px-3 py-2 text-sm text-red-700 dark:text-red-300">{error}</p> : null}
      {loading ? <p className="mt-6 text-sm text-muted">{p(locale, "loading")}</p> : null}
      {!loading && filtered.length === 0 ? <Card className="mt-6 p-8 text-center text-sm text-muted">No model artifacts yet. Train a model in the workspace and save it.</Card> : null}
      <div className="mt-4 grid gap-3 md:grid-cols-2">
        {filtered.map((model) => (
          <Card key={`${model.modelId}@${model.modelVersion}`} className="p-4">
            <div className="flex flex-wrap items-center gap-2"><h2 className="font-semibold">{model.modelId}</h2><Badge>v{model.modelVersion}</Badge><Badge tone={model.productionEligible ? "accent" : "warn"}>{model.scientificStatus}</Badge></div>
            <p className="mt-1 text-xs text-muted">{model.modelFamily} · {model.targetId} · {TARGETS[model.targetId].name[locale]} · {model.targetUnit}</p>
            <p className="mt-2 text-xs text-muted">Dataset {model.trainingDatasetId} v{model.trainingDatasetVersion} · {model.evaluation.splitStrategy} · created {new Date(model.createdAt).toLocaleString(locale === "id" ? "id-ID" : "en-GB")}</p>
            <p className="mt-2 text-xs text-muted">Metrics: {Object.entries(model.evaluation.metrics).map(([key, value]) => `${key}=${Number(value).toFixed(3)}`).join(" · ") || "not reported"}</p>
            <div className="mt-3 flex flex-wrap gap-2"><Button variant="outline" size="sm" onClick={() => exportModel(model)}><Download className="h-3.5 w-3.5" aria-hidden /> Export JSON</Button><Button variant="ghost" size="sm" onClick={() => setPendingDelete(model)}><Trash2 className="h-3.5 w-3.5" aria-hidden /> Delete</Button></div>
          </Card>
        ))}
      </div>
      <ConfirmDialog open={pendingDelete !== null} title="Delete this model artifact?" description="The artifact will be removed from this browser. Predictions that reference it keep their historical metadata." confirmLabel="Delete model" onCancel={() => setPendingDelete(null)} onConfirm={() => void remove()} />
    </div>
  );
}
