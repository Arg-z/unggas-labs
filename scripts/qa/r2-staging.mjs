import { chromium } from "@playwright/test";
import { rmSync, writeFileSync } from "node:fs";

const base = "http://127.0.0.1:3200";
const profile = "/tmp/r2-profile";
rmSync(profile, { recursive: true, force: true });
const result = { base, revision: "571b9a4", consoleErrors: [], pageErrors: [], failedRequests: [], assets: [], checks: {} };
const context = await chromium.launchPersistentContext(profile, {
  headless: false, executablePath: "/usr/bin/chromium", viewport: { width: 1440, height: 900 },
  args: ["--no-sandbox", "--disable-dev-shm-usage"],
});
const page = await context.newPage();
page.on("console", (message) => { if (message.type() === "error") result.consoleErrors.push(message.text()); });
page.on("pageerror", (error) => result.pageErrors.push(error.message));
page.on("requestfailed", (request) => result.failedRequests.push(`${request.method()} ${request.url()} ${request.failure()?.errorText}`));
page.on("response", (response) => {
  const type = response.request().resourceType();
  if (["script", "stylesheet", "document"].includes(type)) result.assets.push({ url: response.url(), type, status: response.status() });
});

const documentResponse = await page.goto(base + "/", { waitUntil: "networkidle" });
const headers = documentResponse?.headers() ?? {};
result.checks.csp = Boolean(headers["content-security-policy"]);
result.checks.xFrame = headers["x-frame-options"] === "DENY";
result.checks.hydratedSearch = false;
try {
  const search = page.getByPlaceholder(/Search calculators/i).first();
  await search.fill("FCR");
  await page.waitForTimeout(500);
  result.checks.hydratedSearch = (await page.getByText(/Feed conversion ratio/i).count()) > 0;
  await search.fill("");
} catch (error) { result.checks.searchError = String(error); }

await page.goto(base + "/poultry-prediction/datasets/new");
await page.getByLabel("Dataset name").fill("R2 staging synthetic");
await page.getByLabel("Source name").fill("R2 QA");
const rows = ["observation_id,species,age_value,age_unit,target_id,observed_value,measurement_unit,observation_type,flock_id"];
for (let f = 1; f <= 4; f += 1) for (let i = 0; i < 8; i += 1) {
  const age = 7 + i * 7; const weight = Math.round(2500 * Math.exp(-Math.exp(-0.06 * (age - 35))) + f * 3);
  rows.push(`r2-${f}-${i},broiler,${age},day,BW,${weight},g,individual,f${f}`);
}
await page.locator("#pd-file").setInputFiles({ name: "r2.csv", mimeType: "text/csv", buffer: Buffer.from(rows.join("\n")) });
await page.getByRole("button", { name: "Validate and import" }).click();
await page.waitForURL(/\/poultry-prediction\/datasets\/ds-/);
result.checks.imported = true;
await page.goto(base + "/poultry-prediction/workspace");
await page.getByLabel("Dataset").selectOption({ index: 1 });
await page.getByRole("button", { name: "Train model" }).click();
await page.getByText("Training result").waitFor({ timeout: 60000 });
result.checks.trained = true;
await page.getByRole("button", { name: "Predict" }).click();
await page.getByText(/95% prediction interval|Uncertainty unavailable/).waitFor();
result.checks.predicted = true;
await page.getByRole("button", { name: "Save model" }).click();
await page.getByText(/Saved model pred-/).waitFor();
await page.reload();
await page.goto(base + "/poultry-prediction/datasets");
await page.getByText("R2 staging synthetic").waitFor({ timeout: 10000 });
await page.goto(base + "/poultry-prediction/models");
await page.getByText(/pred-/).first().waitFor({ timeout: 10000 });
result.checks.reloadPersistence = true;
result.checks.fixtureIsolation = !(await page.locator("body").innerText()).includes("E2E_FIXTURES");
await page.screenshot({ path: "/data/home/r2-staging.png" });
writeFileSync("/data/home/r2-results.json", JSON.stringify(result, null, 2));
await context.close();
