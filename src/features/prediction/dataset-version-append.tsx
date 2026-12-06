"use client";

import { useRef, useState } from "react";
import { Upload } from "lucide-react";
import type { Locale } from "@/lib/i18n";
import { Badge, Button, Card, Field, Select } from "@/components/ui";
import { parseCsv } from "@/lib/nutrition/csv";
import { appendDatasetVersion } from "@/lib/prediction/dataset-versions";
import { OBSERVATION_FIELDS, parseCsvObservations, parseJsonObservations, suggestMapping } from "@/lib/prediction/import";
import type { DatasetMetadata, Observation } from "@/lib/prediction/schema";

type FileKind = "csv" | "json" | null;

export function DatasetVersionAppend({ dataset, currentObservations, locale: _locale, onDone }: { dataset: DatasetMetadata; currentObservations: Observation[]; locale: Locale; onDone: () => Promise<void> }) {
  const inputRef = useRef<HTMLInputElement | null>(null);
  const [kind, setKind] = useState<FileKind>(null);
  const [fileName, setFileName] = useState("");
  const [text, setText] = useState("");
  const [headers, setHeaders] = useState<string[]>([]);
  const [mapping, setMapping] = useState<Record<string, string>>({});
  const [synthetic, setSynthetic] = useState(dataset.isSynthetic);
  const [preview, setPreview] = useState<Observation[]>([]);
  const [errors, setErrors] = useState<string[]>([]);
  const [warnings, setWarnings] = useState<string[]>([]);
  const [busy, setBusy] = useState(false);
  const id = dataset.datasetId;

  async function inspect(file: File) {
    setErrors([]); setWarnings([]); setPreview([]); setText(""); setFileName(file.name); setKind(null);
    if (file.size > 5_000_000) { setErrors(["File is larger than 5 MB."]); return; }
    const body = await file.text();
    if (file.name.toLowerCase().endsWith(".json")) {
      setKind("json"); setText(body);
      const parsed = parseJsonObservations({ text: body, datasetId: id, datasetVersion: dataset.currentVersion + 1, isSynthetic: synthetic, sourceName: dataset.sourceName, sourceUrl: dataset.sourceUrl });
      setPreview(parsed.observations); setErrors(parsed.errors); setWarnings(parsed.warnings);
      return;
    }
    if (!file.name.toLowerCase().endsWith(".csv")) { setErrors(["Unsupported file type. Use CSV or JSON."]); return; }
    try {
      const table = parseCsv(body, { maxRows: 10_001, maxColumns: 80, maxCellLength: 4_000 });
      setKind("csv"); setText(body); setHeaders(table.header); setMapping(suggestMapping(table.header));
    } catch (error) {
      setErrors([error instanceof Error ? error.message : "CSV could not be parsed."]);
    }
  }

  function validate() {
    setErrors([]); setWarnings([]); setPreview([]);
    if (!kind) { setErrors(["Choose a CSV or JSON file first."]); return; }
    const parsed = kind === "csv"
      ? parseCsvObservations({ text, mapping, datasetId: id, datasetVersion: dataset.currentVersion + 1, isSynthetic: synthetic, sourceName: dataset.sourceName, sourceUrl: dataset.sourceUrl })
      : parseJsonObservations({ text, datasetId: id, datasetVersion: dataset.currentVersion + 1, isSynthetic: synthetic, sourceName: dataset.sourceName, sourceUrl: dataset.sourceUrl });
    setErrors(parsed.errors); setWarnings(parsed.warnings); setPreview(parsed.observations);
  }

  async function commit() {
    if (preview.length === 0) { validate(); return; }
    setBusy(true); setErrors([]);
    try {
      await appendDatasetVersion({ dataset, currentObservations, newObservations: preview, format: kind ?? "json", fileName: fileName || null });
      setPreview([]); setFileName(""); setText(""); setKind(null); setHeaders([]);
      if (inputRef.current) inputRef.current.value = "";
      await onDone();
    } catch (error) {
      setErrors([error instanceof Error ? error.message : "Dataset version could not be appended."]);
    } finally { setBusy(false); }
  }

  const required = OBSERVATION_FIELDS.filter((field) => field.required);
  const optional = OBSERVATION_FIELDS.filter((field) => !field.required);

  return (
    <Card className="mt-4 p-5">
      <div className="flex flex-wrap items-center gap-2">
        <h2 className="text-sm font-semibold uppercase tracking-wider text-muted">Append immutable version</h2>
        <Badge>v{dataset.currentVersion + 1}</Badge>
      </div>
      <p className="mt-2 text-xs leading-relaxed text-muted">A new version copies the {currentObservations.length} existing observations and appends validated rows. Previous versions and model artifacts are never rewritten. Duplicate observation IDs are rejected.</p>
      <div className="mt-4 grid gap-3 sm:grid-cols-2">
        <Field label="CSV or JSON file" htmlFor="dva-file">
          <input ref={inputRef} id="dva-file" type="file" accept=".csv,.json,text/csv,application/json" className="block w-full text-sm" onChange={(event) => { const file = event.target.files?.[0]; if (file) void inspect(file); }} />
        </Field>
        <label className="flex items-center gap-2 self-end pb-2 text-sm"><input type="checkbox" className="h-4 w-4" checked={synthetic} onChange={(event) => setSynthetic(event.target.checked)} /> Mark appended rows as synthetic</label>
      </div>
      {kind === "csv" ? (
        <details className="mt-4">
          <summary className="cursor-pointer text-sm text-muted">Column mapping</summary>
          <div className="mt-3 grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
            {[...required, ...optional].map((field) => (
              <Field key={field.key} label={`${field.label}${field.required ? " *" : ""}`} htmlFor={`dva-map-${field.key}`}>
                <Select id={`dva-map-${field.key}`} value={mapping[field.key] ?? ""} onChange={(event) => setMapping({ ...mapping, [field.key]: event.target.value })}>
                  <option value="">—</option>
                  {headers.map((header) => <option key={header} value={header}>{header}</option>)}
                </Select>
              </Field>
            ))}
          </div>
        </details>
      ) : null}
      <div className="mt-4 flex flex-wrap items-center gap-2">
        <Button variant="outline" onClick={validate} disabled={!kind}>{fileName ? `Validate ${fileName}` : "Validate file"}</Button>
        <Button onClick={() => void commit()} disabled={busy || preview.length === 0}><Upload className="h-4 w-4" aria-hidden /> {busy ? "Appending…" : `Append ${preview.length || ""} rows as v${dataset.currentVersion + 1}`}</Button>
      </div>
      {preview.length > 0 ? <p className="mt-3 text-xs text-muted">{preview.length} valid new rows; {warnings.length} warnings. Existing {currentObservations.length} rows will be carried forward; total {currentObservations.length + preview.length}.</p> : null}
      {errors.length > 0 ? <ul role="alert" className="mt-3 list-disc space-y-1 pl-5 text-xs text-red-700 dark:text-red-300">{errors.slice(0, 12).map((error) => <li key={error}>{error}</li>)}</ul> : null}
      {warnings.length > 0 ? <ul className="mt-3 list-disc space-y-1 pl-5 text-xs text-amber-700 dark:text-amber-300">{warnings.slice(0, 8).map((warning) => <li key={warning}>{warning}</li>)}</ul> : null}
    </Card>
  );
}
