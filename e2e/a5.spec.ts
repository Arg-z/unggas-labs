import { expect, test, type Page } from "@playwright/test";
import ExcelJS from "exceljs";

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

test.describe("A5 IndexedDB migration", () => {
  test("migrates legacy localStorage, preserves values and is idempotent", async ({ page }) => {
    await page.goto("/feed-formulation/workspace");
    await page.getByRole("checkbox", { name: /^Use / }).first().waitFor();
    const legacySaved = {
      id: "legacy-1",
      name: "Legacy formula",
      createdAt: "2026-01-01T00:00:00.000Z",
      updatedAt: "2026-01-02T00:00:00.000Z",
      input: { name: "Legacy formula", dataPolicy: "draft" },
      result: { status: "optimal" },
    };
    const legacyIngredient = {
      id: "custom-legacy", name: { en: "Legacy ingredient", id: "Bahan legacy" }, category: "energy",
      nutrients: { me: 3000, cp: 180, lys: 11 }, pricePerKg: 1000, currency: "IDR", priceAsOf: null,
      minInclusionPct: 0, maxInclusionPct: 100, sourceRef: "local-user", dataQuality: "user",
      verificationStatus: "unverified", lastVerified: null, datasetVersion: "local-1", official: false,
      scientific: { licenseStatus: "LICENSE_UNRESOLVED", nutrientDefinitionsV2: { me: "energy_me_unspecified" } },
    };

    await page.evaluate(async ({ saved, ingredient }) => {
      localStorage.setItem("ul-ff-saved", JSON.stringify([saved]));
      localStorage.setItem("ul-ff-custom-ingredients", JSON.stringify([ingredient]));
      localStorage.setItem("ul-ff-last-result", JSON.stringify({ status: "optimal" }));
      const db = await new Promise<IDBDatabase>((resolve, reject) => {
        const request = indexedDB.open("unggaslabs-feed", 2);
        request.onerror = () => reject(request.error);
        request.onsuccess = () => resolve(request.result);
      });
      await new Promise<void>((resolve, reject) => {
        const tx = db.transaction(["formulations", "ingredients", "history", "preferences"], "readwrite");
        for (const store of ["formulations", "ingredients", "history"]) tx.objectStore(store).clear();
        tx.objectStore("preferences").delete("idb-migrated-v1");
        tx.oncomplete = () => resolve();
        tx.onerror = () => reject(tx.error);
      });
    }, { saved: legacySaved, ingredient: legacyIngredient });

    await page.reload();
    await page.waitForTimeout(1200);

    const migrated = await page.evaluate(async () => {
      const db = await new Promise<IDBDatabase>((resolve, reject) => {
        const request = indexedDB.open("unggaslabs-feed", 2);
        request.onerror = () => reject(request.error);
        request.onsuccess = () => resolve(request.result);
      });
      const read = <T>(store: string) => new Promise<T[]>((resolve, reject) => {
        const request = db.transaction(store, "readonly").objectStore(store).getAll();
        request.onsuccess = () => resolve(request.result as T[]);
        request.onerror = () => reject(request.error);
      });
      return {
        saved: await read<Record<string, unknown>>("formulations"),
        ingredients: await read<Record<string, unknown>>("ingredients"),
        history: await read<Record<string, unknown>>("history"),
      };
    });
    expect(migrated.saved).toHaveLength(1);
    expect(migrated.ingredients).toHaveLength(1);
    expect(migrated.history.length).toBeGreaterThan(0);
    expect(migrated.saved[0].input).toEqual(legacySaved.input);
    expect(migrated.saved[0].updatedAt).toBe(legacySaved.updatedAt);
    expect(migrated.ingredients[0].nutrients).toEqual(legacyIngredient.nutrients);
    expect(migrated.ingredients[0].verificationStatus).toBe("unverified");
    expect(migrated.ingredients[0].scientific).toEqual(legacyIngredient.scientific);

    await page.reload();
    await page.waitForTimeout(1200);
    const second = await page.evaluate(async () => {
      const db = await new Promise<IDBDatabase>((resolve, reject) => {
        const request = indexedDB.open("unggaslabs-feed", 2);
        request.onerror = () => reject(request.error);
        request.onsuccess = () => resolve(request.result);
      });
      const count = (store: string) => new Promise<number>((resolve, reject) => {
        const request = db.transaction(store, "readonly").objectStore(store).count();
        request.onsuccess = () => resolve(request.result);
        request.onerror = () => reject(request.error);
      });
      return { saved: await count("formulations"), ingredients: await count("ingredients") };
    });
    expect(second.saved).toBe(1);
    expect(second.ingredients).toBe(1);
  });

  test("failed migration preserves the original localStorage payload", async ({ page }) => {
    await page.goto("/feed-formulation/workspace");
    await page.getByRole("checkbox", { name: /^Use / }).first().waitFor();
    await page.evaluate(async () => {
      localStorage.setItem("ul-ff-saved", "{not-json");
      const db = await new Promise<IDBDatabase>((resolve, reject) => {
        const request = indexedDB.open("unggaslabs-feed", 2);
        request.onerror = () => reject(request.error);
        request.onsuccess = () => resolve(request.result);
      });
      await new Promise<void>((resolve) => {
        const tx = db.transaction("preferences", "readwrite");
        tx.objectStore("preferences").delete("idb-migrated-v1");
        tx.oncomplete = () => resolve();
      });
    });
    await page.reload();
    await page.waitForTimeout(800);
    expect(await page.evaluate(() => localStorage.getItem("ul-ff-saved"))).toBe("{not-json");
  });
});

