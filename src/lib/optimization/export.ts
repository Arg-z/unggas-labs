import type { Ingredient, SolveResult, NutrientId } from "@/lib/nutrition/types";
import { NUTRIENT_BY_ID } from "@/lib/nutrition/nutrients";
import { canonicalToDisplay, formatMoney, formatNumber } from "@/lib/nutrition/conversions";
import { FEED_REFERENCES } from "@/data/feed/references";
import { LEGACY_NUTRIENT_MAP } from "@/lib/nutrition/migration-v2";
import { getNutrientV2 } from "@/lib/nutrition/registry-v2";

const MAX_IMPORT_BYTES = 2_000_000;
const MAX_SHEETS = 5;
const MAX_ROWS = 2_000;
const MAX_COLS = 100;
const MAX_CELL_TEXT = 2_000;

function spreadsheetText(value: string): string {
  const text = String(value);
  return /^[=+\-@\t\r]/.test(text) ? `'${text}` : text;
}

function assertZipBudget(buffer: ArrayBuffer): void {
  const bytes = new Uint8Array(buffer);
  const view = new DataView(buffer);
  if (bytes.length < 22) throw new Error("File is not a valid XLSX archive.");
  let eocd = -1;
  for (let index = bytes.length - 22; index >= Math.max(0, bytes.length - 65_557); index -= 1) {
    if (view.getUint32(index, true) === 0x06054b50) { eocd = index; break; }
  }
  if (eocd < 0) throw new Error("File is not a valid XLSX archive.");
  const entries = view.getUint16(eocd + 10, true);
  const directorySize = view.getUint32(eocd + 12, true);
  const directoryOffset = view.getUint32(eocd + 16, true);
  if (entries > 32) throw new Error("Archive has too many entries.");
  if (directoryOffset + directorySize > bytes.length) throw new Error("Archive directory is invalid.");
  if (view.getUint16(eocd + 4, true) !== 0 || view.getUint16(eocd + 6, true) !== 0 || entries === 0xffff || directorySize === 0xffffffff || directoryOffset === 0xffffffff) {
    throw new Error("Multi-disk and ZIP64 archives are not supported.");
  }
  let offset = directoryOffset;
  let expanded = 0;
  const names = new Set<string>();
  for (let index = 0; index < entries; index += 1) {
    if (offset + 46 > bytes.length || view.getUint32(offset, true) !== 0x02014b50) throw new Error("Archive directory is malformed.");
    const flags = view.getUint16(offset + 8, true);
    const method = view.getUint16(offset + 10, true);
    const compressed = view.getUint32(offset + 20, true);
    const uncompressed = view.getUint32(offset + 24, true);
    const nameLength = view.getUint16(offset + 28, true);
    const extraLength = view.getUint16(offset + 30, true);
    const commentLength = view.getUint16(offset + 32, true);
    const localOffset = view.getUint32(offset + 42, true);
    if (flags & 0x1) throw new Error("Encrypted XLSX archives are not supported.");
    if (method !== 0 && method !== 8) throw new Error("Unsupported XLSX compression method.");
    if (compressed === 0xffffffff || uncompressed === 0xffffffff || localOffset === 0xffffffff) throw new Error("ZIP64 archives are not supported.");
    if (localOffset + 30 > bytes.length || view.getUint32(localOffset, true) !== 0x04034b50) throw new Error("Archive entry header is invalid.");
    const entryName = new TextDecoder().decode(bytes.slice(offset + 46, offset + 46 + nameLength));
    if (!entryName || entryName.includes("\\") || entryName.split("/").includes("..") || entryName.startsWith("/")) throw new Error("Archive contains an unsafe entry path.");
    if (names.has(entryName)) throw new Error("Archive contains duplicate entries.");
    names.add(entryName);
    expanded += uncompressed;
    if (uncompressed > 8_000_000 || expanded > 20_000_000) throw new Error("Archive expands beyond the 20 MB import limit.");
    if (compressed > 0 && uncompressed / compressed > 200) throw new Error("Archive compression ratio is unsafe.");
    offset += 46 + nameLength + extraLength + commentLength;
  }
}

const CORE: NutrientId[] = ["me", "cp", "ca", "avP", "lys", "met", "mcy", "thr", "trp", "na", "cl"];

export interface ScientificExportRow {
  field: string;
  value: string;
}

