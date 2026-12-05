import type { FormulationInput, Ingredient, SolveResult } from "@/lib/nutrition/types";
import { INGREDIENTS } from "@/data/feed/ingredients";
import { REQUIREMENT_PROFILES } from "@/data/feed/requirements";
import { stampLegacyWorkflow } from "@/lib/nutrition/migration-v2";
import type { CustomProfile } from "@/lib/nutrition/profiles";
import { buildBackupIdMaps, remapBackup } from "@/lib/nutrition/backup-remap";

const DB_NAME = "unggaslabs-feed";
const DB_VERSION = 3;
const MIGRATION_KEY = "idb-migrated-v1";
const LOCAL_SAVED = "ul-ff-saved";
const LOCAL_CUSTOM = "ul-ff-custom-ingredients";
const LOCAL_LAST = "ul-ff-last-result";

export interface SavedFormulation {
  id: string;
  name: string;
  createdAt: string;
  updatedAt: string;
  schemaVersion?: string;
  profileSnapshot?: unknown;
  imported?: boolean;
  importedAt?: string;
  input: FormulationInput;
  result: SolveResult;
}

export interface HistoryEntry {
  id: string;
  formulationId: string;
  timestamp: string;
  snapshot: SavedFormulation;
}

export interface PriceEntry {
  id: string;
  ingredientId: string;
  price: number;
  currency: "IDR";
  unit: "kg";
  date: string;
  source: string;
  note?: string;
}

export interface StoredProfile {
  id: string;
  name: string;
  species: string;
  phase: string;
  constraints: FormulationInput["constraints"];
  createdAt: string;
  updatedAt: string;
  official: false;
}

let dbPromise: Promise<IDBDatabase> | null = null;
let ingredientCache: Ingredient[] | null = null;

function openDb(): Promise<IDBDatabase> {
  if (typeof indexedDB === "undefined") return Promise.reject(new Error("IndexedDB is unavailable."));
  if (dbPromise) return dbPromise;
  dbPromise = new Promise((resolve, reject) => {
    const request = indexedDB.open(DB_NAME, DB_VERSION);
    request.onerror = () => {
      dbPromise = null;
      reject(request.error ?? new Error("IndexedDB open failed."));
    };
    request.onupgradeneeded = () => {
      const db = request.result;
      const transaction = request.transaction;
      if (!transaction) return;
      const store = (name: string, keyPath = "id") =>
        db.objectStoreNames.contains(name)
          ? transaction.objectStore(name)
          : db.createObjectStore(name, { keyPath });
      const formulations = store("formulations");
      const history = store("history");
      const ingredients = store("ingredients");
      const profiles = store("profiles");
      const prices = store("prices");
      store("preferences", "key");
      store("metadata", "key");
      if (!formulations.indexNames.contains("name")) formulations.createIndex("name", "name");
      if (!history.indexNames.contains("formulationId")) history.createIndex("formulationId", "formulationId");
      if (!ingredients.indexNames.contains("name")) ingredients.createIndex("name", "name.en");
      if (!profiles.indexNames.contains("name")) profiles.createIndex("name", "name");
      if (!prices.indexNames.contains("ingredientId")) prices.createIndex("ingredientId", "ingredientId");
      if (!prices.indexNames.contains("date")) prices.createIndex("date", "date");
    };
    request.onsuccess = () => {
      const db = request.result;
      const release = () => { dbPromise = null; };
      db.onversionchange = () => { db.close(); release(); };
      db.onclose = release;
      try {
        const tx = db.transaction("metadata", "readwrite");
        tx.objectStore("metadata").put({ key: "schemaVersion", value: String(DB_VERSION) });
      } catch {
        /* metadata is non-critical; schema stores were created during upgrade */
      }
      resolve(db);
    };
    request.onblocked = () => {
      dbPromise = null;
      reject(new Error("IndexedDB upgrade is blocked by another open tab. Close other tabs and retry."));
    };
  });
  return dbPromise;
}

