import { chromium } from "@playwright/test";
import { rmSync, writeFileSync } from "node:fs";

const base = "http://127.0.0.1:3200";
const profile = "/tmp/bench-profile";
rmSync(profile, { recursive: true, force: true });
const result = { base, revision: "796f2f9", startedAt: new Date().toISOString(), metrics: {}, errors: [], sampleSizes: {} };
const times = (values) => { const sorted = [...values].sort((a, b) => a - b); return { n: sorted.length, medianMs: Number(sorted[Math.floor(sorted.length / 2)].toFixed(3)), p95Ms: Number(sorted[Math.max(0, Math.ceil(sorted.length * 0.95) - 1)].toFixed(3)), runs: values.map((v) => Number(v.toFixed(3))) }; };
const context = await chromium.launchPersistentContext(profile, { headless: true, executablePath: "/usr/bin/chromium", viewport: { width: 1440, height: 900 }, args: ["--no-sandbox", "--disable-dev-shm-usage"] });
const page = await context.newPage();
page.on("pageerror", (error) => result.errors.push(error.message));
try {
  await page.goto(base + "/poultry-prediction/datasets/new");
  await page.getByLabel("Dataset name").fill("Performance 10k");
  await page.getByLabel("Source name").fill("Phase I benchmark");
  const rows = ["observation_id,species,age_value,age_unit,target_id,observed_value,measurement_unit,observation_type,flock_id"];
  for (let f = 1; f <= 4; f += 1) for (let i = 0; i < 2500; i += 1) {
    const age = 1 + (i % 100);
    const weight = Math.round(2500 * Math.exp(-Math.exp(-0.06 * (age - 35))) + f * 3 + (i % 7));
    rows.push(`b${f}-${i},broiler,${age},day,BW,${weight},g,individual,f${f}`);
  }
  await page.locator("#pd-file").setInputFiles({ name: "bench.csv", mimeType: "text/csv", buffer: Buffer.from(rows.join("\n")) });
  const importStart = performance.now();
  await page.getByRole("button", { name: "Validate and import" }).click();
  await page.waitForURL(/\/poultry-prediction\/datasets\/ds-/);
  result.metrics.datasetImportSaveMs = Number((performance.now() - importStart).toFixed(3));
  await page.goto(base + "/poultry-prediction/workspace");
  await page.getByLabel("Dataset").selectOption({ index: 1 });
  await page.getByText(/10000 observations/).waitFor({ timeout: 30000 });
  const modelId = () => page.evaluate(() => document.body.innerText.match(/Model pred-[a-z0-9]+/)?.[0] ?? null);
  const training = [];
  for (let i = 0; i < 5; i += 1) {
    const before = await modelId();
    const start = performance.now();
    await page.getByRole("button", { name: "Train model" }).click();
    await page.waitForFunction((previous) => {
      const match = document.body.innerText.match(/Model pred-[a-z0-9]+/)?.[0] ?? null;
      return Boolean(match && match !== previous);
    }, before, { timeout: 60000 });
    training.push(performance.now() - start);
    await page.getByRole("button", { name: "Train model" }).waitFor({ state: "visible" });
  }
  result.metrics.coldTrainingMs = Number(training[0].toFixed(3));
  result.metrics.warmTrainingMs = times(training.slice(1));
  await page.getByRole("button", { name: "Save model" }).click();
  await page.getByText(/Saved model pred-/).waitFor();
  await page.getByRole("button", { name: "Predict" }).click();
  await page.getByText(/95% prediction interval|Uncertainty unavailable/).waitFor();

  const cancel = [];
  for (let i = 0; i < 3; i += 1) {
    const start = performance.now();
    await page.getByRole("button", { name: "Train model" }).click();
    try {
      await page.getByRole("button", { name: "Cancel" }).click({ timeout: 3000 });
      await page.getByText(/Training cancelled/i).waitFor({ timeout: 10000 });
      cancel.push(performance.now() - start);
    } catch (error) {
      result.errors.push(`cancel run ${i + 1}: ${String(error)}`);
      await page.getByRole("button", { name: "Train model" }).waitFor({ timeout: 60000 });
    }
  }
  result.metrics.cancelLatencyMs = times(cancel);
  result.sampleSizes.cancel = cancel.length;

  result.indexedDB = await page.evaluate(async () => {
    const stats = (values) => { const sorted = [...values].sort((a, b) => a - b); return { n: sorted.length, medianMs: Number(sorted[Math.floor(sorted.length / 2)].toFixed(3)), p95Ms: Number(sorted[Math.max(0, Math.ceil(sorted.length * 0.95) - 1)].toFixed(3)), runs: values.map((v) => Number(v.toFixed(3))) }; };
    const measure = async (fn, runs = 5) => { const values = []; for (let i = 0; i < runs; i += 1) { const start = performance.now(); await fn(); values.push(performance.now() - start); } return stats(values); };
    const db = await new Promise((resolve, reject) => { const request = indexedDB.open("unggaslabs-prediction"); request.onsuccess = () => resolve(request.result); request.onerror = () => reject(request.error); });
    const reads = await measure(async () => {
      await new Promise((resolve, reject) => {
        const tx = db.transaction(["datasets", "datasetVersions", "observations", "models", "predictions"], "readonly");
        const requests = ["datasets", "datasetVersions", "observations", "models", "predictions"].map((name) => tx.objectStore(name).getAll());
        tx.oncomplete = () => resolve(requests.map((request) => request.result));
        tx.onerror = () => reject(tx.error);
      });
    });
    const history = await measure(async () => {
      await new Promise((resolve, reject) => { const tx = db.transaction("predictions", "readonly"); const request = tx.objectStore("predictions").getAll(); request.onsuccess = () => resolve(request.result); request.onerror = () => reject(request.error); });
    });
    const modelStore = await measure(async () => {
      await new Promise((resolve, reject) => {
        const tx = db.transaction("models", "readwrite"); const store = tx.objectStore("models");
        store.put({ key: "qa-bench@1", modelId: "qa-bench", modelVersion: "1", payload: "x".repeat(1024) });
        const request = store.get("qa-bench@1");
        request.onsuccess = () => { store.delete("qa-bench@1"); };
        tx.oncomplete = () => resolve(null); tx.onerror = () => reject(tx.error);
      });
    });
    const backupSerialization = await measure(async () => {
      await new Promise((resolve, reject) => {
        const tx = db.transaction(["datasets", "datasetVersions", "observations", "models", "predictions"], "readonly");
        const requests = ["datasets", "datasetVersions", "observations", "models", "predictions"].map((name) => tx.objectStore(name).getAll());
        tx.oncomplete = () => { JSON.stringify(requests.map((request) => request.result)); resolve(null); };
        tx.onerror = () => reject(tx.error);
      });
    });
    db.close();
    const scratch = await new Promise((resolve, reject) => { const request = indexedDB.open("qa-bench", 1); request.onupgradeneeded = () => request.result.createObjectStore("rows"); request.onsuccess = () => resolve(request.result); request.onerror = () => reject(request.error); });
    const writes = await measure(async () => {
      await new Promise((resolve, reject) => {
        const tx = scratch.transaction("rows", "readwrite"); const store = tx.objectStore("rows");
        for (let i = 0; i < 1000; i += 1) store.put({ id: i, value: `row-${i}` }, i);
        tx.oncomplete = () => resolve(null); tx.onerror = () => reject(tx.error);
      });
    });
    const restore = await measure(async () => {
      await new Promise((resolve, reject) => {
        const tx = scratch.transaction("rows", "readwrite"); const store = tx.objectStore("rows");
        store.clear();
        for (let i = 0; i < 1000; i += 1) store.put({ id: i, value: `restore-${i}` }, i);
        tx.oncomplete = () => resolve(null); tx.onerror = () => reject(tx.error);
      });
    });
    scratch.close();
    return { appReads: reads, predictionHistoryQuery: history, modelArtifactStorageRetrieval: modelStore, backupSerialization, scratch1000Writes: writes, restoreTransaction: restore };
  });
} catch (error) {
  result.errors.push(error instanceof Error ? error.stack : String(error));
}
writeFileSync("/tmp/benchmark-v2.json", JSON.stringify(result, null, 2));
await context.close();
