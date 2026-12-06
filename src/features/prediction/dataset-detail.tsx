"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useMemo, useState } from "react";
import { ArrowLeft, Download, Search, Trash2 } from "lucide-react";
import type { Locale } from "@/lib/i18n";
import { Badge, Button, Card, Input, PageHeader, Select } from "@/components/ui";
import { ConfirmDialog } from "@/components/dialog";
import { deleteDataset, exportDataset, getAudit, getDataset, getDatasetVersion, initPredictionStorage, listDatasetVersions, listObservations, type StoredDatasetVersion } from "@/lib/prediction/db";
import type { DatasetAudit } from "@/lib/prediction/audit";
import type { DatasetMetadata, DatasetVersion, Observation } from "@/lib/prediction/schema";
import { TARGETS, TARGET_IDS, type TargetId } from "@/lib/prediction/targets";
import { describeNumeric } from "@/lib/prediction/stats";
import { p } from "./i18n";
import { DatasetVersionAppend } from "./dataset-version-append";

export function DatasetDetail({ datasetId, locale }: { datasetId: string; locale: Locale }) {
  const [dataset, setDataset] = useState<DatasetMetadata | null>(null);
  const [version, setVersion] = useState<DatasetVersion | null>(null);
  const [observations, setObservations] = useState<Observation[]>([]);
  const [versions, setVersions] = useState<StoredDatasetVersion[]>([]);
  const [audit, setAudit] = useState<DatasetAudit | null>(null);
  const [target, setTarget] = useState<TargetId>("BW");
  const [query, setQuery] = useState("");
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const router = useRouter();
  const [confirmDelete, setConfirmDelete] = useState(false);

  async function refresh() {
    try {
      await initPredictionStorage();
      const meta = await getDataset(datasetId);
      if (!meta) { setError("Dataset not found."); return; }
      const [versionRecord, rows, auditRecord, versionRows] = await Promise.all([
        getDatasetVersion(datasetId, meta.currentVersion),
        listObservations(datasetId, meta.currentVersion),
        getAudit(datasetId, meta.currentVersion),
        listDatasetVersions(datasetId),
      ]);
      setDataset(meta); setVersion(versionRecord); setObservations(rows); setAudit(auditRecord); setVersions(versionRows);
      setTarget(meta.currentVersion ? (rows.map((row) => row.targetId).find((id) => TARGET_IDS.includes(id)) ?? "BW") : "BW");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Dataset could not be loaded.");
    } finally { setLoading(false); }
  }

  // eslint-disable-next-line react-hooks/set-state-in-effect, react-hooks/exhaustive-deps -- IndexedDB is read after mount
  useEffect(() => { void refresh(); }, [datasetId]);

  const filtered = useMemo(() => {
    const needle = query.trim().toLowerCase();
    return observations.filter((observation) => !needle || `${observation.observationId} ${observation.flockId ?? ""} ${observation.species} ${observation.targetId}`.toLowerCase().includes(needle));
  }, [observations, query]);

  const summary = useMemo(() => {
    const rows = observations.filter((observation) => observation.targetId === target);
    return describeNumeric(rows.map((observation) => observation.valueStatus === "present" ? observation.observedValue : null), rows.filter((observation) => observation.valueStatus === "missing").length, rows.filter((observation) => observation.valueStatus === "not_applicable").length);
  }, [observations, target]);

  async function exportJson() {
    if (!dataset) return;
    const payload = await exportDataset(dataset.datasetId, dataset.currentVersion);
    if (!payload) return;
    const blob = new Blob([JSON.stringify(payload, null, 2)], { type: "application/json" });
    const url = URL.createObjectURL(blob);
    const anchor = document.createElement("a");
    anchor.href = url; anchor.download = `${dataset.datasetId}-v${dataset.currentVersion}.json`; anchor.click();
    URL.revokeObjectURL(url);
  }

  async function remove() {
    if (!dataset) return;
    try {
      await deleteDataset(dataset.datasetId);
      router.push("/poultry-prediction/datasets");
    } catch (err) { setError(err instanceof Error ? err.message : "Dataset could not be deleted."); }
  }

  if (loading) return <div className="mx-auto max-w-6xl px-4 py-10 text-sm text-muted">{p(locale, "loading")}</div>;
  if (!dataset || !version || !audit) return <div className="mx-auto max-w-6xl px-4 py-10"><p className="text-sm text-red-700 dark:text-red-300">{error || "Dataset not found."}</p><Link className="mt-4 inline-block text-sm underline" href="/poultry-prediction/datasets">{p(locale, "back")}</Link></div>;

  return (
    <div className="mx-auto max-w-6xl px-4 py-10">
      <Link href="/poultry-prediction/datasets" className="inline-flex items-center gap-2 text-sm text-muted hover:text-foreground"><ArrowLeft className="h-4 w-4" aria-hidden /> {p(locale, "datasets")}</Link>
      <div className="mt-4 flex flex-col gap-4 sm:flex-row sm:items-start sm:justify-between">
        <PageHeader eyebrow={`Product 003 · ${p(locale, "version")} ${version.version}`} title={dataset.name} lead={dataset.description || undefined} />
        <div className="flex flex-wrap gap-2">
          <Link href="/poultry-prediction/workspace" className="inline-flex min-h-10 items-center rounded-md bg-accent px-4 text-sm font-medium text-accent-foreground">Train model</Link>
          <Button variant="outline" onClick={() => void exportJson()}><Download className="h-4 w-4" aria-hidden /> {p(locale, "exportJson")}</Button>
          <Button variant="ghost" onClick={() => setConfirmDelete(true)}><Trash2 className="h-4 w-4" aria-hidden /> {p(locale, "delete")}</Button>
        </div>
      </div>

      <div className="mt-5 flex flex-wrap gap-2">
        <Badge tone={dataset.isSynthetic ? "warn" : "neutral"}>{dataset.isSynthetic ? "SYNTHETIC" : dataset.verificationStatus}</Badge>
        <Badge>{dataset.licenseStatus}</Badge>
        <Badge>{p(locale, "immutable")} · schema {dataset.schemaVersion}</Badge>
      </div>

      <section className="mt-8">
        <div className="flex flex-wrap items-center gap-2"><h2 className="text-sm font-semibold uppercase tracking-wider text-muted">Version history</h2><Badge>{versions.length}</Badge></div>
        <div className="mt-3 overflow-x-auto">
          <table className="w-full min-w-[560px] text-left text-xs">
            <thead className="border-b border-line text-muted"><tr><th className="py-2 pr-3">Version</th><th className="py-2 pr-3">Created</th><th className="py-2 pr-3">Parent</th><th className="py-2 pr-3">Observations</th><th className="py-2 pr-3">Content hash</th></tr></thead>
            <tbody>{versions.map((item) => <tr key={item.key} className="border-b border-line/60"><td className="py-2 pr-3 font-medium">{item.version}{item.version === dataset.currentVersion ? " · current" : ""}</td><td className="py-2 pr-3">{new Date(item.createdAt).toLocaleString()}</td><td className="py-2 pr-3">{item.parentVersion ?? "—"}</td><td className="py-2 pr-3">{item.observationCount}</td><td className="py-2 pr-3 font-mono text-[11px]">{item.contentHash.slice(0, 16)}…</td></tr>)}</tbody>
          </table>
        </div>
        <DatasetVersionAppend dataset={dataset} currentObservations={observations} locale={locale} onDone={refresh} />
      </section>

      <h2 className="mt-8 text-sm font-semibold uppercase tracking-wider text-muted">{p(locale, "audit")}</h2>
      <div className="mt-3 grid gap-4 md:grid-cols-3">
        <Card className="p-4"><h2 className="text-sm font-semibold">{p(locale, "counts")}</h2><dl className="mt-2 space-y-1 text-xs text-muted"><div>Observations: <strong className="text-foreground">{audit.observationCount}</strong></div><div>Sources: <strong className="text-foreground">{audit.uniqueSources}</strong></div><div>Missing: <strong className="text-foreground">{audit.missingValues}</strong></div><div>Not applicable: <strong className="text-foreground">{audit.notApplicableValues}</strong></div><div>Duplicate candidates: <strong className="text-foreground">{audit.duplicateContentCandidates}</strong></div></dl></Card>
        <Card className="p-4"><h2 className="text-sm font-semibold">{p(locale, "ageRange")}</h2><p className="mt-2 text-xs text-muted">{audit.ageMinDays ?? "—"}–{audit.ageMaxDays ?? "—"} days</p><h2 className="mt-4 text-sm font-semibold">{p(locale, "groups")}</h2><p className="mt-2 text-xs text-muted">{audit.studyCount} studies · {audit.flockCount} flocks · {audit.treatmentGroupCount} treatments · {audit.repeatedMeasurementGroups} repeated groups</p></Card>
        <Card className="p-4"><h2 className="text-sm font-semibold">{p(locale, "applicableTargets")}</h2><p className="mt-2 text-xs text-muted">{audit.applicableTargets.join(", ") || "—"}</p><h2 className="mt-4 text-sm font-semibold">{p(locale, "provenance")}</h2><p className="mt-2 text-xs text-muted">{audit.provenanceIncomplete} incomplete · licence unresolved {audit.licensingIncomplete}</p></Card>
      </div>

      {audit.leakageWarnings.length > 0 || audit.warnings.length > 0 ? <Card className="mt-4 border-amber-500/30 p-4"><h2 className="text-sm font-semibold text-amber-700 dark:text-amber-300">{p(locale, "leakage")}</h2><ul className="mt-2 list-disc space-y-1 pl-5 text-xs text-amber-700 dark:text-amber-300">{[...audit.leakageWarnings, ...audit.warnings].map((warning) => <li key={warning}>{warning}</li>)}</ul></Card> : null}

      <div className="mt-8 grid gap-4 lg:grid-cols-[0.8fr_1.2fr]">
        <Card className="p-4">
          <h2 className="text-sm font-semibold uppercase tracking-wider text-muted">{p(locale, "exploration")}</h2>
          <label className="mt-3 block text-sm font-medium" htmlFor="dd-target">{p(locale, "target")}</label>
          <Select id="dd-target" className="mt-1" value={target} onChange={(event) => setTarget(event.target.value as TargetId)}>{TARGET_IDS.map((id) => <option key={id} value={id}>{id} — {TARGETS[id].name[locale]}</option>)}</Select>
          {summary.count === 0 ? <p className="mt-4 text-xs text-muted">{p(locale, "noValues")}</p> : (
            <dl className="mt-4 grid grid-cols-2 gap-2 text-xs text-muted">
              <div>n <strong className="text-foreground">{summary.count}</strong></div><div>Missing <strong className="text-foreground">{summary.missing}</strong></div>
              <div>Min <strong className="text-foreground">{summary.min?.toFixed(3)}</strong></div><div>Max <strong className="text-foreground">{summary.max?.toFixed(3)}</strong></div>
              <div>Mean <strong className="text-foreground">{summary.mean?.toFixed(3)}</strong></div><div>Median <strong className="text-foreground">{summary.median?.toFixed(3)}</strong></div>
              <div>SD <strong className="text-foreground">{summary.standardDeviation?.toFixed(3) ?? "—"}</strong></div><div>Unit <strong className="text-foreground">{TARGETS[target].canonicalUnit}</strong></div>
            </dl>
          )}
          <p className="mt-4 text-xs leading-relaxed text-muted">Descriptive statistics only. Correlation does not imply causation; pooled statistics across incompatible groups are not shown here.</p>
        </Card>

        <Card className="min-w-0 p-4">
          <div className="flex flex-wrap items-center gap-2"><h2 className="text-sm font-semibold uppercase tracking-wider text-muted">{p(locale, "observations")}</h2><Badge>{filtered.length}</Badge><div className="relative ml-auto w-full sm:w-64"><Search className="pointer-events-none absolute left-2 top-1/2 h-4 w-4 -translate-y-1/2 text-muted" aria-hidden /><Input aria-label="Search observations" className="pl-8" value={query} onChange={(event) => setQuery(event.target.value)} /></div></div>
          <div className="mt-3 overflow-x-auto">
            <table className="w-full min-w-[640px] text-left text-xs">
              <thead className="border-b border-line text-muted"><tr><th className="py-2 pr-3">ID</th><th className="py-2 pr-3">Target</th><th className="py-2 pr-3">Species</th><th className="py-2 pr-3">Age</th><th className="py-2 pr-3">Value</th><th className="py-2 pr-3">Type</th></tr></thead>
              <tbody>{filtered.slice(0, 50).map((observation) => <tr key={observation.observationId} className="border-b border-line/60"><td className="py-2 pr-3 font-mono text-[11px]">{observation.observationId}</td><td className="py-2 pr-3">{observation.targetId}</td><td className="py-2 pr-3">{observation.species}</td><td className="py-2 pr-3">{observation.ageValue} {observation.ageUnit}</td><td className="py-2 pr-3">{observation.valueStatus === "present" ? `${observation.observedValue} ${observation.measurementUnit}` : observation.valueStatus}</td><td className="py-2 pr-3">{observation.observationType}</td></tr>)}</tbody>
            </table>
          </div>
          <p className="mt-2 text-xs text-muted">Showing {Math.min(50, filtered.length)} of {filtered.length}. Full export is available as JSON.</p>
        </Card>
      </div>

      <ConfirmDialog open={confirmDelete} title={p(locale, "deleteTitle")} description={p(locale, "deleteDescription")} confirmLabel={p(locale, "delete")} onCancel={() => setConfirmDelete(false)} onConfirm={() => void remove()} />
    </div>
  );
}
