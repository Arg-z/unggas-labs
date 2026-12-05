import { expect, test, type Page } from "@playwright/test";

const ingredient = (id: string, name: string, price: number) => ({
  id,
  name: { en: name, id: name },
  category: "energy",
  nutrients: { me: 3000, cp: 200 },
  pricePerKg: price,
  currency: "IDR",
  priceAsOf: null,
  minInclusionPct: 0,
  maxInclusionPct: 100,
  sourceRef: "local-user",
  dataQuality: "user",
  verificationStatus: "unverified",
  lastVerified: null,
  datasetVersion: "local-1",
  official: false,
  scientific: { licenseStatus: "LICENSE_UNRESOLVED" },
});

const profile = (id: string, name: string) => ({
  id,
  name,
  species: "broiler",
  phase: "starter",
  constraints: [],
  createdAt: "2026-01-01T00:00:00.000Z",
  updatedAt: "2026-01-01T00:00:00.000Z",
  official: false,
  verificationStatus: "USER_PROVIDED",
  licenseStatus: "LICENSE_UNRESOLVED",
  productionEligible: false,
});

const formulation = {
  id: "backup-formula",
  name: "Backup Formula",
  createdAt: "2026-01-01T00:00:00.000Z",
  updatedAt: "2026-01-01T00:00:00.000Z",
  schemaVersion: "2.0.0",
  input: {
    name: "Backup Formula",
    species: "broiler",
    profileId: "conflict-profile",
    batchKg: 100,
    mode: "least-cost",
    selections: [{ ingredientId: "conflict-ing", enabled: true, pricePerKg: 222, minPct: 0, maxPct: 100 }],
    constraints: [],
    manualPct: {},
  },
  result: {
    status: "optimal",
    input: {
      name: "Backup Formula",
      species: "broiler",
      profileId: "conflict-profile",
      batchKg: 100,
      mode: "least-cost",
      selections: [{ ingredientId: "conflict-ing", enabled: true, pricePerKg: 222, minPct: 0, maxPct: 100 }],
      constraints: [],
      manualPct: {},
    },
    composition: [{ ingredientId: "conflict-ing", name: { en: "Backup Ingredient", id: "Backup Ingredient" }, pct: 100, kg: 100, pricePerKg: 222, cost: 222 }],
    nutrients: [],
  },
};

function backupJson() {
  return {
    schemaVersion: "unggaslabs.backup/1.0.0",
    registryVersion: "2.0.0",
    exportedAt: "2026-01-01T00:00:00.000Z",
    data: {
      formulations: [formulation],
      history: [{ id: "backup-history", formulationId: "backup-formula", timestamp: "2026-01-01T00:00:00.000Z", snapshot: formulation }],
      ingredients: [ingredient("conflict-ing", "Backup Ingredient", 222)],
      profiles: [profile("conflict-profile", "Backup Profile")],
      prices: [{ id: "conflict-price", ingredientId: "conflict-ing", price: 222, currency: "IDR", unit: "kg", date: "2026-01-01T00:00:00.000Z", source: "backup" }],
    },
  };
}

async function seedExisting(page: Page) {
  await page.evaluate(async () => {
    const db = await new Promise<IDBDatabase>((resolve, reject) => {
      const request = indexedDB.open("unggaslabs-feed", 2);
      request.onerror = () => reject(request.error);
      request.onsuccess = () => resolve(request.result);
    });
    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction(["ingredients", "profiles", "prices"], "readwrite");
      tx.objectStore("ingredients").put({
        id: "conflict-ing",
        name: { en: "Existing Ingredient", id: "Existing Ingredient" },
        category: "energy",
        nutrients: { me: 2800, cp: 180 },
        pricePerKg: 111,
        currency: "IDR",
        priceAsOf: null,
        minInclusionPct: 0,
        maxInclusionPct: 100,
        sourceRef: "local-user",
        dataQuality: "user",
        verificationStatus: "unverified",
        lastVerified: null,
        datasetVersion: "local-1",
        official: false,
        scientific: { licenseStatus: "LICENSE_UNRESOLVED" },
      });
      tx.objectStore("profiles").put({
        id: "conflict-profile",
        name: "Existing Profile",
        species: "broiler",
        phase: "starter",
        constraints: [],
        createdAt: "2026-01-01T00:00:00.000Z",
        updatedAt: "2026-01-01T00:00:00.000Z",
        official: false,
        verificationStatus: "USER_PROVIDED",
        licenseStatus: "LICENSE_UNRESOLVED",
        productionEligible: false,
      });
      tx.objectStore("prices").put({ id: "conflict-price", ingredientId: "conflict-ing", price: 111, currency: "IDR", unit: "kg", date: "2026-01-01T00:00:00.000Z", source: "existing" });
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error);
    });
  });
}

