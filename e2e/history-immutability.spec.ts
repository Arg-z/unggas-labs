import { expect, test, type Page } from "@playwright/test";

async function disableConstraints(page: Page) {
  for (const checkbox of await page.getByRole("checkbox", { name: /^Constrain / }).all()) {
    if (await checkbox.isChecked()) await checkbox.uncheck();
  }
}

async function readHistory(page: Page): Promise<Record<string, unknown>[]> {
  return page.evaluate(async () => {
    const db = await new Promise<IDBDatabase>((resolve, reject) => {
      const request = indexedDB.open("unggaslabs-feed");
      request.onerror = () => reject(request.error);
      request.onsuccess = () => resolve(request.result);
    });
    return new Promise((resolve, reject) => {
      const request = db.transaction("history", "readonly").objectStore("history").getAll();
      request.onsuccess = () => resolve(request.result as Record<string, unknown>[]);
      request.onerror = () => reject(request.error);
    });
  });
}

test("historical formulation snapshot stays immutable after price, profile and constraint changes", async ({ page }) => {
  test.setTimeout(180_000);
  await page.goto("/feed-formulation/workspace");
  await page.getByRole("checkbox", { name: /^Use / }).first().waitFor();
  await disableConstraints(page);
  await page.getByRole("button", { name: "Run optimization" }).click();
  await expect(page.getByRole("heading", { name: "Optimization result" })).toBeVisible({ timeout: 60_000 });
  await page.getByRole("button", { name: /^Save$/ }).click();
  await expect(page.getByText(/Saved .* locally/).first()).toBeVisible();

  const firstPrice = page.locator("tbody tr").first().locator('input[type="number"]').first();
  const originalPrice = await firstPrice.inputValue();
  const before = await readHistory(page);
  const original = before.sort((a, b) => String(b.timestamp).localeCompare(String(a.timestamp)))[0];
  expect(original).toBeTruthy();
  const frozen = JSON.parse(JSON.stringify(original));

  await firstPrice.fill("9876");
  const profile = page.getByLabel("Nutrient profile");
  const optionCount = await profile.locator("option").count();
  if (optionCount > 1) await profile.selectOption({ index: 1 });
  const constraint = page.getByRole("checkbox", { name: /^Constrain / }).first();
  if (await constraint.count()) await constraint.check();
  await disableConstraints(page);
  await page.getByRole("button", { name: "Run optimization" }).click();
  await expect(page.getByRole("heading", { name: "Optimization result" })).toBeVisible({ timeout: 60_000 });
  await page.getByRole("button", { name: /^Save$/ }).click();
  await expect(page.getByText(/Saved .* locally/).first()).toBeVisible();

  await page.reload();
  const after = await readHistory(page);
  expect(after.find((item) => item.id === frozen.id)).toEqual(frozen);

  await page.goto(`/feed-formulation/workspace?history=${frozen.id}`);
  await page.getByRole("checkbox", { name: /^Use / }).first().waitFor();
  await expect(page.locator("tbody tr").first().locator('input[type="number"]').first()).toHaveValue(originalPrice);
  const final = await readHistory(page);
  expect(final.find((item) => item.id === frozen.id)).toEqual(frozen);
});
