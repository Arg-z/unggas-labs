"use client";

import { useRef, useState } from "react";
import { Button, Card } from "@/components/ui";
import type { EggQualityBackupBundle } from "@/lib/egg-quality/backup";
import { clearEggQualityData, createEggQualityBackup, restoreEggQualityBackup } from "@/lib/egg-quality/db";
import type { Locale } from "@/lib/i18n";
import { nowIso, translate } from "./format";
import { Note } from "./ui";

/**
 * Backup and restore, straight onto the `db.ts` API: the bundle is built and
 * validated by the storage module, and a restore is one atomic transaction that
 * refuses a non-empty store. Clearing data is a two-step confirmation because
 * it is the only destructive action in the product.
 */

const MAX_BACKUP_BYTES = 25_000_000;

export function BackupPanel({ locale, onChanged }: { locale: Locale; onChanged?: () => Promise<void> }) {
  const tr = translate(locale);
  const [bundle, setBundle] = useState<EggQualityBackupBundle | null>(null);
  const [message, setMessage] = useState<{ readonly tone: "ok" | "error"; readonly text: string } | null>(null);
  const [busy, setBusy] = useState(false);
  const [confirmClear, setConfirmClear] = useState(false);
  const fileRef = useRef<HTMLInputElement | null>(null);

  async function create() {
    setBusy(true);
    setMessage(null);
    try {
      const created = await createEggQualityBackup(nowIso());
      setBundle(created);
      setMessage({ tone: "ok", text: tr("eqBackupReady") });
    } catch (error) {
      setMessage({ tone: "error", text: error instanceof Error ? error.message : tr("eqLoadError") });
    } finally {
      setBusy(false);
    }
  }

  function download() {
    if (!bundle) return;
    const blob = new Blob([JSON.stringify(bundle, null, 2)], { type: "application/json" });
    const url = URL.createObjectURL(blob);
    const anchor = document.createElement("a");
    anchor.href = url;
    anchor.download = `unggaslabs-egg-quality-backup-${bundle.createdAt.slice(0, 10)}.json`;
    anchor.click();
    URL.revokeObjectURL(url);
  }

  async function restore(file: File) {
    setBusy(true);
    setMessage(null);
    try {
      if (file.size > MAX_BACKUP_BYTES) throw new Error(tr("eqFileTooLarge"));
      const parsed = JSON.parse(await file.text()) as unknown;
      const restored = await restoreEggQualityBackup(parsed);
      setBundle(restored);
      setMessage({ tone: "ok", text: tr("eqRestored") });
      await onChanged?.();
    } catch (error) {
      setMessage({ tone: "error", text: error instanceof Error ? error.message : tr("eqBackupRejected") });
    } finally {
      setBusy(false);
      if (fileRef.current) fileRef.current.value = "";
    }
  }

  async function clear() {
    setBusy(true);
    setMessage(null);
    try {
      await clearEggQualityData();
      setBundle(null);
      setConfirmClear(false);
      await onChanged?.();
    } catch (error) {
      setMessage({ tone: "error", text: error instanceof Error ? error.message : tr("eqLoadError") });
    } finally {
      setBusy(false);
    }
  }

  const counts = bundle
    ? [
        { label: tr("eqContentsProjects"), value: bundle.data.projects.length },
        { label: tr("eqContentsSamples"), value: bundle.data.samples.length },
        { label: tr("eqContentsObservations"), value: bundle.data.observations.length },
        { label: tr("eqContentsDerived"), value: bundle.data.derivedValues.length },
        { label: tr("eqContentsVersions"), value: bundle.data.datasetVersions.length },
      ]
    : [];

  return (
    <div className="space-y-4">
      <Card className="p-4 sm:p-5">
        <h2 className="text-lg font-semibold tracking-tight text-foreground">{tr("eqCreateBackup")}</h2>
        <p className="mt-1.5 max-w-2xl text-sm leading-relaxed text-muted">{tr("eqBackupLead")}</p>
        <p className="mt-1.5 max-w-2xl text-xs leading-relaxed text-muted">{tr("eqExportAnalysisElsewhere")}</p>
        <div className="mt-3 flex flex-wrap gap-2">
          <Button onClick={() => void create()} disabled={busy}>
            {tr("eqCreateBackup")}
          </Button>
          {bundle ? (
            <Button variant="outline" onClick={download}>
              {tr("eqDownloadBackup")}
            </Button>
          ) : null}
        </div>
        {bundle ? (
          <div className="mt-3">
            <p className="font-mono text-[11px] text-muted">{`${tr("eqHash")}: ${bundle.contentHash}`}</p>
            <dl className="mt-2 grid grid-cols-2 gap-2 text-xs sm:grid-cols-5">
              {counts.map((count) => (
                <div key={count.label}>
                  <dt className="text-muted">{count.label}</dt>
                  <dd className="font-mono text-foreground">{count.value}</dd>
                </div>
              ))}
            </dl>
          </div>
        ) : null}
      </Card>

      <Card className="p-4 sm:p-5">
        <h2 className="text-lg font-semibold tracking-tight text-foreground">{tr("eqRestoreBackup")}</h2>
        <p className="mt-1.5 max-w-2xl text-sm leading-relaxed text-muted">{tr("eqRestoreRequiresEmpty")}</p>
        <div className="mt-3">
          <label htmlFor="eq-restore-file" className="block text-sm font-medium text-foreground">
            {tr("eqChooseFile")}
          </label>
          <input
            id="eq-restore-file"
            ref={fileRef}
            type="file"
            accept="application/json,.json"
            className="mt-1.5 block min-h-11 w-full min-w-0 text-sm text-foreground"
            onChange={(event) => {
              const file = event.target.files?.[0];
              if (file) void restore(file);
            }}
          />
        </div>
      </Card>

      <Card className="p-4 sm:p-5">
        <h2 className="text-lg font-semibold tracking-tight text-foreground">{tr("eqClearData")}</h2>
        {confirmClear ? (
          <div className="mt-2">
            <Note tone="error">
              <p>{tr("eqClearConfirm")}</p>
              <div className="mt-2 flex flex-wrap gap-2">
                <Button variant="outline" onClick={() => void clear()} disabled={busy}>
                  {tr("eqDelete")}
                </Button>
                <Button variant="ghost" onClick={() => setConfirmClear(false)} disabled={busy}>
                  {tr("eqCancel")}
                </Button>
              </div>
            </Note>
          </div>
        ) : (
          <Button variant="outline" className="mt-2" onClick={() => setConfirmClear(true)} disabled={busy}>
            {tr("eqClearData")}
          </Button>
        )}
      </Card>

      <div role="status" aria-live="polite">
        {message ? <Note tone={message.tone === "ok" ? "ok" : "error"}>{message.text}</Note> : null}
      </div>
    </div>
  );
}
