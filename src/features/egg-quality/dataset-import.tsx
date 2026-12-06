"use client";

import { useMemo, useState } from "react";
import { Button, Select } from "@/components/ui";
import { applyImport, type ImportApplyResult } from "@/lib/egg-quality/db";
import { MAX_IMPORT_FILE_BYTES } from "@/lib/egg-quality/constants";
import type { ImportRowInput, ImportRowIssue, ImportRowPolicy } from "@/lib/egg-quality/import-store";
import {
  MEASUREMENT_FIELDS,
  MEASUREMENT_FIELD_KEYS,
  type MeasurementFieldKey,
  type ObservationType,
} from "@/lib/egg-quality/schema";
import type { Locale } from "@/lib/i18n";
import { canonicalUnitOf, fieldLabel, formatUnit, nowIso, translate } from "./format";
import { parseImportText, previewImport, suggestMapping, templateCsv, type ImportTable, type PreviewResult } from "./import";
import type { ProjectBundle } from "./data";
import { EmptyState, Note, ScrollArea, Td, Th } from "./ui";

/**
 * Import view (acceptance A7).
 *
 * Reading, mapping and previewing stay on this screen; writing is one call to
 * `applyImport`, which plans the whole file and writes it in a single
 * transaction. Three consequences the interface must not hide:
 *
 * 1. A row error under the default policy rejects the file — the panel says so
 *    before the write, then lists every row the planner refused.
 * 2. Blank is missing, never zero, and the preview renders it as blank.
 * 3. Resource limits (file bytes, row count) are the planner's own codes and are
 *    shown as the planner words them, not paraphrased into "something failed".
 */

const MAX_BYTES = MAX_IMPORT_FILE_BYTES; // single source of truth: src/lib/egg-quality/constants.ts

function normalizedHeader(header: string): string {
  return header.trim().toLowerCase().replace(/[^a-z0-9]/g, "");
}

function detectColumn(headers: readonly string[], candidates: readonly string[]): number | null {
  const normalized = headers.map(normalizedHeader);
  for (const candidate of candidates) {
    const index = normalized.indexOf(candidate);
    if (index >= 0) return index;
  }
  return null;
}

function parseObservationType(raw: string | undefined): ObservationType | undefined {
  const value = (raw ?? "").trim().toLowerCase();
  if (value === "individual" || value === "aggregate" || value === "synthetic") return value;
  return undefined;
}

function parseAggregateSize(raw: string | undefined): number | null {
  const value = (raw ?? "").trim();
  if (value.length === 0) return null;
  const parsed = Number(value);
  return Number.isInteger(parsed) && parsed > 0 ? parsed : null;
}

/** Deterministic id stem for one import: same file and version give the same observation ids. */
function importPrefixFor(fileName: string, datasetVersion: number): string {
  const slug = fileName
    .replace(/\.[a-z0-9]+$/i, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 40);
  return `${slug.length > 0 ? slug : "import"}-v${datasetVersion}`;
}