function requestToPromise<T>(request: IDBRequest<T>): Promise<T> {
  return new Promise((resolve, reject) => {
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error ?? new Error("IndexedDB request failed."));
  });
}

/**
 * Settles on the transaction outcome, not on the last issued request.
 * Handlers are attached immediately after the transaction is created so an
 * abort triggered by a later synchronous failure is never missed.
 */
function transactionOutcome(tx: IDBTransaction, label: string): Promise<void> {
  return new Promise((resolve, reject) => {
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error ?? new Error(`${label} transaction failed.`));
    tx.onabort = () => reject(tx.error ?? new Error(`${label} transaction aborted.`));
  });
}

async function getAll<T>(store: string): Promise<T[]> {
  const db = await openDb();
  const tx = db.transaction(store, "readonly");
  return requestToPromise(tx.objectStore(store).getAll() as IDBRequest<T[]>);
}

async function put<T>(store: string, value: T): Promise<void> {
  const db = await openDb();
  const tx = db.transaction(store, "readwrite");
  const done = transactionOutcome(tx, "Write");
  tx.objectStore(store).put(value as unknown as Record<string, unknown>);
  await done;
}

async function remove(store: string, id: string): Promise<void> {
  const db = await openDb();
  const tx = db.transaction(store, "readwrite");
  const done = transactionOutcome(tx, "Delete");
  tx.objectStore(store).delete(id);
  await done;
}

async function getPreference<T>(key: string): Promise<T | null> {
  const db = await openDb();
  const tx = db.transaction("preferences", "readonly");
  const record = await requestToPromise(tx.objectStore("preferences").get(key) as IDBRequest<{ key: string; value: T } | undefined>);
  return record?.value ?? null;
}

async function setPreference<T>(key: string, value: T): Promise<void> {
  await put("preferences", { key, value });
}

function legacyRecords(value: unknown, label: string): Record<string, unknown>[] {
  if (!Array.isArray(value)) throw new Error(`Legacy ${label} payload is not an array; migration aborted.`);
  const seen = new Set<string>();
  for (const item of value) {
    if (!item || typeof item !== "object" || Array.isArray(item)) {
      throw new Error(`Legacy ${label} record must be an object; migration aborted.`);
    }
    const record = item as Record<string, unknown>;
    if (typeof record.id !== "string" || !record.id) {
      throw new Error(`Legacy ${label} record is missing an ID; migration aborted.`);
    }
    if (seen.has(record.id)) {
      throw new Error(`Legacy ${label} payload contains duplicate ID ${record.id}; migration aborted.`);
    }
    seen.add(record.id);
  }
  return value as Record<string, unknown>[];
}

function validateLegacySaved(value: unknown): SavedFormulation[] {
  const records = legacyRecords(value, "formulation");
  for (const record of records) {
    if (!record.input || typeof record.input !== "object" || !record.result || typeof record.result !== "object") {
      throw new Error(`Legacy formulation ${String(record.id)} is missing input or result; migration aborted.`);
    }
  }
  return value as SavedFormulation[];
}

function validateLegacyIngredients(value: unknown): Ingredient[] {
  const records = legacyRecords(value, "ingredient");
  for (const record of records) {
    const name = record.name as { en?: unknown } | undefined;
    if (!name || typeof name.en !== "string" || !name.en.trim()) {
      throw new Error(`Legacy ingredient ${String(record.id)} is missing a name; migration aborted.`);
    }
    if (!record.nutrients || typeof record.nutrients !== "object") {
      throw new Error(`Legacy ingredient ${String(record.id)} is missing nutrients; migration aborted.`);
    }
    for (const [key, value] of Object.entries(record.nutrients as Record<string, unknown>)) {
      if (value === null || value === undefined) continue;
      if (typeof value !== "number" || !Number.isFinite(value) || value < 0) {
        throw new Error(`Legacy ingredient ${String(record.id)} has an invalid ${key} value; migration aborted.`);
      }
    }
    if (typeof record.pricePerKg !== "number" || !Number.isFinite(record.pricePerKg) || record.pricePerKg < 0) {
      throw new Error(`Legacy ingredient ${String(record.id)} has an invalid price; migration aborted.`);
    }
  }
  return value as Ingredient[];
}

