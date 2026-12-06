import { expect, test, type Page } from "@playwright/test";
import { readFile } from "node:fs/promises";

async function disableConstraints(page: Page) {
  for (const checkbox of await page.getByRole("checkbox", { name: /^Constrain / }).all()) {
    if (await checkbox.isChecked()) await checkbox.uncheck();
  }
}

type StoredFormulation = {
  imported?: boolean;
  input: { dataPolicy?: string; selections: unknown; constraints: unknown };
  result: { verification: unknown; scientific: unknown; composition: unknown; nutrients: unknown };
};

async function formulations(page: Page): Promise<StoredFormulation[]> {
  return page.evaluate(async () => {
    const db = await new Promise<IDBDatabase>((resolve, reject) => {
      const request = indexedDB.open("unggaslabs-feed");
      request.onerror = () => reject(request.error);
      request.onsuccess = () => resolve(request.result);
    });
    return new Promise((resolve, reject) => {
      const request = db.transaction("formulations", "readonly").objectStore("formulations").getAll();
      request.onsuccess = () => resolve(request.result as StoredFormulation[]);
      request.onerror = () => reject(request.error);
    });
  });
}

test("formulation JSON downloads through the UI and re-imports as historical, untrusted data", async ({ page }) => {
  test.setTimeout(180_000);
  await page.goto("/feed-formulation/workspace");
  await page.getByRole("checkbox", { name: /^Use / }).first().waitFor();
  await disableConstraints(page);
  await page.getByRole("button", { name: "Run optimization" }).click();
  await expect(page.getByRole("heading", { name: "Optimization result" })).toBeVisible({ timeout: 60_000 });
  await page.getByRole("button", { name: /^Save$/ }).click();
  await expect(page.getByText(/Saved .* locally/).first()).toBeVisible();

  await page.goto("/feed-formulation/saved-formulas");
  await expect(page.getByText(/New Broiler starter/).first()).toBeVisible();
  const downloadPromise = page.waitForEvent("download");
  await page.getByRole("button", { name: /^JSON$/ }).first().click();
  const path = await (await downloadPromise).path();
  expect(path).not.toBeNull();
  const exported = JSON.parse(await readFile(path as string, "utf8"));
  expect(exported.schemaVersion).toBe("unggaslabs.formulation/1.0.0");
  expect(exported.registryVersion).toBe("2.0.0");

  await page.getByRole("button", { name: /^Delete$/ }).first().click();
  await page.getByRole("button", { name: "Delete formulation" }).click();
  await expect(page.getByText(/Formulation deleted/)).toBeVisible();

  await page.getByLabel("Import formulation JSON").setInputFiles({
    name: "formulation.json",
    mimeType: "application/json",
    buffer: Buffer.from(JSON.stringify(exported)),
  });
  await expect(page.getByText(/Imported formulation as historical\/untrusted/)).toBeVisible();

  const records = await formulations(page);
  const imported = records.find((record) => record.imported === true);
  expect(imported).toBeTruthy();
  expect(imported!.result.verification).toBeNull();
  expect(imported!.result.scientific).toBeNull();
  expect(imported!.input.dataPolicy).toBe("draft");
  expect(imported!.input.selections).toEqual(exported.formulation.input.selections);
  expect(imported!.input.constraints).toEqual(exported.formulation.input.constraints);
  expect(imported!.result.composition).toEqual(exported.formulation.result.composition);
  expect(imported!.result.nutrients).toEqual(exported.formulation.result.nutrients);

  await page.reload();
  await expect(page.getByText(/imported historical/).first()).toBeVisible();
});