export function DatasetImport({
  locale,
  bundle,
  onChanged,
}: {
  locale: Locale;
  bundle: ProjectBundle;
  onChanged: () => Promise<void>;
}) {
  const tr = translate(locale);
  const [table, setTable] = useState<ImportTable | null>(null);
  const [mapping, setMapping] = useState<readonly (MeasurementFieldKey | null)[]>([]);
  const [sampleColumn, setSampleColumn] = useState<number | null>(null);
  const [typeColumn, setTypeColumn] = useState<number | null>(null);
  const [aggregateColumn, setAggregateColumn] = useState<number | null>(null);
  const [preview, setPreview] = useState<PreviewResult | null>(null);
  const [fileName, setFileName] = useState("");
  const [fileBytes, setFileBytes] = useState(0);
  const [policy, setPolicy] = useState<ImportRowPolicy>("reject-import");
  const [confirming, setConfirming] = useState(false);
  const [applying, setApplying] = useState(false);
  const [result, setResult] = useState<ImportApplyResult | null>(null);
  const [message, setMessage] = useState<{ readonly tone: "ok" | "error"; readonly text: string } | null>(null);

  const nextVersion = useMemo(
    () => bundle.datasetVersions.reduce((highest, record) => Math.max(highest, record.version), 0) + 1,
    [bundle.datasetVersions],
  );

  const rows = useMemo<readonly ImportRowInput[]>(() => {
    if (!table || sampleColumn === null) return [];
    return table.rows.map((row, index) => ({
      rowNumber: index + 1,
      sampleLabel: (row[sampleColumn] ?? "").trim(),
      observationType: typeColumn === null ? undefined : parseObservationType(row[typeColumn]),
      aggregateSampleSize: aggregateColumn === null ? null : parseAggregateSize(row[aggregateColumn]),
      cells: mapping.reduce<Partial<Record<MeasurementFieldKey, string>>>((cells, field, column) => {
        if (field === null) return cells;
        cells[field] = row[column] ?? "";
        return cells;
      }, {}),
    }));
  }, [table, sampleColumn, typeColumn, aggregateColumn, mapping]);

  const duplicateRows = useMemo(() => {
    const seen = new Map<string, number>();
    const duplicates: number[] = [];
    for (const row of rows) {
      const key = `${row.sampleLabel}::${MEASUREMENT_FIELD_KEYS.map((field) => row.cells[field] ?? "").join("|")}`;
      const first = seen.get(key);
      if (first === undefined) {
        seen.set(key, row.rowNumber);
        continue;
      }
      duplicates.push(row.rowNumber);
    }
    return duplicates;
  }, [rows]);

  async function read(file: File) {
    setMessage(null);
    setPreview(null);
    setResult(null);
    setConfirming(false);
    setTable(null);
    setFileName(file.name);
    setFileBytes(file.size);
    try {
      if (file.size > MAX_BYTES) throw new Error(tr("eqFileTooLarge"));
      const outcome = parseImportText(file.name, await file.text());
      if (outcome.status === "error") throw new Error(outcome.message);
      setTable(outcome.table);
      setMapping(suggestMapping(outcome.table.headers));
      setSampleColumn(detectColumn(outcome.table.headers, ["samplelabel", "sample", "sampleid"]));
      setTypeColumn(detectColumn(outcome.table.headers, ["observationtype", "type"]));
      setAggregateColumn(detectColumn(outcome.table.headers, ["aggregatesamplesize", "aggregatesize", "groupsize"]));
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

  async function write() {
    if (!table || sampleColumn === null) return;
    setApplying(true);
    setMessage(null);
    setResult(null);
    try {
      const outcome = await applyImport({
        projectId: bundle.project.id,
        datasetVersion: nextVersion,
        format: table.format,
        fileName: fileName.length > 0 ? fileName.slice(0, 240) : null,
        createdAt: nowIso(),
        fileBytes,
        observationIdPrefix: importPrefixFor(fileName, nextVersion),
        rows,
        policy,
      });
      setResult(outcome);
      setConfirming(false);
      if (outcome.status === "applied") {
        setMessage({
          tone: "ok",
          text: `${tr("eqImportApplied")}: ${outcome.rowCount} · ${tr("eqSnapshotVersion")} ${outcome.datasetVersion.version}`,
        });
        await onChanged();
      } else {
        setMessage({ tone: "error", text: `${outcome.code}: ${outcome.message}` });
      }
    } catch (error) {
      setMessage({ tone: "error", text: error instanceof Error ? error.message : tr("eqLoadError") });
    } finally {
      setApplying(false);
    }
  }

  const issueList = (issues: readonly ImportRowIssue[]) => (
    <ul className="mt-1 space-y-1 text-xs leading-relaxed">
      {issues.slice(0, 50).map((issue) => (
        <li key={`${issue.rowNumber}-${issue.code}-${issue.field ?? "row"}`} className="font-mono">
          {`#${issue.rowNumber}${issue.field ? ` · ${fieldLabel(locale, issue.field)}` : ""} · ${issue.code} · ${issue.message}`}
        </li>
      ))}
    </ul>
  );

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
        <p className="mt-3 text-xs leading-relaxed text-muted">{tr("eqImportAtomic")}</p>
      </div>

      {table ? (
        <div className="rounded-md border border-line p-3">
          <h3 className="text-sm font-semibold text-foreground">{tr("eqColumnMapping")}</h3>
          <p className="mt-1 text-xs text-muted">
            {`${tr("eqDetectedColumns")}: ${table.headers.length} · ${tr("eqRow")}: ${table.rows.length}`}
          </p>

          <div className="mt-3 grid gap-3 sm:grid-cols-3">
            <div className="min-w-0">
              <label htmlFor="eq-import-sample" className="block text-xs font-medium text-foreground">
                {tr("eqSampleLabel")}
              </label>
              <Select
                id="eq-import-sample"
                className="mt-1"
                value={sampleColumn === null ? "" : String(sampleColumn)}
                onChange={(event) =>
                  setSampleColumn(event.target.value.length === 0 ? null : Number(event.target.value))
                }
              >
                <option value="">{tr("eqIgnoreColumn")}</option>
                {table.headers.map((header, column) => (
                  <option key={`sample-${header}:${column}`} value={column}>
                    {header.length > 0 ? header : `#${column + 1}`}
                  </option>
                ))}
              </Select>
            </div>
            <div className="min-w-0">
              <label htmlFor="eq-import-type" className="block text-xs font-medium text-foreground">
                {tr("eqObservationType")}
              </label>
              <Select
                id="eq-import-type"
                className="mt-1"
                value={typeColumn === null ? "" : String(typeColumn)}
                onChange={(event) => setTypeColumn(event.target.value.length === 0 ? null : Number(event.target.value))}
              >
                <option value="">{tr("eqIgnoreColumn")}</option>
                {table.headers.map((header, column) => (
                  <option key={`type-${header}:${column}`} value={column}>
                    {header.length > 0 ? header : `#${column + 1}`}
                  </option>
                ))}
              </Select>
            </div>
            <div className="min-w-0">
              <label htmlFor="eq-import-aggregate" className="block text-xs font-medium text-foreground">
                {`${tr("eqAggregateSize")} (${tr("eqAggregate")})`}
              </label>
              <Select
                id="eq-import-aggregate"
                className="mt-1"
                value={aggregateColumn === null ? "" : String(aggregateColumn)}
                onChange={(event) =>
                  setAggregateColumn(event.target.value.length === 0 ? null : Number(event.target.value))
                }
              >
                <option value="">{tr("eqIgnoreColumn")}</option>
                {table.headers.map((header, column) => (
                  <option key={`aggregate-${header}:${column}`} value={column}>
                    {header.length > 0 ? header : `#${column + 1}`}
                  </option>
                ))}
              </Select>
            </div>
          </div>

          {sampleColumn === null ? (
            <p className="mt-2 text-xs leading-relaxed text-amber-800 dark:text-amber-200">{tr("eqImportNeedsSample")}</p>
          ) : null}

          <h4 className="mt-4 text-xs font-semibold uppercase tracking-wide text-muted">{tr("eqMeasurementsRecorded")}</h4>
          <div className="mt-2 grid gap-2 sm:grid-cols-2 lg:grid-cols-3">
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

          <div className="mt-4 rounded-md border border-line p-3">
            <h4 className="text-sm font-semibold text-foreground">{tr("eqApplyImport")}</h4>
            <dl className="mt-2 grid gap-x-6 gap-y-2 text-xs sm:grid-cols-3">
              <div>
                <dt className="text-muted">{tr("eqSnapshotVersion")}</dt>
                <dd className="font-mono text-foreground">{nextVersion}</dd>
              </div>
              <div>
                <dt className="text-muted">{tr("eqRow")}</dt>
                <dd className="font-mono text-foreground">{rows.length}</dd>
              </div>
              <div>
                <dt className="text-muted">{tr("eqImportDuplicates")}</dt>
                <dd className="font-mono text-foreground">{duplicateRows.length}</dd>
              </div>
            </dl>
            {duplicateRows.length > 0 ? (
              <p className="mt-2 text-xs leading-relaxed text-amber-800 dark:text-amber-200">
                {`${tr("eqImportDuplicateRows")}: ${duplicateRows.slice(0, 20).join(", ")}`}
              </p>
            ) : null}
            <div className="mt-3 grid gap-3 sm:grid-cols-2">
              <div className="min-w-0">
                <label htmlFor="eq-import-policy" className="block text-xs font-medium text-foreground">
                  {tr("eqImportPolicy")}
                </label>
                <Select
                  id="eq-import-policy"
                  className="mt-1"
                  value={policy}
                  onChange={(event) =>
                    setPolicy(event.target.value === "skip-invalid" ? "skip-invalid" : "reject-import")
                  }
                >
                  <option value="reject-import">{tr("eqImportPolicyReject")}</option>
                  <option value="skip-invalid">{tr("eqImportPolicySkip")}</option>
                </Select>
              </div>
              <div className="flex flex-wrap items-end gap-2">
                {confirming ? (
                  <>
                    <Button onClick={() => void write()} disabled={applying || sampleColumn === null}>
                      {applying ? tr("eqComputing") : tr("eqImportConfirmYes")}
                    </Button>
                    <Button variant="ghost" onClick={() => setConfirming(false)} disabled={applying}>
                      {tr("eqCancel")}
                    </Button>
                  </>
                ) : (
                  <Button onClick={() => setConfirming(true)} disabled={applying || sampleColumn === null || rows.length === 0}>
                    {tr("eqApplyImport")}
                  </Button>
                )}
              </div>
            </div>
            {confirming ? (
              <p className="mt-2 text-xs leading-relaxed text-foreground">{tr("eqImportConfirm")}</p>
            ) : null}
          </div>
        </div>
      ) : null}

      {result !== null ? (
        <div className="rounded-md border border-line p-3">
          <h3 className="text-sm font-semibold text-foreground">
            {result.status === "applied"
              ? `${tr("eqImportApplied")} · ${result.rowCount}`
              : `${tr("eqRejected")} · ${result.code}`}
          </h3>
          {result.status === "applied" ? (
            <div className="mt-2 space-y-2">
              <dl className="grid gap-x-6 gap-y-2 text-xs sm:grid-cols-3">
                <div>
                  <dt className="text-muted">{tr("eqSnapshotVersion")}</dt>
                  <dd className="font-mono text-foreground">
                    {`${result.datasetVersion.version} · ${result.datasetVersion.contentHash}`}
                  </dd>
                </div>
                <div>
                  <dt className="text-muted">{tr("eqImportDuplicates")}</dt>
                  <dd className="font-mono text-foreground">{result.skipped.length}</dd>
                </div>
                <div>
                  <dt className="text-muted">{tr("eqUnusual")}</dt>
                  <dd className="font-mono text-foreground">{result.warnings.length}</dd>
                </div>
              </dl>
              {result.skipped.length > 0 ? (
                <div className="rounded-md border border-amber-500/40 bg-amber-500/10 px-3 py-2 text-amber-800 dark:text-amber-200">
                  <p className="text-xs font-medium">{`${tr("eqImportSkippedRows")}`}</p>
                  {issueList(result.skipped)}
                </div>
              ) : null}
              {result.warnings.length > 0 ? (
                <div className="rounded-md border border-amber-500/40 bg-amber-500/10 px-3 py-2 text-amber-800 dark:text-amber-200">
                  <p className="text-xs font-medium">{`${tr("eqUnusual")}`}</p>
                  {issueList(result.warnings)}
                </div>
              ) : null}
            </div>
          ) : (
            <div className="mt-2">
              <p className="text-xs leading-relaxed text-red-700 dark:text-red-300">{result.message}</p>
              {result.errors.length > 0 ? (
                <div className="mt-2 rounded-md border border-red-500/40 bg-red-500/10 px-3 py-2 text-red-700 dark:text-red-300">
                  <p className="text-xs font-medium">
                    {result.code === "file-too-large" || result.code === "too-many-rows"
                      ? tr("eqImportResourceLimit")
                      : tr("eqImportRowErrors")}
                  </p>
                  {issueList(result.errors)}
                </div>
              ) : null}
            </div>
          )}
        </div>
      ) : null}
    </div>
  );
}
