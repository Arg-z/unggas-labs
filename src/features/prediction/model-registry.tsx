"use client";

import Link from "next/link";
import { useEffect, useMemo, useRef, useState } from "react";
import { Download, ShieldCheck, Trash2, Upload } from "lucide-react";
import type { Locale } from "@/lib/i18n";
import { Badge, Button, Card, Input, PageHeader } from "@/components/ui";
import { ConfirmDialog } from "@/components/dialog";
import { deleteModelArtifact, initPredictionStorage, listModelArtifacts } from "@/lib/prediction/db";
import type { ModelArtifact } from "@/lib/prediction/schema";
import { TARGETS } from "@/lib/prediction/targets";
import { artifactFile, importModelArtifact, verifyModelArtifact } from "@/lib/prediction/artifact";
import { p } from "./i18n";

export function ModelRegistry({ locale }: { locale: Locale }) {
  const [models, setModels] = useState<ModelArtifact[]>([]);
  const [query, setQuery] = useState("");
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [pendingDelete, setPendingDelete] = useState<ModelArtifact | null>(null);
  const [importing, setImporting] = useState(false);
  const [importMessage, setImportMessage] = useState("");
  const [integrity, setIntegrity] = useState<Record<string, { valid: boolean; errors: string[] }>>({});
  const fileRef = useRef<HTMLInputElement | null>(null);

  async function refresh() {
    try { await initPredictionStorage(); setModels(await listModelArtifacts()); }
    catch (err) { setError(err instanceof Error ? err.message : "Model registry could not load."); }
    finally { setLoading(false); }
  }
  useEffect(() => { void refresh(); }, []);

  const filtered = useMemo(() => {
    const needle = query.trim().toLowerCase();
    return models.filter((model) => !needle || `${model.modelId} ${model.modelFamily} ${model.targetId} ${model.scientificStatus}`.toLowerCase().includes(needle));
  }, [models, query]);

  function exportModel(model: ModelArtifact) {
    const blob = new Blob([JSON.stringify(model, null, 2)], { type: "application/json" });
    const url = URL.createObjectURL(blob);
    const anchor = document.createElement("a");
    anchor.href = url; anchor.download = artifactFile(model); anchor.click();
    URL.revokeObjectURL(url);
  }

  async function remove() {
    if (!pendingDelete) return;
    const target = pendingDelete;
    setPendingDelete(null);
    try { await deleteModelArtifact(`${target.modelId}@${target.modelVersion}`); await refresh(); }
    catch (err) { setError(err instanceof Error ? err.message : "Model could not be deleted."); }
  }

  async function importFile(file: File) {
    setImporting(true); setImportMessage(""); setError("");
    try {
      if (file.size > 2_000_000) throw new Error("Model artifact is larger than 2 MB.");
      const result = await importModelArtifact(await file.text());
      setImportMessage(`Imported ${result.artifact.modelId} (${result.artifact.modelVersion}). Integrity verified.${result.warnings.length ? ` ${result.warnings.join(" ")}` : ""}`);
      await refresh();
    } catch (err) { setError(err instanceof Error ? err.message : "Model artifact could not be imported."); }
    finally { setImporting(false); if (fileRef.current) fileRef.current.value = ""; }
  }

  async function verify(model: ModelArtifact) {
    const key = `${model.modelId}@${model.modelVersion}`;
    try {
      const result = await verifyModelArtifact(model);
      setIntegrity((current) => ({ ...current, [key]: { valid: result.valid, errors: result.errors } }));
    } catch (err) {
      setIntegrity((current) => ({ ...current, [key]: { valid: false, errors: [err instanceof Error ? err.message : "Verification failed."] } }));
    }
  }

  return (
    <div className="mx-auto max-w-6xl px-4 py-10">
      <div className="flex flex-col gap-4 sm:flex-row sm:items-start sm:justify-between">
        <PageHeader eyebrow="Product 003 · Model registry" title="Model artifacts" lead="Immutable user-fitted artifacts. A valid hash proves integrity, not scientific validity." />
        <div className="flex flex-wrap gap-2"><Link href="/poultry-prediction/workspace" className="inline-flex min-h-10 items-center rounded-md bg-accent px-4 text-sm font-medium text-accent-foreground">Training workspace</Link><Link href="/poultry-prediction/compare" className="inline-flex min-h-10 items-center rounded-md border border-line px-3 text-sm">Compare</Link><Link href="/poultry-prediction/history" className="inline-flex min-h-10 items-center rounded-md border border-line px-3 text-sm">History</Link><Link href="/poultry-prediction/backup" className="inline-flex min-h-10 items-center rounded-md border border-line px-3 text-sm">Backup</Link></div>
      </div>
      <Card className="mt-6 p-4">
        <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <div><h2 className="text-sm font-semibold">Import model artifact</h2><p className="mt-1 text-xs text-muted">JSON is schema-checked, hash-verified and normalized: claims without a review record are downgraded to user_fitted. Import cannot overwrite an immutable version.</p></div>
          <input ref={fileRef} type="file" accept="application/json,.json" aria-label="Import model artifact JSON" className="text-sm" onChange={(event) => { const file = event.target.files?.[0]; if (file) void importFile(file); }} />
          <Button variant="outline" onClick={() => fileRef.current?.click()} disabled={importing}><Upload className="h-4 w-4" aria-hidden /> {importing ? "Importing…" : "Choose JSON"}</Button>
        </div>
        {importMessage ? <p className="mt-3 rounded-md border border-line bg-surface-2 px-3 py-2 text-xs text-muted">{importMessage}</p> : null}
      </Card>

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
            <div className="mt-3 flex flex-wrap gap-2"><Button variant="outline" size="sm" onClick={() => exportModel(model)}><Download className="h-3.5 w-3.5" aria-hidden /> Export JSON</Button><Button variant="outline" size="sm" onClick={() => void verify(model)}><ShieldCheck className="h-3.5 w-3.5" aria-hidden /> Verify integrity</Button><Button variant="ghost" size="sm" onClick={() => setPendingDelete(model)}><Trash2 className="h-3.5 w-3.5" aria-hidden /> Delete</Button></div>
            {integrity[`${model.modelId}@${model.modelVersion}`] ? <p className={`mt-2 text-xs ${integrity[`${model.modelId}@${model.modelVersion}`].valid ? "text-emerald-700 dark:text-emerald-300" : "text-red-700 dark:text-red-300"}`}>{integrity[`${model.modelId}@${model.modelVersion}`].valid ? "Hash and runtime payload verified." : `Verification failed: ${integrity[`${model.modelId}@${model.modelVersion}`].errors.join(" ")}`}</p> : null}
            <p className="mt-2 truncate font-mono text-[10px] text-muted">hash {model.artifactHash.slice(0, 20)}…</p>
          </Card>
        ))}
      </div>
      <ConfirmDialog open={pendingDelete !== null} title="Delete this model artifact?" description="The artifact will be removed from this browser. Predictions that reference it keep their historical metadata." confirmLabel="Delete model" onCancel={() => setPendingDelete(null)} onConfirm={() => void remove()} />
    </div>
  );
}