/** Scientific identity and eligibility metadata attached to every export. */
export function scientificExportRows(result: SolveResult): ScientificExportRow[] {
  const rows: ScientificExportRow[] = [
    { field: "nutrientRegistryVersion", value: result.scientific?.registryVersion ?? "2.0.0" },
    { field: "validationMode", value: result.scientific?.mode ?? "unknown" },
    { field: "scientificValidation", value: result.scientific?.ok ? "passed" : "blocked or unverified" },
    { field: "eligibleCoefficients", value: `${result.scientific?.eligibleCoefficients ?? 0}/${result.scientific?.totalCoefficients ?? 0}` },
    { field: "optimizationResultStatus", value: result.status },
    { field: "datasetVersion", value: result.input.profileId ? `profile:${result.input.profileId}` : "custom-constraints" },
  ];
  const seen = new Set<string>();
  for (const check of result.scientific?.checks ?? []) {
    if (seen.has(check.nutrientId)) continue;
    seen.add(check.nutrientId);
    const mapping = LEGACY_NUTRIENT_MAP[check.nutrientId];
    const definition = check.nutrientIdV2 ? getNutrientV2(check.nutrientIdV2) : null;
    rows.push(
      { field: `nutrient.${check.nutrientId}.canonicalId`, value: check.nutrientIdV2 ?? "unmapped" },
      { field: `nutrient.${check.nutrientId}.scientificName`, value: definition?.scientificName ?? "unresolved" },
      { field: `nutrient.${check.nutrientId}.basis`, value: definition?.basis ?? "as_fed" },
      { field: `nutrient.${check.nutrientId}.legacyMapping`, value: mapping?.status ?? "UNMAPPED" },
      { field: `nutrient.${check.nutrientId}.productionEligible`, value: String(check.productionEligible) },
    );
  }
  rows.push({ field: "scientificLimitations", value: "Draft values may be secondary. Production eligibility is decided per coefficient; a solved LP is not a production release." });
  return rows;
}

function safeText(value: string): string {
  return value.replace(/[^\x20-\x7E]/g, " ");
}

