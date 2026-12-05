import { expect, test, type Page } from "@playwright/test";

const DB_NAME = "unggaslabs-feed";
const STORES = ["formulations", "history", "ingredients", "profiles", "prices", "preferences", "metadata"];

type LegacyRecord = Record<string, unknown> & { id: string };

const legacyFormulation = {
  id: "legacy-formulation-1",
  name: "Legacy formula",
  createdAt: "2026-01-01T00:00:00.000Z",
  updatedAt: "2026-01-02T00:00:00.000Z",
  input: {
    name: "Legacy formula",
    species: "broiler",
    profileId: null,
    batchKg: 100,
    mode: "least-cost",
    selections: [{ ingredientId: "legacy-ing", enabled: true, pricePerKg: 1000, minPct: 0, maxPct: 100 }],
    constraints: [],
    manualPct: {},
    dataPolicy: "draft",
  },
  result: { status: "optimal", composition: [], nutrients: [] },
};

const legacyIngredient = {
  id: "legacy-ing",
  name: { en: "Legacy ingredient", id: "Bahan legacy" },
  category: "energy",
  nutrients: { me: 3000, cp: 180, lys: 11 },
  pricePerKg: 1000,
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
  scientific: {
    licenseStatus: "LICENSE_UNRESOLVED",
    nutrientDefinitionsV2: { me: "energy_me_unspecified" },
  },
};

async function seedV1(page: Page, formulation: unknown, ingredient: unknown) {
  await page.evaluate(async ({ dbName, formulation, ingredient }) => {
    await new Promise<void>((resolve, reject) => {
      const request = indexedDB.open(dbName, 1);
      request.onupgradeneeded = () => {
        const db = request.result;
        if (!db.objectStoreNames.contains("formulations")) db.createObjectStore("formulations", { keyPath: "id" });
        if (!db.objectStoreNames.contains("ingredients")) db.createObjectStore("ingredients", { keyPath: "id" });
      };
      request.onerror = () => reject(request.error);
      request.onsuccess = () => {
        const db = request.result;
        const tx = db.transaction(["formulations", "ingredients"], "readwrite");
        tx.objectStore("formulations").put(formulation as Record<string, unknown>);
        tx.objectStore("ingredients").put(ingredient as Record<string, unknown>);
        tx.oncomplete = () => { db.close(); resolve(); };
        tx.onerror = () => reject(tx.error);
        tx.onabort = () => reject(tx.error);
      };
    });
  }, { dbName: DB_NAME, formulation, ingredient });
}

async function state(page: Page) {
  return page.evaluate(async (dbName) => {
    const db = await new Promise<IDBDatabase>((resolve, reject) => {
      const request = indexedDB.open(dbName);
      request.onerror = () => reject(request.error);
      request.onsuccess = () => resolve(request.result);
    });
    const read = <T>(store: string) =>
      new Promise<T[]>((resolve, reject) => {
        const request = db.transaction(store, "readonly").objectStore(store).getAll();
        request.onsuccess = () => resolve(request.result as T[]);
        request.onerror = () => reject(request.error);
      });
    const result = {
      stores: [...db.objectStoreNames],
      formulations: await read<LegacyRecord>("formulations"),
      ingredients: await read<LegacyRecord>("ingredients"),
    };
    db.close();
    return result;
  }, DB_NAME);
}

async function putRecord(page: Page, record: LegacyRecord) {
  return page.evaluate(async ({ dbName, record }) => {
    const db = await new Promise<IDBDatabase>((resolve, reject) => {
      const request = indexedDB.open(dbName);
      request.onerror = () => reject(request.error);
      request.onsuccess = () => resolve(request.result);
    });
    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction("formulations", "readwrite");
      tx.objectStore("formulations").put(record);
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error);
      tx.onabort = () => reject(tx.error);
    });
    db.close();
  }, { dbName: DB_NAME, record });
}

