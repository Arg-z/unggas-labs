import { expect, test } from "@playwright/test";

test("derived DFI/CFI and FCR workspaces calculate consistently", async ({ page }) => {
  await page.goto("/poultry-prediction/derived");
  await page.locator("#dfi-intake-0").fill("350");
  await page.locator("#dfi-intake-1").fill("700");
  await expect(page.getByText("1050.00 g")).toBeVisible();
  await expect(page.getByText("75.00 g/day")).toBeVisible();
  await page.getByRole("button", { name: "FCR", exact: true }).click();
  await page.locator("#fcr-feed").fill("1000");
  await page.locator("#fcr-start-w").fill("200");
  await page.locator("#fcr-end-w").fill("1200");
  await page.locator("#fcr-start-d").fill("0");
  await page.locator("#fcr-end-d").fill("14");
  await expect(page.getByText("1.000 g/g")).toBeVisible();
  await expect(page.getByText("71.429 g/day")).toBeVisible();
});

test("egg production and short-horizon forecast expose backtest output", async ({ page }) => {
  await page.goto("/poultry-prediction/egg-production");
  await page.locator("#egg-count").fill("700");
  await page.locator("#egg-days").fill("7");
  await page.locator("#egg-alive").fill("100");
  await page.locator("#egg-initial").fill("110");
  await page.locator("#egg-weight").fill("60");
  await expect(page.getByText("100.00%")).toBeVisible();
  await expect(page.getByText("60.00 g/hen/day")).toBeVisible();
  await page.locator("#egg-series").fill(["day,value", ...Array.from({ length: 10 }, (_, index) => `${index + 1},${(70 + index * 0.5).toFixed(1)}`)].join("\n"));
  await page.getByRole("button", { name: "Run forecast" }).click();
  await expect(page.getByText("linear trend", { exact: true })).toBeVisible();
  await expect(page.getByText(/forecast/).first()).toBeVisible();
  await expect(page.getByText(/backtest n=3/)).toBeVisible();
});

test("workspace exposes diagnostics and bounded batch prediction", async ({ page }) => {
  test.setTimeout(180_000);
  await page.goto("/poultry-prediction/datasets/new");
  await page.getByLabel("Dataset name").fill("QA diagnostics");
  await page.getByLabel("Source name").fill("QA source");
  const rows = ["observation_id,species,age_value,age_unit,target_id,observed_value,measurement_unit,observation_type,flock_id"];
  for (let f = 1; f <= 4; f += 1) for (let i = 0; i < 8; i += 1) {
    const age = 7 + i * 7;
    const weight = Math.round(2500 * Math.exp(-Math.exp(-0.06 * (age - 35))) + f * 3);
    rows.push(`q${f}-${i},broiler,${age},day,BW,${weight},g,individual,f${f}`);
  }
  await page.locator("#pd-file").setInputFiles({ name: "diagnostics.csv", mimeType: "text/csv", buffer: Buffer.from(rows.join("\n")) });
  await page.getByRole("button", { name: "Validate and import" }).click();
  await expect(page).toHaveURL(/\/poultry-prediction\/datasets\/ds-/);
  await page.goto("/poultry-prediction/workspace");
  await page.getByLabel("Dataset").selectOption({ index: 1 });
  await page.getByRole("button", { name: "Train model" }).click();
  await expect(page.getByText("Training result")).toBeVisible({ timeout: 60_000 });
  await expect(page.getByText("Observed vs predicted")).toBeVisible();
  await expect(page.getByText("Residual plot")).toBeVisible();
  await expect(page.getByText("Fitted growth curve")).toBeVisible();
  await page.locator("#pw-batch").fill("ageDays\n14\n21");
  await page.getByRole("button", { name: "Run batch" }).click();
  await expect(page.getByText(/Showing 2 of 2 valid rows/)).toBeVisible();
  const download = page.waitForEvent("download");
  await page.getByRole("button", { name: "Export CSV" }).click();
  expect((await download).suggestedFilename()).toContain("batch.csv");
});

test("history and backup surfaces remain usable without records", async ({ page }) => {
  await page.goto("/poultry-prediction/history");
  await expect(page.getByRole("heading", { name: "Prediction history" })).toBeVisible();
  await expect(page.getByText("No predictions yet.")).toBeVisible();
  await page.goto("/poultry-prediction/backup");
  await page.getByRole("button", { name: "Create backup" }).click();
  await expect(page.getByText(/Backup ready/)).toBeVisible();
  await expect(page.getByText(/Datasets/)).toBeVisible();
});
