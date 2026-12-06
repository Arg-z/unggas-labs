import { parseCsv } from "@/lib/nutrition/csv";
import { normalizeSourceUrl } from "@/lib/nutrition/source-url";
import { observationSchema, type DatasetImportResult, type Observation } from "./schema";
import { TARGETS, type AgeUnit, type LicenseStatus, type ObservationType, type ProductionPhase, type ProductionPurpose, type Sex, type TargetId, type VerificationStatus } from "./targets";
import { isSupportedUnit, normalizeValueForUnit, parseFiniteNumber, parseInteger, parseOptionalFiniteNumber } from "./units";

export interface ObservationFieldDefinition {
  key: keyof Observation | "valueStatus";
  label: string;
  required: boolean;
  aliases: string[];
}

export const OBSERVATION_FIELDS: ObservationFieldDefinition[] = [
  { key: "observationId", label: "Observation ID", required: true, aliases: ["observation_id", "id", "obs_id"] },
  { key: "species", label: "Species", required: true, aliases: ["species"] },
  { key: "ageValue", label: "Age", required: true, aliases: ["age", "age_value"] },
  { key: "ageUnit", label: "Age unit", required: true, aliases: ["age_unit", "ageunit"] },
  { key: "targetId", label: "Target", required: true, aliases: ["target", "target_id", "variable"] },
  { key: "observedValue", label: "Observed value", required: true, aliases: ["value", "observed_value", "observedvalue"] },
  { key: "measurementUnit", label: "Measurement unit", required: true, aliases: ["unit", "measurement_unit", "measurementunit"] },
  { key: "observationType", label: "Observation type", required: true, aliases: ["observation_type", "type"] },
  { key: "sourceId", label: "Source ID", required: false, aliases: ["source_id", "source"] },
  { key: "studyId", label: "Study ID", required: false, aliases: ["study_id", "study"] },
  { key: "flockId", label: "Flock ID", required: false, aliases: ["flock_id", "flock"] },
  { key: "animalId", label: "Animal ID", required: false, aliases: ["animal_id", "animal"] },
  { key: "breedOrStrain", label: "Breed or strain", required: false, aliases: ["breed", "strain", "breed_or_strain"] },
  { key: "sex", label: "Sex", required: false, aliases: ["sex"] },
  { key: "productionPurpose", label: "Production purpose", required: false, aliases: ["production_purpose", "purpose"] },
  { key: "productionPhase", label: "Production phase", required: false, aliases: ["production_phase", "phase"] },
  { key: "observationDate", label: "Observation date", required: false, aliases: ["date", "observation_date"] },
  { key: "sampleSize", label: "Sample size", required: false, aliases: ["sample_size", "n"] },
  { key: "treatmentGroup", label: "Treatment group", required: false, aliases: ["treatment", "treatment_group"] },
  { key: "feedingContext", label: "Feeding context", required: false, aliases: ["feeding_context", "feed_context"] },
  { key: "sourceUrl", label: "Source URL", required: false, aliases: ["source_url", "url"] },
  { key: "sourceCitation", label: "Source citation", required: false, aliases: ["source_citation", "citation"] },
  { key: "notes", label: "Notes", required: false, aliases: ["notes", "note"] },
  { key: "intervalStartAgeDays", label: "Interval start (days)", required: false, aliases: ["interval_start_age_days", "start_age"] },
  { key: "intervalEndAgeDays", label: "Interval end (days)", required: false, aliases: ["interval_end_age_days", "end_age"] },
  { key: "feedBasis", label: "Feed basis", required: false, aliases: ["feed_basis"] },
  { key: "isSynthetic", label: "Synthetic fixture", required: false, aliases: ["is_synthetic", "synthetic"] },
];

const FIELD_ALIASES = new Map<string, keyof Observation>();
for (const field of OBSERVATION_FIELDS) {
  FIELD_ALIASES.set(field.key.toLowerCase(), field.key);
  for (const alias of field.aliases) FIELD_ALIASES.set(alias.toLowerCase().replaceAll(" ", "_"), field.key);
}

function normalizeHeader(value: string): string {
  return value.trim().toLowerCase().replaceAll(" ", "_").replaceAll("-", "_");
}

export function suggestMapping(headers: string[]): Record<string, string> {
  const mapping: Record<string, string> = {};
  for (const header of headers) {
    const key = FIELD_ALIASES.get(normalizeHeader(header));
    if (key && !mapping[key]) mapping[key] = header;
  }
  return mapping;
}

