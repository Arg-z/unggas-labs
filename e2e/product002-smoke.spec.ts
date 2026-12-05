import { expect, test } from "@playwright/test";

const DB_NAME = "unggaslabs-feed";

test("IndexedDB v2 upgrades to v3 without losing records and adds indexes", async ({ page }) => {
  await page.goto("/");
  await page.evaluate(async (dbName) => {
    await new Promise<void>((resolve, reject) => {
      const request = indexedDB.open(dbName, 2);
      request.onupgradeneeded = () => {
        const db = request.result;
        for (const [name, keyPath] of [["formulations", "id"], ["history", "id"], ["ingredients", "id"], ["profiles", "id"], ["prices", "id"], ["preferences", "key"], ["metadata", "key"]] as const) {
          if (!db.objectStoreNames.contains(name)) db.createObjectStore(name, { keyPath });
        }
      };
      request.onerror = () => reject(request.error);
      request.onsuccess = () => {
        const db = request.result;
        const data = { id: "mig-form", name: "Migration Form", createdAt: "2026-01-01T00:00:00.000Z", updatedAt: "2026-01-01T00:00:00.000Z" };
        const tx = db.transaction("formulations", "readwrite");
        tx.objectStore("formulations").put(data);
        tx.oncomplete = () => { db.close(); resolve(); };
        tx.onerror = () => reject(tx.error);
      };
    });
  }, DB_NAME);

  await page.goto("/feed-formulation/data-management");
  await expect(page.getByText(/1 formulations/)).toBeVisible();
  const result = await page.evaluate(async (dbName) => {
    const db = await new Promise<IDBDatabase>((resolve, reject) => {
      const request = indexedDB.open(dbName);
      request.onsuccess = () => resolve(request.result);
      request.onerror = () => reject(request.error);
    });
    const record = await new Promise<{ id?: string } | undefined>((resolve, reject) => {
      const request = db.transaction("formulations", "readonly").objectStore("formulations").get("mig-form");
      request.onsuccess = () => resolve(request.result as { id?: string } | undefined);
      request.onerror = () => reject(request.error);
    });
    const indexes = {
      formulations: Array.from(db.transaction("formulations").objectStore("formulations").indexNames),
      history: Array.from(db.transaction("history").objectStore("history").indexNames),
      prices: Array.from(db.transaction("prices").objectStore("prices").indexNames),
    };
    const version = db.version;
    db.close();
    return { record, indexes, version };
  }, DB_NAME);

  expect(result.version).toBe(3);
  expect(result.record?.id).toBe("mig-form");
  expect(result.indexes.formulations).toContain("name");
  expect(result.indexes.history).toContain("formulationId");
  expect(result.indexes.prices).toEqual(expect.arrayContaining(["ingredientId", "date"]));
});

for (const width of [320, 390]) {
  test(`workspace has no page-level horizontal overflow at ${width}px`, async ({ page }) => {
    await page.setViewportSize({ width, height: 900 });
    await page.goto("/feed-formulation/workspace");
    await expect(page.getByRole("heading", { name: "Ingredients" })).toBeVisible();
    const overflow = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
    expect(overflow).toBeLessThanOrEqual(1);
    await expect(page.getByRole("button", { name: /Run optimization|Evaluate manual formula/ })).toBeVisible();
  });
}
