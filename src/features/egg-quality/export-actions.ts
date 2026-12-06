import { recordExport } from "@/lib/egg-quality/db";
import { EGG_QUALITY_SCHEMA_VERSION, type ExportRecord } from "@/lib/egg-quality/schema";
import { newId, nowIso } from "./format";

/**
 * Export plumbing shared by the workspace panels (A7, A14).
 *
 * Three rules hold here:
 *
 * 1. **A file name is built from a fixed vocabulary and a clock, never from user
 *    text.** A project name or a sample label can carry a path separator, a
 *    control character or a reserved device name; the fixed stem cannot.
 * 2. **A download is a Blob and one anchor click**, the same pattern the other
 *    products use. Nothing leaves the browser.
 * 3. **Every completed download is recorded** through `recordExport`, so the
 *    history lists what was actually handed to the user rather than what the
 *    screen offered.
 */

/** Format vocabulary of the `exports` store; the same union the schema uses. */
export type ExportFormat = ExportRecord["format"];

/** Fixed file-name vocabulary. One member per serializer in `export.ts`. */
export type ExportFileKind =
  | "measurements"
  | "derived-values"
  | "statistics"
  | "treatment-summaries"
  | "analysis";

export const CSV_MIME = "text/csv;charset=utf-8";
export const JSON_MIME = "application/json;charset=utf-8";

/**
 * `unggaslabs-egg-quality-<kind>-<yyyymmdd-hhmm>` in UTC.
 *
 * The timestamp keeps two exports of the same table apart without asking the
 * user for a name, and a UTC stamp sorts with the recorded export time.
 */
export function exportFileStem(kind: ExportFileKind, at: string = nowIso()): string {
  const day = at.slice(0, 10).replaceAll("-", "");
  const clock = at.slice(11, 16).replaceAll(":", "");
  return `unggaslabs-egg-quality-${kind}-${day}-${clock}`;
}

/** Hands one text file to the browser. Synchronous: the anchor click is the download. */
export function downloadTextFile(fileName: string, text: string, mime: string): void {
  const blob = new Blob([text], { type: mime });
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement("a");
  anchor.href = url;
  anchor.download = fileName;
  anchor.rel = "noopener";
  anchor.click();
  URL.revokeObjectURL(url);
}

/**
 * Count of data records in a CSV document, header excluded.
 *
 * Counting line breaks would be wrong: a quoted cell (a note, a citation) may
 * contain one. The scan tracks quoting and doubled quotes, which is the whole of
 * the CSV dialect `csv-safety` emits.
 */
export function countCsvRecords(text: string): number {
  if (text.length === 0) return 0;
  let records = 0;
  let quoted = false;
  for (let index = 0; index < text.length; index += 1) {
    const char = text[index];
    if (char === '"') {
      if (quoted && text[index + 1] === '"') {
        index += 1;
        continue;
      }
      quoted = !quoted;
      continue;
    }
    if (char === "\n" && !quoted) records += 1;
  }
  if (!text.endsWith("\n")) records += 1;
  return Math.max(0, records - 1);
}

/**
 * Writes one row into the `exports` store.
 *
 * The record carries the file name, the data row count and the dataset version
 * in force at the time, so a file found later can be matched to the state it
 * describes. `datasetVersion` is nullable in the store because a whole-database
 * backup spans every version; a project export always has one.
 */
export async function recordExportHistory(input: {
  readonly projectId: string;
  readonly format: ExportFormat;
  readonly fileName: string;
  readonly rowCount: number;
  readonly datasetVersion: number | null;
}): Promise<ExportRecord> {
  return recordExport({
    schemaVersion: EGG_QUALITY_SCHEMA_VERSION,
    id: newId("export"),
    projectId: input.projectId,
    createdAt: nowIso(),
    format: input.format,
    fileName: input.fileName.slice(0, 240),
    rowCount: input.rowCount,
    datasetVersion: input.datasetVersion,
  });
}
