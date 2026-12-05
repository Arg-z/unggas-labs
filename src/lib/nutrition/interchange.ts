import type { FormulationInput, Ingredient, NutrientId, SolveResult } from "@/lib/nutrition/types";
import { NUTRIENT_BY_ID } from "@/lib/nutrition/nutrients";
import type { SavedFormulation } from "@/features/feed-formulation/db";
import type { CustomProfile } from "@/lib/nutrition/profiles";
import { normalizeSourceUrl } from "./source-url";

export const INGREDIENT_SCHEMA_VERSION = "unggaslabs.ingredient/1.0.0" as const;
export const FORMULATION_SCHEMA_VERSION = "unggaslabs.formulation/1.0.0" as const;
export const BACKUP_SCHEMA_VERSION = "unggaslabs.backup/1.0.0" as const;
export const INTERCHANGE_REGISTRY_VERSION = "2.0.0" as const;
const MAX_BYTES = 5_000_000;
const FORBIDDEN = new Set(["__proto__", "prototype", "constructor"]);

function parseObject(text: string): Record<string, unknown> {
  if (new TextEncoder().encode(text).length > MAX_BYTES) throw new Error("JSON file is larger than 5 MB.");
  if (/<\s*script|javascript:/i.test(text)) throw new Error("JSON contains script content.");
  let value: unknown;
  try {
    value = JSON.parse(text, (key, item) => {
      if (FORBIDDEN.has(key)) throw new Error("JSON contains a forbidden object key.");
      return item;
    });
  } catch (error) {
    throw new Error(error instanceof Error ? error.message : "Invalid JSON.");
  }
  if (!value || typeof value !== "object" || Array.isArray(value)) throw new Error("JSON root must be an object.");
  return value as Record<string, unknown>;
}

function numberOrNull(value: unknown): number | null {
  if (value === null || value === undefined) return null;
  return typeof value === "number" && Number.isFinite(value) && value >= 0 ? value : NaN;
}

function normalizedIngredient(raw: unknown): Ingredient {
  if (!raw || typeof raw !== "object") throw new Error("Ingredient record must be an object.");
  const record = raw as Record<string, unknown>;
  const id = typeof record.id === "string" ? record.id.trim() : "";
  if (!id) throw new Error("Ingredient ID is required.");
  const name = record.name as { en?: unknown; id?: unknown } | undefined;
  if (!name || typeof name.en !== "string" || !name.en.trim()) throw new Error(`${id}: ingredient name is required.`);
  const nutrients: Ingredient["nutrients"] = {};
  if (record.nutrients && typeof record.nutrients === "object") {
    for (const key of Object.keys(NUTRIENT_BY_ID) as NutrientId[]) {
      const value = (record.nutrients as Record<string, unknown>)[key];
      if (value === undefined) continue;
      const parsed = numberOrNull(value);
      if (Number.isNaN(parsed)) throw new Error(`${id}: nutrient ${key} must be finite and non-negative.`);
      nutrients[key] = parsed;
    }
  }
  const scientific = record.scientific && typeof record.scientific === "object" ? (record.scientific as Ingredient["scientific"]) : undefined;
  return {
    id,
    name: { en: name.en, id: typeof name.id === "string" && name.id ? name.id : name.en },
    category: ["energy", "plant-protein", "animal-protein", "mineral", "additive"].includes(String(record.category)) ? (record.category as Ingredient["category"]) : "energy",
    processing: typeof record.processing === "string" ? record.processing : undefined,
    nutrients,
    pricePerKg: typeof record.pricePerKg === "number" && Number.isFinite(record.pricePerKg) && record.pricePerKg >= 0 ? record.pricePerKg : 0,
    currency: "IDR",
    priceAsOf: typeof record.priceAsOf === "string" ? record.priceAsOf : null,
    minInclusionPct: typeof record.minInclusionPct === "number" && Number.isFinite(record.minInclusionPct) ? Math.max(0, Math.min(100, record.minInclusionPct)) : 0,
    maxInclusionPct: typeof record.maxInclusionPct === "number" && Number.isFinite(record.maxInclusionPct) ? Math.max(0, Math.min(100, record.maxInclusionPct)) : 100,
    sourceRef: typeof record.sourceRef === "string" ? record.sourceRef : "imported-user-data",
    sourceDetail: typeof record.sourceDetail === "string" ? record.sourceDetail : "Imported user data.",
    dataQuality: "user",
    verificationStatus: "unverified",
    lastVerified: null,
    datasetVersion: typeof record.datasetVersion === "string" ? record.datasetVersion : "imported",
    official: false,
    notes: record.notes && typeof record.notes === "object" ? (record.notes as Ingredient["notes"]) : undefined,
    scientific: scientific
      ? {
          ...scientific,
          licenseStatus: "LICENSE_UNRESOLVED",
          sourceId: scientific.sourceId ?? "imported-user-data",
          sourceUrl: normalizeSourceUrl(scientific.sourceUrl),
        }
      : { licenseStatus: "LICENSE_UNRESOLVED" },
  };
}

