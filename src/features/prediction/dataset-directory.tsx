"use client";

import Link from "next/link";
import { useEffect, useMemo, useState } from "react";
import { Database, Plus, Search, Trash2 } from "lucide-react";
import type { Locale } from "@/lib/i18n";
import { Badge, Button, Card, Input, PageHeader } from "@/components/ui";
import { ConfirmDialog } from "@/components/dialog";
import { deleteDataset, initPredictionStorage, listDatasets } from "@/lib/prediction/db";
import type { DatasetMetadata } from "@/lib/prediction/schema";
import { p } from "./i18n";

export function DatasetDirectory({ locale }: { locale: Locale }) {
  const [datasets, setDatasets] = useState<DatasetMetadata[]>([]);
  const [query, setQuery] = useState("");
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [pendingDelete, setPendingDelete] = useState<DatasetMetadata | null>(null);

  async function refresh() {
    try {
      await initPredictionStorage();
      setDatasets(await listDatasets());
    } catch (err) {
      setError(err instanceof Error ? err.message : "Prediction storage could not open.");
    } finally {
      setLoading(false);
    }
  }

  // eslint-disable-next-line react-hooks/set-state-in-effect -- IndexedDB is read after mount
  useEffect(() => { void refresh(); }, []);

  const filtered = useMemo(() => {
    const needle = query.trim().toLowerCase();
    return datasets.filter((dataset) => !needle || `${dataset.name} ${dataset.sourceName} ${dataset.datasetId}`.toLowerCase().includes(needle));
  }, [datasets, query]);

  async function remove() {
    if (!pendingDelete) return;
    const target = pendingDelete;
    setPendingDelete(null);
    try {
      await deleteDataset(target.datasetId);
      await refresh();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Dataset could not be deleted.");
    }
  }

  return (
    <div className="mx-auto max-w-6xl px-4 py-10">
      <div className="flex flex-col gap-5 sm:flex-row sm:items-start sm:justify-between">
        <PageHeader eyebrow="Product 003" title={p(locale, "product")} lead={p(locale, "tagline")} />
        <Link href="/poultry-prediction/datasets/new" className="inline-flex min-h-11 shrink-0 items-center gap-2 rounded-md bg-accent px-4 text-sm font-medium text-accent-foreground hover:bg-accent-hover">
          <Plus className="h-4 w-4" aria-hidden /> {p(locale, "newDataset")}
        </Link>
      </div>

      <Card className="mt-6 p-4">
        <p className="text-xs leading-relaxed text-muted">
          Local-first dataset foundation. Observations are stored in this browser only; no upload or telemetry. User imports remain unverified and licence-unresolved until a review record exists.
        </p>
      </Card>

      <div className="mt-6 flex items-center gap-3">
        <div className="relative max-w-md flex-1">
          <Search className="pointer-events-none absolute left-2 top-1/2 h-4 w-4 -translate-y-1/2 text-muted" aria-hidden />
          <Input aria-label={p(locale, "search")} placeholder={p(locale, "search")} className="pl-8" value={query} onChange={(event) => setQuery(event.target.value)} />
        </div>
        <Badge>{filtered.length} / {datasets.length}</Badge>
      </div>

      {error ? <p role="alert" className="mt-4 rounded-md border border-red-500/30 bg-red-500/5 px-3 py-2 text-sm text-red-700 dark:text-red-300">{error}</p> : null}
      {loading ? <p className="mt-6 text-sm text-muted">{p(locale, "loading")}</p> : null}
      {!loading && filtered.length === 0 ? (
        <Card className="mt-6 p-8 text-center">
          <Database className="mx-auto h-8 w-8 text-muted" aria-hidden />
          <p className="mt-3 text-sm text-muted">{p(locale, "noDatasets")}</p>
        </Card>
      ) : null}

      <div className="mt-4 grid gap-3 md:grid-cols-2">
        {filtered.map((dataset) => (
          <Card key={dataset.datasetId} className="flex h-full flex-col p-4">
            <div className="flex items-start justify-between gap-3">
              <div className="min-w-0">
                <h2 className="truncate font-semibold text-foreground">{dataset.name}</h2>
                <p className="mt-1 text-xs text-muted">{dataset.sourceName || "No source"} · {new Date(dataset.updatedAt).toLocaleDateString()}</p>
              </div>
              <Badge tone={dataset.isSynthetic ? "warn" : "neutral"}>{dataset.isSynthetic ? "SYNTHETIC" : dataset.verificationStatus}</Badge>
            </div>
            <p className="mt-2 line-clamp-2 text-sm leading-relaxed text-muted">{dataset.description || "No description."}</p>
            <dl className="mt-3 grid grid-cols-2 gap-2 text-xs text-muted">
              <div><dt className="inline">Version </dt><dd className="inline font-medium text-foreground">{dataset.currentVersion}</dd></div>
              <div><dt className="inline">Licence </dt><dd className="inline font-medium text-foreground">{dataset.licenseStatus}</dd></div>
            </dl>
            <div className="mt-auto flex flex-wrap gap-2 pt-4">
              <Link href={`/poultry-prediction/datasets/${dataset.datasetId}`} className="inline-flex min-h-9 items-center rounded-md border border-line px-3 text-sm hover:bg-surface-2">
                {p(locale, "open")}
              </Link>
              <Button variant="ghost" size="sm" onClick={() => setPendingDelete(dataset)} aria-label={`${p(locale, "delete")} ${dataset.name}`}>
                <Trash2 className="h-3.5 w-3.5" aria-hidden /> {p(locale, "delete")}
              </Button>
            </div>
          </Card>
        ))}
      </div>

      <ConfirmDialog
        open={pendingDelete !== null}
        title={p(locale, "deleteTitle")}
        description={p(locale, "deleteDescription")}
        confirmLabel={p(locale, "delete")}
        onCancel={() => setPendingDelete(null)}
        onConfirm={() => void remove()}
      />
    </div>
  );
}
