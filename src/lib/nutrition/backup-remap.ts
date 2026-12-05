import type { BackupData } from "./interchange";
import type { SavedFormulation } from "@/features/feed-formulation/db";

export interface ExistingBackupIds {
  formulations: Set<string>;
  ingredients: Set<string>;
  profiles: Set<string>;
  prices: Set<string>;
}

export interface BackupIdMaps {
  ingredients: Map<string, string>;
  profiles: Map<string, string>;
  prices: Map<string, string>;
  skippedFormulations: Set<string>;
}

function conflictId(id: string, suffix: string): string {
  return `${id}-restored-${suffix}`;
}

function uniqueId(candidate: string, used: Set<string>): string {
  let id = candidate;
  let counter = 2;
  while (used.has(id)) id = `${candidate}-${counter++}`;
  return id;
}

/**
 * Builds one deterministic ID map before any record is written.
 * Merge keeps conflicting formulations out (their history is skipped too); other
 * conflicting records get a new ID so that references can be remapped in one pass.
 */
export function buildBackupIdMaps(
  data: BackupData,
  existing: ExistingBackupIds,
  mode: "merge" | "replace",
  suffix: string,
): BackupIdMaps {
  const maps: BackupIdMaps = {
    ingredients: new Map(),
    profiles: new Map(),
    prices: new Map(),
    skippedFormulations: new Set(),
  };
  const usedIngredients = new Set(existing.ingredients);
  const usedProfiles = new Set(existing.profiles);
  const usedPrices = new Set(existing.prices);

  for (const record of data.ingredients) {
    if (maps.ingredients.has(record.id)) throw new Error("Backup contains duplicate ingredient IDs.");
    const id = uniqueId(mode === "merge" && existing.ingredients.has(record.id) ? conflictId(record.id, suffix) : record.id, usedIngredients);
    maps.ingredients.set(record.id, id);
    usedIngredients.add(id);
  }
  for (const record of data.profiles) {
    if (maps.profiles.has(record.id)) throw new Error("Backup contains duplicate profile IDs.");
    const id = uniqueId(mode === "merge" && existing.profiles.has(record.id) ? conflictId(record.id, suffix) : record.id, usedProfiles);
    maps.profiles.set(record.id, id);
    usedProfiles.add(id);
  }
  for (const record of data.prices) {
    if (maps.prices.has(record.id)) throw new Error("Backup contains duplicate price IDs.");
    const id = uniqueId(mode === "merge" && existing.prices.has(record.id) ? conflictId(record.id, suffix) : record.id, usedPrices);
    maps.prices.set(record.id, id);
    usedPrices.add(id);
  }
  const seenFormulations = new Set<string>();
  for (const record of data.formulations) {
    if (seenFormulations.has(record.id)) throw new Error("Backup contains duplicate formulation IDs.");
    seenFormulations.add(record.id);
    if (mode === "merge" && existing.formulations.has(record.id)) maps.skippedFormulations.add(record.id);
  }
  return maps;
}

function remapFormulation(record: SavedFormulation, maps: BackupIdMaps): SavedFormulation {
  const copy = structuredClone(record);
  copy.input.selections = copy.input.selections.map((selection) => ({
    ...selection,
    ingredientId: maps.ingredients.get(selection.ingredientId) ?? selection.ingredientId,
  }));
  if (copy.input.profileId) copy.input.profileId = maps.profiles.get(copy.input.profileId) ?? copy.input.profileId;
  if (copy.result?.input) {
    copy.result.input.selections = copy.result.input.selections.map((selection) => ({
      ...selection,
      ingredientId: maps.ingredients.get(selection.ingredientId) ?? selection.ingredientId,
    }));
    if (copy.result.input.profileId) copy.result.input.profileId = maps.profiles.get(copy.result.input.profileId) ?? copy.result.input.profileId;
  }
  if (Array.isArray(copy.result?.composition)) {
    copy.result.composition = copy.result.composition.map((row) => ({
      ...row,
      ingredientId: maps.ingredients.get(row.ingredientId) ?? row.ingredientId,
    }));
  }
  if (copy.profileSnapshot && typeof copy.profileSnapshot === "object" && "id" in copy.profileSnapshot) {
    const snapshot = copy.profileSnapshot as { id?: string };
    if (snapshot.id) snapshot.id = maps.profiles.get(snapshot.id) ?? snapshot.id;
  }
  return copy;
}

export function remapBackup(data: BackupData, maps: BackupIdMaps): {
  formulations: SavedFormulation[];
  history: BackupData["history"];
  ingredients: BackupData["ingredients"];
  profiles: BackupData["profiles"];
  prices: BackupData["prices"];
} {
  return {
    formulations: data.formulations
      .filter((record) => !maps.skippedFormulations.has(record.id))
      .map((record) => remapFormulation(record, maps)),
    history: data.history
      .filter((record) => !maps.skippedFormulations.has(record.formulationId))
      .map((record) => ({
        ...structuredClone(record),
        snapshot: remapFormulation(record.snapshot, maps),
      })),
    ingredients: data.ingredients.map((record) => ({
      ...structuredClone(record),
      id: maps.ingredients.get(record.id) ?? record.id,
    })),
    profiles: data.profiles.map((record) => ({
      ...structuredClone(record),
      id: maps.profiles.get(record.id) ?? record.id,
    })),
    prices: data.prices.map((record) => ({
      ...structuredClone(record),
      id: maps.prices.get(record.id) ?? record.id,
      ingredientId: maps.ingredients.get(record.ingredientId) ?? record.ingredientId,
    })),
  };
}
