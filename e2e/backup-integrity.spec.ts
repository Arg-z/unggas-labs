import { expect, test, type Page } from "@playwright/test";

const DB_NAME = "unggaslabs-feed";

type IngredientRow = {
  id: string;
  name: { en: string };
  pricePerKg: number;
  nutrients?: Record<string, unknown>;
  scientific?: {
    licenseStatus?: string;
    nutrientDefinitionsV2?: { me?: string };
    nutrientUnitsV2?: { me?: string };
    nutrientBasesV2?: { me?: string };
  };
  verificationStatus?: string;
};

type ProfileRow = {
  id: string;
  name: string;
  constraints?: Record<string, unknown>[];
  verificationStatus?: string;
  licenseStatus?: string;
  productionEligible?: boolean;
};

type PriceRow = {
  id: string;
  ingredientId: string;
  price: number;
  currency: string;
  unit: string;
  date: string;
  source: string;
};

type FormulationRow = {
  id: string;
  name: string;
  input: {
    profileId?: string | null;
    dataPolicy?: string;
    selections: { ingredientId: string; pricePerKg: number }[];
  };
  result: {
    verification?: unknown;
    scientific?: unknown;
    input?: { dataPolicy?: string };
    composition?: { ingredientId: string }[];
    nutrients?: unknown[];
  };
  profileSnapshot?: { id?: string; constraints?: Record<string, unknown>[] } | null;
};

type HistoryRow = {
  id: string;
  formulationId: string;
  snapshot: FormulationRow;
};

type State = {
  ingredients: IngredientRow[];
  profiles: ProfileRow[];
  prices: PriceRow[];
  formulations: FormulationRow[];
  history: HistoryRow[];
};

const INGREDIENT_SCIENTIFIC = {
  licenseStatus: "LICENSE_UNRESOLVED",
  nutrientDefinitionsV2: { me: "energy_me_unspecified" },
  nutrientUnitsV2: { me: "kcal/kg" },
  nutrientBasesV2: { me: "as_fed" },
};

function ingredient(id: string, name: string, price: number, extra: Record<string, unknown> = {}) {
  return {
    id,
    name: { en: name, id: name },
    category: "energy",
    nutrients: { me: 3000, cp: 200, lys: 11 },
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
    scientific: INGREDIENT_SCIENTIFIC,
    ...extra,
  };
}

function profile(id: string, name: string, minCp: number, extra: Record<string, unknown> = {}) {
  return {
    id,
    name,
    species: "broiler",
    phase: "starter",
    constraints: [{ nutrientId: "cp", enabled: true, min: minCp, hard: true }],
    createdAt: "2026-01-01T00:00:00.000Z",
    updatedAt: "2026-01-01T00:00:00.000Z",
    official: false,
    verificationStatus: "USER_PROVIDED",
    licenseStatus: "LICENSE_UNRESOLVED",
    productionEligible: false,
    ...extra,
  };
}

function priceRecord(id: string, ingredientId: string, price: number, extra: Record<string, unknown> = {}) {
  return {
    id,
    ingredientId,
    price,
    currency: "IDR",
    unit: "kg",
    date: "2026-01-01T00:00:00.000Z",
    source: "user",
    ...extra,
  };
}

function formulationRecord(id: string, name: string, ingredientId: string, profileId: string | null, price = 900, extra: Record<string, unknown> = {}) {
  const input = {
    name,
    species: "broiler",
    profileId,
    batchKg: 100,
    mode: "least-cost",
    selections: [{ ingredientId, enabled: true, pricePerKg: price, minPct: 0, maxPct: 100 }],
    constraints: [],
    manualPct: {},
    dataPolicy: "production",
  };
  return {
    id,
    name,
    createdAt: "2026-01-01T00:00:00.000Z",
    updatedAt: "2026-01-01T00:00:00.000Z",
    schemaVersion: "2.0.0",
    input,
    result: {
      status: "optimal",
      message: "solver result",
      input: { ...input },
      composition: [{ ingredientId, name: { en: "Ingredient", id: "Ingredient" }, pct: 100, kg: 100, pricePerKg: price, cost: price }],
      nutrients: [{ nutrientId: "cp", value: 18, unit: "%", status: "ok" }],
      verification: { passed: true },
      scientific: { ok: true, eligibleCoefficients: 99 },
    },
    profileSnapshot: profileId
      ? { id: profileId, name: "Snapshot", constraints: [{ nutrientId: "cp", enabled: true, min: 16, hard: true }], verificationStatus: "USER_PROVIDED", licenseStatus: "OPEN_COMMERCIAL", productionEligible: true }
      : null,
    ...extra,
  };
}

function historyRecord(id: string, formulationId: string, snapshot: Record<string, unknown>) {
  return { id, formulationId, timestamp: "2026-01-01T00:00:00.000Z", snapshot };
}

function backup(data: {
  ingredients?: Record<string, unknown>[];
  profiles?: Record<string, unknown>[];
  prices?: Record<string, unknown>[];
  formulations?: Record<string, unknown>[];
  history?: Record<string, unknown>[];
}) {
  return {
    schemaVersion: "unggaslabs.backup/1.0.0",
    registryVersion: "2.0.0",
    exportedAt: "2026-01-01T00:00:00.000Z",
    data: {
      formulations: data.formulations ?? [],
      history: data.history ?? [],
      ingredients: data.ingredients ?? [],
      profiles: data.profiles ?? [],
      prices: data.prices ?? [],
    },
  };
}