async function getRecord(page: Page, id: string) {
  return page.evaluate(async ({ dbName, id }) => {
    const db = await new Promise<IDBDatabase>((resolve, reject) => {
      const request = indexedDB.open(dbName);
      request.onerror = () => reject(request.error);
      request.onsuccess = () => resolve(request.result);
    });
    const record = await new Promise<LegacyRecord | undefined>((resolve, reject) => {
      const request = db.transaction("formulations", "readonly").objectStore("formulations").get(id);
      request.onsuccess = () => resolve(request.result as LegacyRecord | undefined);
      request.onerror = () => reject(request.error);
    });
    db.close();
    return record ?? null;
  }, { dbName: DB_NAME, id });
}

test("partial v1 schema upgrades, creates missing stores and preserves scientific records", async ({ page }) => {
  await page.goto("/about");
  await seedV1(page, legacyFormulation, legacyIngredient);
  await page.goto("/feed-formulation/workspace");
  await page.getByRole("checkbox", { name: /^Use / }).first().waitFor();

  const result = await state(page);
  expect([...result.stores].sort()).toEqual([...STORES].sort());
  expect(result.formulations).toHaveLength(1);
  expect(result.formulations[0]).toEqual(legacyFormulation);
  expect(result.ingredients).toHaveLength(1);
  expect(result.ingredients[0]).toEqual(legacyIngredient);
  const scientific = result.ingredients[0].scientific as { nutrientDefinitionsV2?: { me?: string } } | undefined;
  expect(scientific?.nutrientDefinitionsV2?.me).toBe("energy_me_unspecified");
});

test("blocked upgrade is surfaced, v1 data survives and closing the blocker allows recovery", async ({ page, context }) => {
  await page.goto("/about");
  await seedV1(page, legacyFormulation, legacyIngredient);

  const blocker = await context.newPage();
  await blocker.goto("/about");
  await blocker.evaluate(async (dbName) => {
    const db = await new Promise<IDBDatabase>((resolve, reject) => {
      const request = indexedDB.open(dbName);
      request.onerror = () => reject(request.error);
      request.onsuccess = () => resolve(request.result);
    });
    (window as unknown as { __blocker?: IDBDatabase }).__blocker = db;
  }, DB_NAME);

  await page.goto("/feed-formulation/workspace");
  await expect(page.locator('[role="alert"]').filter({ hasText: /blocked/i })).toBeVisible();

  const before = await blocker.evaluate(async () => {
    const db = (window as unknown as { __blocker: IDBDatabase }).__blocker;
    return new Promise<number>((resolve, reject) => {
      const request = db.transaction("formulations", "readonly").objectStore("formulations").count();
      request.onsuccess = () => resolve(request.result);
      request.onerror = () => reject(request.error);
    });
  });
  expect(before).toBe(1);

  await blocker.close();
  await page.reload();
  await page.getByRole("checkbox", { name: /^Use / }).first().waitFor();
  const recovered = await state(page);
  expect([...recovered.stores].sort()).toEqual([...STORES].sort());
  expect(recovered.formulations[0]).toEqual(legacyFormulation);
});

test("concurrent tabs keep independent records intact and recover after one tab closes", async ({ page, context }) => {
  const second = await context.newPage();
  await page.goto("/feed-formulation/workspace");
  await second.goto("/feed-formulation/workspace");
  await page.getByRole("checkbox", { name: /^Use / }).first().waitFor();
  await second.getByRole("checkbox", { name: /^Use / }).first().waitFor();

  const recordA = { id: "concurrent-a", name: "A", createdAt: "2026-01-01T00:00:00.000Z", updatedAt: "2026-01-01T00:00:00.000Z", input: {}, result: {} };
  const recordB = { id: "concurrent-b", name: "B", createdAt: "2026-01-01T00:00:00.000Z", updatedAt: "2026-01-01T00:00:00.000Z", input: {}, result: {} };
  const recordC = { id: "concurrent-c", name: "C", createdAt: "2026-01-01T00:00:00.000Z", updatedAt: "2026-01-01T00:00:00.000Z", input: {}, result: {} };

  await putRecord(page, recordA);
  expect(await getRecord(second, "concurrent-a")).toEqual(recordA);
  await putRecord(second, recordB);
  expect(await getRecord(page, "concurrent-b")).toEqual(recordB);

  await page.close();
  await putRecord(second, recordC);
  expect(await getRecord(second, "concurrent-c")).toEqual(recordC);
  expect(await getRecord(second, "concurrent-a")).toEqual(recordA);
});

