import { expect, test, type Page } from "@playwright/test";

async function isolate(page: Page, ingredient: string) {
  for (const checkbox of await page.getByRole("checkbox", { name: /^Use / }).all()) {
    if (await checkbox.isChecked()) await checkbox.uncheck();
  }
  await page.getByRole("checkbox", { name: `Use ${ingredient}` }).check();
}

async function selectProfile(page: Page, profile: string) {
  await page.getByLabel("Nutrient profile").selectOption(profile);
}

async function run(page: Page) {
  await page.getByRole("button", { name: /^Run optimization$/ }).click();
  await expect(page.getByRole("heading", { name: "Optimization result" })).toBeVisible({ timeout: 60_000 });
}

test.describe("A5 scientific browser validation", () => {
  const cases = [
    { profile: "e2e-sid-requirement", ingredient: "e2e-total-lys", code: "SCIENTIFIC_DEFINITION_MISMATCH" },
    { profile: "e2e-sid-requirement", ingredient: "e2e-aid-lys", code: "SCIENTIFIC_DEFINITION_MISMATCH" },
    { profile: "e2e-sid-requirement", ingredient: "e2e-unspecified-lys", code: "SCIENTIFIC_DEFINITION_MISMATCH" },
    { profile: "e2e-amen-requirement", ingredient: "e2e-generic-me", code: "SCIENTIFIC_DEFINITION_MISMATCH" },
    { profile: "broiler-starter", ingredient: "e2e-total-p", code: "SCIENTIFIC_DEFINITION_MISMATCH" },
    { profile: "e2e-sid-requirement", ingredient: "e2e-missing-lys", code: "MISSING_NUTRIENT_DATA" },
    { profile: "e2e-amen-requirement", ingredient: "e2e-dry-no-dm", code: "MISSING_CONVERSION_DATA" },
  ];

  for (const item of cases) {
    test(`rejects ${item.ingredient} with ${item.code}`, async ({ page }) => {
      await page.goto("/feed-formulation/workspace");
      await selectProfile(page, item.profile);
      await isolate(page, item.ingredient);
      await run(page);
      await expect(page.getByText("Scientific validation blocked this formulation")).toBeVisible();
      await expect(page.getByText(item.code, { exact: false }).first()).toBeVisible();
    });
  }

  test("accepts compatible SID coefficients in an isolated production fixture", async ({ page }) => {
    await page.goto("/feed-formulation/workspace");
    await page.getByRole("checkbox", { name: /^Use / }).first().waitFor();
    await selectProfile(page, "e2e-sid-requirement");
    await page.getByRole("checkbox", { name: "Use e2e-sid-lys" }).waitFor();
    await isolate(page, "e2e-sid-lys");
    await run(page);
    await expect(page.getByText("Scientific validation blocked this formulation")).toHaveCount(0);
    await expect(page.getByText("Optimal").first()).toBeVisible();
  });
});

const DB_NAME = "unggaslabs-feed";

type LegacySeed = {
  saved?: unknown;
  custom?: unknown;
  last?: unknown;
  rawSaved?: string;
  existing?: Record<string, unknown>;
};

async function seedLegacy(page: Page, seed: LegacySeed) {
  await page.goto("/robots.txt");
  await page.evaluate(async ({ seed, dbName }) => {
    localStorage.clear();
    if (seed.rawSaved !== undefined) localStorage.setItem("ul-ff-saved", seed.rawSaved);
    else if (seed.saved !== undefined) localStorage.setItem("ul-ff-saved", JSON.stringify(seed.saved));
    if (seed.custom !== undefined) localStorage.setItem("ul-ff-custom-ingredients", JSON.stringify(seed.custom));
    if (seed.last !== undefined) localStorage.setItem("ul-ff-last-result", JSON.stringify(seed.last));
    await new Promise<void>((resolve, reject) => {
      const request = indexedDB.open(dbName, 2);
      request.onupgradeneeded = () => {
        const db = request.result;
        if (!db.objectStoreNames.contains("formulations")) db.createObjectStore("formulations", { keyPath: "id" });
        if (!db.objectStoreNames.contains("history")) db.createObjectStore("history", { keyPath: "id" });
        if (!db.objectStoreNames.contains("ingredients")) db.createObjectStore("ingredients", { keyPath: "id" });
        if (!db.objectStoreNames.contains("preferences")) db.createObjectStore("preferences", { keyPath: "key" });
      };
      request.onerror = () => reject(request.error);
      request.onsuccess = () => {
        const db = request.result;
        const tx = db.transaction(["formulations", "ingredients", "history", "preferences"], "readwrite");
        for (const store of ["formulations", "ingredients", "history"]) tx.objectStore(store).clear();
        tx.objectStore("preferences").clear();
        if (seed.existing) tx.objectStore("formulations").put(seed.existing);
        tx.oncomplete = () => { db.close(); resolve(); };
        tx.onerror = () => reject(tx.error);
      };
    });
  }, { seed, dbName: DB_NAME });
}