async function openDataManagement(page: Page) {
  await page.goto("/feed-formulation/data-management");
  await page.getByText("Current local data").waitFor();
}

async function seed(page: Page, data: Record<string, Record<string, unknown>[]>) {
  await page.evaluate(async ({ dbName, data }) => {
    const db = await new Promise<IDBDatabase>((resolve, reject) => {
      const request = indexedDB.open(dbName, 3);
      request.onerror = () => reject(request.error);
      request.onupgradeneeded = () => {
        const upgraded = request.result;
        const dataStores = ["formulations", "history", "ingredients", "profiles", "prices"] as const;
        for (const store of [...dataStores, "preferences", "metadata"] as const) {
          if (!upgraded.objectStoreNames.contains(store)) upgraded.createObjectStore(store, { keyPath: store === "preferences" || store === "metadata" ? "key" : "id" });
        }
        const tx = request.transaction;
        if (!tx) return;
        const formulations = tx.objectStore("formulations");
        const history = tx.objectStore("history");
        const ingredients = tx.objectStore("ingredients");
        const profiles = tx.objectStore("profiles");
        const prices = tx.objectStore("prices");
        if (!formulations.indexNames.contains("name")) formulations.createIndex("name", "name");
        if (!history.indexNames.contains("formulationId")) history.createIndex("formulationId", "formulationId");
        if (!ingredients.indexNames.contains("name")) ingredients.createIndex("name", "name.en");
        if (!profiles.indexNames.contains("name")) profiles.createIndex("name", "name");
        if (!prices.indexNames.contains("ingredientId")) prices.createIndex("ingredientId", "ingredientId");
        if (!prices.indexNames.contains("date")) prices.createIndex("date", "date");
      };
      request.onsuccess = () => resolve(request.result);
    });
    const stores = Object.keys(data).filter((key) => data[key]?.length);
    if (stores.length === 0) {
      db.close();
      return;
    }
    const tx = db.transaction(stores, "readwrite");
    for (const store of stores) {
      for (const record of data[store] ?? []) tx.objectStore(store).put(record);
    }
    await new Promise<void>((resolve, reject) => {
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error);
      tx.onabort = () => reject(tx.error);
    });
    db.close();
  }, { dbName: DB_NAME, data });
}

async function state(page: Page): Promise<State> {
  return page.evaluate(async (dbName) => {
    const db = await new Promise<IDBDatabase>((resolve, reject) => {
      const request = indexedDB.open(dbName);
      request.onerror = () => reject(request.error);
      request.onsuccess = () => resolve(request.result);
    });
    const read = <T,>(store: string) =>
      new Promise<T[]>((resolve, reject) => {
        const request = db.transaction(store, "readonly").objectStore(store).getAll();
        request.onsuccess = () => resolve(request.result as T[]);
        request.onerror = () => reject(request.error);
      });
    const result = {
      ingredients: await read<IngredientRow>("ingredients"),
      profiles: await read<ProfileRow>("profiles"),
      prices: await read<PriceRow>("prices"),
      formulations: await read<FormulationRow>("formulations"),
      history: await read<HistoryRow>("history"),
    };
    db.close();
    return result;
  }, DB_NAME);
}

async function uploadBackup(page: Page, payload: unknown) {
  await openDataManagement(page);
  await page.getByLabel("Restore backup JSON").setInputFiles({
    name: "backup.json",
    mimeType: "application/json",
    buffer: Buffer.from(JSON.stringify(payload)),
  });
  await expect(page.getByText("Restore preview")).toBeVisible();
}

async function restoreMerge(page: Page, payload: unknown) {
  await uploadBackup(page, payload);
  await page.getByRole("button", { name: "Restore merge" }).click();
  await expect(page.getByRole("status")).toContainText(/Restored /);
}

async function uploadText(page: Page, text: string) {
  await openDataManagement(page);
  await page.getByLabel("Restore backup JSON").setInputFiles({
    name: "backup.json",
    mimeType: "application/json",
    buffer: Buffer.from(text),
  });
}

function baselineSeed() {
  const existingIngredient = ingredient("existing-ing", "Existing Ingredient", 100);
  const existingProfile = profile("existing-prof", "Existing Profile", 18);
  const existingForm = formulationRecord("existing-form", "Existing Formula", "existing-ing", "existing-prof");
  return {
    ingredients: [existingIngredient],
    profiles: [existingProfile],
    prices: [priceRecord("existing-price", "existing-ing", 100, { source: "existing" })],
    formulations: [existingForm],
    history: [historyRecord("existing-hist", "existing-form", existingForm)],
  };
}

type FaultEvent = { event: string; store?: string; tx?: string; t: number };
type FaultLog = { events: FaultEvent[]; counts: Record<string, number> };

