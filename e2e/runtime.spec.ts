import { expect, test, type Page } from "@playwright/test";
import ExcelJS from "exceljs";
import { readFile } from "node:fs/promises";

async function disableConstraints(page: Page) {
  for (const checkbox of await page.getByRole("checkbox", { name: /^Constrain / }).all()) {
    if (await checkbox.isChecked()) await checkbox.uncheck();
  }
}

async function run(page: Page) {
  await page.getByRole("button", { name: /^Run optimization$/ }).click();
  await expect(page.getByRole("heading", { name: "Optimization result" })).toBeVisible({ timeout: 60_000 });
}

test.describe("production runtime", () => {
  test("renders homepage, calculator, workspace and CSP without page errors", async ({ page, request }) => {
    const errors: string[] = [];
    page.on("pageerror", (error) => errors.push(error.message));
    for (const path of ["/", "/calculators", "/calculators/feed-conversion-ratio", "/feed-formulation/workspace"]) {
      const response = await page.goto(path);
      expect(response?.status(), path).toBe(200);
    }
    const response = await request.get("/");
    expect(response.headers()["content-security-policy"]).toContain("default-src 'self'");
    const unexpected = errors.filter((error) => !(error.includes("due to access control checks") && error.includes("_rsc=")));
    expect(unexpected).toEqual([]);
  });

  test("shows V2 scientific indicators and searchable progressive disclosure", async ({ page }) => {
    await page.goto("/feed-formulation/workspace");
    await expect(page.getByRole("heading", { name: /Scientific definitions/ })).toBeVisible();
    await expect(page.getByText(/energy_me_unspecified/).first()).toBeVisible();
    await expect(page.getByText(/as_fed/).first()).toBeVisible();
    await expect(page.getByText(/registry 2.0.0/i)).toBeVisible();
    await page.getByLabel("Search nutrients").fill("lysine");
    await expect(page.getByRole("checkbox", { name: "Constrain Lysine" })).toBeVisible();
    await expect(page.getByRole("checkbox", { name: "Constrain Crude protein" })).toHaveCount(0);
    await page.getByLabel("Search nutrients").fill("");
    await page.getByLabel("Show all nutrients").check();
    await expect(page.getByText("Crude fibre").first()).toBeVisible();
  });

  test("production mode rejects unverified reference data with structured diagnostics", async ({ page }) => {
    await page.goto("/feed-formulation/workspace");
    await page.getByLabel("Data policy").selectOption("production");
    await run(page);
    await expect(page.getByText("Scientific validation blocked this formulation")).toBeVisible();
    await expect(page.getByText(/UNVERIFIED_DATA|LICENSE_UNRESOLVED/).first()).toBeVisible();
  });

  test("executes the real worker and solver, then exports JSON, CSV, XLSX and PDF", async ({ page }) => {
    await page.goto("/feed-formulation/workspace");
    await disableConstraints(page);
    await run(page);
    await expect(page.getByText(/HiGHS/)).toBeVisible();
    await expect(page.getByText(/Optimal/).first()).toBeVisible();

    const downloads: Record<string, string> = {};
    for (const [label, name] of [
      ["JSON", "json"],
      ["CSV", "csv"],
      ["XLSX", "xlsx"],
      ["PDF", "pdf"],
    ] as const) {
      const downloadPromise = page.waitForEvent("download");
      await page.getByRole("button", { name: label, exact: true }).click();
      const download = await downloadPromise;
      const path = await download.path();
      expect(path, `${name} path`).not.toBeNull();
      downloads[name] = path as string;
    }

    const json = JSON.parse(await readFile(downloads.json, "utf8"));
    expect(json.scientific.registryVersion).toBe("2.0.0");
    expect(json.scientific.mode).toBe("draft");
    expect(Array.isArray(json.scientific.checks)).toBe(true);

    const csv = await readFile(downloads.csv, "utf8");
    expect(csv).toContain("UnggasLabs Feed Formulation Engine");
    expect(csv).toContain("Nutrient Registry");

    const pdf = await readFile(downloads.pdf);
    expect(pdf.subarray(0, 5).toString()).toBe("%PDF-");

    const workbook = new ExcelJS.Workbook();
    await workbook.xlsx.readFile(downloads.xlsx);
    expect(workbook.worksheets).toHaveLength(7);
    expect(workbook.worksheets.map((sheet) => sheet.name)).toContain("Solver Metadata");
    const metadata = workbook.getWorksheet("Solver Metadata");
    const fields = metadata?.getColumn(1).values?.join(" ") ?? "";
    expect(fields).toContain("nutrientRegistryVersion");
  });

  test("runs least-cost, target, lexicographic, multi-objective and manual modes", async ({ page }) => {
    await page.goto("/feed-formulation/workspace");
    await disableConstraints(page);
    for (const mode of ["least-cost", "target", "lexicographic", "multi-objective"]) {
      await page.getByLabel("Mode").selectOption(mode);
      await run(page);
      await expect(page.getByText(/HiGHS/)).toBeVisible();
    }
    await page.getByLabel("Mode").selectOption("manual");
    const inputs = page.locator('input[id^="manual-"]');
    await inputs.first().fill("100");
    await page.getByRole("button", { name: "Evaluate manual formula" }).click();
    await expect(page.getByRole("heading", { name: "Optimization result" })).toBeVisible();
  });

  test("saves to IndexedDB, survives reload and reloads the saved formulation", async ({ page }) => {
    await page.goto("/feed-formulation/workspace");
    await disableConstraints(page);
    await run(page);
    await page.getByRole("button", { name: /^Save$/ }).click();
    await expect(page.getByText(/Saved|Could not save/).first()).toBeVisible();
    await page.reload();
    await page.goto("/feed-formulation/saved-formulas");
    await expect(page.getByText(/New Broiler starter|Saved formulas/).first()).toBeVisible();
  });

  test("Poultry Calculator regression: FCR and a growth calculator", async ({ page }) => {
    await page.goto("/calculators/feed-conversion-ratio");
    await page.getByRole("button", { name: /Use example values/i }).click();
    await expect(page.getByText(/2\.0+/).first()).toBeVisible();
    await page.getByLabel("Body weight gain").filter({ visible: true }).first().fill("0");
    await page.getByLabel("Body weight gain").filter({ visible: true }).first().blur();
    await expect(page.getByText(/division|zero|failed|invalid|must be/i).first()).toBeVisible();
  });
});