export async function initFeedStorage(): Promise<void> {
  if (typeof window === "undefined" || typeof indexedDB === "undefined") return;
  const db = await openDb();
  const migrated = await getPreference<boolean>(MIGRATION_KEY);
  if (migrated) return;

  const savedRaw = window.localStorage.getItem(LOCAL_SAVED);
  const customRaw = window.localStorage.getItem(LOCAL_CUSTOM);
  const lastRaw = window.localStorage.getItem(LOCAL_LAST);
  let saved: SavedFormulation[] = [];
  let custom: Ingredient[] = [];
  let last: SolveResult | null = null;
  try {
    const parsed: unknown = savedRaw ? JSON.parse(savedRaw) : [];
    saved = validateLegacySaved(parsed);
    const parsedCustom: unknown = customRaw ? JSON.parse(customRaw) : [];
    custom = validateLegacyIngredients(parsedCustom);
    last = lastRaw ? (JSON.parse(lastRaw) as SolveResult) : null;
  } catch (error) {
    throw error instanceof Error ? error : new Error("Local data could not be validated; migration aborted without deleting the source.");
  }

  const tx = db.transaction(["formulations", "history", "ingredients", "preferences"], "readwrite");
  const formulations = tx.objectStore("formulations");
  const history = tx.objectStore("history");
  const ingredients = tx.objectStore("ingredients");
  const preferences = tx.objectStore("preferences");
  for (const record of saved) {
    formulations.put(record);
    history.put({
      id: `${record.id}-${record.updatedAt}`,
      formulationId: record.id,
      timestamp: record.updatedAt,
      snapshot: record,
    } satisfies HistoryEntry);
  }
  for (const ingredient of custom) ingredients.put(ingredient);
  if (last) preferences.put({ key: "lastResult", value: last });
  await new Promise<void>((resolve, reject) => {
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error ?? new Error("Migration transaction failed."));
    tx.onabort = () => reject(tx.error ?? new Error("Migration transaction aborted."));
  });

  const migratedFormulations = await getAll<SavedFormulation>("formulations");
  const migratedIngredients = await getAll<Ingredient>("ingredients");
  if (migratedFormulations.length < saved.length || migratedIngredients.length < custom.length) {
    throw new Error("Migration verification failed; localStorage was kept intact.");
  }
  await setPreference(MIGRATION_KEY, true);
}

export async function loadSavedAsync(): Promise<SavedFormulation[]> {
  return (await getAll<SavedFormulation>("formulations"))
    .map((record) => stampLegacyWorkflow(record).record)
    .sort((a, b) => b.updatedAt.localeCompare(a.updatedAt));
}

export async function saveFormulationAsync(
  input: FormulationInput,
  result: SolveResult,
  profileSnapshot?: unknown,
  imported = false,
): Promise<SavedFormulation> {
  const now = new Date().toISOString();
  const existing = (await loadSavedAsync()).find((item) => item.name === input.name);
  const record: SavedFormulation = {
    id: existing?.id ?? `formula-${Date.now().toString(36)}`,
    name: input.name,
    createdAt: existing?.createdAt ?? now,
    updatedAt: now,
    schemaVersion: "2.0.0",
    profileSnapshot: profileSnapshot === undefined ? existing?.profileSnapshot : JSON.parse(JSON.stringify(profileSnapshot)),
    imported,
    input: JSON.parse(JSON.stringify(input)),
    result: JSON.parse(JSON.stringify(result)),
  };
  const db = await openDb();
  const tx = db.transaction(["formulations", "history", "preferences"], "readwrite");
  const done = transactionOutcome(tx, "Save formulation");
  try {
    tx.objectStore("formulations").put(record);
    tx.objectStore("history").put({
      id: `${record.id}-${now}`,
      formulationId: record.id,
      timestamp: now,
      snapshot: JSON.parse(JSON.stringify(record)),
    } satisfies HistoryEntry);
    tx.objectStore("preferences").put({ key: "lastResult", value: result });
  } catch (error) {
    try { tx.abort(); } catch { /* outcome carries the real state */ }
    await done.catch(() => undefined);
    throw error instanceof Error ? error : new Error("Formulation could not be saved.");
  }
  await done;
  return record;
}