async function installFaultInjection(page: Page, targetStore: string) {
  await page.evaluate((storeName) => {
    const scope = window as unknown as {
      __faultLog?: FaultLog;
      __faultRestore?: () => void;
    };
    let sequence = 0;
    const txIds = new WeakMap<IDBTransaction, string>();
    const log = (event: string, store?: string, tx?: string) => scope.__faultLog?.events.push({ event, store, tx, t: performance.now() });
    scope.__faultLog = { events: [], counts: {} };
    const originalPut = IDBObjectStore.prototype.put;
    const originalDelete = IDBObjectStore.prototype.delete;
    const originalClear = IDBObjectStore.prototype.clear;
    const originalTransaction = IDBDatabase.prototype.transaction;
    scope.__faultRestore = () => {
      IDBObjectStore.prototype.put = originalPut;
      IDBObjectStore.prototype.delete = originalDelete;
      IDBObjectStore.prototype.clear = originalClear;
      IDBDatabase.prototype.transaction = originalTransaction;
    };
    (IDBDatabase.prototype as unknown as Record<string, unknown>).transaction = function (this: IDBDatabase, ...args: unknown[]) {
      const tx = (originalTransaction as (...a: unknown[]) => IDBTransaction).apply(this, args);
      const txId = String(++sequence);
      txIds.set(tx, txId);
      log("transaction-created", Array.from(tx.objectStoreNames).join(","), txId);
      tx.addEventListener("abort", () => log("transaction-abort", undefined, txId));
      tx.addEventListener("complete", () => log("transaction-complete", undefined, txId));
      return tx;
    };
    const patch = (method: "put" | "delete" | "clear") => {
      const original = { put: originalPut, delete: originalDelete, clear: originalClear }[method];
      (IDBObjectStore.prototype as unknown as Record<string, unknown>)[method] = function (this: IDBObjectStore, ...args: unknown[]) {
        const key = `${this.name}.${method}`;
        const logfile = scope.__faultLog;
        if (logfile) logfile.counts[key] = (logfile.counts[key] ?? 0) + 1;
        const txId = txIds.get(this.transaction);
        log(method, this.name, txId);
        if (method === "put" && this.name === storeName) {
          log("fault-injected", this.name, txId);
          throw new DOMException("Injected restore failure", "QuotaExceededError");
        }
        const request = (original as (...a: unknown[]) => IDBRequest).apply(this, args);
        request.addEventListener("success", () => log("request-success", this.name, txId));
        log("request-issued", this.name, txId);
        return request;
      };
    };
    patch("put");
    patch("delete");
    patch("clear");
  }, targetStore);
}

/**
 * Genuine asynchronous failure: the target store's put is replaced by two
 * `add` requests with the same key. Earlier writes in the same transaction
 * succeed, then the second add raises ConstraintError and the browser aborts
 * the transaction before commit.
 */
async function installAsyncConstraintFault(page: Page, targetStore: string) {
  await page.evaluate((storeName) => {
    const scope = window as unknown as {
      __faultLog?: FaultLog;
      __faultRestore?: () => void;
    };
    let sequence = 0;
    const txIds = new WeakMap<IDBTransaction, string>();
    const log = (event: string, store?: string, tx?: string) => scope.__faultLog?.events.push({ event, store, tx, t: performance.now() });
    scope.__faultLog = { events: [], counts: {} };
    const originalPut = IDBObjectStore.prototype.put;
    const originalDelete = IDBObjectStore.prototype.delete;
    const originalClear = IDBObjectStore.prototype.clear;
    const originalTransaction = IDBDatabase.prototype.transaction;
    scope.__faultRestore = () => {
      IDBObjectStore.prototype.put = originalPut;
      IDBObjectStore.prototype.delete = originalDelete;
      IDBObjectStore.prototype.clear = originalClear;
      IDBDatabase.prototype.transaction = originalTransaction;
    };
    (IDBDatabase.prototype as unknown as Record<string, unknown>).transaction = function (this: IDBDatabase, ...args: unknown[]) {
      const tx = (originalTransaction as (...a: unknown[]) => IDBTransaction).apply(this, args);
      const txId = String(++sequence);
      txIds.set(tx, txId);
      log("transaction-created", Array.from(tx.objectStoreNames).join(","), txId);
      tx.addEventListener("abort", () => log("transaction-abort", undefined, txId));
      tx.addEventListener("complete", () => log("transaction-complete", undefined, txId));
      return tx;
    };
    const patch = (method: "put" | "delete" | "clear") => {
      const original = { put: originalPut, delete: originalDelete, clear: originalClear }[method];
      (IDBObjectStore.prototype as unknown as Record<string, unknown>)[method] = function (this: IDBObjectStore, ...args: unknown[]) {
        const key = `${this.name}.${method}`;
        const logfile = scope.__faultLog;
        if (logfile) logfile.counts[key] = (logfile.counts[key] ?? 0) + 1;
        const txId = txIds.get(this.transaction);
        log(method, this.name, txId);
        if (method === "put" && this.name === storeName) {
          log("fault-injected", this.name, txId);
          const add = IDBObjectStore.prototype.add.bind(this) as (...a: unknown[]) => IDBRequest;
          const first = add(args[0]);
          first.addEventListener("success", () => log("request-success", this.name, txId));
          const second = add(args[0]);
          second.addEventListener("error", () => log("fault-request-error", this.name, txId));
          return first;
        }
        const request = (original as (...a: unknown[]) => IDBRequest).apply(this, args);
        request.addEventListener("success", () => log("request-success", this.name, txId));
        log("request-issued", this.name, txId);
        return request;
      };
    };
    patch("put");
    patch("delete");
    patch("clear");
  }, targetStore);
}

async function readFaultLog(page: Page): Promise<FaultLog> {
  return page.evaluate(() => (window as unknown as { __faultLog: FaultLog }).__faultLog);
}

function eventIndex(log: FaultLog, event: string): number {
  return log.events.findIndex((entry) => entry.event === event);
}

function successCount(log: FaultLog, store: string): number {
  return log.events.filter((entry) => entry.event === "request-success" && entry.store === store).length;
}

function transactionCompletes(log: FaultLog, txId: string): boolean {
  return log.events.some((entry) => entry.event === "transaction-complete" && entry.tx === txId);
}

