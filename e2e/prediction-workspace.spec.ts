import { expect, test } from "@playwright/test";

test("imports data, trains, saves, predicts and reloads the model registry", async ({ page }) => {
  test.setTimeout(180_000);
  await page.goto("/poultry-prediction/datasets/new");
  await page.getByLabel("Dataset name").fill("E2E growth");
  await page.getByLabel("Source name").fill("QA source");
  const rows = ["observation_id,species,age_value,age_unit,target_id,observed_value,measurement_unit,observation_type,flock_id"];
  for (let f = 1; f <= 4; f += 1) for (let i = 0; i < 8; i += 1) {
    const age = 7 + i * 7;
    const weight = Math.round(2500 * Math.exp(-Math.exp(-0.06 * (age - 35))) + f * 3);
    rows.push(`o${f}-${i},broiler,${age},day,BW,${weight},g,individual,f${f}`);
  }
  await page.locator("#pd-file").setInputFiles({ name: "growth.csv", mimeType: "text/csv", buffer: Buffer.from(rows.join("\n")) });
  await page.getByRole("button", { name: "Validate and import" }).click();
  await expect(page).toHaveURL(/\/poultry-prediction\/datasets\/ds-/);

  await page.goto("/poultry-prediction/workspace");
  await page.getByLabel("Dataset").selectOption({ index: 1 });
  await expect(page.getByText(/32 observations/)).toBeVisible();
  await page.getByRole("button", { name: "Train model" }).click();
  await expect(page.getByText("Training result")).toBeVisible({ timeout: 60_000 });
  await expect(page.getByText(/user_fitted/).first()).toBeVisible();
  await page.getByRole("button", { name: "Save model" }).click();
  await expect(page.getByText(/Saved model pred-/)).toBeVisible();
  await page.getByRole("button", { name: "Predict" }).click();
  await expect(page.getByText(/95% prediction interval|Uncertainty unavailable/)).toBeVisible();
  await expect(page.getByText(/User-fitted models are not scientifically validated/)).toBeVisible();

  await page.getByRole("link", { name: "Models" }).click();
  await expect(page.getByRole("heading", { name: "Model artifacts" })).toBeVisible();
  await expect(page.getByText(/pred-/).first()).toBeVisible();
  await page.reload();
  await expect(page.getByRole("heading", { name: "Model artifacts" })).toBeVisible();
  await expect(page.getByText(/pred-/).first()).toBeVisible();
});
