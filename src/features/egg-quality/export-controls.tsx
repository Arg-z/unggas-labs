"use client";

import { useEffect, useState } from "react";
import { Button } from "@/components/ui";
import type { ExportRecord } from "@/lib/egg-quality/schema";
import type { Locale } from "@/lib/i18n";
import { loadProjectExports } from "./data";
import { downloadTextFile, recordExportHistory, type ExportFormat } from "./export-actions";
import { formatNumber, formatTimestamp, translate } from "./format";
import { EmptyState, Note, ScrollArea, Td, Th } from "./ui";

/**
 * Export controls (A7, A14).
 *
 * The serializers live in `src/lib/egg-quality/export.ts`; these components own
 * only the three things a browser adds to them: the download, the record in the
 * `exports` store, and the state that says what happened.
 *
 * The rule the panels must not break: a button that cannot produce a file is
 * disabled **and says why in text**. A title-only tooltip would hide the reason
 * from a keyboard and touch user, so the reason is a line under the row.
 */

export interface ExportRequest {
  /** Fixed stem plus extension; never contains user text. */
  readonly fileName: string;
  readonly text: string;
  /** Data rows in the file, for the history record. */
  readonly rowCount: number;
  readonly format: ExportFormat;
  readonly mime: string;
}

export interface ExportAction {
  readonly id: string;
  readonly label: string;
  /** Null when the action can run; otherwise the sentence that explains the disabled state. */
  readonly disabledReason: string | null;
  readonly run: () => Promise<ExportRequest>;
}

type StatusMessage = { readonly tone: "ok" | "warn" | "error"; readonly text: string };

export function ExportActions({
  locale,
  projectId,
  datasetVersion,
  actions,
  onRecorded,
}: {
  locale: Locale;
  projectId: string;
  datasetVersion: number | null;
  actions: readonly ExportAction[];
  onRecorded?: () => void;
}) {
  const tr = translate(locale);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [message, setMessage] = useState<StatusMessage | null>(null);

  function describe(error: unknown): string {
    return error instanceof Error ? error.message : tr("eqLoadError");
  }

  async function run(action: ExportAction) {
    if (busyId !== null) return;
    setBusyId(action.id);
    setMessage(null);

    let request: ExportRequest;
    try {
      request = await action.run();
    } catch (error) {
      setMessage({ tone: "error", text: `${tr("eqExportFailed")}: ${describe(error)}` });
      setBusyId(null);
      return;
    }

    try {
      downloadTextFile(request.fileName, request.text, request.mime);
    } catch (error) {
      setMessage({ tone: "error", text: `${tr("eqExportFailed")}: ${describe(error)}` });
      setBusyId(null);
      return;
    }

    try {
      await recordExportHistory({
        projectId,
        format: request.format,
        fileName: request.fileName,
        rowCount: request.rowCount,
        datasetVersion,
      });
      setMessage({
        tone: "ok",
        text: `${tr("eqExportDone")}: ${request.fileName} · ${formatNumber(request.rowCount)} ${tr("eqExportRows")}`,
      });
      onRecorded?.();
    } catch (error) {
      setMessage({ tone: "warn", text: `${tr("eqExportRecordFailed")} ${describe(error)}` });
    } finally {
      setBusyId(null);
    }
  }

  const unavailable = actions.filter((action) => action.disabledReason !== null);

  return (
    <div className="min-w-0" aria-busy={busyId !== null}>
      <div className="flex flex-wrap gap-2">
        {actions.map((action) => (
          <Button
            key={action.id}
            variant="outline"
            onClick={() => void run(action)}
            disabled={busyId !== null || action.disabledReason !== null}
            aria-describedby={action.disabledReason ? `eq-export-reason-${action.id}` : undefined}
          >
            {busyId === action.id ? tr("eqExporting") : action.label}
          </Button>
        ))}
      </div>

      {unavailable.length > 0 ? (
        <ul className="mt-2 space-y-1 text-xs leading-relaxed text-muted">
          {unavailable.map((action) => (
            <li key={action.id} id={`eq-export-reason-${action.id}`}>
              <span className="font-medium text-foreground">{action.label}</span>
              {": "}
              {action.disabledReason}
            </li>
          ))}
        </ul>
      ) : null}

      <div role="status" aria-live="polite" className="mt-2">
        {message ? <Note tone={message.tone}>{message.text}</Note> : null}
      </div>
    </div>
  );
}

/**
 * Recorded exports for one project, newest first.
 *
 * Reads the `exports` store only. It shows what was written, so a failed record
 * is a missing line rather than a silent success; the component above says when
 * a record fails.
 */
export function ExportHistory({
  locale,
  projectId,
  reloadToken,
}: {
  locale: Locale;
  projectId: string;
  reloadToken: number;
}) {
  const tr = translate(locale);
  const [state, setState] = useState<
    | { readonly status: "loading" }
    | { readonly status: "error"; readonly message: string }
    | { readonly status: "ready"; readonly rows: readonly ExportRecord[] }
  >({ status: "loading" });

  useEffect(() => {
    let cancelled = false;
    void (async () => {
      try {
        const rows = await loadProjectExports(projectId);
        if (!cancelled) setState({ status: "ready", rows });
      } catch (error) {
        if (!cancelled) {
          setState({ status: "error", message: error instanceof Error ? error.message : "" });
        }
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [projectId, reloadToken]);

  if (state.status === "loading") {
    return <p className="mt-2 text-xs text-muted">{tr("eqLoading")}</p>;
  }
  if (state.status === "error") {
    return (
      <Note tone="error" className="mt-2">
        {`${tr("eqExportHistoryError")} ${state.message}`.trim()}
      </Note>
    );
  }
  if (state.rows.length === 0) {
    return (
      <div className="mt-2">
        <EmptyState>{tr("eqExportHistoryEmpty")}</EmptyState>
      </div>
    );
  }

  return (
    <div className="mt-2">
      <ScrollArea label={tr("eqExportHistory")}>
        <table className="w-full min-w-[32rem] border-collapse">
          <caption className="sr-only">{tr("eqExportHistory")}</caption>
          <thead className="border-b border-line">
            <tr>
              <Th>{tr("eqExportRecorded")}</Th>
              <Th>{tr("eqExportFormat")}</Th>
              <Th>{tr("eqExportFileName")}</Th>
              <Th className="text-right">{tr("eqExportRowCount")}</Th>
              <Th className="text-right">{tr("eqExportDatasetVersion")}</Th>
            </tr>
          </thead>
          <tbody>
            {state.rows.map((row) => (
              <tr key={row.id} className="border-b border-line/60 last:border-0">
                <Td className="whitespace-nowrap font-mono text-xs text-muted">{formatTimestamp(row.createdAt)}</Td>
                <Td className="whitespace-nowrap text-xs uppercase text-muted">{row.format}</Td>
                <Td className="break-all font-mono text-xs text-foreground">{row.fileName ?? ""}</Td>
                <Td className="whitespace-nowrap text-right font-mono text-xs">{formatNumber(row.rowCount)}</Td>
                <Td className="whitespace-nowrap text-right font-mono text-xs">
                  {row.datasetVersion === null ? "" : row.datasetVersion}
                </Td>
              </tr>
            ))}
          </tbody>
        </table>
      </ScrollArea>
    </div>
  );
}