function transactionIndex(log: FaultLog, event: string, txId: string): number {
  return log.events.findIndex((entry) => entry.event === event && entry.tx === txId);
}

function assertAllReferencesResolve(stored: State) {
  const ingredientIds = new Set(stored.ingredients.map((item) => item.id));
  const profileIds = new Set(stored.profiles.map((item) => item.id));
  for (const formulation of stored.formulations) {
    for (const selection of formulation.input.selections) expect(ingredientIds.has(selection.ingredientId)).toBe(true);
    for (const row of formulation.result.composition ?? []) expect(ingredientIds.has(row.ingredientId)).toBe(true);
    if (formulation.input.profileId) expect(profileIds.has(formulation.input.profileId)).toBe(true);
  }
  for (const price of stored.prices) expect(ingredientIds.has(price.ingredientId)).toBe(true);
}

async function chooseReplace(page: Page) {
  await page.getByRole("radio", { name: /Replace existing/ }).check();
  await page.getByRole("button", { name: "Restore (replace)" }).click();
  await expect(page.getByRole("status")).toContainText(/Confirm replacement to overwrite/i);
}

function byId<T extends { id: string }>(items: T[], id: string): T | undefined {
  return items.find((item) => item.id === id);
}

function restored<T extends { id: string }>(items: T[], id: string): T | undefined {
  return items.find((item) => item.id.startsWith(`${id}-restored-`));
}

test("empty restore preserves scientific content and normalizes trust", async ({ page }) => {
  const ing = ingredient("ing-a", "Ingredient A", 900, {
    verificationStatus: "verified",
    scientific: { ...INGREDIENT_SCIENTIFIC, licenseStatus: "OPEN_COMMERCIAL" },
  });
  const prof = profile("prof-a", "Profile A", 18, { licenseStatus: "OPEN_COMMERCIAL", productionEligible: true });
  const form = formulationRecord("form-a", "Form A", "ing-a", "prof-a");
  const hist = historyRecord("hist-a", "form-a", form);
  const price = priceRecord("price-a", "ing-a", 900);

  await restoreMerge(page, backup({ ingredients: [ing], profiles: [prof], formulations: [form], history: [hist], prices: [price] }));
  const stored = await state(page);
  expect(stored.ingredients).toHaveLength(1);
  expect(stored.profiles).toHaveLength(1);
  expect(stored.formulations).toHaveLength(1);
  expect(stored.history).toHaveLength(1);
  expect(stored.prices).toHaveLength(1);

  const storedIngredient = byId(stored.ingredients, "ing-a")!;
  expect(storedIngredient.nutrients).toEqual(ing.nutrients);
  expect(storedIngredient.scientific?.nutrientDefinitionsV2?.me).toBe("energy_me_unspecified");
  expect(storedIngredient.scientific?.nutrientUnitsV2?.me).toBe("kcal/kg");
  expect(storedIngredient.scientific?.nutrientBasesV2?.me).toBe("as_fed");
  expect(storedIngredient.verificationStatus).toBe("unverified");
  expect(storedIngredient.scientific?.licenseStatus).toBe("LICENSE_UNRESOLVED");

  const storedProfile = byId(stored.profiles, "prof-a")!;
  expect(storedProfile.constraints).toEqual(prof.constraints);
  expect(storedProfile.verificationStatus).toBe("USER_PROVIDED");
  expect(storedProfile.licenseStatus).toBe("LICENSE_UNRESOLVED");
  expect(storedProfile.productionEligible).toBe(false);

  const storedFormulation = byId(stored.formulations, "form-a")!;
  expect(storedFormulation.input.selections[0].ingredientId).toBe("ing-a");
  expect(storedFormulation.input.dataPolicy).toBe("draft");
  expect(storedFormulation.result.verification).toBeNull();
  expect(storedFormulation.result.scientific).toBeNull();
  expect(storedFormulation.result.composition?.[0].ingredientId).toBe("ing-a");
  expect(storedFormulation.result.nutrients).toEqual(form.result.nutrients);

  const storedHistory = byId(stored.history, "hist-a")!;
  expect(storedHistory.snapshot.input.dataPolicy).toBe("draft");
  expect(storedHistory.snapshot.result.verification).toBeNull();
  expect(storedHistory.snapshot.result.scientific).toBeNull();
  expect(storedHistory.snapshot.result.nutrients).toEqual(form.result.nutrients);

  const storedPrice = byId(stored.prices, "price-a")!;
  expect(storedPrice.ingredientId).toBe("ing-a");
  expect(storedPrice.price).toBe(900);
  expect(storedPrice.currency).toBe("IDR");
  expect(storedPrice.unit).toBe("kg");
  expect(storedPrice.date).toBe("2026-01-01T00:00:00.000Z");
  expect(storedPrice.source).toBe("user");
});