export async function getFormulationAsync(id: string): Promise<SavedFormulation | null> {
  const db = await openDb();
  const tx = db.transaction("formulations", "readonly");
  const record = await requestToPromise(tx.objectStore("formulations").get(id) as IDBRequest<SavedFormulation | undefined>);
  return record ?? null;
}

export async function renameFormulationAsync(id: string, name: string): Promise<void> {
  const record = await getFormulationAsync(id);
  if (!record) throw new Error("Formulation not found.");
  if (!name.trim()) throw new Error("Formulation name is required.");
  await put("formulations", { ...record, name: name.trim(), updatedAt: new Date().toISOString() });
}

export async function duplicateFormulationAsync(id: string): Promise<SavedFormulation> {
  const record = await getFormulationAsync(id);
  if (!record) throw new Error("Formulation not found.");
  const now = new Date().toISOString();
  const copy: SavedFormulation = {
    ...JSON.parse(JSON.stringify(record)),
    id: `formula-${Date.now().toString(36)}`,
    name: `${record.name} (copy)`,
    createdAt: now,
    updatedAt: now,
    imported: false,
  };
  await put("formulations", copy);
  await put("history", { id: `${copy.id}-${now}`, formulationId: copy.id, timestamp: now, snapshot: JSON.parse(JSON.stringify(copy)) } satisfies HistoryEntry);
  return copy;
}

export async function deleteSavedAsync(id: string): Promise<void> {
  await remove("formulations", id);
}

export async function loadHistoryAsync(): Promise<HistoryEntry[]> {
  return (await getAll<HistoryEntry>("history")).sort((a, b) => b.timestamp.localeCompare(a.timestamp));
}

export async function getHistoryAsync(id: string): Promise<HistoryEntry | null> {
  const db = await openDb();
  const tx = db.transaction("history", "readonly");
  const record = await requestToPromise(tx.objectStore("history").get(id) as IDBRequest<HistoryEntry | undefined>);
  return record ?? null;
}

export async function loadCustomIngredientsAsync(): Promise<Ingredient[]> {
  return (await getAll<Ingredient>("ingredients")).filter((item) => item.official === false);
}

export async function saveCustomIngredientsAsync(ingredients: Ingredient[]): Promise<void> {
  const db = await openDb();
  const tx = db.transaction("ingredients", "readwrite");
  const store = tx.objectStore("ingredients");
  for (const ingredient of ingredients) store.put(ingredient);
  await new Promise<void>((resolve, reject) => {
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error ?? new Error("Ingredient transaction failed."));
  });
  ingredientCache = null;
}

export async function deleteCustomIngredientAsync(id: string): Promise<void> {
  await remove("ingredients", id);
  ingredientCache = null;
}

export async function allIngredientsAsync(): Promise<Ingredient[]> {
  if (!ingredientCache) ingredientCache = [...INGREDIENTS, ...(await loadCustomIngredientsAsync())];
  return ingredientCache;
}

export function invalidateIngredientCache(): void {
  ingredientCache = null;
}

export async function loadLastResultAsync(): Promise<SolveResult | null> {
  return getPreference<SolveResult>("lastResult");
}

export async function saveLastResultAsync(result: SolveResult): Promise<void> {
  await setPreference("lastResult", result);
}

/** Ingredient edits invalidate the last solved result used by sensitivity analysis. */
export async function clearLastResultAsync(): Promise<void> {
  await put("preferences", { key: "lastResult", value: null });
}

export async function loadProfilesAsync(): Promise<StoredProfile[]> {
  return (await getAll<StoredProfile>("profiles")).sort((a, b) => a.name.localeCompare(b.name));
}

