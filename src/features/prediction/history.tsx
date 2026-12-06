"use client";

import Link from "next/link";
import { useEffect, useMemo, useState } from "react";
import { Download, RotateCcw, Trash2 } from "lucide-react";
import type { Locale } from "@/lib/i18n";
import { Badge, Button, Card, PageHeader, Select } from "@/components/ui";
import { ConfirmDialog } from "@/components/dialog";
import { deletePrediction, getModelArtifact, initPredictionStorage, listPredictionHistory, savePredictionHistory, type PredictionHistoryRecord } from "@/lib/prediction/db";
import { predictFromArtifact } from "@/lib/prediction/engine";
import { TARGETS, TARGET_IDS, type TargetId } from "@/lib/prediction/targets";

export function PredictionHistory({ locale }: { locale: Locale }) {
  const [records, setRecords] = useState<PredictionHistoryRecord[]>([]);
  const [target, setTarget] = useState<TargetId | "all">("all");
  const [message, setMessage] = useState("");
  const [loading, setLoading] = useState(true);
  const [pendingDelete, setPendingDelete] = useState<PredictionHistoryRecord | null>(null);

  async function refresh() {
    try { await initPredictionStorage(); setRecords(await listPredictionHistory()); }
    catch (error) { setMessage(error instanceof Error ? error.message : "Prediction history could not load."); }
    finally { setLoading(false); }
  }
  // eslint-disable-next-line react-hooks/set-state-in-effect -- IndexedDB is read after mount
  useEffect(() => { void refresh(); }, []);

  const filtered = useMemo(() => records.filter((record) => target === "all" || record.targetId === target), [records, target]);

  async function remove() {
    if (!pendingDelete) return;
    const record = pendingDelete; setPendingDelete(null);
    try { await deletePrediction(record.id); await refresh(); }
    catch (error) { setMessage(error instanceof Error ? error.message : "Prediction could not be deleted."); }
  }

  async function rerun(record: PredictionHistoryRecord) {
    try {
      const artifact = await getModelArtifact(`${record.modelId}@${record.modelVersion}`);
      if (!artifact) throw new Error("The model artifact has been deleted; this prediction cannot be re-run.");
      const result = predictFromArtifact(artifact, record.input);
      await savePredictionHistory({ ...record, id: `pred-${crypto.randomUUID()}`, value: result.value, interval: result.interval, extrapolation: result.extrapolation, createdAt: new Date().toISOString() });
      setMessage("Prediction re-run and appended to history. The original record remains immutable.");
      await refresh();
    } catch (error) { setMessage(error instanceof Error ? error.message : "Prediction could not be re-run."); }
  }

  function exportCsv() {
    const escape = (value: unknown) => { const text = value === null || value === undefined ? "" : String(value); return /[",\n]/.test(text) ? `"${text.replaceAll('"', '""')}"` : text; };
    const rows = filtered.map((record) => [record.createdAt, record.modelId, record.modelVersion, record.datasetId, record.datasetVersion, record.targetId, record.value, record.interval?.[0] ?? "", record.interval?.[1] ?? "", record.extrapolation, JSON.stringify(record.input)].map(escape).join(","));
    const blob = new Blob([["createdAt,modelId,modelVersion,datasetId,datasetVersion,targetId,value,lower,upper,extrapolation,input", ...rows].join("\n")], { type: "text/csv" });
    const url = URL.createObjectURL(blob); const anchor = document.createElement("a"); anchor.href = url; anchor.download = "prediction-history.csv"; anchor.click(); URL.revokeObjectURL(url);
  }

  return (
    <div className="mx-auto max-w-6xl px-4 py-10">
      <div className="flex flex-col gap-4 sm:flex-row sm:items-start sm:justify-between">
        <PageHeader eyebrow="Product 003 · Local history" title="Prediction history" lead="Immutable local records of predictions. Deleting a record does not delete the model artifact." />
        <div className="flex flex-wrap gap-2"><Link href="/poultry-prediction/workspace" className="inline-flex min-h-10 items-center rounded-md bg-accent px-4 text-sm font-medium text-accent-foreground">Workspace</Link><Link href="/poultry-prediction/models" className="inline-flex min-h-10 items-center rounded-md border border-line px-3 text-sm">Models</Link></div>
      </div>
      <div className="mt-6 flex flex-wrap items-center gap-3">
        <Select aria-label="Filter by target" value={target} onChange={(event) => setTarget(event.target.value as TargetId | "all")}><option value="all">All targets</option>{TARGET_IDS.map((id) => <option key={id} value={id}>{id} — {TARGETS[id].name[locale]}</option>)}</Select>
        <Badge>{filtered.length} / {records.length}</Badge>
        <Button variant="outline" size="sm" onClick={exportCsv} disabled={filtered.length === 0}><Download className="h-3.5 w-3.5" aria-hidden /> Export CSV</Button>
      </div>
      {message ? <p className="mt-4 rounded-md border border-line bg-surface-2 px-3 py-2 text-sm text-muted">{message}</p> : null}
      {loading ? <p className="mt-6 text-sm text-muted">Loading…</p> : null}
      {!loading && filtered.length === 0 ? <Card className="mt-6 p-8 text-center text-sm text-muted">No predictions yet. Run a prediction in the workspace.</Card> : null}
      {filtered.length > 0 ? <Card className="mt-4 overflow-x-auto p-4"><table className="w-full min-w-[780px] text-left text-xs"><thead className="border-b border-line text-muted"><tr><th className="py-2">Created</th><th>Model</th><th>Target</th><th>Value</th><th>Interval</th><th>Input</th><th>Actions</th></tr></thead><tbody>{filtered.map((record) => <tr key={record.id} className="border-b border-line/60"><td className="py-2">{new Date(record.createdAt).toLocaleString()}</td><td>{record.modelId} v{record.modelVersion}</td><td>{record.targetId}</td><td>{record.value.toFixed(4)}</td><td>{record.interval ? `${record.interval[0].toFixed(3)}–${record.interval[1].toFixed(3)}` : "—"}</td><td className="max-w-[240px] truncate font-mono text-[10px]">{JSON.stringify(record.input)}</td><td><div className="flex gap-1"><Button variant="ghost" size="sm" onClick={() => void rerun(record)}><RotateCcw className="h-3.5 w-3.5" aria-hidden /> Re-run</Button><Button variant="ghost" size="sm" onClick={() => setPendingDelete(record)}><Trash2 className="h-3.5 w-3.5" aria-hidden /> Delete</Button></div></td></tr>)}</tbody></table></Card> : null}
      <ConfirmDialog open={pendingDelete !== null} title="Delete this prediction record?" description="The local history entry will be removed. The model artifact and dataset remain unchanged." confirmLabel="Delete record" onCancel={() => setPendingDelete(null)} onConfirm={() => void remove()} />
    </div>
  );
}