test("ingredient conflict remaps formulation, price and composition references", async ({ page }) => {
  await openDataManagement(page);
  await seed(page, {
    ingredients: [ingredient("shared-ing", "Existing Ingredient", 100)],
    prices: [priceRecord("existing-price", "shared-ing", 100, { source: "existing" })],
  });

  const incoming = ingredient("shared-ing", "Incoming Ingredient", 900);
  const form = formulationRecord("form-ing", "Form Ing", "shared-ing", null);
  const price = priceRecord("incoming-price", "shared-ing", 900, { source: "backup" });
  await restoreMerge(page, backup({ ingredients: [incoming], formulations: [form], prices: [price] }));
  const stored = await state(page);

  const existing = byId(stored.ingredients, "shared-ing")!;
  expect(existing.name.en).toBe("Existing Ingredient");
  expect(existing.pricePerKg).toBe(100);
  const restoredIngredient = restored(stored.ingredients, "shared-ing")!;
  expect(restoredIngredient.name.en).toBe("Incoming Ingredient");
  expect(restoredIngredient.pricePerKg).toBe(900);
  const storedForm = byId(stored.formulations, "form-ing")!;
  expect(storedForm.input.selections[0].ingredientId).toBe(restoredIngredient.id);
  expect(storedForm.result.composition?.[0].ingredientId).toBe(restoredIngredient.id);
  const incomingPrice = byId(stored.prices, "incoming-price")!;
  expect(incomingPrice.ingredientId).toBe(restoredIngredient.id);
  expect(incomingPrice.price).toBe(900);
  expect(byId(stored.prices, "existing-price")?.ingredientId).toBe("shared-ing");
});

test("profile conflict remaps formulation and preserves profile snapshot constraints", async ({ page }) => {
  await openDataManagement(page);
  await seed(page, {
    profiles: [profile("shared-prof", "Existing Profile", 20)],
    ingredients: [ingredient("ing-a", "Ingredient A", 900)],
  });

  const incoming = profile("shared-prof", "Incoming Profile", 16);
  const form = formulationRecord("form-prof", "Form Profile", "ing-a", "shared-prof");
  await restoreMerge(page, backup({ ingredients: [ingredient("ing-a", "Ingredient A", 900)], profiles: [incoming], formulations: [form] }));
  const stored = await state(page);

  const existing = byId(stored.profiles, "shared-prof")!;
  expect(existing.name).toBe("Existing Profile");
  const restoredProfile = restored(stored.profiles, "shared-prof")!;
  expect(restoredProfile.name).toBe("Incoming Profile");
  expect(restoredProfile.constraints?.[0].min).toBe(16);
  const storedForm = byId(stored.formulations, "form-prof")!;
  expect(storedForm.input.profileId).toBe(restoredProfile.id);
  expect(storedForm.profileSnapshot?.id).toBe(restoredProfile.id);
  expect(storedForm.profileSnapshot?.constraints?.[0].min).toBe(16);
});

test("price conflict remaps only the incoming record and keeps provenance", async ({ page }) => {
  await openDataManagement(page);
  await seed(page, {
    ingredients: [ingredient("ing-a", "Ingredient A", 100)],
    prices: [priceRecord("shared-price", "ing-a", 100, { source: "existing" })],
  });

  const incomingIngredient = ingredient("ing-b", "Ingredient B", 900);
  const incomingPrice = priceRecord("shared-price", "ing-b", 900, { source: "backup", date: "2026-02-02T00:00:00.000Z" });
  await restoreMerge(page, backup({ ingredients: [incomingIngredient], prices: [incomingPrice] }));
  const stored = await state(page);

  expect(byId(stored.prices, "shared-price")?.price).toBe(100);
  const restoredPrice = restored(stored.prices, "shared-price")!;
  expect(restoredPrice.ingredientId).toBe("ing-b");
  expect(restoredPrice.price).toBe(900);
  expect(restoredPrice.currency).toBe("IDR");
  expect(restoredPrice.unit).toBe("kg");
  expect(restoredPrice.date).toBe("2026-02-02T00:00:00.000Z");
  expect(restoredPrice.source).toBe("backup");
});

test("formulation conflict skips incoming history and preserves unrelated formulation", async ({ page }) => {
  await openDataManagement(page);
  const existingIngredient = ingredient("existing-ing", "Existing Ingredient", 100);
  const existingForm = formulationRecord("shared-form", "Existing Formula", "existing-ing", null);
  const existingHistory = historyRecord("shared-hist", "shared-form", existingForm);
  await seed(page, {
    ingredients: [existingIngredient],
    formulations: [existingForm],
    history: [existingHistory],
  });

  const ing = ingredient("ing-a", "Ingredient A", 900);
  const conflictForm = formulationRecord("shared-form", "Incoming Formula", "ing-a", null);
  const otherForm = formulationRecord("other-form", "Other Formula", "ing-a", null);
  const incomingHistory = historyRecord("incoming-hist", "shared-form", conflictForm);
  const historyIdConflict = historyRecord("shared-hist", "other-form", otherForm);
  await restoreMerge(page, backup({
    ingredients: [ing],
    formulations: [conflictForm, otherForm],
    history: [incomingHistory, historyIdConflict],
  }));
  const stored = await state(page);

  expect(byId(stored.formulations, "shared-form")?.name).toBe("Existing Formula");
  expect(byId(stored.history, "shared-hist")?.snapshot.id).toBe("shared-form");
  expect(byId(stored.formulations, "other-form")).toBeTruthy();
  expect(byId(stored.history, "incoming-hist")).toBeUndefined();
  const restoredHistory = restored(stored.history, "shared-hist")!;
  expect(restoredHistory.formulationId).toBe("other-form");
  expect(restoredHistory.snapshot.id).toBe("other-form");
});

