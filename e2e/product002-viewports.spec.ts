import { expect, test } from "@playwright/test";

const PAGES = [
  "/",
  "/calculators",
  "/feed-formulation/ingredients",
  "/feed-formulation/workspace",
  "/feed-formulation/price-history",
];
const VIEWPORTS = [
  { width: 320, height: 568 },
  { width: 360, height: 800 },
  { width: 390, height: 844 },
  { width: 430, height: 932 },
  { width: 768, height: 1024 },
  { width: 1024, height: 768 },
  { width: 1280, height: 800 },
  { width: 1920, height: 1080 },
];

for (const viewport of VIEWPORTS) {
  test(`pages stay within the viewport at ${viewport.width}x${viewport.height}`, async ({ page }) => {
    await page.setViewportSize(viewport);
    for (const path of PAGES) {
      await page.goto(path);
      await page.locator("h1").first().waitFor();
      const overflow = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
      expect(overflow, `${path} at ${viewport.width}px`).toBeLessThanOrEqual(1);
      await expect(page.locator("h1").first()).toBeVisible();
    }
  });
}