async function waitForV3(page: Page) {
  await expect.poll(() => page.evaluate(async (dbName) => {
    const databases = await indexedDB.databases();
    return databases.find((item) => item.name === dbName)?.version ?? 0;
  }, DB_NAME), { timeout: 20000 }).toBe(3);
}

async function storageSnapshot(page: Page) {
  return page.evaluate(async (dbName) => {
    const db = await new Promise<IDBDatabase>((resolve, reject) => {
      const request = indexedDB.open(dbName, 3);
      request.onsuccess = () => resolve(request.result);
      request.onerror = () => reject(request.error);
    });
    const read = <T>(store: string) => new Promise<T[]>((resolve, reject) => {
      const request = db.transaction(store, "readonly").objectStore(store).getAll();
      request.onsuccess = () => resolve(request.result as T[]);
      request.onerror = () => reject(request.error);
    });
    const migrated = await new Promise<boolean>((resolve) => {
      const request = db.transaction("preferences", "readonly").objectStore("preferences").get("idb-migrated-v1");
      request.onsuccess = () => resolve(Boolean((request.result as { value?: unknown } | undefined)?.value));
      request.onerror = () => resolve(false);
    });
    const indexes = Object.fromEntries([...db.objectStoreNames].map((name) => [
      name,
      [...db.transaction(name, "readonly").objectStore(name).indexNames],
    ]));
    const output = {
      saved: await read<Record<string, unknown>>("formulations"),
      ingredients: await read<Record<string, unknown>>("ingredients"),
      history: await read<Record<string, unknown>>("history"),
      migrated,
      indexes,
    };
    db.close();
    return output;
  }, DB_NAME);
}

test.describe("A5 IndexedDB migration", () => {
  const legacySaved = {
    id: "legacy-1",
    name: "Legacy formula",
    createdAt: "2026-01-01T00:00:00.000Z",
    updatedAt: "2026-01-02T00:00:00.000Z",
    input: { name: "Legacy formula", dataPolicy: "draft" },
    result: { status: "optimal" },
  };
  const existingV2 = {
    id: "existing-v2",
    name: "Existing v2 formula",
    createdAt: "2025-12-01T00:00:00.000Z",
    updatedAt: "2025-12-02T00:00:00.000Z",
    input: { name: "Existing v2 formula", dataPolicy: "draft" },
    result: { status: "optimal" },
  };
  const legacyIngredient = {
    id: "custom-legacy", name: { en: "Legacy ingredient", id: "Bahan legacy" }, category: "energy",
    nutrients: { me: 3000, cp: 180, lys: 11 }, pricePerKg: 1000, currency: "IDR", priceAsOf: null,
    minInclusionPct: 0, maxInclusionPct: 100, sourceRef: "local-user", dataQuality: "user",
    verificationStatus: "unverified", lastVerified: null, datasetVersion: "local-1", official: false,
    scientific: { licenseStatus: "LICENSE_UNRESOLVED", nutrientDefinitionsV2: { me: "energy_me_unspecified" } },
  };

  test("migrates legacy localStorage, preserves values and is idempotent", async ({ page }) => {
    await seedLegacy(page, {
      saved: [legacySaved],
      custom: [legacyIngredient],
      last: { status: "optimal" },
      existing: existingV2,
    });
    await page.goto("/feed-formulation/workspace");
    await page.getByRole("checkbox", { name: /^Use / }).first().waitFor();
    await waitForV3(page);
    await expect.poll(async () => (await storageSnapshot(page)).migrated, { timeout: 20000 }).toBe(true);

    const migrated = await storageSnapshot(page);
    expect(migrated.saved).toHaveLength(2);
    expect(migrated.saved.map((row) => row.id).sort()).toEqual(["existing-v2", "legacy-1"]);
    expect(migrated.ingredients).toHaveLength(1);
    expect(migrated.history.length).toBeGreaterThan(0);
    expect(migrated.saved.find((row) => row.id === "legacy-1")?.input).toEqual(legacySaved.input);
    expect(migrated.saved.find((row) => row.id === "legacy-1")?.updatedAt).toBe(legacySaved.updatedAt);
    expect(migrated.ingredients[0].nutrients).toEqual(legacyIngredient.nutrients);
    expect(migrated.ingredients[0].verificationStatus).toBe("unverified");
    expect(migrated.ingredients[0].scientific).toEqual(legacyIngredient.scientific);
    expect(migrated.indexes.formulations).toContain("name");
    expect(migrated.indexes.history).toContain("formulationId");
    expect(migrated.indexes.ingredients).toContain("name");
    expect(migrated.indexes.profiles).toContain("name");
    expect(migrated.indexes.prices).toEqual(expect.arrayContaining(["ingredientId", "date"]));

    await page.reload();
    await page.getByRole("checkbox", { name: /^Use / }).first().waitFor();
    const second = await storageSnapshot(page);
    expect(second.saved).toHaveLength(2);
    expect(second.ingredients).toHaveLength(1);
    expect(second.history.length).toBe(migrated.history.length);
  });

  test("failed migration preserves the original localStorage payload", async ({ page }) => {
    await seedLegacy(page, { rawSaved: "{not-json" });
    await page.goto("/feed-formulation/workspace");
    await waitForV3(page);

    expect(await page.evaluate(() => localStorage.getItem("ul-ff-saved"))).toBe("{not-json");
    const after = await storageSnapshot(page);
    expect(after.migrated).toBe(false);
    expect(after.saved).toHaveLength(0);
    expect(after.ingredients).toHaveLength(0);
    expect(after.history).toHaveLength(0);

    await page.evaluate(() => localStorage.setItem("ul-ff-saved", "[]"));
    await page.reload();
    await page.getByRole("checkbox", { name: /^Use / }).first().waitFor();
    await expect.poll(async () => (await storageSnapshot(page)).migrated, { timeout: 20000 }).toBe(true);
  });
});

