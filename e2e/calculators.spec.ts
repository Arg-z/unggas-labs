import { expect, test, type Page } from "@playwright/test";

const numerical = [
  {
    category: "Growth & Performance",
    slug: "feed-conversion-ratio",
    values: { "Total feed consumed": "12000", "Body weight gain": "6000" },
    expected: "2.000",
    invalidLabel: "Body weight gain",
    invalidValue: "0",
  },
  {
    category: "Egg Production",
    slug: "hen-day-production",
    values: { "Eggs collected": "480", "Live hens": "600" },
    expected: "80.00",
    invalidLabel: "Live hens",
    invalidValue: "0",
  },
  {
    category: "Feed & Nutrition",
    slug: "daily-feed-intake",
    values: { "Total feed used": "72000", "Birds in the flock": "600", "Period length": "1" },
    expected: "120.0",
    invalidLabel: "Birds in the flock",
    invalidValue: "0",
  },
  {
    category: "Hatchery & Reproduction",
    slug: "egg-fertility",
    values: { "Fertile eggs": "900", "Eggs incubated": "1000" },
    expected: "90.00",
    invalidLabel: "Eggs incubated",
    invalidValue: "0",
  },
  {
    category: "Mortality & Population",
    slug: "mortality-rate",
    values: { "Birds that died": "12", "Population at start": "600" },
    expected: "2.00",
    invalidLabel: "Population at start",
    invalidValue: "0",
  },
  {
    category: "Housing & Environment",
    slug: "stocking-density-birds",
    values: { Birds: "600", "Usable floor area": "60" },
    expected: "10.00",
    invalidLabel: "Usable floor area",
    invalidValue: "0",
  },
  {
    category: "Water Management",
    slug: "water-to-feed-ratio",
    values: { "Water consumed": "360", "Feed consumed": "180" },
    expected: "2.00",
    invalidLabel: "Feed consumed",
    invalidValue: "0",
  },
  {
    category: "Economics",
    slug: "income-over-feed-cost",
    values: { "Total revenue": "5000000", "Total feed cost": "3000000" },
    expected: "2,000,000.00",
    invalidLabel: "Total revenue",
    invalidValue: "-1",
  },
] as const;

async function fillValues(page: Page, values: Record<string, string>) {
  for (const [label, value] of Object.entries(values)) {
    await page.getByLabel(label, { exact: true }).fill(value);
  }
}

test.describe("Product 001 calculator coverage", () => {
  test("all registered calculator routes render a functional calculator", async ({ page, request }) => {
    test.setTimeout(240_000);
    const errors: string[] = [];
    page.on("pageerror", (error) => errors.push(error.message));
    await page.goto("/calculators");
    const hrefs = await page
      .locator('main a[href^="/calculators/"]:has(h3)')
      .evaluateAll((links) => [...new Set(links.map((link) => (link as HTMLAnchorElement).getAttribute("href") ?? ""))].filter(Boolean));
    expect(hrefs.length).toBe(40);
    for (const href of hrefs) {
      const response = await request.get(href);
      expect(response.status(), href).toBe(200);
      await page.goto(href);
      await expect(page.getByRole("heading", { level: 1 }), href).toBeVisible();
      await expect(page.locator('main input[id^="input-"]').first(), href).toBeVisible();
      await expect(page.locator(".katex").first(), href).toBeVisible();
      await expect(page.getByRole("heading", { name: /Results/i }), href).toBeVisible();
    }
    const unexpected = errors.filter((error) => !(error.includes("due to access control checks") && error.includes("_rsc=")));
    expect(unexpected).toEqual([]);
  });

  for (const item of numerical) {
    test(`${item.category}: ${item.slug} computes, validates, resets and renders the formula`, async ({ page }) => {
      await page.goto(`/calculators/${item.slug}`);
      await fillValues(page, item.values);
      await expect(page.locator("main dl").first().locator("dd").first()).toContainText(item.expected);
      await expect(page.locator(".katex").first()).toBeVisible();

      await page.getByLabel(item.invalidLabel, { exact: true }).fill(item.invalidValue);
      await expect(page.getByText(/greater than zero|must not be zero|Negative values|cannot exceed/i).first()).toBeVisible();

      await page.getByRole("button", { name: /^Reset$/ }).click();
      await expect(page.getByText("Enter values to calculate.")).toBeVisible();
    });
  }

  test("FCR unit conversion and result update remain functional", async ({ page }) => {
    await page.goto("/calculators/feed-conversion-ratio");
    await page.getByLabel("Total feed consumed", { exact: true }).fill("12");
    await page.getByLabel("Body weight gain", { exact: true }).fill("6000");
    await page.getByLabel("Total feed consumed unit").selectOption("kg");
    await expect(page.locator("main dl").first().locator("dd").first()).toContainText("2.000");
  });

  test("search, favorites, copy, theme and language switching work", async ({ page, context, browserName }) => {
    await page.goto("/calculators");
    await page.getByLabel("Search").fill("FCR");
    await expect(page.getByRole("link", { name: /Feed Conversion Ratio \(FCR\)/ })).toBeVisible();

    await page.goto("/calculators/feed-conversion-ratio");
    await page.getByRole("button", { name: /Use example values/i }).click();
    await page.getByRole("button", { name: /Save favorite/i }).click();
    await expect(page.getByRole("button", { name: /Remove favorite/i })).toBeVisible();
    if (browserName === "chromium") {
      await context.grantPermissions(["clipboard-read", "clipboard-write"]);
      await page.getByRole("button", { name: /^Copy result$/ }).click();
      await expect(page.getByRole("button", { name: /Copied/ })).toBeVisible();
    }

    await page.getByRole("button", { name: "Theme" }).click();
    await expect(page.locator("html")).toHaveClass(/dark/);
    await page.getByRole("button", { name: "Ganti ke Bahasa Indonesia" }).click();
    await expect(page.getByRole("heading", { level: 1 })).toContainText("Rasio Konversi Pakan");
  });
});
