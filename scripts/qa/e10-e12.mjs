import { chromium } from "@playwright/test";
import { writeFileSync } from "node:fs";

const base = "http://127.0.0.1:3100";
const browser = await chromium.launch({ headless: false, executablePath: "/usr/bin/chromium", args: ["--no-sandbox", "--disable-dev-shm-usage"] });
const results = { e10: {}, e12: {}, errors: [] };
const record = (label, value) => { results.e10[label] = value; };

const ctxA = await browser.newContext({ viewport: { width: 1440, height: 900 }, acceptDownloads: true });
const a = await ctxA.newPage();
try {
  await a.goto(base + "/poultry-prediction/datasets/new");
  await a.getByLabel("Dataset name").fill("E10 integrity fixture");
  await a.getByLabel("Source name").fill("E10 QA");
  const rows = ["observation_id,species,age_value,age_unit,target_id,observed_value,measurement_unit,observation_type,flock_id"];
  for (let f = 1; f <= 4; f += 1) for (let i = 0; i < 8; i += 1) {
    const age = 7 + i * 7; const weight = Math.round(2500 * Math.exp(-Math.exp(-0.06 * (age - 35))) + f * 3);
    rows.push(`e10-${f}-${i},broiler,${age},day,BW,${weight},g,individual,f${f}`);
  }
  await a.locator("#pd-file").setInputFiles({ name: "e10.csv", mimeType: "text/csv", buffer: Buffer.from(rows.join("\n")) });
  await a.getByRole("button", { name: "Validate and import" }).click();
  await a.waitForURL(/\/poultry-prediction\/datasets\/ds-/);
  const datasetUrl = a.url();
  await a.goto(base + "/poultry-prediction/workspace");
  await a.getByLabel("Dataset").selectOption({ index: 1 });
  await a.getByRole("button", { name: "Train model" }).click();
  await a.getByText("Training result").waitFor({ timeout: 60000 });
  await a.getByRole("button", { name: "Save model" }).click();
  await a.getByText(/Saved model pred-/).waitFor();
  await a.getByRole("button", { name: "Predict" }).click();
  await a.getByText(/95% prediction interval|Uncertainty unavailable/).waitFor();
  await a.goto(base + "/poultry-prediction/models");
  await a.getByRole("button", { name: "Delete" }).first().click();
  const dialog = a.locator("dialog");
  await dialog.waitFor();
  results.e12.dialogOpen = await dialog.isVisible();
  results.e12.focusInDialog = await a.evaluate(() => {
    const active = document.activeElement;
    return { tag: active?.tagName, text: active?.textContent?.trim(), insideDialog: Boolean(active?.closest("dialog")) };
  });
  await a.keyboard.press("Escape");
  await dialog.waitFor({ state: "hidden" });
  results.e12.focusAfterEscape = await a.evaluate(() => ({ tag: document.activeElement?.tagName, text: document.activeElement?.textContent?.trim() }));
  await a.goto(base + "/poultry-prediction/backup");
  await a.getByRole("button", { name: "Create backup" }).click();
  await a.getByText(/Backup ready/).waitFor();
  const downloadPromise = a.waitForEvent("download");
  await a.getByRole("button", { name: "Download JSON" }).click();
  const download = await downloadPromise;
  await download.saveAs("/data/home/e10-backup.json");
  record("created", { datasetUrl, backupPath: "/data/home/e10-backup.json", backupText: await a.getByText(/Backup ready/).textContent() });
  await ctxA.close();

  const ctxB = await browser.newContext({ viewport: { width: 1440, height: 900 } });
  const b = await ctxB.newPage();
  await b.goto(base + "/poultry-prediction/backup");
  await b.locator('input[type="file"]').setInputFiles("/data/home/e10-backup.json");
  await b.getByText(/Restored/).waitFor({ timeout: 15000 });
  results.e10.restoreText = await b.getByText(/Restored/).textContent();
  results.e10.restoredDataset = await b.getByText(/Datasets 1/).isVisible();
  await b.goto(base + "/poultry-prediction/datasets");
  await b.getByText("E10 integrity fixture").waitFor({ timeout: 10000 });
  results.e10.datasetsAfterRestore = await b.getByText("E10 integrity fixture").isVisible();
  await b.goto(base + "/poultry-prediction/models");
  results.e10.modelAfterRestore = (await b.getByText(/pred-/).count()) > 0;
  await b.goto(base + "/poultry-prediction/history");
  results.e10.historyAfterRestore = !(await b.getByText("No predictions yet.").isVisible().catch(() => false));
  await b.reload();
  results.e10.reloadModelVisible = (await b.getByText("Prediction history").isVisible());
  await ctxB.close();

  const ctxC = await browser.newContext();
  const c = await ctxC.newPage();
  await c.goto(base + "/poultry-prediction/backup");
  await c.locator('input[type="file"]').setInputFiles({ name: "invalid.json", mimeType: "application/json", buffer: Buffer.from("{not-json") });
  await c.getByText(/malformed|schema|hash|incomplete/i).first().waitFor({ timeout: 10000 });
  results.e10.invalidRejected = true;
  await c.goto(base + "/poultry-prediction/datasets");
  await c.getByText("No datasets yet. Import observations to begin.").waitFor({ timeout: 10000 });
  results.e10.invalidLeftStoreEmpty = await c.getByText("No datasets yet. Import observations to begin.").isVisible();
  await ctxC.close();

  const ctxD = await browser.newContext({ viewport: { width: 390, height: 844 }, reducedMotion: "reduce", colorScheme: "dark" });
  const d = await ctxD.newPage();
  await d.goto(base + "/");
  await d.keyboard.press("Tab");
  results.e12.firstTab = await d.evaluate(() => ({ tag: document.activeElement?.tagName, text: document.activeElement?.textContent?.trim() }));
  results.e12.overflow = await d.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
  results.e12.reducedMotion = await d.evaluate(() => matchMedia("(prefers-reduced-motion: reduce)").matches);
  results.e12.dark = await d.evaluate(() => document.documentElement.classList.contains("dark"));
  await ctxD.close();
} catch (error) {
  results.errors.push(error instanceof Error ? error.stack : String(error));
}
writeFileSync("/data/home/e10-e12-results.json", JSON.stringify(results, null, 2));
await browser.close();
