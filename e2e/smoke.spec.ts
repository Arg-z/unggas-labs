import { expect, test } from "@playwright/test";

test("home renders the product and search", async ({ page }) => {
  await page.goto("/");
  await expect(page.getByRole("heading", { level: 1, name: /Poultry Calculator/i })).toBeVisible();
  await expect(page.getByRole("textbox", { name: /search/i })).toBeVisible();
});

test("directory lists all 40 calculators", async ({ page }) => {
  await page.goto("/calculators");
  await expect(page.getByRole("heading", { level: 1 })).toContainText("40");
});

test("FCR calculator computes and rejects a zero denominator", async ({ page }) => {
  await page.goto("/calculators/feed-conversion-ratio");
  await page.getByRole("button", { name: /Use example values/i }).click();
  await expect(page.getByText(/2\.0+/).first()).toBeVisible();
  await page.getByLabel("Body weight gain").filter({ visible: true }).first().fill("0");
  await page.getByLabel("Body weight gain").filter({ visible: true }).first().blur();
  await expect(page.getByText(/division|zero|failed/i).first()).toBeVisible();
});

test("unknown route renders the 404 page", async ({ page }) => {
  const response = await page.goto("/calculators/does-not-exist");
  expect(response?.status()).toBe(404);
  await expect(page.getByRole("heading", { name: /not found/i })).toBeVisible();
});

test("sitemap and robots are served", async ({ request }) => {
  const sitemap = await request.get("/sitemap.xml");
  expect(sitemap.status()).toBe(200);
  const robots = await request.get("/robots.txt");
  expect(robots.status()).toBe(200);
});
