import { expect, test, type Page } from "@playwright/test";
import { readFile } from "node:fs/promises";

async function createProfile(page: Page, name = "A6 Test profile") {
  await page.goto("/feed-formulation/nutrient-profiles/new");
  await page.getByLabel("Profile name").fill(name);
  await page.getByLabel("Production phase").fill("starter");
  await page.getByLabel("Add nutrient definition").selectOption("lysine_total");
  await page.getByRole("button", { name: "Add nutrient" }).click();
  await page.getByLabel("Minimum lysine_total").fill("9");
  await page.getByRole("button", { name: "Save profile" }).click();
  await expect(page.getByRole("heading", { name: "Custom nutrient profiles" })).toBeVisible();
  await expect(page.getByText(name, { exact: false }).first()).toBeVisible();
}

async function openProfile(page: Page, name: string) {
  await expect(page).toHaveURL(/\/feed-formulation\/nutrient-profiles$/);
  if (new URL(page.url()).pathname !== "/feed-formulation/nutrient-profiles") {
    await page.goto("/feed-formulation/nutrient-profiles");
  }
  const card = page.locator("div").filter({ has: page.getByText(name, { exact: false }) }).filter({ has: page.getByRole("link", { name: "Edit" }) }).last();
  await card.getByRole("link", { name: "Edit" }).click();
  await expect(page.getByRole("button", { name: "Save profile" })).toBeVisible();
}

test.describe("custom nutrient profile management", () => {
  test("creates, persists, selects in workspace and keeps production blocked", async ({ page }) => {
    await createProfile(page);
    await page.reload();
    await expect(page.getByText("A6 Test profile", { exact: false }).first()).toBeVisible();

    await page.goto("/feed-formulation/workspace");
    await page.getByLabel("Nutrient profile").selectOption({ label: "Custom · A6 Test profile" });
    await expect(page.getByText(/USER_PROVIDED|unverified/).first()).toBeVisible();
    await page.getByRole("button", { name: "Run optimization" }).click();
    await expect(page.getByRole("heading", { name: "Optimization result" })).toBeVisible({ timeout: 60_000 });

    await page.getByLabel("Nutrient profile").selectOption("broiler-starter");
    await expect(page.getByRole("heading", { name: "Optimization result" })).toHaveCount(0);

    await page.getByLabel("Nutrient profile").selectOption({ label: "Custom · A6 Test profile" });
    await page.getByLabel("Data policy").selectOption("production");
    await page.getByRole("button", { name: "Run optimization" }).click();
    await expect(page.getByText("Scientific validation blocked this formulation")).toBeVisible();
    await expect(page.getByText(/UNVERIFIED_DATA|LICENSE_UNRESOLVED/).first()).toBeVisible();
  });

  test("edits, versions, duplicates and deletes without losing imported content", async ({ page }) => {
    await createProfile(page, "A6 Edit profile");
    await openProfile(page, "A6 Edit profile");
    await page.getByLabel("Profile name").fill("A6 Edited profile");
    await page.getByRole("button", { name: "Save profile" }).click();
    await expect(page.getByText("A6 Edited profile", { exact: false }).first()).toBeVisible();
    await expect(page.getByText(/v2/).first()).toBeVisible();

    await page.locator("div").filter({ has: page.getByText("A6 Edited profile", { exact: false }).first() }).getByRole("button", { name: "Duplicate" }).first().click();
    await expect(page.getByRole("button", { name: "Save profile" })).toBeVisible();
    await page.getByRole("button", { name: "Save profile" }).click();
    await expect(page.getByText(/A6 Edited profile \(copy\)/).first()).toBeVisible();

    await openProfile(page, "A6 Edited profile (copy)");
    await page.getByRole("button", { name: "Delete" }).click();
    await page.getByRole("button", { name: "Delete profile" }).click();
    await expect(page.getByText(/A6 Edited profile \(copy\)/)).toHaveCount(0);
  });

  test("exports canonical JSON, deletes, re-imports and re-selects the same scientific content", async ({ page }) => {
    await createProfile(page, "A6 Roundtrip profile");
    await openProfile(page, "A6 Roundtrip profile");
    const downloadPromise = page.waitForEvent("download");
    await page.getByRole("button", { name: "Export JSON" }).click();
    const download = await downloadPromise;
    const path = await download.path();
    expect(path).not.toBeNull();
    const json = JSON.parse(await readFile(path as string, "utf8"));
    expect(json.schemaVersion).toBe("1.0.0");
    expect(json.registryVersion).toBe("2.0.0");
    expect(json.constraints[0].nutrientIdV2).toBe("lysine_total");
    expect(json.constraints[0].min).toBe(9);
    expect(json.verificationStatus).toBe("USER_PROVIDED");

    await page.getByRole("button", { name: "Delete" }).click();
    await page.getByRole("button", { name: "Delete profile" }).click();
    await expect(page.getByText("A6 Roundtrip profile")).toHaveCount(0);

    await page.getByLabel("Import profile JSON").setInputFiles({ name: "profile.json", mimeType: "application/json", buffer: Buffer.from(JSON.stringify(json)) });
    await expect(page.getByText("A6 Roundtrip profile").first()).toBeVisible();
    await page.reload();
    await expect(page.getByText("A6 Roundtrip profile").first()).toBeVisible();
    await openProfile(page, "A6 Roundtrip profile");
    await expect(page.getByLabel("Minimum lysine_total")).toHaveValue("9");
  });

  test("rejects invalid constraints and malicious imports", async ({ page }) => {
    await page.goto("/feed-formulation/nutrient-profiles/new");
    await page.getByLabel("Profile name").fill("A6 Invalid");
    await page.getByLabel("Add nutrient definition").selectOption("lysine_total");
    await page.getByRole("button", { name: "Add nutrient" }).click();
    await page.getByLabel("Minimum lysine_total").fill("20");
    await page.getByLabel("Maximum lysine_total").fill("10");
    await page.getByRole("button", { name: "Save profile" }).click();
    await expect(page.getByText(/Cannot save|minimum exceeds maximum/i).first()).toBeVisible();

    await page.goto("/feed-formulation/nutrient-profiles");
    await page.getByLabel("Import profile JSON").setInputFiles({ name: "bad.json", mimeType: "application/json", buffer: Buffer.from('{"schemaVersion":"1.0.0","constraints":[],"name":"<script>alert(1)</script>"}') });
    await expect(page.getByText(/script|Cannot|reject|invalid/i).first()).toBeVisible();
    await expect(page.getByText("A6 Invalid")).toHaveCount(0);
  });
});
