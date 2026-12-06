import { chromium } from "@playwright/test";
import { writeFileSync } from "node:fs";

const base = "http://127.0.0.1:3200";
const context = await chromium.launchPersistentContext("/tmp/r2-profile", { headless: true, executablePath: "/usr/bin/chromium", viewport: { width: 1440, height: 900 }, args: ["--no-sandbox", "--disable-dev-shm-usage"] });
const page = await context.newPage();
const result = { base, revision: "571b9a4", sampleSize: 5, metrics: {}, indexedDB: {}, notes: {} };
const times = (values) => { const sorted = [...values].sort((a, b) => a - b); return { medianMs: Number(sorted[Math.floor(sorted.length / 2)].toFixed(3)), p95Ms: Number(sorted[Math.max(0, Math.ceil(sorted.length * 0.95) - 1)].toFixed(3)), runs: values.map((v) => Number(v.toFixed(3))) }; };

await page.goto(base + "/poultry-prediction/workspace");
await page.getByLabel("Dataset").selectOption({ index: 1 });
const trainingRuns = [];
for (let i = 0; i < 5; i += 1) {
  const start = performance.now();
  await page.getByRole("button", { name: "Train model" }).click();
  await page.getByText("Training result").waitFor({ timeout: 60000 });
  trainingRuns.push(performance.now() - start);
}
result.metrics.trainingIncludingWorkerMs = times(trainingRuns);

const cancelRuns = [];
for (let i = 0; i < 5; i += 1) {
  const start = performance.now();
  await page.getByRole("button", { name: "Train model" }).click();
  await page.getByRole("button", { name: "Cancel" }).click();
  await page.getByText(/Training cancelled/i).waitFor({ timeout: 10000 });
  cancelRuns.push(performance.now() - start);
}
result.metrics.cancelLatencyMs = times(cancelRuns);

result.indexedDB = await page.evaluate(async () => {
  const measure = async (fn, runs = 5) => {
    const values = [];
    for (let i = 0; i < runs; i += 1) { const start = performance.now(); await fn(); values.push(performance.now() - start); }
    const sorted = [...values].sort((a, b) => a - b);
    return { medianMs: Number(sorted[Math.floor(sorted.length / 2)].toFixed(3)), p95Ms: Number(sorted[Math.max(0, Math.ceil(sorted.length * 0.95) - 1)].toFixed(3)), runs: values.map((v) => Number(v.toFixed(3))) };
  };
  const db = await new Promise((resolve, reject) => { const request = indexedDB.open("unggaslabs-prediction"); request.onsuccess = () => resolve(request.result); request.onerror = () => reject(request.error); });
  const reads = await measure(async () => {
    await new Promise((resolve, reject) => {
      const tx = db.transaction(["datasets", "datasetVersions", "observations", "models", "predictions"], "readonly");
      const requests = ["datasets", "datasetVersions", "observations", "models", "predictions"].map((name) => tx.objectStore(name).getAll());
      tx.oncomplete = () => resolve(requests.map((request) => request.result));
      tx.onerror = () => reject(tx.error);
    });
  });
  const serialization = await measure(async () => {
    await new Promise((resolve, reject) => {
      const tx = db.transaction(["datasets", "models", "predictions"], "readonly");
      const requests = ["datasets", "models", "predictions"].map((name) => tx.objectStore(name).getAll());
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
  const readback = await measure(async () => {
    await new Promise((resolve, reject) => { const tx = scratch.transaction("rows", "readonly"); const request = tx.objectStore("rows").getAll(); request.onsuccess = () => resolve(request.result); request.onerror = () => reject(request.error); });
  });
  scratch.close();
  return { appReads: reads, backupSerialization: serialization, scratch1000Writes: writes, scratchReadAll: readback, appStoreCounts: { datasets: 1, observations: 32, models: 1, predictions: 1 } };
});

writeFileSync("/tmp/browser-benchmark.json", JSON.stringify(result, null, 2));
await context.close();
