import { describe, expect, it } from "vitest";
import { escapeCsvCell, csvRow } from "@/lib/csv-safety";
import { batchRowsToCsv, type BatchPredictionRow } from "@/lib/prediction/batch";
import type { FeatureDefinition } from "@/lib/prediction/schema";

describe("CSV formula-injection safety", () => {
  it("neutralizes formula-leading strings", () => {
    expect(escapeCsvCell("=2+2")).toBe("'=2+2");
    expect(escapeCsvCell("+SUM(A1)")).toBe("'+SUM(A1)");
    expect(escapeCsvCell("-cmd|' /C calc'!A0")).toBe("'-cmd|' /C calc'!A0");
    expect(escapeCsvCell("@SUM(A1)")).toBe("'@SUM(A1)");
    expect(escapeCsvCell("  =2+2")).toBe("'  =2+2");
    expect(escapeCsvCell("\t=2+2")).toBe("'\t=2+2");
    expect(escapeCsvCell("\r=2+2")).toBe('"\'\r=2+2"');
    expect(escapeCsvCell("\n=2+2")).toBe('"\'\n=2+2"');
  });

  it("preserves ordinary strings and legitimate numeric values", () => {
    expect(escapeCsvCell("broiler")).toBe("broiler");
    expect(escapeCsvCell(-42)).toBe("-42");
    expect(escapeCsvCell(-4.25)).toBe("-4.25");
    expect(escapeCsvCell("-42")).toBe("-42");
    expect(escapeCsvCell("+3.5")).toBe("+3.5");
    expect(escapeCsvCell("1e-3")).toBe("1e-3");
  });

  it("preserves CSV quoting, delimiters, quotes and multiline cells", () => {
    expect(escapeCsvCell("a,b")).toBe('"a,b"');
    expect(escapeCsvCell('a"b')).toBe('"a""b"');
    expect(escapeCsvCell("line1\nline2")).toBe('"line1\nline2"');
    expect(escapeCsvCell("line1\r\nline2")).toBe('"line1\r\nline2"');
    expect(escapeCsvCell("=cmd, x")).toBe('"\'=cmd, x"');
    expect(csvRow(["ok", "=bad", -2])).toBe("ok,'=bad,-2");
  });

  it("applies protection at the batch CSV export boundary", () => {
    const features: FeatureDefinition[] = [{ id: "species", label: "Species", sourceField: "species", type: "categorical", unit: null, requiredAtPrediction: true, missingPolicy: "reject" }];
    const rows: BatchPredictionRow[] = [
      { index: 1, input: { species: "=HYPERLINK(\"http://bad\")" }, value: 12, lower: 10, upper: 14, extrapolation: false },
      { index: 2, input: { species: "broiler" }, value: 13, lower: null, upper: null, extrapolation: true },
    ];
    const csv = batchRowsToCsv(rows, features, "g");
    expect(csv).toContain(`"'=HYPERLINK(""http://bad"")"`);
    expect(csv).toContain("broiler");
    expect(csv).not.toContain("\n=HYPERLINK");
  });
});
