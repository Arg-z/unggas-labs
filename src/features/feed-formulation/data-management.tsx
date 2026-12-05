"use client";

import { useEffect, useState } from "react";
import { Download, Upload } from "lucide-react";
import {
  initFeedStorage,
  loadBackupAsync,
  restoreBackupAsync,
  type BackupSnapshot,
} from "@/features/feed-formulation/db";
import { parseBackup, serializeBackup } from "@/lib/nutrition/interchange";
import { Badge, Button, Card } from "@/components/ui";

export function DataManagement() {
  const [counts, setCounts] = useState({ formulations: 0, history: 0, ingredients: 0, profiles: 0, prices: 0 });
  const [parsed, setParsed] = useState<BackupSnapshot | null>(null);
  const [mode, setMode] = useState<"merge" | "replace">("merge");
  const [message, setMessage] = useState("");
  const [confirmReplace, setConfirmReplace] = useState(false);

  async function refresh() {
    await initFeedStorage();
    const data = await loadBackupAsync();
    setCounts({
      formulations: data.formulations.length,
      history: data.history.length,
      ingredients: data.ingredients.length,
      profiles: data.profiles.length,
      prices: data.prices.length,
    });
  }

  // eslint-disable-next-line react-hooks/set-state-in-effect -- IndexedDB data is read after mount
  useEffect(() => { void refresh(); }, []);

  async function exportBackup() {
    const data = await loadBackupAsync();
    const blob = new Blob([serializeBackup(data)], { type: "application/json" });
    const url = URL.createObjectURL(blob);
    const anchor = document.createElement("a");
    anchor.href = url;
    anchor.download = `unggaslabs-backup-${new Date().toISOString().slice(0, 10)}.json`;
    anchor.click();
    URL.revokeObjectURL(url);
  }

  async function inspect(file: File) {
    try {
      if (file.size > 5_000_000) throw new Error("Backup is larger than 5 MB.");
      setParsed(parseBackup(await file.text()));
      setMessage("Backup validated. Review counts and choose a restore strategy.");
    } catch (error) {
      setParsed(null);
      setMessage(error instanceof Error ? error.message : "Backup validation failed.");
    }
  }

  async function restore() {
    if (!parsed) return;
    if (mode === "replace" && !confirmReplace) {
      setConfirmReplace(true);
      setMessage("Confirm replacement to overwrite current local user data.");
      return;
    }
    try {
      const result = await restoreBackupAsync(parsed, mode);
      setMessage(`Restored ${result.formulations} formulations, ${result.ingredients} ingredients, ${result.profiles} profiles, ${result.prices} price records.`);
      setParsed(null);
      setConfirmReplace(false);
      await refresh();
    } catch (error) {
      setMessage(error instanceof Error ? error.message : "Restore failed; existing data was preserved.");
    }
  }

  return (
    <div className="space-y-6">
      <Card className="p-5">
        <div className="flex flex-wrap items-center gap-2">
          <h2 className="text-sm font-semibold uppercase tracking-wider text-muted">Current local data</h2>
          <Badge tone="neutral">IndexedDB · browser-local</Badge>
        </div>
        <p className="mt-2 text-xs text-muted">{counts.formulations} formulations · {counts.history} history snapshots · {counts.ingredients} custom ingredients · {counts.profiles} custom profiles · {counts.prices} price records</p>
        <div className="mt-3 flex flex-wrap gap-2">
          <Button onClick={() => void exportBackup()}><Download className="h-4 w-4" /> Export backup JSON</Button>
          <label className="inline-flex h-10 cursor-pointer items-center gap-2 rounded-md border border-line px-4 text-sm">
            <Upload className="h-4 w-4" /> Validate backup
            <input type="file" accept="application/json,.json" aria-label="Restore backup JSON" className="sr-only" onChange={(event) => { const file = event.target.files?.[0]; if (file) void inspect(file); event.target.value = ""; }} />
          </label>
        </div>
        <p className="mt-3 text-xs text-muted">IndexedDB can be cleared by the browser or evicted under storage pressure. Export backups regularly. Backup covers formulations, history snapshots, custom ingredients, custom profiles and price records. It excludes reference datasets, view preferences, internal migration metadata, credentials and session tokens.</p>
      </Card>

      {parsed ? (
        <Card className="p-5">
          <h2 className="text-sm font-semibold uppercase tracking-wider text-muted">Restore preview</h2>
          <p className="mt-2 text-sm">{parsed.formulations.length} formulations · {parsed.history.length} snapshots · {parsed.ingredients.length} custom ingredients · {parsed.profiles.length} custom profiles · {parsed.prices.length} prices</p>
          <div className="mt-3 flex flex-wrap items-center gap-3 text-sm">
            <label className="flex items-center gap-2"><input type="radio" name="restore-mode" checked={mode === "merge"} onChange={() => { setMode("merge"); setConfirmReplace(false); }} /> Merge (default, non-destructive)</label>
            <label className="flex items-center gap-2"><input type="radio" name="restore-mode" checked={mode === "replace"} onChange={() => setMode("replace")} /> Replace existing</label>
          </div>
          <Button className="mt-3" variant={mode === "replace" ? "outline" : "primary"} onClick={() => void restore()}>{confirmReplace ? "Confirm replacement" : mode === "replace" ? "Restore (replace)" : "Restore merge"}</Button>
          <p className="mt-2 text-xs text-muted">Merge keeps existing formulation IDs and remaps conflicting ingredient/profile/price IDs. Imported scientific verification and production eligibility are normalized to user-provided/unverified.</p>
        </Card>
      ) : null}
      {message ? <p role="status" aria-live="polite" className="rounded-md border border-line bg-surface-2 px-3 py-2 text-sm">{message}</p> : null}
    </div>
  );
}
