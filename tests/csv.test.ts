import { describe, expect, it } from "vitest";
import { parseCsv } from "@/lib/nutrition/csv";

describe("RFC 4180 CSV parsing", () => {
  it("supports quotes, escaped quotes, commas, embedded newlines, CRLF and BOM", () => {
    const table = parseCsv('\uFEFFname_en,note\r\n"Maize, yellow","line 1\nline 2"\r\n"Say ""hi""",ok\r\n');
    expect(table.header).toEqual(["name_en", "note"]);
    expect(table.rows).toEqual([
      ["Maize, yellow", "line 1\nline 2"],
      ['Say "hi"', "ok"],
    ]);
  });

  it("keeps empty fields and rejects inconsistent records", () => {
    expect(parseCsv("a,b,c\n1,,3\n").rows).toEqual([["1", "", "3"]]);
    expect(() => parseCsv("a,b\n1,2,3\n")).toThrow(/different number/);
    expect(() => parseCsv('a,b\n"unterminated,2\n')).toThrow(/unterminated/);
    expect(() => parseCsv("a,a\n1,2\n")).toThrow(/duplicate headers/);
  });

  it("enforces resource limits", () => {
    expect(() => parseCsv("a\n1\n2\n", { maxRows: 2 })).toThrow(/more than/);
    expect(() => parseCsv("a,b\n1,2\n", { maxColumns: 1 })).toThrow(/more than/);
    expect(() => parseCsv("a\n12345\n", { maxCellLength: 3 })).toThrow(/maximum length/);
  });
});