export async function loadCustomProfilesAsync(): Promise<CustomProfile[]> {
  return (await getAll<CustomProfile>("profiles")).sort((a, b) => a.name.localeCompare(b.name));
}

export async function getCustomProfileAsync(id: string): Promise<CustomProfile | null> {
  const db = await openDb();
  const tx = db.transaction("profiles", "readonly");
  const record = await requestToPromise(tx.objectStore("profiles").get(id) as IDBRequest<CustomProfile | undefined>);
  return record ?? null;
}

export async function saveCustomProfileAsync(profile: CustomProfile): Promise<void> {
  await put("profiles", profile);
}

export async function deleteCustomProfileAsync(id: string): Promise<void> {
  await remove("profiles", id);
}

export async function saveProfileAsync(profile: StoredProfile): Promise<void> {
  await put("profiles", profile);
}

export async function deleteProfileAsync(id: string): Promise<void> {
  await remove("profiles", id);
}

export async function appendPriceAsync(entry: Omit<PriceEntry, "id" | "date"> & { date?: string }): Promise<void> {
  await put("prices", {
    ...entry,
    id: `price-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 7)}`,
    date: entry.date ?? new Date().toISOString(),
  } satisfies PriceEntry);
}

export async function loadPricesAsync(): Promise<PriceEntry[]> {
  return (await getAll<PriceEntry>("prices")).sort((a, b) => b.date.localeCompare(a.date));
}

export async function updatePriceAsync(entry: PriceEntry): Promise<void> {
  if (!entry.id) throw new Error("Price record ID is required.");
  if (!Number.isFinite(entry.price) || entry.price < 0) throw new Error("Price must be finite and non-negative.");
  await put("prices", { ...entry, id: entry.id });
}

export async function deletePriceAsync(id: string): Promise<void> {
  await remove("prices", id);
}

export async function loadPricesForIngredientAsync(ingredientId: string): Promise<PriceEntry[]> {
  const db = await openDb();
  const tx = db.transaction("prices", "readonly");
  const entries = await requestToPromise(tx.objectStore("prices").index("ingredientId").getAll(ingredientId) as unknown as IDBRequest<PriceEntry[]>);
  return entries.sort((a, b) => b.date.localeCompare(a.date));
}

export interface BackupSnapshot {
  formulations: SavedFormulation[];
  history: HistoryEntry[];
  ingredients: Ingredient[];
  profiles: CustomProfile[];
  prices: PriceEntry[];
}

export async function loadBackupAsync(): Promise<BackupSnapshot> {
  return {
    formulations: await loadSavedAsync(),
    history: await loadHistoryAsync(),
    ingredients: await loadCustomIngredientsAsync(),
    profiles: await loadCustomProfilesAsync(),
    prices: await loadPricesAsync(),
  };
}

