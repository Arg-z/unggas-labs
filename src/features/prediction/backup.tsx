"use client";

import Link from "next/link";
import { useRef, useState } from "react";
import { Download, Upload } from "lucide-react";
import type { Locale } from "@/lib/i18n";
import { Badge, Button, Card, PageHeader } from "@/components/ui";
import { createPredictionBackup, restorePredictionBackup, type PredictionBackup } from "@/lib/prediction/backup";

export function BackupWorkspace({ locale: _locale }: { locale: Locale }) {
  const [backup, setBackup] = useState<PredictionBackup | null>(null);
  const [message, setMessage] = useState("");
  const [busy, setBusy] = useState(false);
  const fileRef = useRef<HTMLInputElement | null>(null);

  async function create() {
    setBusy(true); setMessage("");
    try {
      const result = await createPredictionBackup();
      setBackup(result);
      setMessage(`Backup ready: ${result.data.datasets.length} datasets, ${result.data.models.length} models, ${result.data.predictions.length} predictions.`);
    } catch (error) { setMessage(error instanceof Error ? error.message : "Backup could not be created."); }
    finally { setBusy(false); }
  }

  function download() {
    if (!backup) return;
    const blob = new Blob([JSON.stringify(backup, null, 2)], { type: "application/json" });
    const url = URL.createObjectURL(blob); const anchor = document.createElement("a");
    anchor.href = url; anchor.download = `unggaslabs-prediction-backup-${backup.createdAt.slice(0, 10)}.json`; anchor.click(); URL.revokeObjectURL(url);
  }

  async function restore(file: File) {
    setBusy(true); setMessage("");
    try {
      if (file.size > 25_000_000) throw new Error("Backup is larger than 25 MB.");
      const result = await restorePredictionBackup(await file.text());
      setBackup(result);
      setMessage(`Restored ${result.data.datasets.length} datasets, ${result.data.models.length} models and ${result.data.predictions.length} predictions atomically.`);
    } catch (error) { setMessage(error instanceof Error ? error.message : "Backup could not be restored."); }
    finally { setBusy(false); if (fileRef.current) fileRef.current.value = ""; }
  }

  return (
    <div className="mx-auto max-w-4xl px-4 py-10">
      <div className="flex flex-col gap-4 sm:flex-row sm:items-start sm:justify-between">
        <PageHeader eyebrow="Product 003 · Local data portability" title="Backup and restore" lead="Exports datasets, immutable versions, model artifacts and prediction history as one hash-checked JSON file. Restore is atomic and refuses a non-empty store." />
        <div className="flex flex-wrap gap-2"><Link href="/poultry-prediction/models" className="inline-flex min-h-10 items-center rounded-md border border-line px-3 text-sm">Models</Link><Link href="/poultry-prediction/workspace" className="inline-flex min-h-10 items-center rounded-md border border-line px-3 text-sm">Workspace</Link></div>
      </div>

      <Card className="mt-6 p-5">
        <div className="flex flex-wrap items-center gap-2"><h2 className="text-sm font-semibold uppercase tracking-wider text-muted">Create backup</h2>{backup ? <Badge>hash {backup.contentHash.slice(0, 12)}…</Badge> : null}</div>
        <p className="mt-2 text-xs leading-relaxed text-muted">The checksum detects accidental corruption; it is not a signature. Dataset observations and model artifacts remain user-supplied and scientifically unverified.</p>
        <div className="mt-3 flex flex-wrap gap-2"><Button onClick={() => void create()} disabled={busy}><Download className="h-4 w-4" aria-hidden /> Create backup</Button>{backup ? <Button variant="outline" onClick={download}><Download className="h-4 w-4" aria-hidden /> Download JSON</Button> : null}</div>
      </Card>

      <Card className="mt-4 p-5">
        <h2 className="text-sm font-semibold uppercase tracking-wider text-muted">Restore backup</h2>
        <p className="mt-2 text-xs leading-relaxed text-muted">Restore requires an empty prediction store so it cannot partially overwrite existing data. The entire restore runs in one IndexedDB transaction; a validation or write failure aborts it.</p>
        <input ref={fileRef} type="file" accept="application/json,.json" aria-label="Restore backup JSON" className="mt-3 block w-full text-sm" onChange={(event) => { const file = event.target.files?.[0]; if (file) void restore(file); }} />
        <Button className="mt-3" variant="outline" onClick={() => fileRef.current?.click()} disabled={busy}><Upload className="h-4 w-4" aria-hidden /> Choose backup JSON</Button>
      </Card>

      {backup ? <Card className="mt-4 p-5"><h2 className="text-sm font-semibold uppercase tracking-wider text-muted">Last backup contents</h2><div className="mt-3 grid grid-cols-2 gap-2 text-xs text-muted sm:grid-cols-4"><span>Datasets <strong className="text-foreground">{backup.data.datasets.length}</strong></span><span>Versions <strong className="text-foreground">{backup.data.versions.length}</strong></span><span>Models <strong className="text-foreground">{backup.data.models.length}</strong></span><span>Predictions <strong className="text-foreground">{backup.data.predictions.length}</strong></span></div></Card> : null}
      {message ? <p role="status" className="mt-4 rounded-md border border-line bg-surface-2 px-3 py-2 text-sm text-muted">{message}</p> : null}
    </div>
  );
}