export function requiredMappingKeys(): (keyof Observation)[] {
  return OBSERVATION_FIELDS.filter((field) => field.required).map((field) => field.key);
}

function valueFor(row: Record<string, string>, mapping: Record<string, string>, key: string): string | undefined {
  const header = mapping[key];
  return header === undefined ? undefined : row[header];
}

function enumValue<T extends string>(value: string | undefined, allowed: readonly T[], fallback: T, label: string): T {
  if (value === undefined || value.trim() === "") return fallback;
  const normalized = value.trim().toLowerCase().replaceAll(" ", "_").replaceAll("-", "_");
  const match = allowed.find((item) => item.toLowerCase() === normalized);
  if (!match) throw new Error(`${label} is not supported: ${value}.`);
  return match;
}

function parseValueStatus(raw: string | undefined): { status: "present" | "missing" | "not_applicable"; value: number | null } {
  if (raw === undefined || raw.trim() === "") return { status: "missing", value: null };
  const normalized = raw.trim().toLowerCase();
  if (["na", "n/a", "not applicable", "not_applicable", "not-applicable"].includes(normalized)) {
    return { status: "not_applicable", value: null };
  }
  if (["nan", "infinity", "inf", "-infinity", "-inf", "invalid"].includes(normalized)) {
    throw new Error("Observed value is not a finite number.");
  }
  return { status: "present", value: parseFiniteNumber(raw, "Observed value") };
}

function trustForUser(isSynthetic: boolean): { verificationStatus: VerificationStatus; licenseStatus: LicenseStatus } {
  return isSynthetic
    ? { verificationStatus: "synthetic", licenseStatus: "PUBLIC_DOMAIN_CONFIRMED" }
    : { verificationStatus: "unverified", licenseStatus: "LICENSE_UNRESOLVED" };
}

export interface CsvImportInput {
  text: string;
  mapping: Record<string, string>;
  datasetId: string;
  datasetVersion: number;
  isSynthetic: boolean;
  sourceName: string;
  sourceUrl?: string | null;
}