export async function buildPdf(result: SolveResult): Promise<Uint8Array> {
  const { PDFDocument, StandardFonts, rgb } = await import("pdf-lib");
  const doc = await PDFDocument.create();
  const regular = await doc.embedFont(StandardFonts.Helvetica);
  const bold = await doc.embedFont(StandardFonts.HelveticaBold);
  doc.setTitle(`UnggasLabs Feed Formulation - ${result.input.name}`);
  doc.setAuthor("UnggasLabs");
  doc.setSubject("Feed formulation report");
  let page = doc.addPage([595, 842]);
  let y = 800;
  const margin = 48;

  const line = (text: string, options: { bold?: boolean; size?: number; color?: boolean } = {}) => {
    const size = options.size ?? 10;
    if (y < 55) {
      page = doc.addPage([595, 842]);
      y = 800;
    }
    page.drawText(safeText(text), {
      x: margin,
      y,
      size,
      font: options.bold ? bold : regular,
      color: options.color ? rgb(0.65, 0.1, 0.1) : rgb(0.08, 0.12, 0.11),
    });
    y -= size + 5;
  };
  const rule = () => {
    if (y < 60) {
      page = doc.addPage([595, 842]);
      y = 800;
    }
    page.drawLine({ start: { x: margin, y }, end: { x: 547, y }, thickness: 0.5, color: rgb(0.8, 0.85, 0.83) });
    y -= 12;
  };

  line("UnggasLabs Feed Formulation Engine", { bold: true, size: 18 });
  line("Precision Nutrition Through Mathematical Optimization", { size: 9 });
  rule();
  line("Formulation summary", { bold: true, size: 13 });
  line(`Name: ${result.input.name}`);
  line(`Status: ${result.status} | Solver: ${result.solver.name} ${result.solver.version}`);
  line(`Batch: ${formatNumber(result.batchKg, 2)} kg | Cost/kg: ${result.objectivePerKg === null ? "-" : formatMoney(result.objectivePerKg)}`);
  line(`Mode: ${result.input.mode} | Species: ${result.input.species} | Profile: ${result.input.profileId ?? "custom"}`);
  line(`Mass balance: ${result.verification ? result.verification.massBalancePct.toFixed(4) : "-"}% | Independent verification: ${result.verification?.passed ? "passed" : "not passed"}`);
  rule();

  line("Ingredient composition", { bold: true, size: 13 });
  for (const row of result.composition) {
    line(`${row.name.en}: ${formatNumber(row.pct, 3)}% = ${formatNumber(row.kg, 2)} kg | ${formatMoney(row.pricePerKg)}/kg | ${formatMoney(row.cost)}/kg | source: ${row.sourceRef ?? "-"} | verification: ${row.verificationStatus ?? "-"} | license: ${row.licenseStatus ?? "-"}`);
  }
  rule();

  line("Nutrient composition", { bold: true, size: 13 });
  for (const row of result.nutrients) {
    const nutrient = NUTRIENT_BY_ID[row.nutrientId];
    const value = canonicalToDisplay(row.nutrientId, row.value);
    const min = row.min === undefined ? "-" : formatNumber(canonicalToDisplay(row.nutrientId, row.min), nutrient.precision);
    const max = row.max === undefined ? "-" : formatNumber(canonicalToDisplay(row.nutrientId, row.max), nutrient.precision);
    const target = row.target === undefined ? "-" : formatNumber(canonicalToDisplay(row.nutrientId, row.target), nutrient.precision);
    line(`${nutrient.label.en}: ${formatNumber(value, nutrient.precision)} ${row.unit} | min ${min} | max ${max} | target ${target} | ${row.status}`);
  }
  rule();

  line("Ingredient costs", { bold: true, size: 13 });
  for (const row of result.composition) {
    line(`${row.name.en}: ${formatNumber(row.pct, 3)}% x ${formatMoney(row.pricePerKg)} = ${formatMoney(row.cost)} per kg`);
  }
  line(`Total per kg: ${result.objectivePerKg === null ? "-" : formatMoney(result.objectivePerKg)}`);
  line(`Total batch: ${result.verification ? formatMoney(result.verification.costTotal) : "-"}`);
  rule();

  line("Solver metadata and limitations", { bold: true, size: 13 });
  line(`Timing: ${result.timingMs.toFixed(1)} ms | Variables: ${result.model.variables} | Constraints: ${result.model.constraints}`);
  if (result.stages?.length) line(`Stages: ${result.stages.map((stage) => `${stage.name}=${stage.status}`).join(", ")}`);
  line("Constraint set: " + result.input.constraints.filter((item) => item.enabled).map((item) => `${NUTRIENT_BY_ID[item.nutrientId].short}${item.hard ? "-hard" : "-soft"}`).join(", "));
  rule();
  line("Scientific registry metadata", { bold: true, size: 13 });
  for (const row of scientificExportRows(result)) line(`${row.field}: ${row.value}`);

  line("Scientific references", { bold: true, size: 13 });
  for (const reference of FEED_REFERENCES) line(`[${reference.id}] ${reference.authors} (${reference.year}). ${reference.title}. ${reference.source}.${reference.url ? ` ${reference.url}` : ""}`);
  rule();

  line("Disclaimer", { bold: true, size: 13 });
  line("This report is the output of a linear program using the entered data. It is not a guarantee of biological performance, safety or profitability. Ingredient analyses, anti-nutritional factors, processing, mycotoxins, digestibility, animal health and local regulation must be reviewed by a qualified poultry nutritionist before use.");
  line("Reference nutrient values in this build are secondary transcriptions and are not laboratory results.");

  return await doc.save();
}

