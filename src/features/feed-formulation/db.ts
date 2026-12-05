import type { FormulationInput, Ingredient, SolveResult } from "@/lib/nutrition/types";
import { INGREDIENTS } from "@/data/feed/ingredients";
import { stampLegacyWorkflow } from "@/lib/nutrition/migration-v2";
import type { CustomProfile } from "@/lib/nutrition/profiles";

const DB_NAME = "unggaslabs-feed";
const DB_VERSION = 1;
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

function openDb(): Promise<IDBDatabase> {
  if (typeof indexedDB === "undefined") return Promise.reject(new Error("IndexedDB is unavailable."));
  if (dbPromise) return dbPromise;
  dbPromise = new Promise((resolve, reject) => {
    const request = indexedDB.open(DB_NAME, DB_VERSION);
    request.onerror = () => reject(request.error ?? new Error("IndexedDB open failed."));
    request.onupgradeneeded = () => {
      const db = request.result;
      if (!db.objectStoreNames.contains("formulations")) db.createObjectStore("formulations", { keyPath: "id" });
      if (!db.objectStoreNames.contains("history")) db.createObjectStore("history", { keyPath: "id" });
      if (!db.objectStoreNames.contains("ingredients")) db.createObjectStore("ingredients", { keyPath: "id" });
      if (!db.objectStoreNames.contains("profiles")) db.createObjectStore("profiles", { keyPath: "id" });
      if (!db.objectStoreNames.contains("prices")) db.createObjectStore("prices", { keyPath: "id" });
      if (!db.objectStoreNames.contains("preferences")) db.createObjectStore("preferences", { keyPath: "key" });
    };
    request.onsuccess = () => resolve(request.result);
  });
  return dbPromise;
}

function requestToPromise<T>(request: IDBRequest<T>): Promise<T> {
  return new Promise((resolve, reject) => {
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error ?? new Error("IndexedDB request failed."));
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
  await requestToPromise(tx.objectStore(store).put(value as unknown as Record<string, unknown>));
}

async function remove(store: string, id: string): Promise<void> {
  const db = await openDb();
  const tx = db.transaction(store, "readwrite");
  await requestToPromise(tx.objectStore(store).delete(id));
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
    if (Array.isArray(parsed)) saved = parsed as SavedFormulation[];
    const parsedCustom: unknown = customRaw ? JSON.parse(customRaw) : [];
    if (Array.isArray(parsedCustom)) custom = parsedCustom as Ingredient[];
    last = lastRaw ? (JSON.parse(lastRaw) as SolveResult) : null;
  } catch {
    throw new Error("Local data could not be parsed; migration aborted without deleting the source.");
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

export async function saveFormulationAsync(input: FormulationInput, result: SolveResult): Promise<SavedFormulation> {
  const now = new Date().toISOString();
  const existing = (await loadSavedAsync()).find((item) => item.name === input.name);
  const record: SavedFormulation = {
    id: existing?.id ?? `formula-${Date.now().toString(36)}`,
    name: input.name,
    createdAt: existing?.createdAt ?? now,
    updatedAt: now,
    input,
    result,
  };
  await put("formulations", record);
  await put("history", {
    id: `${record.id}-${now}`,
    formulationId: record.id,
    timestamp: now,
    snapshot: record,
  } satisfies HistoryEntry);
  await setPreference("lastResult", result);
  return record;
}

export async function deleteSavedAsync(id: string): Promise<void> {
  await remove("formulations", id);
}

export async function loadHistoryAsync(): Promise<HistoryEntry[]> {
  return (await getAll<HistoryEntry>("history")).sort((a, b) => b.timestamp.localeCompare(a.timestamp));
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
}

export async function deleteCustomIngredientAsync(id: string): Promise<void> {
  await remove("ingredients", id);
}

export async function allIngredientsAsync(): Promise<Ingredient[]> {
  return [...INGREDIENTS, ...(await loadCustomIngredientsAsync())];
}

export async function loadLastResultAsync(): Promise<SolveResult | null> {
  return getPreference<SolveResult>("lastResult");
}

export async function saveLastResultAsync(result: SolveResult): Promise<void> {
  await setPreference("lastResult", result);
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

export async function clearAllAsync(): Promise<void> {
  const db = await openDb();
  const stores = ["formulations", "history", "ingredients", "profiles", "prices", "preferences"];
  const tx = db.transaction(stores, "readwrite");
  for (const store of stores) tx.objectStore(store).clear();
  await new Promise<void>((resolve, reject) => {
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error ?? new Error("Clear transaction failed."));
  });
}