/** Transactional restore. Merge skips conflicting formulations; other conflicts are remapped with reference updates. */
export async function restoreBackupAsync(data: BackupSnapshot, mode: "merge" | "replace"): Promise<{ formulations: number; ingredients: number; profiles: number; prices: number }> {
  const existing = {
    formulations: new Set((await loadSavedAsync()).map((item) => item.id)),
    ingredients: new Set((await loadCustomIngredientsAsync()).map((item) => item.id)),
    profiles: new Set((await loadCustomProfilesAsync()).map((item) => item.id)),
    prices: new Set((await loadPricesAsync()).map((item) => item.id)),
  };
  const existingHistory = new Set((await loadHistoryAsync()).map((item) => item.id));
  const suffix = Date.now().toString(36);
  const maps = buildBackupIdMaps(data, existing, mode, suffix);
  const remapped = remapBackup(data, maps);

  const knownIngredients = new Set([
    ...INGREDIENTS.map((item) => item.id),
    ...existing.ingredients,
    ...remapped.ingredients.map((item) => item.id),
  ]);
  const knownProfiles = new Set([
    ...REQUIREMENT_PROFILES.map((item) => item.id),
    ...existing.profiles,
    ...remapped.profiles.map((item) => item.id),
  ]);
  for (const record of remapped.formulations) {
    for (const selection of record.input.selections) {
      if (!knownIngredients.has(selection.ingredientId)) {
        throw new Error(`Backup formulation references missing ingredient ${selection.ingredientId}; nothing was restored.`);
      }
    }
    if (record.input.profileId && !knownProfiles.has(record.input.profileId)) {
      throw new Error(`Backup formulation references missing nutrient profile ${record.input.profileId}; nothing was restored.`);
    }
    for (const row of record.result.composition ?? []) {
      if (!knownIngredients.has(row.ingredientId)) {
        throw new Error(`Backup result references missing ingredient ${row.ingredientId}; nothing was restored.`);
      }
    }
  }
  for (const price of remapped.prices) {
    if (!knownIngredients.has(price.ingredientId)) {
      throw new Error(`Backup price references missing ingredient ${price.ingredientId}; nothing was restored.`);
    }
  }

  const seenHistory = new Set<string>();
  for (const record of remapped.history) {
    if (seenHistory.has(record.id)) throw new Error("Backup contains duplicate history IDs; nothing was restored.");
    seenHistory.add(record.id);
  }
  const usedHistoryIds = new Set(existingHistory);

  const db = await openDb();
  const tx = db.transaction(["formulations", "history", "ingredients", "profiles", "prices"], "readwrite");
  const outcome = transactionOutcome(tx, "Restore");
  const used = { formulations: 0, ingredients: 0, profiles: 0, prices: 0 };
  try {
    const stores = {
      formulations: tx.objectStore("formulations"),
      history: tx.objectStore("history"),
      ingredients: tx.objectStore("ingredients"),
      profiles: tx.objectStore("profiles"),
      prices: tx.objectStore("prices"),
    };
    if (mode === "replace") {
      for (const store of Object.values(stores)) store.clear();
    }
    for (const record of remapped.formulations) {
      stores.formulations.put(record);
      used.formulations += 1;
    }
    for (const record of remapped.history) {
      let id = record.id;
      if (mode === "merge" && usedHistoryIds.has(id)) {
        const base = id;
        id = `${base}-restored-${suffix}`;
        let counter = 2;
        while (usedHistoryIds.has(id)) id = `${base}-restored-${suffix}-${counter++}`;
      }
      usedHistoryIds.add(id);
      stores.history.put({ ...record, id });
    }
    for (const record of remapped.ingredients) {
      stores.ingredients.put({ ...record, official: false, verificationStatus: "unverified" });
      used.ingredients += 1;
    }
    for (const record of remapped.profiles) {
      stores.profiles.put({ ...record, verificationStatus: "USER_PROVIDED", licenseStatus: "LICENSE_UNRESOLVED", productionEligible: false });
      used.profiles += 1;
    }
    for (const record of remapped.prices) {
      stores.prices.put(record);
      used.prices += 1;
    }
  } catch (error) {
    // A synchronous exception alone never rolls back an IndexedDB transaction.
    // Abort explicitly and wait for the final outcome before reporting failure.
    try {
      tx.abort();
    } catch {
      /* transaction already finished; the outcome promise carries the real state */
    }
    await outcome.catch(() => undefined);
    const detail = error instanceof Error && error.message ? ` ${error.message}` : "";
    throw new Error(`Restore failed; existing data was preserved.${detail}`);
  }
  try {
    await outcome;
  } catch {
    throw new Error("Restore failed; existing data was preserved. The restore transaction did not commit.");
  }
  return used;
}

export async function clearAllAsync(): Promise<void> {
  const db = await openDb();
  const stores = ["formulations", "history", "ingredients", "profiles", "prices", "preferences"];
  const tx = db.transaction(stores, "readwrite");
  for (const store of stores) tx.objectStore(store).clear();
  ingredientCache = null;
  await new Promise<void>((resolve, reject) => {
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error ?? new Error("Clear transaction failed."));
  });
}