export function serializeIngredients(ingredients: Ingredient[]): string {
  return JSON.stringify(
    {
      schemaVersion: INGREDIENT_SCHEMA_VERSION,
      registryVersion: INTERCHANGE_REGISTRY_VERSION,
      exportedAt: new Date().toISOString(),
      ingredients,
    },
    null,
    2,
  );
}

export function parseIngredientsJson(text: string): Ingredient[] {
  const root = parseObject(text);
  if (root.schemaVersion !== INGREDIENT_SCHEMA_VERSION) throw new Error(`Unsupported ingredient schema: ${String(root.schemaVersion)}.`);
  if (!Array.isArray(root.ingredients) || root.ingredients.length === 0 || root.ingredients.length > 500) throw new Error("Ingredient file must contain 1–500 records.");
  const ids = new Set<string>();
  return root.ingredients.map((item) => {
    const ingredient = normalizedIngredient(item);
    if (ids.has(ingredient.id)) throw new Error(`Ingredient file contains duplicate ID ${ingredient.id}.`);
    ids.add(ingredient.id);
    return ingredient;
  });
}

function validateInput(input: unknown): FormulationInput {
  if (!input || typeof input !== "object") throw new Error("Formulation input is missing.");
  const record = input as Record<string, unknown>;
  if (!Array.isArray(record.selections) || !Array.isArray(record.constraints)) throw new Error("Formulation input is malformed.");
  if (record.selections.length > 500 || record.constraints.length > 200) throw new Error("Formulation input is too large.");
  for (const constraint of record.constraints as Record<string, unknown>[]) {
    if (!constraint || !(String(constraint.nutrientId) in NUTRIENT_BY_ID)) throw new Error("Formulation contains an unsupported nutrient identifier.");
    for (const field of ["min", "max", "target"] as const) {
      const value = constraint[field];
      if (value !== null && value !== undefined && (typeof value !== "number" || !Number.isFinite(value) || value < 0)) throw new Error(`Formulation constraint ${field} must be finite and non-negative.`);
    }
  }
  return {
    ...(record as unknown as FormulationInput),
    dataPolicy: "draft",
    species: ["broiler", "layer", "native", "quail", "duck", "custom"].includes(String(record.species)) ? (record.species as FormulationInput["species"]) : "custom",
  };
}

function normalizeProfileSnapshot(value: unknown): unknown {
  if (!value || typeof value !== "object" || Array.isArray(value)) return value;
  return {
    ...(value as Record<string, unknown>),
    verificationStatus: "USER_PROVIDED",
    licenseStatus: "LICENSE_UNRESOLVED",
    productionEligible: false,
  };
}

function validateResult(raw: unknown): SolveResult {
  if (!raw || typeof raw !== "object") throw new Error("Formulation result is missing.");
  const record = raw as Record<string, unknown>;
  if (!Array.isArray(record.composition) || !Array.isArray(record.nutrients)) throw new Error("Formulation result is malformed.");
  const result = record as unknown as SolveResult;
  const rawInput = result.input as unknown as Record<string, unknown> | undefined;
  const hasCompleteInput = rawInput && typeof rawInput === "object" && Array.isArray(rawInput.selections) && Array.isArray(rawInput.constraints);
  return {
    ...result,
    ...(hasCompleteInput ? { input: validateInput(rawInput) } : {}),
    message: `Imported historical result, not re-verified: ${String(record.message ?? "")}`.slice(0, 2000),
    verification: null,
    scientific: null,
  };
}

export function serializeFormulation(formulation: SavedFormulation): string {
  return JSON.stringify(
    {
      schemaVersion: FORMULATION_SCHEMA_VERSION,
      registryVersion: INTERCHANGE_REGISTRY_VERSION,
      exportedAt: new Date().toISOString(),
      formulation,
    },
    null,
    2,
  );
}

export function parseFormulationJson(text: string): SavedFormulation {
  const root = parseObject(text);
  if (root.schemaVersion !== FORMULATION_SCHEMA_VERSION) throw new Error(`Unsupported formulation schema: ${String(root.schemaVersion)}.`);
  const raw = root.formulation;
  if (!raw || typeof raw !== "object") throw new Error("Formulation record is missing.");
  const record = raw as Record<string, unknown>;
  if (typeof record.id !== "string" || !record.id || typeof record.name !== "string" || !record.name) throw new Error("Formulation ID and name are required.");
  const now = new Date().toISOString();
  return {
    id: record.id,
    name: record.name,
    createdAt: typeof record.createdAt === "string" ? record.createdAt : now,
    updatedAt: now,
    schemaVersion: "2.0.0",
    input: validateInput(record.input),
    result: validateResult(record.result),
    profileSnapshot: normalizeProfileSnapshot(record.profileSnapshot) as SavedFormulation["profileSnapshot"],
    imported: true,
    importedAt: now,
  };
}

