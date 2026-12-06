import { expect, test, type Page } from "@playwright/test";
import { readFile } from "node:fs/promises";

async function disableConstraints(page: Page) {
  for (const checkbox of await page.getByRole("checkbox", { name: /^Constrain / }).all()) {
    if (await checkbox.isChecked()) await checkbox.uncheck();
  }
}

test.describe("persistence and interchange", () => {
  test("price history add, persist, edit and delete", async ({ page }) => {
    await page.goto("/feed-formulation/price-history");
    await expect(page.locator("#ph-ingredient")).toBeVisible();
    await page.getByLabel("Price per kg (IDR)").fill("1500");
    await page.getByLabel("Supplier or source").fill("E2E source");
    await page.getByRole("button", { name: "Add price" }).click();
    await expect(page.locator("tbody input[type=number]").first()).toHaveValue("1500");
    await page.reload();
    await expect(page.locator("tbody input[type=number]").first()).toHaveValue("1500");
    await page.locator("tbody input[type=number]").first().fill("1700");
    await page.locator("tbody input[type=number]").first().blur();
    await expect(page.locator("tbody input[type=number]").first()).toHaveValue("1700");
    await page.getByRole("button", { name: /^Delete price / }).first().click();
    await expect(page.getByText("No price records yet.")).toBeVisible();
  });

  test("saves a formulation and restores its immutable history snapshot", async ({ page }) => {
    await page.goto("/feed-formulation/workspace");
    await page.getByRole("checkbox", { name: /^Use / }).first().waitFor();
    await disableConstraints(page);
    await page.getByRole("button", { name: "Run optimization" }).click();
    await expect(page.getByRole("heading", { name: "Optimization result" })).toBeVisible({ timeout: 60_000 });
    await page.getByRole("button", { name: /^Save$/ }).click();
    await expect(page.getByText(/Saved .* locally/).first()).toBeVisible();
    await page.goto("/feed-formulation/history");
    await expect(page.getByText("Restore as new input").first()).toBeVisible();
    await page.getByRole("link", { name: "Restore as new input" }).first().click();
    await expect(page.getByRole("heading", { name: "Workspace" })).toBeVisible();
    await expect(page).toHaveURL(/history=/);
  });

  test("ingredient JSON round-trip preserves nutrients and normalizes trust", async ({ page }) => {
    await page.goto("/feed-formulation/ingredients");
    await page.getByLabel("Name (English)").fill("JSON Roundtrip");
    await page.getByLabel("Price per kg (IDR)").fill("900");
    await page.getByLabel("CP (%)").fill("18");
    await page.getByRole("button", { name: "Add custom ingredient" }).click();
    await expect(page.getByText("JSON Roundtrip").first()).toBeVisible();
    const downloadPromise = page.waitForEvent("download");
    await page.getByRole("button", { name: "Export custom JSON" }).click();
    const path = await (await downloadPromise).path();
    expect(path).not.toBeNull();
    const json = JSON.parse(await readFile(path as string, "utf8"));
    expect(json.ingredients[0].nutrients.cp).toBe(18);
    const row = page.locator("tr", { hasText: "JSON Roundtrip" });
    await row.getByRole("button", { name: "Delete" }).click();
    await page.getByRole("button", { name: "Delete ingredient" }).click();
    await expect(page.getByText("JSON Roundtrip")).toHaveCount(0);
    await page.getByLabel("Import ingredient JSON").setInputFiles({ name: "ingredients.json", mimeType: "application/json", buffer: Buffer.from(JSON.stringify(json)) });
    await expect(page.getByText("JSON Roundtrip").first()).toBeVisible();
    await page.reload();
    await expect(page.getByText("JSON Roundtrip").first()).toBeVisible();
    await expect(page.getByText("unverified").first()).toBeVisible();
  });

  test("formulation JSON import and backup/restore", async ({ page }) => {
    await page.goto("/feed-formulation/workspace");
    await page.getByRole("checkbox", { name: /^Use / }).first().waitFor();
    await disableConstraints(page);
    await page.getByRole("button", { name: "Run optimization" }).click();
    await expect(page.getByRole("heading", { name: "Optimization result" })).toBeVisible({ timeout: 60_000 });
    await page.getByRole("button", { name: /^Save$/ }).click();
    await expect(page.getByText(/Saved .* locally/).first()).toBeVisible();

    await page.goto("/feed-formulation/saved-formulas");
    await expect(page.getByText(/New Broiler starter/).first()).toBeVisible();
    const json = await page.evaluate(async () => {
      const db = await new Promise<IDBDatabase>((resolve, reject) => {
        const request = indexedDB.open("unggaslabs-feed");
        request.onerror = () => reject(request.error);
        request.onsuccess = () => resolve(request.result);
      });
      const record = await new Promise<Record<string, unknown>>((resolve, reject) => {
        const request = db.transaction("formulations", "readonly").objectStore("formulations").getAll();
        request.onsuccess = () => resolve((request.result as Record<string, unknown>[])[0]);
        request.onerror = () => reject(request.error);
      });
      return { schemaVersion: "unggaslabs.formulation/1.0.0", registryVersion: "2.0.0", exportedAt: new Date().toISOString(), formulation: record };
    });
    expect(json.schemaVersion).toBe("unggaslabs.formulation/1.0.0");

    await page.getByRole("button", { name: /^Delete$/ }).first().click();
    await page.getByRole("button", { name: "Delete formulation" }).click();
    await page.getByLabel("Import formulation JSON").setInputFiles({ name: "formulation.json", mimeType: "application/json", buffer: Buffer.from(JSON.stringify(json)) });
    await expect(page.getByText(/imported historical/).first()).toBeVisible();

    await page.goto("/feed-formulation/data-management");
    const backupPromise = page.waitForEvent("download");
    await page.getByRole("button", { name: "Export backup JSON" }).click();
    const backupPath = await (await backupPromise).path();
    expect(backupPath).not.toBeNull();
    await page.getByLabel("Restore backup JSON").setInputFiles({ name: "backup.json", mimeType: "application/json", buffer: await readFile(backupPath as string) });
    await expect(page.getByText("Restore preview")).toBeVisible();
    await page.getByRole("button", { name: "Restore merge" }).click();
    await expect(page.getByText(/Restored /)).toBeVisible();
  });
});
