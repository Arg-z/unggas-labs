"use client";

import { useState } from "react";
import { Button, Select } from "@/components/ui";
import { MEASUREMENT_FIELDS, MEASUREMENT_FIELD_KEYS, type MeasurementFieldKey } from "@/lib/egg-quality/schema";
import type { Locale } from "@/lib/i18n";
import { canonicalUnitOf, fieldLabel, formatUnit, translate } from "./format";
import { parseImportText, previewImport, suggestMapping, templateCsv, type ImportTable, type PreviewResult } from "./import";
import { EmptyState, Note, ScrollArea, Td, Th } from "./ui";

/**
 * Import view shell. It reads a file in the browser, maps columns to registry
 * measurement fields and previews every row through the same validator the
 * entry grid uses. Writing rows into the store is deliberately not wired in
 * this checkpoint: the visible note says so, so no control claims a behaviour
 * it does not have.
 */

const MAX_BYTES = 5_000_000;

export function DatasetImport({ locale }: { locale: Locale }) {
  const tr = translate(locale);
  const [table, setTable] = useState<ImportTable | null>(null);
  const [mapping, setMapping] = useState<readonly (MeasurementFieldKey | null)[]>([]);
  const [preview, setPreview] = useState<PreviewResult | null>(null);
  const [fileName, setFileName] = useState("");
  const [message, setMessage] = useState<{ readonly tone: "ok" | "error"; readonly text: string } | null>(null);

  async function read(file: File) {
    setMessage(null);
    setPreview(null);
    setTable(null);
    setFileName(file.name);
    try {
      if (file.size > MAX_BYTES) throw new Error(tr("eqFileTooLarge"));
      const outcome = parseImportText(file.name, await file.text());
      if (outcome.status === "error") throw new Error(outcome.message);
      setTable(outcome.table);
      setMapping(suggestMapping(outcome.table.headers));
    } catch (error) {
      setMessage({ tone: "error", text: error instanceof Error ? error.message : tr("eqUnsupportedFormat") });
    }
  }

  function validate() {
    if (!table) return;
    if (mapping.every((field) => field === null)) {
      setPreview(null);
      setMessage({ tone: "error", text: tr("eqUnmapped") });
      return;
    }
    setMessage(null);
    setPreview(previewImport(table, mapping));
  }

  function downloadTemplate() {
    const blob = new Blob([templateCsv()], { type: "text/csv;charset=utf-8" });
    const url = URL.createObjectURL(blob);
    const anchor = document.createElement("a");
    anchor.href = url;
    anchor.download = "unggaslabs-egg-quality-template.csv";
    anchor.click();
    URL.revokeObjectURL(url);
  }

  return (
    <div className="space-y-4">
      <div className="rounded-md border border-line p-3">
        <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
          <div className="min-w-0">
            <label htmlFor="eq-import-file" className="block text-sm font-medium text-foreground">
              {tr("eqChooseFile")}
            </label>
            <input
              id="eq-import-file"
              type="file"
              accept=".csv,.json,text/csv,application/json"
              className="mt-1.5 block min-h-11 w-full min-w-0 text-sm text-foreground"
              onChange={(event) => {
                const file = event.target.files?.[0];
                if (file) void read(file);
              }}
            />
            <p className="mt-1 text-xs text-muted">{fileName.length > 0 ? fileName : tr("eqNoFile")}</p>
          </div>
          <div className="flex flex-wrap gap-2">
            <Button variant="outline" onClick={downloadTemplate}>
              {tr("eqTemplate")}
            </Button>
            <Button onClick={validate} disabled={!table}>
              {tr("eqValidatePreview")}
            </Button>
          </div>
        </div>
        <p className="mt-3 text-xs leading-relaxed text-amber-800 dark:text-amber-200">{tr("eqPreviewOnlyNote")}</p>
      </div>

      {table ? (
        <div className="rounded-md border border-line p-3">
          <h3 className="text-sm font-semibold text-foreground">{tr("eqColumnMapping")}</h3>
          <p className="mt-1 text-xs text-muted">
            {`${tr("eqDetectedColumns")}: ${table.headers.length} · ${table.rows.length}`}
          </p>
          <div className="mt-3 grid gap-2 sm:grid-cols-2 lg:grid-cols-3">
            {table.headers.map((header, column) => (
              <div key={`${header}:${column}`} className="min-w-0">
                <label htmlFor={`eq-map-${column}`} className="block truncate text-xs font-medium text-foreground" title={header}>
                  {header.length > 0 ? header : `#${column + 1}`}
                </label>
                <Select
                  id={`eq-map-${column}`}
                  className="mt-1"
                  value={mapping[column] ?? ""}
                  onChange={(event) => {
                    const chosen = event.target.value;
                    const field = chosen.length === 0 ? null : (chosen as MeasurementFieldKey);
                    setMapping((current) =>
                      current.map((entry, index) => {
                        if (index === column) return field;
                        return field !== null && entry === field ? null : entry;
                      }),
                    );
                  }}
                >
                  <option value="">{tr("eqIgnoreColumn")}</option>
                  {MEASUREMENT_FIELD_KEYS.map((field) => (
                    <option key={field} value={field}>
                      {`${fieldLabel(locale, field)} (${formatUnit(canonicalUnitOf(field))})`}
                    </option>
                  ))}
                </Select>
              </div>
            ))}
          </div>
        </div>
      ) : null}

      <div role="status" aria-live="polite">
        {message ? <Note tone={message.tone === "ok" ? "ok" : "error"}>{message.text}</Note> : null}
      </div>

      {preview ? (
        <div className="rounded-md border border-line p-3">
          <div className="flex flex-wrap items-baseline justify-between gap-2">
            <h3 className="text-sm font-semibold text-foreground">{tr("eqPreview")}</h3>
            <p className="font-mono text-xs text-muted">
              {`${preview.validRows} ${tr("eqRowsValid")} · ${preview.rejectedRows} ${tr("eqRowsRejected")}`}
            </p>
          </div>
          {preview.rows.length === 0 ? (
            <div className="mt-3">
              <EmptyState>{tr("eqNoData")}</EmptyState>
            </div>
          ) : (
            <div className="mt-3">
              <ScrollArea label={tr("eqPreview")}>
                <table className="w-full min-w-[40rem] border-collapse">
                  <thead className="border-b border-line">
                    <tr>
                      <Th>{tr("eqRow")}</Th>
                      {preview.mappedFields.map((field) => (
                        <Th key={field}>
                          {`${fieldLabel(locale, field)} (${formatUnit(canonicalUnitOf(field))})`}
                        </Th>
                      ))}
                      <Th>{tr("eqRowErrors")}</Th>
                    </tr>
                  </thead>
                  <tbody>
                    {preview.rows.slice(0, 200).map((row) => (
                      <tr key={row.number} className="border-b border-line/60 last:border-0">
                        <Td className="font-mono text-xs">{row.number}</Td>
                        {row.cells.map((cell) => (
                          <Td
                            key={`${row.number}:${cell.field}`}
                            className={`font-mono text-xs ${
                              cell.status === "rejected"
                                ? "text-red-700 dark:text-red-300"
                                : cell.status === "missing"
                                  ? "text-muted"
                                  : "text-foreground"
                            }`}
                          >
                            {cell.status === "missing" ? (
                              <span className="sr-only">{tr("eqMissingIsNotZero")}</span>
                            ) : cell.status === "rejected" ? (
                              cell.raw
                            ) : (
                              cell.canonical
                            )}
                          </Td>
                        ))}
                        <Td className="max-w-[18rem] text-xs leading-relaxed text-muted">
                          {row.cells
                            .filter((cell) => cell.status === "rejected")
                            .map((cell) => `${fieldLabel(locale, cell.field)}: ${cell.message ?? ""}`)
                            .join(" ")}
                        </Td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </ScrollArea>
            </div>
          )}
          {preview.mappedFields.some((field) => MEASUREMENT_FIELDS[field].multiReading) ? (
            <p className="mt-2 text-xs leading-relaxed text-muted">{tr("eqProtocolThicknessSitesHint")}</p>
          ) : null}
        </div>
      ) : null}
    </div>
  );
}