test("multiple simultaneous conflicts remain referentially consistent", async ({ page }) => {
  await openDataManagement(page);
  const existingIngredient = ingredient("shared-ing", "Existing Ingredient", 100);
  const existingProfile = profile("shared-prof", "Existing Profile", 20);
  const existingPrice = priceRecord("shared-price", "shared-ing", 100, { source: "existing" });
  const existingForm = formulationRecord("shared-form", "Existing Formula", "shared-ing", "shared-prof");
  await seed(page, {
    ingredients: [existingIngredient],
    profiles: [existingProfile],
    prices: [existingPrice],
    formulations: [existingForm],
    history: [historyRecord("shared-hist", "shared-form", existingForm)],
  });

  const incomingIngredient = ingredient("shared-ing", "Incoming Ingredient", 900);
  const incomingProfile = profile("shared-prof", "Incoming Profile", 16);
  const incomingPrice = priceRecord("shared-price", "shared-ing", 900, { source: "backup" });
  const multiForm = formulationRecord("multi-form", "Multi Formula", "shared-ing", "shared-prof");
  const multiHistory = historyRecord("multi-hist", "multi-form", multiForm);
  await restoreMerge(page, backup({
    ingredients: [incomingIngredient],
    profiles: [incomingProfile],
    prices: [incomingPrice],
    formulations: [formulationRecord("shared-form", "Incoming Formula", "shared-ing", "shared-prof"), multiForm],
    history: [historyRecord("incoming-hist", "shared-form", formulationRecord("shared-form", "Incoming Formula", "shared-ing", "shared-prof")), multiHistory],
  }));
  const stored = await state(page);

  const restoredIngredient = restored(stored.ingredients, "shared-ing")!;
  const restoredProfile = restored(stored.profiles, "shared-prof")!;
  const restoredPrice = restored(stored.prices, "shared-price")!;
  expect(restoredPrice.ingredientId).toBe(restoredIngredient.id);
  const storedMulti = byId(stored.formulations, "multi-form")!;
  expect(storedMulti.input.selections[0].ingredientId).toBe(restoredIngredient.id);
  expect(storedMulti.input.profileId).toBe(restoredProfile.id);
  expect(storedMulti.result.composition?.[0].ingredientId).toBe(restoredIngredient.id);
  expect(byId(stored.formulations, "shared-form")?.name).toBe("Existing Formula");
  expect(byId(stored.history, "incoming-hist")).toBeUndefined();
  expect(byId(stored.history, "multi-hist")?.snapshot.input.selections[0].ingredientId).toBe(restoredIngredient.id);
  const allIngredientIds = new Set(stored.ingredients.map((item) => item.id));
  for (const formulation of stored.formulations) {
    for (const selection of formulation.input.selections) expect(allIngredientIds.has(selection.ingredientId)).toBe(true);
    for (const row of formulation.result.composition ?? []) expect(allIngredientIds.has(row.ingredientId)).toBe(true);
  }
});

test("duplicate backup import does not overwrite formulations or histories", async ({ page }) => {
  const payload = backup({
    ingredients: [ingredient("ing-a", "Ingredient A", 900)],
    profiles: [profile("prof-a", "Profile A", 18)],
    formulations: [formulationRecord("form-a", "Form A", "ing-a", "prof-a")],
    history: [historyRecord("hist-a", "form-a", formulationRecord("form-a", "Form A", "ing-a", "prof-a"))],
    prices: [priceRecord("price-a", "ing-a", 900)],
  });
  await restoreMerge(page, payload);
  await restoreMerge(page, payload);
  const stored = await state(page);

  expect(stored.formulations).toHaveLength(1);
  expect(stored.history).toHaveLength(1);
  expect(stored.ingredients).toHaveLength(2);
  expect(stored.profiles).toHaveLength(2);
  expect(stored.prices).toHaveLength(2);
  expect(byId(stored.ingredients, "ing-a")?.name.en).toBe("Ingredient A");
  expect(restored(stored.ingredients, "ing-a")).toBeTruthy();
});

test("replacement requires explicit confirmation and cancel preserves data", async ({ page }) => {
  await openDataManagement(page);
  await seed(page, baselineSeed());
  const before = await state(page);
  const incomingForm = formulationRecord("incoming-form", "Incoming Formula", "incoming-ing", "incoming-prof");
  const payload = backup({
    ingredients: [ingredient("incoming-ing", "Incoming Ingredient", 900)],
    profiles: [profile("incoming-prof", "Incoming Profile", 16)],
    prices: [priceRecord("incoming-price", "incoming-ing", 900)],
    formulations: [incomingForm],
    history: [historyRecord("incoming-hist", "incoming-form", incomingForm)],
  });

  // Preview defaults to merge; replacement cannot be armed without selecting it.
  await uploadBackup(page, payload);
  await expect(page.getByRole("radio", { name: /Replace existing/ })).not.toBeChecked();
  await expect(page.getByRole("button", { name: "Restore merge" })).toBeVisible();
  await expect(page.getByRole("button", { name: "Restore (replace)" })).toHaveCount(0);

  await chooseReplace(page);
  await expect(page.getByRole("button", { name: "Confirm replacement" })).toBeVisible();
  expect(await state(page)).toEqual(before);

  // Cancel the armed confirmation by leaving the page; nothing may be written.
  await page.reload();
  await page.getByText("Current local data").waitFor();
  expect(await state(page)).toEqual(before);

  await uploadBackup(page, payload);
  await chooseReplace(page);
  await page.getByRole("button", { name: "Confirm replacement" }).click();
  await expect(page.getByRole("status")).toContainText(/Restored /);
  const after = await state(page);
  expect(byId(after.formulations, "existing-form")).toBeUndefined();
  expect(byId(after.ingredients, "existing-ing")).toBeUndefined();
  expect(byId(after.formulations, "incoming-form")).toBeTruthy();
  expect(byId(after.ingredients, "incoming-ing")).toBeTruthy();
  expect(after.history.map((row) => row.id)).toContain("incoming-hist");
  assertAllReferencesResolve(after);
});