test("aborted write transaction rolls back partial writes and a later commit succeeds", async ({ page }) => {
  await page.goto("/feed-formulation/workspace");
  await page.getByRole("checkbox", { name: /^Use / }).first().waitFor();
  const existing = { id: "abort-existing", marker: "original" };
  const changed = { id: "abort-existing", marker: "changed" };
  const created = { id: "abort-new", marker: "new" };

  const result = await page.evaluate(async ({ dbName, existing, changed, created }) => {
    const db = await new Promise<IDBDatabase>((resolve, reject) => {
      const request = indexedDB.open(dbName);
      request.onerror = () => reject(request.error);
      request.onsuccess = () => resolve(request.result);
    });
    const write = (record: Record<string, unknown>) =>
      new Promise<void>((resolve, reject) => {
        const tx = db.transaction("formulations", "readwrite");
        tx.objectStore("formulations").put(record);
        tx.oncomplete = () => resolve();
        tx.onerror = () => reject(tx.error);
        tx.onabort = () => reject(tx.error);
      });
    const read = (id: string) =>
      new Promise<Record<string, unknown> | undefined>((resolve, reject) => {
        const request = db.transaction("formulations", "readonly").objectStore("formulations").get(id);
        request.onsuccess = () => resolve(request.result as Record<string, unknown> | undefined);
        request.onerror = () => reject(request.error);
      });

    await write(existing);
    const aborted = await new Promise<boolean>((resolve, reject) => {
      const tx = db.transaction("formulations", "readwrite");
      const store = tx.objectStore("formulations");
      const request = store.put(changed);
      request.onsuccess = () => {
        store.put(created);
        tx.abort();
      };
      tx.onabort = () => resolve(true);
      tx.oncomplete = () => resolve(false);
      tx.onerror = () => {
        if (tx.error) reject(tx.error);
      };
    });
    const afterAbort = await read("abort-existing");
    const newAfterAbort = await read("abort-new");
    await write({ ...created, marker: "committed" });
    const committed = await read("abort-new");
    db.close();
    return { aborted, afterAbort, newAfterAbort, committed };
  }, { dbName: DB_NAME, existing, changed, created });

  expect(result.aborted).toBe(true);
  expect(result.afterAbort).toEqual(existing);
  expect(result.newAfterAbort).toBeUndefined();
  expect(result.committed?.marker).toBe("committed");
});

test("duplicate legacy formulation IDs abort migration without partial writes", async ({ page }) => {
  await page.goto("/about");
  await page.evaluate(({ formulation }) => {
    localStorage.setItem("ul-ff-saved", JSON.stringify([formulation, { ...formulation, name: "Duplicate" }]));
  }, { formulation: legacyFormulation });
  await page.goto("/feed-formulation/workspace");
  await expect(page.locator('[role="alert"]').filter({ hasText: /duplicate ID|migration aborted/i })).toBeVisible();

  const result = await state(page);
  expect(result.formulations).toHaveLength(0);
  const saved = await page.evaluate(() => localStorage.getItem("ul-ff-saved"));
  expect(saved).toContain("legacy-formulation-1");
  expect(saved).toContain("Duplicate");
});

