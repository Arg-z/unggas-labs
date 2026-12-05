import { expect, test } from "@playwright/test";

test("price history applies one historical price and invalidates the working result", async ({ page }) => {
  await page.goto("/feed-formulation/price-history");
  await expect(page.locator("#ph-ingredient")).toBeVisible();
  const ingredientName = (await page.locator("#ph-ingredient option").first().textContent())?.trim() ?? "";

  await page.getByLabel("Price per kg (IDR)").fill("4321");
  await page.getByLabel("Supplier or source").fill("Historic supplier");
  await page.getByRole("button", { name: "Add price" }).click();

  await expect(page.getByRole("img", { name: /Price trend for/ })).toBeVisible();
  await expect(page.getByRole("link", { name: /Apply price from/ }).first()).toBeVisible();

  await page.getByRole("link", { name: /Apply price from/ }).first().click();
  await expect(page).toHaveURL(/applyPrice=/);
  await expect(page.getByRole("status")).toContainText("Historic supplier");

  await page.getByRole("checkbox", { name: /^Use / }).first().waitFor();
  const row = page.locator("tr", { hasText: ingredientName }).first();
  await expect(row.locator('input[type="number"]').first()).toHaveValue("4321");
  await expect(page.getByRole("heading", { name: "Optimization result" })).toHaveCount(0);
});
