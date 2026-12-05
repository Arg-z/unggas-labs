import { NUTRIENT_BY_ID } from "@/lib/nutrition/nutrients";
import { canonicalToDisplay } from "@/lib/nutrition/conversions";
import type { SolveResult } from "@/lib/nutrition/types";

function csvCell(value: string | number): string {
  const text = String(value);
  const safe = /^[=+\-@\t\r]/.test(text) ? `'${text}` : text;
  return `"${safe.replaceAll('"', '""')}"`;
}

export function resultToJson(result: SolveResult): string {
  return JSON.stringify(result, null, 2);
}

export function resultToCsv(result: SolveResult): string {
  const lines: string[][] = [
    ["UnggasLabs Feed Formulation Engine"],
    ["Formulation", result.input.name],
    ["Status", result.status],
    ["Solver", result.solver.name],
    ["Solver version", result.solver.version],
    ["Batch kg", String(result.batchKg)],
    ["Cost per kg", result.objectivePerKg === null ? "" : String(result.objectivePerKg)],
    [],
    ["Ingredient", "Inclusion %", "Mass kg", "Price per kg", "Cost contribution", "Source", "Verification", "License"],
  ];
  for (const row of result.composition) {
    lines.push([
      row.name.en,
      row.pct.toFixed(4),
      row.kg.toFixed(3),
      row.pricePerKg.toFixed(2),
      row.cost.toFixed(2),
      row.sourceRef ?? "",
      row.verificationStatus ?? "",
      row.licenseStatus ?? "",
    ]);
  }
  lines.push([], ["Nutrient", "Value", "Unit", "Minimum", "Maximum", "Status"]);
  for (const row of result.nutrients) {
    const nutrient = NUTRIENT_BY_ID[row.nutrientId];
    lines.push([
      nutrient.label.en,
      canonicalToDisplay(row.nutrientId, row.value).toFixed(nutrient.precision),
      row.unit,
      row.min === undefined ? "" : canonicalToDisplay(row.nutrientId, row.min).toFixed(nutrient.precision),
      row.max === undefined ? "" : canonicalToDisplay(row.nutrientId, row.max).toFixed(nutrient.precision),
      row.status,
    ]);
  }
  lines.push(
    [],
    ["Verification", result.verification?.passed ? "passed" : "not passed"],
    ["Mass balance %", result.verification ? result.verification.massBalancePct.toFixed(6) : ""],
    ["Timing ms", result.timingMs.toFixed(1)],
    ["Nutrient Registry", result.scientific?.registryVersion ?? "2.0.0"],
    ["Scientific validation", result.scientific?.ok ? "passed" : "blocked or unverified"],
    ["Validation mode", result.scientific?.mode ?? "unknown"],
    ["Eligible coefficients", `${result.scientific?.eligibleCoefficients ?? 0}/${result.scientific?.totalCoefficients ?? 0}`],
    ["Scientific limitations", "Solved output is not a production release. Verify definitions, licenses and analyses."],
    ["Disclaimer", "Calculated result. Verify ingredient analyses and constraints with a qualified poultry nutritionist before use."],
  );
  return lines.map((line) => line.map(csvCell).join(",")).join("\r\n");
}

export function downloadText(filename: string, content: string, mime: string): void {
  const blob = new Blob([content], { type: mime });
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement("a");
  anchor.href = url;
  anchor.download = filename;
  anchor.click();
  URL.revokeObjectURL(url);
}
