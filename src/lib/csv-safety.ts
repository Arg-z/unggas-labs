const NUMERIC_TEXT = /^[+-]?(?:\d+\.?\d*|\.\d+)(?:[eE][+-]?\d+)?$/;
const FORMULA_START = /^[\s]*[=+\-@\t\r\n]/;

/**
 * Serializes one CSV cell. Formula-leading strings are prefixed with an
 * apostrophe because quoting alone does not stop spreadsheet evaluation.
 * Numeric values and numeric-looking strings (including negative numbers)
 * are left untouched. All cells remain correctly quoted and escaped.
 */
export function escapeCsvCell(value: unknown, alwaysQuote = false): string {
  const text = value === null || value === undefined ? "" : String(value);
  const numeric = typeof value === "number" || (typeof value === "string" && NUMERIC_TEXT.test(text.trim()));
  const safe = typeof value === "string" && !numeric && FORMULA_START.test(text) ? `'${text}` : text;
  const quote = alwaysQuote || /[",\r\n]/.test(safe);
  return quote ? `"${safe.replaceAll('"', '""')}"` : safe;
}

export function csvRow(values: unknown[], alwaysQuote = false): string {
  return values.map((value) => escapeCsvCell(value, alwaysQuote)).join(",");
}
