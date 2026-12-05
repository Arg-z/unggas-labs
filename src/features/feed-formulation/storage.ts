import type { FormulationInput, Ingredient, SolveResult } from "@/lib/nutrition/types";
import { INGREDIENTS } from "@/data/feed/ingredients";
import { PROFILE_BY_ID } from "@/data/feed/requirements";
import { stampLegacyWorkflow } from "@/lib/nutrition/migration-v2";

const SAVED_KEY = "ul-ff-saved";
const CUSTOM_KEY = "ul-ff-custom-ingredients";
const LAST_KEY = "ul-ff-last-result";

export interface SavedFormulation {
  id: string;
  name: string;
  createdAt: string;
  updatedAt: string;
  schemaVersion?: string;
  input: FormulationInput;
  result: SolveResult;
}

function read<T>(key: string, fallback: T): T {
  if (typeof window === "undefined") return fallback;
  try {
    const raw = window.localStorage.getItem(key);
    if (!raw) return fallback;
    return JSON.parse(raw) as T;
  } catch {
    return fallback;
  }
}

function write(key: string, value: unknown): boolean {
  if (typeof window === "undefined") return false;
  try {
    window.localStorage.setItem(key, JSON.stringify(value));
    return true;
  } catch {
    return false;
  }
}

export function loadSaved(): SavedFormulation[] {
  const value = read<SavedFormulation[]>(SAVED_KEY, []);
  if (!Array.isArray(value)) return [];
  return value.map((record) => stampLegacyWorkflow(record).record);
}

export function saveFormulation(input: FormulationInput, result: SolveResult): SavedFormulation | null {
  if (typeof window === "undefined") return null;
  const now = new Date().toISOString();
  const saved = loadSaved();
  const existing = saved.find((item) => item.name === input.name);
  const record: SavedFormulation = {
    id: existing?.id ?? `formula-${Date.now().toString(36)}`,
    name: input.name,
    createdAt: existing?.createdAt ?? now,
    updatedAt: now,
    input,
    result,
  };
  const next = existing
    ? saved.map((item) => (item.id === record.id ? record : item))
    : [record, ...saved];
  write(SAVED_KEY, next);
  return record;
}

export function updateSaved(record: SavedFormulation): void {
  const saved = loadSaved();
  write(SAVED_KEY, saved.map((item) => (item.id === record.id ? record : item)));
}

export function deleteSaved(id: string): void {
  write(SAVED_KEY, loadSaved().filter((item) => item.id !== id));
}

export function loadCustomIngredients(): Ingredient[] {
  const value = read<Ingredient[]>(CUSTOM_KEY, []);
  return Array.isArray(value) ? value.filter((item) => item.official === false) : [];
}

export function saveCustomIngredients(ingredients: Ingredient[]): boolean {
  return write(CUSTOM_KEY, ingredients);
}

export function allIngredients(): Ingredient[] {
  return [...INGREDIENTS, ...loadCustomIngredients()];
}

export function loadLastResult(): SolveResult | null {
  return read<SolveResult | null>(LAST_KEY, null);
}

export function saveLastResult(result: SolveResult): void {
  write(LAST_KEY, result);
}

export function clearAllLocalData(): void {
  if (typeof window === "undefined") return;
  for (const key of [SAVED_KEY, CUSTOM_KEY, LAST_KEY]) window.localStorage.removeItem(key);
}

export function profileFromInput(input: FormulationInput) {
  return input.profileId ? PROFILE_BY_ID[input.profileId] ?? null : null;
}