test.describe("A5 ingredient import runtime", () => {
  const csv = "name_en,name_id,price_per_kg,me,cp,lys\nImported A,Impor A,1000,2900,180,10\nImported B,Impor B,2000,3100,200,12\n";

  test("imports CSV, round-trips JSON, labels data unverified, and persists after reload", async ({ page }) => {
    await page.goto("/feed-formulation/ingredients");
    await page.locator('input[accept*=".csv"]').setInputFiles({ name: "valid.csv", mimeType: "text/csv", buffer: Buffer.from(csv) });
    await expect(page.getByText(/Imported 2 ingredient/)).toBeVisible();
    await expect(page.getByText("Imported A").first()).toBeVisible();
    await expect(page.getByText("unverified").first()).toBeVisible();

    const downloadPromise = page.waitForEvent("download");
    await page.getByRole("button", { name: /Export custom JSON/i }).click();
    const downloadPath = await (await downloadPromise).path();
    expect(downloadPath).toBeTruthy();
    await page.locator('input[accept*=".json"]').setInputFiles(downloadPath!);
    await expect(page.getByText(/Imported 2 ingredient/)).toBeVisible();

    await page.reload();
    await expect(page.getByText("Imported A").first()).toBeVisible();
    await expect(page.getByText("Imported B").first()).toBeVisible();
  });

  test("rejects invalid and oversized CSV and keeps XLSX import fail-closed", async ({ page }) => {
    await page.goto("/feed-formulation/ingredients");
    const input = page.locator('input[accept*=".csv"]');
    await input.setInputFiles({ name: "missing.csv", mimeType: "text/csv", buffer: Buffer.from("foo,bar\n1,2\n") });
    await expect(page.getByText(/name_en and price_per_kg/)).toBeVisible();
    await input.setInputFiles({ name: "large.csv", mimeType: "text/csv", buffer: Buffer.alloc(1_000_001, "a") });
    await expect(page.getByText(/larger than 1 MB/)).toBeVisible();

    await expect(page.locator('input[accept*=".xlsx"]')).toHaveCount(0);
    await expect(page.getByText("XLSX import disabled")).toBeVisible();
    await expect(page.getByText("Imported A")).toHaveCount(0);

    const downloadPromise = page.waitForEvent("download");
    await page.getByRole("button", { name: /Export XLSX/i }).click();
    expect((await downloadPromise).suggestedFilename()).toMatch(/\.xlsx$/);
  });
});

test.describe("A5 Product 001 route coverage", () => {
  test("every calculator link resolves and sample pages render", async ({ page, request }) => {
    await page.goto("/calculators");
    const hrefs = await page.locator('a[href^="/calculators/"]').evaluateAll((links) =>
      [...new Set(links.map((link) => (link as HTMLAnchorElement).getAttribute("href") ?? "").filter((href) => href && href !== "/calculators"))],
    );
    expect(hrefs.length).toBeGreaterThanOrEqual(40);
    for (const href of hrefs) {
      const response = await request.get(href);
      expect(response.status(), href).toBe(200);
    }
    const errors: string[] = [];
    page.on("pageerror", (error) => errors.push(error.message));
    for (const href of hrefs.filter((_href, index) => index % 5 === 0).slice(0, 8)) {
      await page.goto(href);
      await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
      await expect(page.locator("main")).toContainText(/./);
    }
    const unexpected = errors.filter((error) => !(error.includes("due to access control checks") && error.includes("_rsc=")));
    expect(unexpected).toEqual([]);
  });
});