type StoredIngredient = { id: string; name: { en: string }; pricePerKg: number };
type StoredProfile = { id: string };
type StoredPrice = { id: string; ingredientId: string };
type StoredFormulation = {
  id: string;
  input: { profileId?: string | null; selections: { ingredientId: string }[] };
  result: { composition: { ingredientId: string }[] };
};
type StoredHistory = { formulationId: string; snapshot: { input: { selections: { ingredientId: string }[] } } };
type BackupState = {
  ingredients: StoredIngredient[];
  profiles: StoredProfile[];
  prices: StoredPrice[];
  formulations: StoredFormulation[];
  history: StoredHistory[];
};

async function state(page: Page): Promise<BackupState> {
  return page.evaluate(async () => {
    const db = await new Promise<IDBDatabase>((resolve, reject) => {
      const request = indexedDB.open("unggaslabs-feed", 2);
      request.onerror = () => reject(request.error);
      request.onsuccess = () => resolve(request.result);
    });
    const read = <T>(store: string) =>
      new Promise<T[]>((resolve, reject) => {
        const request = db.transaction(store, "readonly").objectStore(store).getAll();
        request.onsuccess = () => resolve(request.result as T[]);
        request.onerror = () => reject(request.error);
      });
    return {
      ingredients: await read<StoredIngredient>("ingredients"),
      profiles: await read<StoredProfile>("profiles"),
      prices: await read<StoredPrice>("prices"),
      formulations: await read<StoredFormulation>("formulations"),
      history: await read<StoredHistory>("history"),
    };
  });
}

test("backup merge remaps conflicting IDs, keeps references valid and does not overwrite existing data", async ({ page }) => {
  test.setTimeout(120_000);
  await page.goto("/feed-formulation/data-management");
  await page.getByText("Current local data").waitFor();
  await seedExisting(page);
  const payload = backupJson();

  await page.getByLabel("Restore backup JSON").setInputFiles({
    name: "backup.json",
    mimeType: "application/json",
    buffer: Buffer.from(JSON.stringify(payload)),
  });
  await expect(page.getByText("Restore preview")).toBeVisible();
  await page.getByRole("button", { name: "Restore merge" }).click();
  await expect(page.getByText(/Restored /)).toBeVisible();

  const first = await state(page);
  const existingIngredient = first.ingredients.find((item) => item.id === "conflict-ing");
  const restoredIngredient = first.ingredients.find((item) => String(item.id).startsWith("conflict-ing-restored-"));
  const restoredProfile = first.profiles.find((item) => String(item.id).startsWith("conflict-profile-restored-"));
  const restoredPrice = first.prices.find((item) => String(item.id).startsWith("conflict-price-restored-"));
  const saved = first.formulations.find((item) => item.id === "backup-formula");
  const savedHistory = first.history.find((item) => item.formulationId === "backup-formula");

  expect(existingIngredient?.name.en).toBe("Existing Ingredient");
  expect(existingIngredient?.pricePerKg).toBe(111);
  expect(restoredIngredient?.name.en).toBe("Backup Ingredient");
  expect(restoredProfile).toBeTruthy();
  expect(restoredPrice?.ingredientId).toBe(restoredIngredient?.id);
  expect(saved?.input.selections[0].ingredientId).toBe(restoredIngredient?.id);
  expect(saved?.input.profileId).toBe(restoredProfile?.id);
  expect(saved?.result.composition[0].ingredientId).toBe(restoredIngredient?.id);
  expect(savedHistory?.snapshot.input.selections[0].ingredientId).toBe(restoredIngredient?.id);
  expect(first.ingredients.some((item) => item.id === saved?.input.selections[0].ingredientId)).toBe(true);

  await page.getByLabel("Restore backup JSON").setInputFiles({
    name: "backup.json",
    mimeType: "application/json",
    buffer: Buffer.from(JSON.stringify(payload)),
  });
  await expect(page.getByText("Restore preview")).toBeVisible();
  await page.getByRole("button", { name: "Restore merge" }).click();
  await expect(page.getByText(/Restored /)).toBeVisible();
  const second = await state(page);
  expect(second.formulations.filter((item) => item.id === "backup-formula")).toHaveLength(1);
  expect(second.history.filter((item) => item.formulationId === "backup-formula")).toHaveLength(1);
  expect(second.ingredients.some((item) => item.id === restoredIngredient?.id)).toBe(true);
});
