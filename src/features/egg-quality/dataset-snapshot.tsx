"use client";

import { useMemo, useState } from "react";
import { Button } from "@/components/ui";
import { snapshotDatasetVersion } from "@/lib/egg-quality/db";
import type { Locale } from "@/lib/i18n";
import type { ProjectBundle } from "./data";
import { formatTimestamp, nowIso, translate } from "./format";
import { EmptyState, Note, ScrollArea, SectionCard, Td, Th } from "./ui";

/**
 * Dataset versions (the immutable snapshot control).
 *
 * A version is a fingerprint of the project's stored rows, not a copy: the
 * record keeps the counts and a content hash, and the same content always hashes
 * to the same value. Saving is one transaction in `db.ts`; an existing version
 * number is refused there rather than overwritten, so this panel only offers the
 * next number and reports what the store answered.
 *
 * The panel says plainly that a version is a restore *point* and not a restore
 * *copy*: returning to it is a backup-restore operation, not a button here.
 */

export function DatasetSnapshotPanel({
  locale,
  bundle,
  onChanged,
}: {
  locale: Locale;
  bundle: ProjectBundle;
  onChanged: () => Promise<void>;
}) {
  const tr = translate(locale);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState<{ readonly tone: "ok" | "error"; readonly text: string } | null>(null);

  const nextVersion = useMemo(
    () => bundle.datasetVersions.reduce((highest, record) => Math.max(highest, record.version), 0) + 1,
    [bundle.datasetVersions],
  );
  const latest = bundle.datasetVersions.reduce<(typeof bundle.datasetVersions)[number] | null>(
    (current, record) => (current === null || record.version > current.version ? record : current),
    null,
  );

  async function save() {
    setBusy(true);
    setMessage(null);
    try {
      const record = await snapshotDatasetVersion(bundle.project.id, nextVersion, nowIso());
      setMessage({
        tone: "ok",
        text: `${tr("eqSnapshotSaved")} · ${tr("eqSnapshotVersion")} ${record.version} · ${record.contentHash}`,
      });
      await onChanged();
    } catch (error) {
      setMessage({ tone: "error", text: error instanceof Error ? error.message : tr("eqLoadError") });
    } finally {
      setBusy(false);
    }
  }

  return (
    <SectionCard
      id="eq-snapshots"
      title={tr("eqSnapshotsTitle")}
      lead={tr("eqSnapshotsLead")}
      actions={
        <Button variant="outline" onClick={() => void save()} disabled={busy}>
          {busy ? tr("eqComputing") : `${tr("eqSaveSnapshot")} · v${nextVersion}`}
        </Button>
      }
    >
      <p className="text-xs leading-relaxed text-muted">{tr("eqSnapshotRestoreHint")}</p>
      {latest ? (
        <p className="mt-1 font-mono text-[11px] text-muted">
          {`${tr("eqSnapshotCurrent")}: v${latest.version} · ${formatTimestamp(latest.createdAt)} · ${latest.contentHash}`}
        </p>
      ) : null}

      {bundle.datasetVersions.length === 0 ? (
        <div className="mt-3">
          <EmptyState>{tr("eqSnapshotEmpty")}</EmptyState>
        </div>
      ) : (
        <div className="mt-3">
          <ScrollArea label={tr("eqSnapshotsTitle")}>
            <table className="w-full min-w-[38rem] border-collapse">
              <thead className="border-b border-line">
                <tr>
                  <Th className="text-right">{tr("eqSnapshotVersion")}</Th>
                  <Th>{tr("eqCreatedAt")}</Th>
                  <Th>{tr("eqHash")}</Th>
                  <Th className="text-right">{tr("eqContentsSamples")}</Th>
                  <Th className="text-right">{tr("eqContentsObservations")}</Th>
                  <Th className="text-right">{tr("eqContentsDerived")}</Th>
                </tr>
              </thead>
              <tbody>
                {bundle.datasetVersions.map((record) => (
                  <tr key={record.id} className="border-b border-line/60 last:border-0">
                    <Td className="whitespace-nowrap text-right font-mono text-xs">{record.version}</Td>
                    <Td className="whitespace-nowrap font-mono text-xs text-muted">{formatTimestamp(record.createdAt)}</Td>
                    <Td className="whitespace-nowrap font-mono text-[11px] text-muted">{record.contentHash}</Td>
                    <Td className="text-right font-mono text-xs">{record.sampleCount}</Td>
                    <Td className="text-right font-mono text-xs">{record.observationCount}</Td>
                    <Td className="text-right font-mono text-xs">{record.derivedValueCount}</Td>
                  </tr>
                ))}
              </tbody>
            </table>
          </ScrollArea>
        </div>
      )}

      <div role="status" aria-live="polite" className="mt-3">
        {message ? <Note tone={message.tone === "ok" ? "ok" : "error"}>{message.text}</Note> : null}
      </div>
      <div className="mt-3">
        <Note tone="warn">{tr("eqSnapshotRestorePoint")}</Note>
      </div>
    </SectionCard>
  );
}