test("merge rollback aborts a synchronous failure and preserves every store", async ({ page }) => {
  await openDataManagement(page);
  await seed(page, baselineSeed());
  const before = await state(page);
  const incomingForm = formulationRecord("incoming-form", "Incoming Formula", "incoming-ing", "incoming-prof");
  const payload = backup({
    ingredients: [ingredient("incoming-ing", "Incoming Ingredient", 900)],
    profiles: [profile("incoming-prof", "Incoming Profile", 16)],
    prices: [priceRecord("incoming-price", "incoming-ing", 900)],
    formulations: [incomingForm],
    history: [historyRecord("incoming-hist", "incoming-form", incomingForm)],
  });

  await uploadBackup(page, payload);
  await installFaultInjection(page, "prices");
  await page.getByRole("button", { name: "Restore merge" }).click();
  const status = page.getByRole("status");
  await expect(status).toContainText(/existing data was preserved/i);
  await expect(status).toContainText(/Injected restore failure/i);
  await expect(status).not.toContainText(/^Restored /);

  const log = await readFaultLog(page);
  const injected = eventIndex(log, "fault-injected");
  expect(injected).toBeGreaterThanOrEqual(0);
  const txId = log.events[injected].tx ?? "";
  expect(txId).not.toBe("");
  expect(transactionIndex(log, "transaction-created", txId)).toBeLessThan(injected);
  expect(log.counts["prices.put"]).toBe(1);
  // Earlier requests were issued successfully into the same transaction.
  expect(log.counts["formulations.put"] ?? 0).toBeGreaterThan(0);
  expect(transactionIndex(log, "transaction-abort", txId)).toBeGreaterThan(injected);
  expect(transactionCompletes(log, txId)).toBe(false);

  const after = await state(page);
  expect(after).toEqual(before);
  assertAllReferencesResolve(after);

  await page.reload();
  await page.getByText("Current local data").waitFor();
  expect(await state(page)).toEqual(before);

  await uploadBackup(page, payload);
  await page.getByRole("button", { name: "Restore merge" }).click();
  await expect(page.getByRole("status")).toContainText(/Restored /);
  const restored = await state(page);
  expect(byId(restored.formulations, "incoming-form")).toBeTruthy();
  expect(byId(restored.formulations, "incoming-form")?.input.selections[0].ingredientId).toBe("incoming-ing");
  assertAllReferencesResolve(restored);
});

test("merge rollback aborts after earlier writes succeed in the open transaction", async ({ page }) => {
  await openDataManagement(page);
  await seed(page, baselineSeed());
  const before = await state(page);
  const incomingForm = formulationRecord("incoming-form", "Incoming Formula", "incoming-ing", "incoming-prof");
  const payload = backup({
    ingredients: [ingredient("incoming-ing", "Incoming Ingredient", 900)],
    profiles: [profile("incoming-prof", "Incoming Profile", 16)],
    prices: [priceRecord("incoming-price", "incoming-ing", 900)],
    formulations: [incomingForm],
    history: [historyRecord("incoming-hist", "incoming-form", incomingForm)],
  });

  await uploadBackup(page, payload);
  await installAsyncConstraintFault(page, "prices");
  await page.getByRole("button", { name: "Restore merge" }).click();
  await expect(page.getByRole("status")).toContainText(/existing data was preserved/i);

  const log = await readFaultLog(page);
  expect(log.counts["prices.put"]).toBe(1);
  const injected = eventIndex(log, "fault-injected");
  const txId = log.events[injected].tx ?? "";
  expect(txId).not.toBe("");
  expect(transactionIndex(log, "transaction-created", txId)).toBeLessThan(injected);
  expect(transactionIndex(log, "fault-request-error", txId)).toBeGreaterThan(injected);
  // Proven: earlier writes completed successfully before the injected error.
  expect(successCount(log, "formulations")).toBeGreaterThan(0);
  expect(successCount(log, "history")).toBeGreaterThan(0);
  expect(successCount(log, "ingredients")).toBeGreaterThan(0);
  expect(transactionIndex(log, "transaction-abort", txId)).toBeGreaterThan(transactionIndex(log, "fault-request-error", txId));
  expect(transactionCompletes(log, txId)).toBe(false);

  const after = await state(page);
  expect(after).toEqual(before);
  assertAllReferencesResolve(after);

  await page.reload();
  await page.getByText("Current local data").waitFor();
  expect(await state(page)).toEqual(before);
});