export function parseCsvObservations(input: CsvImportInput): DatasetImportResult {
  const table = parseCsv(input.text, { maxRows: 10_001, maxColumns: 80, maxCellLength: 4_000 });
  const observations: Observation[] = [];
  const errors: string[] = [];
  const warnings: string[] = [];
  const required = requiredMappingKeys();
  for (const key of required) {
    if (!input.mapping[key]) errors.push(`Column mapping is missing required field: ${key}.`);
  }
  if (errors.length > 0) return { observations, errors, warnings };

  const seenIds = new Set<string>();
  const seenContent = new Set<string>();
  const sourceUrl = input.sourceUrl ? normalizeSourceUrl(input.sourceUrl) : undefined;

  table.rows.forEach((row, index) => {
    const rowNumber = index + 2;
    try {
      const values = Object.fromEntries(table.header.map((header, column) => [header, row[column] ?? ""]));
      const rawValue = valueFor(values, input.mapping, "observedValue");
      const parsedValue = parseValueStatus(rawValue);
      const targetId = enumValue(valueFor(values, input.mapping, "targetId") as TargetId | undefined, Object.keys(TARGETS) as TargetId[], "BW", "Target");
      const measurementUnit = valueFor(values, input.mapping, "measurementUnit")?.trim() ?? "";
      if (!isSupportedUnit(TARGETS[targetId].allowedUnits, measurementUnit)) {
        throw new Error(`Unit ${measurementUnit || "(empty)"} is not supported for ${targetId}.`);
      }
      const observationId = valueFor(values, input.mapping, "observationId")?.trim();
      if (!observationId) throw new Error("Observation ID is empty.");
      if (seenIds.has(observationId)) throw new Error(`Duplicate observation ID: ${observationId}.`);
      seenIds.add(observationId);
      const normalizedValue = parsedValue.value === null ? null : normalizeValueForUnit(parsedValue.value, measurementUnit);
      const sampleSizeRaw = valueFor(values, input.mapping, "sampleSize");
      const observationType = enumValue(valueFor(values, input.mapping, "observationType"), ["individual", "flock_mean", "treatment_mean", "published_summary", "repeated_measure", "synthetic_fixture"] as const, "individual", "Observation type");
      const species = enumValue(valueFor(values, input.mapping, "species"), ["broiler", "layer", "japanese_quail", "indigenous_chicken", "duck"] as const, "broiler", "Species");
      const ageUnit = enumValue(valueFor(values, input.mapping, "ageUnit"), ["day", "week"] as const, "day", "Age unit");
      const sourceId = valueFor(values, input.mapping, "sourceId")?.trim() || input.sourceName;
      const contentKey = JSON.stringify([observationId, species, targetId, normalizedValue, ageUnit, valueFor(values, input.mapping, "ageValue")]);
      if (seenContent.has(contentKey)) warnings.push(`Row ${rowNumber}: duplicate content candidate (${observationId}).`);
      seenContent.add(contentKey);
      const rawSynthetic = valueFor(values, input.mapping, "isSynthetic");
      const rowSynthetic = input.isSynthetic || ["true", "1", "yes"].includes((rawSynthetic ?? "").trim().toLowerCase());
      const rowTrust = trustForUser(rowSynthetic);
      const observation = observationSchema.parse({
        observationId,
        datasetId: input.datasetId,
        datasetVersion: input.datasetVersion,
        sourceId,
        studyId: valueFor(values, input.mapping, "studyId") || null,
        flockId: valueFor(values, input.mapping, "flockId") || null,
        animalId: valueFor(values, input.mapping, "animalId") || null,
        species,
        breedOrStrain: valueFor(values, input.mapping, "breedOrStrain") || null,
        sex: enumValue(valueFor(values, input.mapping, "sex"), ["male", "female", "mixed", "unknown"] as const, "unknown", "Sex") as Sex,
        productionPurpose: enumValue(valueFor(values, input.mapping, "productionPurpose"), ["meat", "eggs", "dual_purpose", "unknown"] as const, "unknown", "Production purpose") as ProductionPurpose,
        productionPhase: enumValue(valueFor(values, input.mapping, "productionPhase"), ["starter", "grower", "finisher", "layer", "breeder", "unknown"] as const, "unknown", "Production phase") as ProductionPhase,
        ageValue: parseFiniteNumber(valueFor(values, input.mapping, "ageValue"), "Age"),
        ageUnit: ageUnit as AgeUnit,
        observationDate: valueFor(values, input.mapping, "observationDate") || null,
        targetId,
        observedValue: normalizedValue,
        valueStatus: parsedValue.status,
        measurementUnit,
        sampleSize: sampleSizeRaw ? parseInteger(sampleSizeRaw, "Sample size") : null,
        observationType: rowSynthetic ? "synthetic_fixture" : (observationType as ObservationType),
        treatmentGroup: valueFor(values, input.mapping, "treatmentGroup") || null,
        feedingContext: valueFor(values, input.mapping, "feedingContext") || null,
        environmentContext: null,
        verificationStatus: rowTrust.verificationStatus,
        licenseStatus: rowTrust.licenseStatus,
        sourceUrl: sourceUrl ?? null,
        sourceCitation: valueFor(values, input.mapping, "sourceCitation") || null,
        notes: valueFor(values, input.mapping, "notes") || null,
        parentObservationId: null,
        derivationMethod: null,
        intervalStartAgeDays: parseOptionalFiniteNumber(valueFor(values, input.mapping, "intervalStartAgeDays"), "Interval start"),
        intervalEndAgeDays: parseOptionalFiniteNumber(valueFor(values, input.mapping, "intervalEndAgeDays"), "Interval end"),
        feedBasis: enumValue(valueFor(values, input.mapping, "feedBasis"), ["as_fed", "dry_matter", "not_applicable"] as const, "not_applicable", "Feed basis"),
        isSynthetic: rowSynthetic,
        originalValue: rawValue ?? null,
        originalUnit: measurementUnit,
      });
      observations.push(observation);
    } catch (error) {
      errors.push(`Row ${rowNumber}: ${error instanceof Error ? error.message : "invalid observation"}`);
    }
  });
  return { observations, errors, warnings };
}

export function assertSafeJson(value: unknown, path = "$"): void {
  if (value === null || typeof value !== "object") return;
  if (Array.isArray(value)) {
    value.forEach((item, index) => assertSafeJson(item, `${path}[${index}]`));
    return;
  }
  for (const [key, child] of Object.entries(value)) {
    if (["__proto__", "prototype", "constructor"].includes(key)) throw new Error("JSON contains a forbidden prototype key.");
    assertSafeJson(child, `${path}.${key}`);
  }
}

