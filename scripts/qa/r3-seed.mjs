import { chromium } from "@playwright/test";
import { writeFileSync } from "node:fs";

const base = "http://127.0.0.1:3200";
const profile = "/tmp/r2-profile";
const context = await chromium.launchPersistentContext(profile, { headless: false, executablePath: "/usr/bin/chromium", viewport: { width: 1440, height: 900 }, args: ["--no-sandbox", "--disable-dev-shm-usage"] });
const page = await context.newPage();
const result = { base, localStorage: {}, databases: {}, checks: {} };
await page.goto(base + "/calculators/feed-conversion-ratio", { waitUntil: "networkidle" });
await page.getByRole("button", { name: /Use example values/i }).click();
const favorite = page.getByRole("button", { name: /Save favorite/i });
if (await favorite.count()) { await favorite.click(); await page.getByRole("button", { name: /Remove favorite/i }).waitFor(); }
result.checks.product001Favorite = await page.getByRole("button", { name: /Remove favorite/i }).isVisible();
await page.getByRole("button", { name: "Theme" }).click();
result.checks.dark = await page.locator("html").evaluate((el) => el.classList.contains("dark"));

await page.goto(base + "/feed-formulation/workspace");
for (const checkbox of await page.getByRole("checkbox", { name: /^Constrain / }).all()) { if (await checkbox.isChecked()) await checkbox.uncheck(); }
await page.getByRole("button", { name: /^Run optimization$/ }).click();
await page.getByRole("heading", { name: "Optimization result" }).waitFor({ timeout: 60000 });
await page.getByRole("button", { name: /^Save$/ }).click();
await page.getByText(/Saved|Could not save/).first().waitFor();
await page.goto(base + "/feed-formulation/saved-formulas");
result.checks.product002Saved = await page.getByText(/New Broiler starter|Saved formulas/).first().isVisible();

await page.goto(base + "/poultry-prediction/datasets");
await page.getByText("R2 staging synthetic").waitFor({ timeout: 10000 });
await page.goto(base + "/poultry-prediction/models");
await page.getByText(/pred-/).first().waitFor({ timeout: 10000 });
await page.goto(base + "/poultry-prediction/history");
result.checks.product003History = !(await page.getByText("No predictions yet.").isVisible().catch(() => false));
result.localStorage = await page.evaluate(() => Object.fromEntries(Object.keys(localStorage).map((key) => [key, localStorage.getItem(key)])));
result.databases = await page.evaluate(async () => {
  const output = {};
  for (const info of await indexedDB.databases()) {
    if (!info.name) continue;
    const db = await new Promise((resolve, reject) => { const request = indexedDB.open(info.name); request.onsuccess = () => resolve(request.result); request.onerror = () => reject(request.error); });
    const stores = {};
    for (const name of Array.from(db.objectStoreNames)) {
      stores[name] = await new Promise((resolve, reject) => { const request = db.transaction(name, "readonly").objectStore(name).count(); request.onsuccess = () => resolve(request.result); request.onerror = () => reject(request.error); });
    }
    output[info.name] = { version: db.version, stores };
    db.close();
  }
  return output;
});
await page.screenshot({ path: "/tmp/r3-before.png" });
writeFileSync("/tmp/r3-before.json", JSON.stringify(result, null, 2));
await context.close();