test("replacement rollback restores cleared stores and a later valid replacement succeeds", async ({ page }) => {
  await openDataManagement(page);
  await seed(page, baselineSeed());
  const before = await state(page);
  const incomingForm = formulationRecord("incoming-form", "Incoming Formula", "incoming-ing", "incoming-prof");
  const payload = backup({
    ingredients: [ingredient("incoming-ing", "Incoming Ingredient", 900)],
    profiles: [profile("incoming-prof", "Incoming Profile", 16)],
    prices: [priceRecord("incoming-price", "incoming-ing", 900)],
    formulations: [incomingForm],
    history: [historyRecord("incoming-hist", "incoming-form", incomingForm)],
  });

  await uploadBackup(page, payload);
  await chooseReplace(page);
  await installAsyncConstraintFault(page, "prices");
  await page.getByRole("button", { name: "Confirm replacement" }).click();
  await expect(page.getByRole("status")).toContainText(/existing data was preserved/i);

  const log = await readFaultLog(page);
  // Clears for every affected store were issued inside the same transaction.
  for (const store of ["formulations", "history", "ingredients", "profiles", "prices"]) {
    expect(log.counts[`${store}.clear`]).toBe(1);
  }
  // Earlier requests succeeded before the injected failure.
  expect(successCount(log, "formulations")).toBeGreaterThan(0);
  const injected = eventIndex(log, "fault-injected");
  const txId = log.events[injected].tx ?? "";
  expect(txId).not.toBe("");
  expect(transactionIndex(log, "fault-request-error", txId)).toBeGreaterThan(injected);
  expect(transactionIndex(log, "transaction-abort", txId)).toBeGreaterThan(transactionIndex(log, "fault-request-error", txId));
  expect(transactionCompletes(log, txId)).toBe(false);

  const after = await state(page);
  expect(after).toEqual(before);
  assertAllReferencesResolve(after);

  await page.reload();
  await page.getByText("Current local data").waitFor();
  expect(await state(page)).toEqual(before);

  await uploadBackup(page, payload);
  await chooseReplace(page);
  await page.getByRole("button", { name: "Confirm replacement" }).click();
  await expect(page.getByRole("status")).toContainText(/Restored /);
  const restored = await state(page);
  expect(byId(restored.formulations, "existing-form")).toBeUndefined();
  expect(byId(restored.ingredients, "existing-ing")).toBeUndefined();
  expect(byId(restored.history, "existing-hist")).toBeUndefined();
  expect(byId(restored.formulations, "incoming-form")).toBeTruthy();
  expect(byId(restored.history, "incoming-hist")).toBeTruthy();
  assertAllReferencesResolve(restored);
});

type InvalidScenario = {
  name: string;
  stage: "parse" | "restore";
  payload?: unknown;
  raw?: string;
  message: RegExp;
};

const invalidScenarios: InvalidScenario[] = [
  {
    name: "invalid JSON",
    stage: "parse",
    raw: '{"schemaVersion":"unggaslabs.backup/1.0.0","data":{',
    message: /JSON|Unexpected|unterminated|parse/i,
  },
  {
    name: "unsupported schema",
    stage: "parse",
    payload: { schemaVersion: "invalid", data: {} },
    message: /Unsupported backup schema/i,
  },
  {
    name: "missing mandatory fields",
    stage: "parse",
    payload: backup({ formulations: [{ id: "bad-form", name: "Bad" }] }),
    message: /Formulation input is missing/i,
  },
  {
    name: "duplicate IDs",
    stage: "restore",
    payload: backup({
      ingredients: [ingredient("dup-ing", "First", 100), ingredient("dup-ing", "Second", 200)],
    }),
    message: /duplicate ingredient IDs/i,
  },
  {
    name: "invalid nutrient values",
    stage: "parse",
    payload: backup({ ingredients: [ingredient("bad-nutrient", "Bad Nutrient", 100, { nutrients: { me: -5 } })] }),
    message: /bad-nutrient: nutrient me must be finite and non-negative/i,
  },
  {
    name: "dangling ingredient reference",
    stage: "restore",
    payload: backup({ formulations: [formulationRecord("dangling-form", "Dangling Formula", "missing-ing", null)] }),
    message: /missing ingredient missing-ing; nothing was restored/i,
  },
  {
    name: "dangling profile reference",
    stage: "restore",
    payload: backup({
      ingredients: [ingredient("ing-a", "Ingredient A", 900)],
      formulations: [formulationRecord("dangling-profile-form", "Dangling Profile", "ing-a", "missing-prof")],
    }),
    message: /missing nutrient profile missing-prof; nothing was restored/i,
  },
  {
    name: "dangling price reference",
    stage: "restore",
    payload: backup({ prices: [priceRecord("dangling-price", "missing-ing", 900)] }),
    message: /Backup price references missing ingredient missing-ing; nothing was restored/i,
  },
  {
    name: "invalid result composition reference",
    stage: "restore",
    payload: backup({
      ingredients: [ingredient("ing-a", "Ingredient A", 900)],
      formulations: [
        formulationRecord("composition-form", "Composition Formula", "ing-a", null, 900, {
          result: {
            status: "optimal",
            message: "solver result",
            composition: [{ ingredientId: "missing-comp", name: { en: "X", id: "X" }, pct: 100, kg: 100, pricePerKg: 900, cost: 900 }],
            nutrients: [],
            verification: { passed: true },
          },
        }),
      ],
    }),
    message: /Backup result references missing ingredient missing-comp; nothing was restored/i,
  },
];

for (const scenario of invalidScenarios) {
  test(`invalid backup rejected without writes: ${scenario.name}`, async ({ page }) => {
    await openDataManagement(page);
    await seed(page, baselineSeed());
    const before = await state(page);

    if (scenario.stage === "parse") {
      await uploadText(page, scenario.raw ?? JSON.stringify(scenario.payload));
      await expect(page.getByRole("status")).toContainText(scenario.message);
      await expect(page.getByText("Restore preview")).toHaveCount(0);
    } else {
      await uploadBackup(page, scenario.payload);
      await chooseReplace(page);
      await page.getByRole("button", { name: "Confirm replacement" }).click();
      await expect(page.getByRole("status")).toContainText(scenario.message);
    }

    const after = await state(page);
    expect(after).toEqual(before);
    expect(byId(after.formulations, "existing-form")).toBeTruthy();
    expect(byId(after.ingredients, "existing-ing")).toBeTruthy();
    expect(after.formulations).toHaveLength(1);
  });
}
