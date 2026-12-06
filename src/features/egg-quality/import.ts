import { csvRow } from "@/lib/csv-safety";
import { MEASUREMENT_FIELDS, type MeasurementFieldKey } from "@/lib/egg-quality/schema";
import { validateLocatedMeasurement, validateMeasurement } from "@/lib/egg-quality/validation";
import { canonicalUnitOf, formatNumber } from "./format";

/**
 * Import shell for Product 004 (A7 groundwork).
 *
 * Reading a file is deliberately separate from storing it: this module only
 * parses a table, maps columns to measurement fields and runs the same
 * validation the entry grid uses. No row is written, so a malformed row can
 * never be partially accepted. Serialization of the downloadable template goes
 * through `csv-safety`, so a formula-leading header cannot reach a spreadsheet
 * as an evaluated cell.
 */

export type ImportFormat = "csv" | "json";

export interface ImportTable {
  readonly format: ImportFormat;
  readonly headers: readonly string[];
  readonly rows: readonly (readonly string[])[];
}

export type ImportParseOutcome =
  | { readonly status: "ok"; readonly table: ImportTable }
  | { readonly status: "error"; readonly message: string };

const MAX_ROWS = 5000;

/** RFC 4180 reader: quoted cells, doubled quotes and embedded newlines. */
export function parseCsv(text: string): readonly (readonly string[])[] {
  const rows: string[][] = [];
  let row: string[] = [];
  let cell = "";
  let quoted = false;
  const normalized = text.replace(/^\uFEFF/, "").replace(/\r\n/g, "\n").replace(/\r/g, "\n");

  for (let index = 0; index < normalized.length; index += 1) {
    const character = normalized[index];
    if (quoted) {
      if (character === '"') {
        if (normalized[index + 1] === '"') {
          cell += '"';
          index += 1;
        } else {
          quoted = false;
        }
      } else {
        cell += character;
      }
      continue;
    }
    if (character === '"') {
      quoted = true;
      continue;
    }
    if (character === ",") {
      row.push(cell);
      cell = "";
      continue;
    }
    if (character === "\n") {
      row.push(cell);
      rows.push(row);
      row = [];
      cell = "";
      continue;
    }
    cell += character;
  }
  if (cell.length > 0 || row.length > 0) {
    row.push(cell);
    rows.push(row);
  }
  return rows.filter((line) => line.some((value) => value.trim().length > 0));
}

function jsonTable(value: unknown): ImportParseOutcome {
  if (!Array.isArray(value)) {
    return { status: "error", message: "A JSON import must be an array of objects." };
  }
  if (value.length === 0) {
    return { status: "error", message: "The JSON array is empty." };
  }
  const headers: string[] = [];
  const records: Record<string, unknown>[] = [];
  for (const entry of value) {
    if (typeof entry !== "object" || entry === null || Array.isArray(entry)) {
      return { status: "error", message: "Every JSON row must be an object." };
    }
    const record = entry as Record<string, unknown>;
    records.push(record);
    for (const key of Object.keys(record)) {
      if (!headers.includes(key)) headers.push(key);
    }
  }
  const rows = records.map((record) =>
    headers.map((header) => {
      const cell = record[header];
      if (cell === null || cell === undefined) return "";
      if (typeof cell === "object") return JSON.stringify(cell);
      return String(cell);
    }),
  );
  return { status: "ok", table: { format: "json", headers, rows } };
}

export function parseImportText(fileName: string, text: string): ImportParseOutcome {
  const lower = fileName.toLowerCase();
  if (lower.endsWith(".json")) {
    try {
      return jsonTable(JSON.parse(text) as unknown);
    } catch {
      return { status: "error", message: "The file is not valid JSON." };
    }
  }
  if (lower.endsWith(".csv") || lower.endsWith(".txt")) {
    const rows = parseCsv(text);
    if (rows.length < 2) return { status: "error", message: "A CSV import needs a header row and at least one data row." };
    if (rows.length - 1 > MAX_ROWS) return { status: "error", message: `A preview is limited to ${MAX_ROWS} data rows.` };
    return { status: "ok", table: { format: "csv", headers: rows[0].map((header) => header.trim()), rows: rows.slice(1) } };
  }
  return { status: "error", message: "Only CSV and JSON are read." };
}