export interface BackupData {
  formulations: SavedFormulation[];
  history: { id: string; formulationId: string; timestamp: string; snapshot: SavedFormulation }[];
  ingredients: Ingredient[];
  profiles: CustomProfile[];
  prices: { id: string; ingredientId: string; price: number; currency: "IDR"; unit: "kg"; date: string; source: string; note?: string }[];
}

export function serializeBackup(data: BackupData): string {
  return JSON.stringify(
    {
      schemaVersion: BACKUP_SCHEMA_VERSION,
      registryVersion: INTERCHANGE_REGISTRY_VERSION,
      exportedAt: new Date().toISOString(),
      data,
    },
    null,
    2,
  );
}

export function parseBackup(text: string): BackupData {
  const root = parseObject(text);
  if (root.schemaVersion !== BACKUP_SCHEMA_VERSION) throw new Error(`Unsupported backup schema: ${String(root.schemaVersion)}.`);
  const data = root.data as Record<string, unknown> | undefined;
  if (!data || typeof data !== "object") throw new Error("Backup data is missing.");
  const arrays = ["formulations", "history", "ingredients", "profiles", "prices"] as const;
  for (const key of arrays) if (!Array.isArray(data[key])) throw new Error(`Backup ${key} must be an array.`);
  if ((data.formulations as unknown[]).length > 1000 || (data.ingredients as unknown[]).length > 1000 || (data.profiles as unknown[]).length > 500) throw new Error("Backup is too large.");
  const now = new Date().toISOString();
  return {
    formulations: (data.formulations as unknown[]).map((item) => {
      if (!item || typeof item !== "object") throw new Error("Backup formulation is invalid.");
      const record = item as Record<string, unknown>;
      return {
        ...record,
        input: validateInput(record.input),
        result: validateResult(record.result),
        profileSnapshot: normalizeProfileSnapshot(record.profileSnapshot),
      } as SavedFormulation;
    }),
    history: (data.history as unknown[]).map((item) => {
      if (!item || typeof item !== "object") throw new Error("Backup history is invalid.");
      const record = item as Record<string, unknown>;
      const snapshot = record.snapshot;
      if (!snapshot || typeof snapshot !== "object") throw new Error("Backup history snapshot is missing.");
      const snap = snapshot as Record<string, unknown>;
      if (typeof record.id !== "string" || !record.id) throw new Error("Backup history ID is required.");
      if (typeof record.formulationId !== "string" || !record.formulationId) throw new Error("Backup history formulation ID is required.");
      if (typeof snap.id !== "string" || !snap.id || typeof snap.name !== "string" || !snap.name) throw new Error("Backup history snapshot is invalid.");
      return {
        id: record.id,
        formulationId: record.formulationId,
        timestamp: typeof record.timestamp === "string" ? record.timestamp : now,
        snapshot: {
          ...snap,
          input: validateInput(snap.input),
          result: validateResult(snap.result),
          profileSnapshot: normalizeProfileSnapshot(snap.profileSnapshot),
          schemaVersion: "2.0.0",
          imported: true,
          importedAt: now,
        } as SavedFormulation,
      };
    }),
    ingredients: (data.ingredients as unknown[]).map(normalizedIngredient),
    profiles: (data.profiles as unknown[]).map((item) => {
      if (!item || typeof item !== "object") throw new Error("Backup profile is invalid.");
      const record = item as Record<string, unknown>;
      if (record.verificationStatus !== "USER_PROVIDED") throw new Error("Backup contains a non-user profile.");
      return { ...record, verificationStatus: "USER_PROVIDED", licenseStatus: "LICENSE_UNRESOLVED", productionEligible: false } as CustomProfile;
    }),
    prices: (data.prices as unknown[]).map((item) => {
      if (!item || typeof item !== "object") throw new Error("Backup price is invalid.");
      const record = item as Record<string, unknown>;
      const price = Number(record.price);
      if (!Number.isFinite(price) || price < 0) throw new Error("Backup price is invalid.");
      return {
        id: String(record.id ?? ""),
        ingredientId: String(record.ingredientId ?? ""),
        price,
        currency: "IDR",
        unit: "kg",
        date: typeof record.date === "string" ? record.date : new Date().toISOString(),
        source: typeof record.source === "string" ? record.source : "imported",
        note: typeof record.note === "string" ? record.note : undefined,
      };
    }),
  };
}