test("simulated quota write failure is reported, preserves data and a later save succeeds", async ({ page }) => {
  test.setTimeout(120_000);
  await page.goto("/feed-formulation/workspace");
  await page.getByRole("checkbox", { name: /^Use / }).first().waitFor();
  for (const checkbox of await page.getByRole("checkbox", { name: /^Constrain / }).all()) {
    if (await checkbox.isChecked()) await checkbox.uncheck();
  }
  await page.getByRole("button", { name: "Run optimization" }).click();
  await expect(page.getByRole("heading", { name: "Optimization result" })).toBeVisible({ timeout: 60_000 });

  await page.evaluate(() => {
    const proto = IDBObjectStore.prototype as unknown as { put: (...args: unknown[]) => IDBRequest };
    (window as unknown as { __originalPut?: typeof proto.put }).__originalPut = proto.put;
    proto.put = function (...args: unknown[]) {
      if ((this as IDBObjectStore).name === "formulations") throw new DOMException("Quota exceeded", "QuotaExceededError");
      return (window as unknown as { __originalPut: typeof proto.put }).__originalPut.apply(this, args);
    };
  });
  await page.getByRole("button", { name: /^Save$/ }).click();
  await expect(page.getByText("Could not save locally.")).toBeVisible();

  await page.evaluate(() => {
    const proto = IDBObjectStore.prototype as unknown as { put: (...args: unknown[]) => IDBRequest };
    proto.put = (window as unknown as { __originalPut: typeof proto.put }).__originalPut;
  });
  await page.getByRole("button", { name: /^Save$/ }).click();
  await expect(page.getByText(/Saved/).first()).toBeVisible();
  const result = await state(page);
  expect(result.formulations).toHaveLength(1);
});

test("interrupted migration transaction preserves localStorage and retries without duplication", async ({ page }) => {
  await page.addInitScript(() => {
    const proto = IDBObjectStore.prototype as unknown as { put: (...args: unknown[]) => IDBRequest };
    const original = proto.put;
    proto.put = function (...args: unknown[]) {
      if (localStorage.getItem("ul-test-fail-migration") === "1" && (this as IDBObjectStore).name === "formulations") {
        throw new DOMException("Injected migration failure", "AbortError");
      }
      return original.apply(this, args);
    };
  });
  await page.goto("/about");
  await page.evaluate(({ formulation, ingredient }) => {
    localStorage.setItem("ul-ff-saved", JSON.stringify([formulation]));
    localStorage.setItem("ul-ff-custom-ingredients", JSON.stringify([ingredient]));
    localStorage.setItem("ul-test-fail-migration", "1");
  }, { formulation: legacyFormulation, ingredient: legacyIngredient });

  await page.goto("/feed-formulation/workspace");
  await expect(page.locator('[role="alert"]').filter({ hasText: /Injected migration failure|migration/i })).toBeVisible();
  const failed = await state(page);
  expect(failed.formulations).toHaveLength(0);
  expect(failed.ingredients).toHaveLength(0);
  expect(await page.evaluate(() => localStorage.getItem("ul-ff-saved"))).toContain("legacy-formulation-1");

  await page.evaluate(() => localStorage.setItem("ul-test-fail-migration", "0"));
  await page.reload();
  await page.getByRole("checkbox", { name: /^Use / }).first().waitFor();
  const recovered = await state(page);
  expect(recovered.formulations).toHaveLength(1);
  expect(recovered.ingredients).toHaveLength(1);
  expect(recovered.formulations[0]).toEqual(legacyFormulation);

  await page.reload();
  await page.getByRole("checkbox", { name: /^Use / }).first().waitFor();
  const repeated = await state(page);
  expect(repeated.formulations).toHaveLength(1);
  expect(repeated.ingredients).toHaveLength(1);
});

test("invalid legacy ingredient values abort migration and preserve localStorage", async ({ page }) => {
  await page.goto("/about");
  await page.evaluate(({ formulation, ingredient }) => {
    localStorage.setItem("ul-ff-saved", JSON.stringify([formulation]));
    localStorage.setItem("ul-ff-custom-ingredients", JSON.stringify([{ ...ingredient, id: "bad-ing", nutrients: { me: "invalid" } }]));
  }, { formulation: legacyFormulation, ingredient: legacyIngredient });
  await page.goto("/feed-formulation/workspace");
  await expect(page.locator('[role="alert"]').filter({ hasText: /invalid|migration aborted/i })).toBeVisible();

  const result = await state(page);
  expect(result.formulations).toHaveLength(0);
  expect(result.ingredients).toHaveLength(0);
  const custom = await page.evaluate(() => localStorage.getItem("ul-ff-custom-ingredients"));
  expect(custom).toContain("bad-ing");
});