export async function buildXlsx(result: SolveResult): Promise<Uint8Array> {
  const ExcelJS = (await import("exceljs")).default;
  const workbook = new ExcelJS.Workbook();
  workbook.creator = "UnggasLabs";
  workbook.created = new Date();

  const summary = workbook.addWorksheet("Formulation Summary");
  summary.addRows([
    ["UnggasLabs Feed Formulation Engine"],
    ["Formulation", result.input.name],
    ["Status", result.status],
    ["Mode", result.input.mode],
    ["Species", result.input.species],
    ["Profile", result.input.profileId ?? "custom"],
    ["Batch kg", result.batchKg],
    ["Cost per kg", result.objectivePerKg ?? ""],
    ["Batch cost", result.verification?.costTotal ?? ""],
    ["Mass balance %", result.verification?.massBalancePct ?? ""],
    ["Verification", result.verification?.passed ? "passed" : "not passed"],
    ["Solver", result.solver.name],
    ["Solver version", result.solver.version],
    ["Timing ms", result.timingMs],
    ["Message", result.message],
  ]);

  const composition = workbook.addWorksheet("Ingredient Composition");
  composition.addRow(["Ingredient", "Inclusion %", "Mass kg", "Price per kg", "Cost contribution", "Source", "Verification", "License"]);
  for (const row of result.composition) composition.addRow([spreadsheetText(row.name.en), row.pct, row.kg, row.pricePerKg, row.cost, spreadsheetText(row.sourceRef ?? ""), spreadsheetText(row.verificationStatus ?? ""), spreadsheetText(row.licenseStatus ?? "")]);

  const nutrients = workbook.addWorksheet("Nutrient Composition");
  nutrients.addRow(["Nutrient", "Value", "Unit", "Minimum", "Maximum", "Target", "Status", "Deviation"]);
  for (const row of result.nutrients) {
    const nutrient = NUTRIENT_BY_ID[row.nutrientId];
    nutrients.addRow([
      nutrient.label.en,
      canonicalToDisplay(row.nutrientId, row.value),
      row.unit,
      row.min === undefined ? "" : canonicalToDisplay(row.nutrientId, row.min),
      row.max === undefined ? "" : canonicalToDisplay(row.nutrientId, row.max),
      row.target === undefined ? "" : canonicalToDisplay(row.nutrientId, row.target),
      row.status,
      row.deviation === undefined ? "" : canonicalToDisplay(row.nutrientId, row.deviation),
    ]);
  }

  const costs = workbook.addWorksheet("Ingredient Costs");
  costs.addRow(["Ingredient", "Inclusion %", "Price per kg", "Cost per kg", "Cost for batch"]);
  for (const row of result.composition) costs.addRow([spreadsheetText(row.name.en), row.pct, row.pricePerKg, row.cost, row.cost * result.batchKg]);
  costs.addRow(["Total", 100, "", result.objectivePerKg ?? "", result.verification?.costTotal ?? ""]);

  const constraints = workbook.addWorksheet("Nutrient Constraints");
  constraints.addRow(["Nutrient", "Enabled", "Hard", "Minimum", "Maximum", "Target", "Weight"]);
  for (const item of result.input.constraints) {
    const nutrient = NUTRIENT_BY_ID[item.nutrientId];
    constraints.addRow([
      nutrient.label.en,
      item.enabled,
      item.hard,
      item.min === null || item.min === undefined ? "" : canonicalToDisplay(item.nutrientId, item.min),
      item.max === null || item.max === undefined ? "" : canonicalToDisplay(item.nutrientId, item.max),
      item.target === null || item.target === undefined ? "" : canonicalToDisplay(item.nutrientId, item.target),
      item.weight ?? 1,
    ]);
  }

  const references = workbook.addWorksheet("Scientific References");
  references.addRow(["ID", "Authors", "Year", "Title", "Source", "URL", "Note"]);
  for (const reference of FEED_REFERENCES) {
    references.addRow([reference.id, reference.authors, reference.year, reference.title, reference.source, reference.url ?? "", reference.note ?? ""]);
  }

  const metadata = workbook.addWorksheet("Solver Metadata");
  metadata.addRow(["Field", "Value"]);
  metadata.addRow(["Solver", result.solver.name]);
  metadata.addRow(["Solver version", result.solver.version]);
  metadata.addRow(["WASM", result.solver.wasm]);
  metadata.addRow(["Variables", result.model.variables]);
  metadata.addRow(["Constraints", result.model.constraints]);
  metadata.addRow(["Nonzeros", result.model.nonZeros]);
  metadata.addRow(["Timing ms", result.timingMs]);
  metadata.addRow(["Stages", result.stages?.map((stage) => `${stage.name}:${stage.status}`).join(", ") ?? ""]);
  metadata.addRow(["Disclaimer", "Calculated result. Verify data and consult a qualified poultry nutritionist."]);
  for (const row of scientificExportRows(result)) metadata.addRow([row.field, row.value]);

  const buffer = await workbook.xlsx.writeBuffer();
  return new Uint8Array(buffer);
}

export function downloadBytes(filename: string, bytes: Uint8Array, mime: string): void {
  const blob = new Blob([bytes as BlobPart], { type: mime });
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement("a");
  anchor.href = url;
  anchor.download = filename;
  anchor.click();
  URL.revokeObjectURL(url);
}