const HEADER_ALIASES: Readonly<Record<MeasurementFieldKey, readonly string[]>> = {
  eggWeight: ["eggweight", "eggwt", "weight", "ew"],
  eggLength: ["egglength", "length", "el"],
  eggWidth: ["eggwidth", "width", "ewwidth"],
  eggVolume: ["eggvolume", "volume", "ev"],
  albumenWeight: ["albumenweight", "albwt", "albumenwt"],
  albumenHeight: ["albumenheight", "albheight", "ah"],
  albumenLength: ["albumenlength", "alblength"],
  albumenWidth: ["albumenwidth", "albwidth"],
  yolkWeight: ["yolkweight", "yolkwt", "yw"],
  yolkHeight: ["yolkheight", "yolkh", "yh"],
  yolkDiameter: ["yolkdiameter", "yolkdia", "yd"],
  shellWeight: ["shellweight", "shellwt", "sw"],
  shellThickness: ["shellthickness", "thickness", "st"],
  breakingStrength: ["breakingstrength", "strength", "bs"],
  airCellDepth: ["aircelldepth", "aircell", "acd"],
  submergedWeight: ["submergedweight", "submerged", "swsub"],
  waterTemperatureC: ["watertemperature", "watertemp", "temperature"],
};

function normalizeHeader(header: string): string {
  return header.trim().toLowerCase().replace(/[^a-z0-9]/g, "");
}

/**
 * Best-effort column mapping from the header text. A guess is only a starting
 * point: the operator confirms every column before a preview is read.
 */
export function suggestMapping(headers: readonly string[]): readonly (MeasurementFieldKey | null)[] {
  const fields = Object.keys(HEADER_ALIASES) as MeasurementFieldKey[];
  const taken = new Set<MeasurementFieldKey>();
  return headers.map((header) => {
    const normalized = normalizeHeader(header);
    if (normalized.length === 0) return null;
    for (const field of fields) {
      if (taken.has(field)) continue;
      const aliases = HEADER_ALIASES[field];
      if (aliases.includes(normalized) || normalized === normalizeHeader(field)) {
        taken.add(field);
        return field;
      }
    }
    return null;
  });
}

export interface PreviewCell {
  readonly field: MeasurementFieldKey;
  readonly raw: string;
  readonly status: "accepted" | "missing" | "rejected";
  readonly message: string | null;
  readonly canonical: string | null;
}

export interface PreviewRow {
  readonly number: number;
  readonly cells: readonly PreviewCell[];
  readonly rejectedCount: number;
}

export interface PreviewResult {
  readonly rows: readonly PreviewRow[];
  readonly validRows: number;
  readonly rejectedRows: number;
  readonly mappedFields: readonly MeasurementFieldKey[];
}

function validateCell(field: MeasurementFieldKey, raw: string): PreviewCell {
  const unit = canonicalUnitOf(field);
  const trimmed = raw.trim();
  if (trimmed.length === 0) {
    return { field, raw, status: "missing", message: null, canonical: null };
  }
  const multiReading = MEASUREMENT_FIELDS[field].multiReading;
  const validation = multiReading
    ? validateLocatedMeasurement({ field, readings: [{ location: null, value: trimmed }], unit })
    : validateMeasurement({ field, value: trimmed, unit });
  if (validation.status === "rejected") {
    return {
      field,
      raw,
      status: "rejected",
      message: validation.errors.map((error) => error.message).join(" "),
      canonical: null,
    };
  }
  if (validation.status === "missing") {
    return { field, raw, status: "missing", message: null, canonical: null };
  }
  return {
    field,
    raw,
    status: "accepted",
    message: validation.warnings.length > 0 ? validation.warnings.map((warning) => warning.message).join(" ") : null,
    canonical: formatNumber(validation.values[0]),
  };
}

export function previewImport(
  table: ImportTable,
  mapping: readonly (MeasurementFieldKey | null)[],
): PreviewResult {
  const mappedFields = Array.from(
    new Set(mapping.filter((field): field is MeasurementFieldKey => field !== null)),
  );
  const rows = table.rows.map((row, index) => {
    const cells = mapping.flatMap((field, column) =>
      field === null ? [] : [validateCell(field, row[column] ?? "")],
    );
    return {
      number: index + 1,
      cells,
      rejectedCount: cells.filter((cell) => cell.status === "rejected").length,
    };
  });
  return {
    rows,
    validRows: rows.filter((row) => row.rejectedCount === 0 && row.cells.some((cell) => cell.status === "accepted")).length,
    rejectedRows: rows.filter((row) => row.rejectedCount > 0).length,
    mappedFields,
  };
}

/** Downloadable header template. Values are canonical units, stated in the file itself. */
export function templateCsv(): string {
  const fields = Object.keys(MEASUREMENT_FIELDS) as MeasurementFieldKey[];
  return `${csvRow(["sampleLabel", ...fields])}\n${csvRow(["", ...fields.map((field) => canonicalUnitOf(field))])}\n`;
}
