export interface CsvLimits {
  maxRows?: number;
  maxColumns?: number;
  maxCellLength?: number;
}

export interface CsvTable {
  header: string[];
  rows: string[][];
}

/**
 * RFC 4180-style parser: quoted fields, escaped double quotes, embedded commas
 * and line breaks, LF/CRLF and a UTF-8 BOM. Text is data only; never HTML.
 */
export function parseCsv(text: string, limits: CsvLimits = {}): CsvTable {
  const maxRows = limits.maxRows ?? 2_001;
  const maxColumns = limits.maxColumns ?? 100;
  const maxCellLength = limits.maxCellLength ?? 2_000;
  const source = text.replace(/^\uFEFF/, "");
  if (source.includes("\u0000")) throw new Error("CSV contains a null character and was rejected.");
  const records: string[][] = [];
  let record: string[] = [];
  let field = "";
  let quoted = false;
  let justClosedQuote = false;

  const pushField = () => {
    if (field.length > maxCellLength) throw new Error("CSV cell exceeds the maximum length.");
    record.push(field);
    field = "";
    justClosedQuote = false;
  };
  const pushRecord = () => {
    pushField();
    if (record.length > maxColumns) throw new Error(`CSV has more than ${maxColumns} columns.`);
    if (record.some((cell) => cell.length > 0)) records.push(record);
    record = [];
    if (records.length > maxRows) throw new Error(`CSV has more than ${maxRows - 1} data rows.`);
  };

  for (let index = 0; index < source.length; index += 1) {
    const char = source[index];
    if (quoted) {
      if (char === '"') {
        if (source[index + 1] === '"') {
          field += '"';
          index += 1;
        } else {
          quoted = false;
          justClosedQuote = true;
        }
      } else {
        field += char;
      }
      continue;
    }
    if (char === '"') {
      if (field.length > 0 || justClosedQuote) throw new Error("CSV has an unexpected quote.");
      quoted = true;
    } else if (char === ",") {
      pushField();
    } else if (char === "\n") {
      pushRecord();
    } else if (char === "\r") {
      if (source[index + 1] === "\n") index += 1;
      pushRecord();
    } else {
      if (justClosedQuote) throw new Error("CSV has characters after a closing quote.");
      field += char;
    }
  }
  if (quoted) throw new Error("CSV has an unterminated quoted field.");
  if (field.length > 0 || record.length > 0) pushRecord();
  if (records.length === 0) throw new Error("CSV has no header row.");

  const header = records[0].map((cell) => cell.trim());
  if (header.some((cell) => !cell)) throw new Error("CSV has an empty header.");
  if (new Set(header).size !== header.length) throw new Error("CSV has duplicate headers.");
  for (const row of records.slice(1)) {
    if (row.length !== header.length) throw new Error("CSV row has a different number of fields than the header.");
  }
  return { header, rows: records.slice(1) };
}