test.describe("A5 ingredient import runtime", () => {
  const csv = "name_en,name_id,price_per_kg,me,cp,lys\nImported A,Impor A,1000,2900,180,10\nImported B,Impor B,2000,3100,200,12\n";
  let xlsx: Buffer;

  test.beforeAll(async () => {
    const workbook = new ExcelJS.Workbook();
    const sheet = workbook.addWorksheet("Ingredients");
    sheet.addRow(["name_en", "price_per_kg", "me", "cp", "lys"]);
    sheet.addRow(["Imported XLSX", 1500, 3000, 190, 11]);
    xlsx = Buffer.from(await workbook.xlsx.writeBuffer());
  });

  test("imports CSV and XLSX, labels data unverified, and persists after reload", async ({ page }) => {
    await page.goto("/feed-formulation/ingredients");
    await page.locator('input[accept*=".csv"]').setInputFiles({ name: "valid.csv", mimeType: "text/csv", buffer: Buffer.from(csv) });
    await expect(page.getByText(/Imported 2 ingredient/)).toBeVisible();
    await page.locator('input[accept*=".xlsx"]').setInputFiles({ name: "valid.xlsx", mimeType: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet", buffer: xlsx });
    await expect(page.getByText(/Imported 1 ingredient/)).toBeVisible();
    await expect(page.getByText("Imported A").first()).toBeVisible();
    await expect(page.getByText("Imported XLSX").first()).toBeVisible();
    await expect(page.getByText("unverified").first()).toBeVisible();
    await page.reload();
    await expect(page.getByText("Imported A").first()).toBeVisible();
    await expect(page.getByText("Imported XLSX").first()).toBeVisible();
  });

  test("rejects invalid, oversized and corrupted uploads", async ({ page }) => {
    await page.goto("/feed-formulation/ingredients");
    const input = page.locator('input[accept*=".csv"]');
    await input.setInputFiles({ name: "missing.csv", mimeType: "text/csv", buffer: Buffer.from("foo,bar\n1,2\n") });
    await expect(page.getByText(/name_en and price_per_kg/)).toBeVisible();
    await input.setInputFiles({ name: "large.csv", mimeType: "text/csv", buffer: Buffer.alloc(1_000_001, "a") });
    await expect(page.getByText(/larger than 1 MB/)).toBeVisible();
    await page.locator('input[accept*=".xlsx"]').setInputFiles({ name: "broken.xlsx", mimeType: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet", buffer: Buffer.from("not-a-zip") });
    await expect(page.getByText(/XLSX|failed|zip|workbook/i).first()).toBeVisible();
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
