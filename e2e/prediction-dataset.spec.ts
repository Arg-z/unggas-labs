import { expect, test } from "@playwright/test";

test("imports a CSV dataset, audits it and survives reload", async ({ page }) => {
  await page.goto("/poultry-prediction/datasets/new");
  await page.getByLabel("Dataset name").fill("Layer trial");
  await page.getByLabel("Source name").fill("QA source");
  const csv = [
    "observation_id,species,age_value,age_unit,target_id,observed_value,measurement_unit,observation_type,flock_id,sample_size",
    "o1,layer,18,week,EPR,82,%,flock_mean,f1,20",
    "o2,layer,19,week,EPR,84,%,flock_mean,f1,20",
    "o3,layer,20,week,EPR,85,%,flock_mean,f1,20",
  ].join("\n");
  await page.locator("#pd-file").setInputFiles({ name: "layer.csv", mimeType: "text/csv", buffer: Buffer.from(csv) });
  await expect(page.getByLabel("Observation ID (required)")).toBeVisible();
  await page.getByRole("button", { name: "Validate and import" }).click();
  await expect(page).toHaveURL(/\/poultry-prediction\/datasets\/ds-/);
  await expect(page.getByRole("heading", { name: "Layer trial" })).toBeVisible();
  await expect(page.getByText("Dataset audit")).toBeVisible();
  await expect(page.getByText(/Observations:/)).toBeVisible();
  await page.reload();
  await expect(page.getByRole("heading", { name: "Layer trial" })).toBeVisible();
  await expect(page.getByText(/Observations:/)).toBeVisible();
});
