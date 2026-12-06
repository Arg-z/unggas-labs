import { chromium } from "@playwright/test";
import { mkdirSync, writeFileSync } from "node:fs";

const base = "http://127.0.0.1:3100";
const out = "/data/home/gui-shots";
mkdirSync(out, { recursive: true });
const observations = [];
const errors = [];
const browser = await chromium.launch({ headless: false, executablePath: "/usr/bin/chromium", args: ["--no-sandbox", "--disable-dev-shm-usage"] });
const page = await browser.newPage({ viewport: { width: 1440, height: 900 } });
page.on("pageerror", (error) => errors.push(error.message));
page.on("console", (message) => { if (message.type() === "error") errors.push(message.text()); });

async function shot(name, note) {
  await page.screenshot({ path: `${out}/${name}.png`, fullPage: false });
  observations.push({ name, url: page.url(), title: await page.title(), note });
}

await page.goto(base + "/");
await page.getByRole("heading", { level: 1 }).waitFor();
await shot("01-home-desktop", "Homepage, desktop, light");
await page.goto(base + "/calculators");
await page.getByRole("heading", { level: 1 }).waitFor();
await shot("02-calculators-desktop", "Product 001 calculator directory");
await page.goto(base + "/feed-formulation/workspace");
await page.getByRole("heading", { level: 1 }).waitFor();
await shot("03-feed-workspace-desktop", "Product 002 formulation workspace");
await page.goto(base + "/poultry-prediction/datasets");
await page.getByRole("heading", { level: 1 }).waitFor();
await shot("04-prediction-datasets-empty", "Product 003 dataset directory, empty state");
await page.goto(base + "/poultry-prediction/datasets/new");
await page.getByLabel("Dataset name").fill("GUI QA synthetic growth");
await page.getByLabel("Source name").fill("GUI QA");
const rows = ["observation_id,species,age_value,age_unit,target_id,observed_value,measurement_unit,observation_type,flock_id"];
for (let f = 1; f <= 4; f += 1) for (let i = 0; i < 8; i += 1) {
  const age = 7 + i * 7;
  const weight = Math.round(2500 * Math.exp(-Math.exp(-0.06 * (age - 35))) + f * 3);
  rows.push(`g${f}-${i},broiler,${age},day,BW,${weight},g,individual,f${f}`);
}
await page.locator("#pd-file").setInputFiles({ name: "gui-growth.csv", mimeType: "text/csv", buffer: Buffer.from(rows.join("\n")) });
await page.getByRole("button", { name: "Validate and import" }).click();
await page.waitForURL(/\/poultry-prediction\/datasets\/ds-/);
await shot("05-prediction-dataset-detail", "Dataset detail after synthetic CSV import");
await page.goto(base + "/poultry-prediction/workspace");
await page.getByLabel("Dataset").selectOption({ index: 1 });
await page.getByRole("button", { name: "Train model" }).click();
await page.getByText("Training result").waitFor({ timeout: 60000 });
await shot("06-prediction-training-charts", "Training result with observed-vs-predicted and residual charts");
await page.locator("#pw-batch").fill("ageDays\n14\n21");
await page.getByRole("button", { name: "Run batch" }).click();
await page.getByText(/Showing 2 of 2 valid rows/).waitFor();
await shot("07-prediction-batch", "Bounded batch prediction results");
await page.goto(base + "/poultry-prediction/models");
await page.getByRole("heading", { name: "Model artifacts" }).waitFor();
await shot("08-model-registry", "Model registry and artifact import surface");
await page.goto(base + "/poultry-prediction/derived");
await page.locator("#dfi-intake-0").fill("350");
await page.locator("#dfi-intake-1").fill("700");
await page.getByRole("button", { name: "FCR", exact: true }).click();
await page.locator("#fcr-feed").fill("1000");
await page.locator("#fcr-start-w").fill("200");
await page.locator("#fcr-end-w").fill("1200");
await page.locator("#fcr-start-d").fill("0");
await page.locator("#fcr-end-d").fill("14");
await shot("09-derived-dfi-fcr", "Derived DFI/CFI and FCR workspace");
await page.goto(base + "/poultry-prediction/egg-production");
await page.locator("#egg-count").fill("700");
await page.locator("#egg-days").fill("7");
await page.locator("#egg-alive").fill("100");
await page.locator("#egg-initial").fill("110");
await page.locator("#egg-weight").fill("60");
await page.locator("#egg-series").fill(["day,value", ...Array.from({ length: 10 }, (_, index) => `${index + 1},${(70 + index * 0.5).toFixed(1)}`)].join("\n"));
await page.getByRole("button", { name: "Run forecast" }).click();
await page.getByText("linear trend", { exact: true }).waitFor();
await shot("10-egg-forecast", "Egg production and short-horizon forecast");
await page.goto(base + "/poultry-prediction/history");
await page.getByRole("heading", { name: "Prediction history" }).waitFor();
await shot("11-prediction-history", "Prediction history surface");
await page.goto(base + "/poultry-prediction/backup");
await page.getByRole("button", { name: "Create backup" }).click();
await page.getByText(/Backup ready/).waitFor();
await shot("12-backup", "Atomic backup surface with generated backup");

await page.goto(base + "/");
await page.getByRole("button", { name: "Theme" }).click();
await shot("13-home-dark", "Homepage, desktop, dark theme");
await page.getByRole("button", { name: "Ganti ke Bahasa Indonesia" }).click();
await page.waitForLoadState("networkidle");
await shot("14-home-indonesian", "Homepage in Indonesian");
await page.setViewportSize({ width: 390, height: 844 });
await page.goto(base + "/poultry-prediction");
await page.getByRole("heading", { level: 1 }).waitFor();
await shot("15-prediction-mobile", "Product 003 landing at 390 px mobile width");

writeFileSync(`${out}/manifest.json`, JSON.stringify({ base, generatedAt: new Date().toISOString(), observations, errors }, null, 2));
await browser.close();