export interface JsonImportInput {
  text: string;
  datasetId: string;
  datasetVersion: number;
  isSynthetic: boolean;
  sourceName: string;
  sourceUrl?: string | null;
}

export function parseJsonObservations(input: JsonImportInput): DatasetImportResult & { name?: string; description?: string } {
  let root: unknown;
  try {
    root = JSON.parse(input.text);
  } catch {
    return { observations: [], errors: ["JSON is malformed."], warnings: [] };
  }
  try {
    assertSafeJson(root);
  } catch (error) {
    return { observations: [], errors: [error instanceof Error ? error.message : "JSON is unsafe."], warnings: [] };
  }
  const object = root && typeof root === "object" && !Array.isArray(root) ? root as Record<string, unknown> : null;
  const rawList = Array.isArray(root) ? root : Array.isArray(object?.observations) ? object.observations : null;
  if (!rawList) return { observations: [], errors: ["JSON must be an array of observations or an object with an observations array."], warnings: [] };
  const observations: Observation[] = [];
  const errors: string[] = [];
  const warnings: string[] = [];
  const seen = new Set<string>();
  const sourceUrl = input.sourceUrl ? normalizeSourceUrl(input.sourceUrl) : undefined;
  rawList.forEach((raw, index) => {
    try {
      if (!raw || typeof raw !== "object" || Array.isArray(raw)) throw new Error("Observation must be an object.");
      const record = raw as Record<string, unknown>;
      const candidate = {
        ...record,
        datasetId: input.datasetId,
        datasetVersion: input.datasetVersion,
        sourceId: typeof record.sourceId === "string" && record.sourceId.trim() ? record.sourceId : input.sourceName,
        verificationStatus: input.isSynthetic ? "synthetic" : "unverified",
        licenseStatus: input.isSynthetic ? "PUBLIC_DOMAIN_CONFIRMED" : "LICENSE_UNRESOLVED",
        sourceUrl: sourceUrl ?? null,
        isSynthetic: input.isSynthetic || record.isSynthetic === true,
        observationType: input.isSynthetic ? "synthetic_fixture" : record.observationType,
      };
      const observation = observationSchema.parse(candidate);
      if (seen.has(observation.observationId)) throw new Error(`Duplicate observation ID: ${observation.observationId}.`);
      seen.add(observation.observationId);
      observations.push(observation);
    } catch (error) {
      errors.push(`Observation ${index + 1}: ${error instanceof Error ? error.message : "invalid observation"}`);
    }
  });
  const name = object && typeof object.name === "string" ? object.name : undefined;
  const description = object && typeof object.description === "string" ? object.description : undefined;
  return { observations, errors, warnings, name, description };
}

export async function sha256Hex(text: string): Promise<string> {
  const bytes = new TextEncoder().encode(text);
  const digest = await crypto.subtle.digest("SHA-256", bytes);
  return Array.from(new Uint8Array(digest)).map((byte) => byte.toString(16).padStart(2, "0")).join("");
}

export function canonicalObservationJson(observations: Observation[]): string {
  return JSON.stringify(observations.map((observation) => ({
    observationId: observation.observationId,
    sourceId: observation.sourceId,
    studyId: observation.studyId ?? null,
    flockId: observation.flockId ?? null,
    animalId: observation.animalId ?? null,
    species: observation.species,
    breedOrStrain: observation.breedOrStrain ?? null,
    sex: observation.sex,
    productionPurpose: observation.productionPurpose,
    productionPhase: observation.productionPhase,
    ageValue: observation.ageValue,
    ageUnit: observation.ageUnit,
    observationDate: observation.observationDate ?? null,
    targetId: observation.targetId,
    observedValue: observation.observedValue,
    valueStatus: observation.valueStatus,
    measurementUnit: observation.measurementUnit,
    sampleSize: observation.sampleSize,
    observationType: observation.observationType,
    treatmentGroup: observation.treatmentGroup ?? null,
    feedingContext: observation.feedingContext ?? null,
    environmentContext: observation.environmentContext ?? null,
    verificationStatus: observation.verificationStatus,
    licenseStatus: observation.licenseStatus,
    sourceUrl: observation.sourceUrl ?? null,
    sourceCitation: observation.sourceCitation ?? null,
    notes: observation.notes ?? null,
    isSynthetic: observation.isSynthetic,
  })).sort((a, b) => a.observationId.localeCompare(b.observationId)));
}