export async function parseIngredientXlsx(file: File): Promise<{ ingredients: Ingredient[]; rejected: number }> {
  throw new Error("XLSX import is disabled pending review of bounded decompression. XLSX export remains available.");
  if (file.size > MAX_IMPORT_BYTES) throw new Error("File is larger than 2 MB.");
  const ExcelJS = (await import("exceljs")).default;
  const workbook = new ExcelJS.Workbook();
  const buffer = await file.arrayBuffer();
  assertZipBudget(buffer);
  await workbook.xlsx.load(buffer);
  if (workbook.worksheets.length > MAX_SHEETS) throw new Error(`Workbook has more than ${MAX_SHEETS} worksheets.`);
  const sheet = workbook.getWorksheet("Ingredients") ?? workbook.worksheets[0];
  if (!sheet) throw new Error("Workbook has no worksheet.");
  if (sheet.rowCount > MAX_ROWS) throw new Error(`Worksheet has more than ${MAX_ROWS} rows.`);
  if (sheet.columnCount > MAX_COLS) throw new Error(`Worksheet has more than ${MAX_COLS} columns.`);
  const header: string[] = [];
  sheet.getRow(1).eachCell((cell, column) => {
    header[column - 1] = String(cell.value ?? "").trim();
  });
  const filledHeader = header.filter(Boolean);
  if (new Set(filledHeader).size !== filledHeader.length) throw new Error("Workbook has duplicate headers.");
  if (!header.includes("name_en") || !header.includes("price_per_kg")) {
    throw new Error("Workbook must contain name_en and price_per_kg headers.");
  }
  const ingredients: Ingredient[] = [];
  let rejected = 0;
  sheet.eachRow((row, rowNumber) => {
    if (rowNumber === 1) return;
    const record: Record<string, string> = {};
    row.eachCell((cell, column) => {
      if (cell.type === ExcelJS.ValueType.Formula) {
        record.__formula = "1";
        return;
      }
      const text = String(cell.value ?? "").trim();
      if (text.length > MAX_CELL_TEXT) {
        record.__oversized = "1";
        return;
      }
      record[header[column - 1]] = text;
    });
    if (record.__oversized) {
      rejected += 1;
      return;
    }
    if (record.__formula) {
      rejected += 1;
      return;
    }
    const price = Number(record.price_per_kg);
    if (!record.name_en || !Number.isFinite(price) || price < 0) {
      rejected += 1;
      return;
    }
    const nutrients: Ingredient["nutrients"] = {};
    for (const nutrientId of CORE) {
      const raw = record[nutrientId];
      nutrients[nutrientId] = raw ? Number(raw) : null;
      if (raw && !Number.isFinite(Number(raw))) nutrients[nutrientId] = null;
    }
    ingredients.push({
      id: `custom-${Date.now().toString(36)}-${ingredients.length}`,
      name: { en: record.name_en, id: record.name_id || record.name_en },
      category: (record.category as Ingredient["category"]) || "energy",
      nutrients,
      pricePerKg: price,
      currency: "IDR",
      priceAsOf: null,
      minInclusionPct: 0,
      maxInclusionPct: 100,
      sourceRef: "local-user",
      sourceDetail: "Imported from user XLSX.",
      dataQuality: "user",
      verificationStatus: "unverified",
      lastVerified: null,
      datasetVersion: "local-1",
      official: false,
    });
  });
  return { ingredients, rejected };
}

export async function buildIngredientXlsx(ingredients: Ingredient[]): Promise<Uint8Array> {
  const ExcelJS = (await import("exceljs")).default;
  const workbook = new ExcelJS.Workbook();
  const sheet = workbook.addWorksheet("Ingredients");
  sheet.addRow(["id", "name_en", "name_id", "category", "price_per_kg", ...CORE, "source", "data_quality", "verification"]);
  for (const ingredient of ingredients) {
    sheet.addRow([
      ingredient.id,
      ingredient.name.en,
      ingredient.name.id,
      ingredient.category,
      ingredient.pricePerKg,
      ...CORE.map((nutrientId) => ingredient.nutrients[nutrientId] ?? ""),
      ingredient.sourceRef,
      ingredient.dataQuality,
      ingredient.verificationStatus,
    ]);
  }
  const buffer = await workbook.xlsx.writeBuffer();
  return new Uint8Array(buffer);
}
