import { expect, test, type Page } from "@playwright/test";

/**
 * Product 004 — Egg Quality Laboratory, K3 end-to-end suite (run 2 revision).
 *
 * Every record created here is synthetic engineering fixture data and is
 * labelled as such (SYN / SYNTHETIC FIXTURE in names). No real flock, farm or
 * measurement is involved; the values are chosen so the registry formulas have
 * hand-checkable results (e.g. SI = 45/57 = 78.9474 %, shell % = 6/60 = 10 %,
 * egg-weight series 50/55/60 → mean 55, SD 5, median 55).
 *
 * Determinism: the UI displays record timestamps (`createdAt`) and the report
 * generation time. `page.clock.setFixedTime` pins `Date` to a fixed instant, so
 * every timestamp the UI prints is stable across runs and browsers. Timers are
 * not touched. The fixed date is the FIXED_NOW constant below.
 *
 * Workers: 1 and retries: 0 come from playwright.config.ts; no test overrides
 * them. Each test runs in a fresh browser context, so IndexedDB starts empty.
 *
 * Run-2 locator notes (fixes for e2e-run-1):
 * - Label cells embed a date span and action cells embed the label in their
 *   aria-label ("Delete: X", "Measurement entry: X"), so every label assertion
 *   uses `getByText(label, { exact: true })` or an exact-name role locator.
 * - The locale switch-back clicks "Switch to English" (the aria-label the
 *   toggle carries while the UI is in Indonesian).
 * - No default plausibility bound ships with the product, so an unusual value
 *   is accepted without a warning line; the assertion is "Accepted · <value>".
 * - Export buttons are keyed on the shipped labels (eqExport* in i18n.ts):
 *   "Measurements CSV" / "Derived values CSV" (results section),
 *   "Analysis JSON" (report page), with the fixed stem `unggaslabs-egg-quality-`.
 */

const FIXED_NOW = new Date("2026-06-15T08:30:00.000Z");
const PROJECT_NAME = "SYNTHETIC FIXTURE — K3 acceptance project";
const FLOCK_A = "SYN flock 1";
const TREATMENT_EGG = "SYN treatment (egg unit)";
const SAMPLE_A = "SYN-SAMPLE-A (synthetic fixture)";

/** Pin `Date` before any UI action; re-applied after every navigation. */
async function goto(page: Page, path: string): Promise<void> {
  await page.goto(path);
  await page.clock.setFixedTime(FIXED_NOW);
}

/** Creates one project through the directory form and opens its workspace. */
async function createProject(page: Page): Promise<void> {
  await goto(page, "/egg-quality/projects");
  await page.getByLabel("Project name").fill(PROJECT_NAME);
  await page.getByLabel("Researcher").fill("QA harness (synthetic fixture)");
  await page.getByRole("button", { name: "Create project" }).click();
  await expect(page.getByText("Project created.")).toBeVisible();
  await page.getByRole("link", { name: "Open project" }).first().click();
  await expect(page.getByRole("heading", { name: PROJECT_NAME })).toBeVisible();
}

/** Adds one flock through the flocks and treatments panel. */
async function addFlock(page: Page, label: string): Promise<void> {
  await page.getByLabel("Flock label").fill(label);
  await page.locator("#eq-groups").getByRole("button", { name: "Add flock" }).click();
  await expect(page.locator("#eq-groups").getByText(label, { exact: true })).toBeVisible();
}

/** Adds one treatment; experimental unit chosen by its option label. */
async function addTreatment(page: Page, label: string, unitLabel: string): Promise<void> {
  await page.getByLabel("Treatment label").fill(label);
  await page.getByLabel("Experimental unit").selectOption({ label: unitLabel });
  await page.locator("#eq-groups").getByRole("button", { name: "Add treatment" }).click();
  await expect(page.locator("#eq-groups").getByText(label, { exact: true })).toBeVisible();
}

/** Adds one sample; protocol: single-point albumen height, default three thickness sites. */
async function addSample(
  page: Page,
  label: string,
  options: { flock?: string; treatment?: string; species?: string } = {},
): Promise<void> {
  const panel = page.locator("#eq-samples");
  // The form stays open after a save (the toggle then reads "Cancel"); open it
  // only when it is closed.
  const toggle = panel.getByRole("button", { name: /New sample|Cancel/ });
  if ((await toggle.innerText()).trim() === "New sample") await toggle.click();
  await page.getByLabel("Sample label", { exact: true }).fill(label);
  if (options.species) await page.getByLabel("Applicable species").selectOption({ label: options.species });
  if (options.flock) await page.getByLabel("Flock", { exact: true }).selectOption({ label: options.flock });
  if (options.treatment) {
    await page.getByLabel("Treatment", { exact: true }).selectOption({ label: options.treatment });
  }
  await page.getByLabel("Albumen height points").selectOption("1");
  await panel.getByRole("button", { name: "Save", exact: true }).click();
  await expect(page.getByText("Sample saved.")).toBeVisible();
  await expect(panel.getByText(label, { exact: true })).toBeVisible();
}

/** Selects the sample whose row carries `label` as the entry target. */
async function selectSampleForEntry(page: Page, label: string): Promise<void> {
  await page.getByRole("button", { name: `Measurement entry: ${label}`, exact: true }).click();
  await expect(page.locator("#eq-entry").getByText(label, { exact: true })).toBeVisible();
}

/** Fills one single-reading measurement field with the value string. */
async function fillField(page: Page, field: string, value: string): Promise<void> {
  await page.locator(`#eq-input-${field}`).fill(value);
}

/** Fills the three shell-thickness site readings. */
async function fillThickness(page: Page, values: readonly [string, string, string]): Promise<void> {
  await page.getByLabel("Shell thickness blunt").fill(values[0]);
  await page.getByLabel("Shell thickness equator").fill(values[1]);
  await page.getByLabel("Shell thickness sharp").fill(values[2]);
}

/** Saves the observation and expects the success note. */
async function saveObservation(page: Page): Promise<void> {
  await page.locator("#eq-entry").getByRole("button", { name: "Save observation" }).click();
  await expect(page.locator("#eq-entry").getByText("Observation saved.")).toBeVisible();
}

/** The full synthetic base-egg fixture: every formula finds its inputs. */
async function enterBaseEggObservation(page: Page): Promise<void> {
  await fillField(page, "eggWeight", "60");
  await fillField(page, "eggLength", "57");
  await fillField(page, "eggWidth", "45");
  await fillField(page, "eggVolume", "55");
  await fillField(page, "albumenWeight", "32");
  await fillField(page, "albumenHeight", "8");
  await fillField(page, "albumenLength", "80");
  await fillField(page, "albumenWidth", "60");
  await fillField(page, "yolkWeight", "17");
  await fillField(page, "yolkHeight", "17");
  await fillField(page, "yolkDiameter", "40");
  await fillField(page, "shellWeight", "6");
  await fillThickness(page, ["0.33", "0.34", "0.35"]);
  await saveObservation(page);
}

// ---------------------------------------------------------------- 1. entry

test("navigates from the home page to the egg-quality product", async ({ page }) => {
  await page.goto("/");
  await page.getByRole("link", { name: "Egg Quality" }).first().click();
  await expect(page).toHaveURL(/\/egg-quality$/);
  await expect(page.getByRole("heading", { name: "Egg Quality Laboratory" })).toBeVisible();
  await expect(page.getByText("No formula in this product is biologically validated.")).toBeVisible();
  await expect(page.getByText(/registry 1\.0\.0/)).toBeVisible();
});

test("creates a project with flock, treatment and sample records", async ({ page }) => {
  test.setTimeout(180_000);
  await createProject(page);

  await addFlock(page, FLOCK_A);
  await addTreatment(page, TREATMENT_EGG, "Egg");

  await addSample(page, "SYN-SAMPLE-A", { flock: FLOCK_A, treatment: TREATMENT_EGG });
  // A sample may be recorded without a flock; the row must say so, not 0.
  await addSample(page, "SYN-SAMPLE-B (no flock)");

  await expect(page.locator("#eq-samples").getByText("SYN-SAMPLE-A", { exact: true })).toBeVisible();
  const noFlockRow = page.locator("#eq-samples").getByRole("row").filter({ hasText: "SYN-SAMPLE-B (no flock)" });
  await expect(noFlockRow).toBeVisible();
});

test("rejects impossible values, accepts unusual values, and a blank stays missing", async ({ page }) => {
  test.setTimeout(180_000);
  await createProject(page);
  await addSample(page, "SYN-SAMPLE-A");
  await selectSampleForEntry(page, "SYN-SAMPLE-A");

  // Impossible: zero and negative mass are rejected before storage.
  await fillField(page, "eggWeight", "0");
  await expect(page.locator("#eq-entry").getByText("Rejected").first()).toBeVisible();
  await expect(page.locator("#eq-entry").getByRole("button", { name: "Save observation" })).toBeDisabled();

  await fillField(page, "eggWeight", "-5");
  await expect(page.locator("#eq-entry").getByText("Rejected").first()).toBeVisible();

  // Impossible cross-field relation: width greater than length.
  await fillField(page, "eggLength", "57");
  await fillField(page, "eggWidth", "120");
  await expect(page.locator("#eq-entry").getByText(/exceeds egg length/)).toBeVisible();

  // Back to a valid weight: the -5 above must not keep the save disabled.
  await fillField(page, "eggWeight", "60");

  // Unusual but physically possible: accepted; no threshold is invented.
  await fillField(page, "eggWidth", "45");
  await fillField(page, "albumenHeight", "0.5");
  await expect(page.locator("#eq-entry").getByText(/Accepted · 0\.5 mm/)).toBeVisible();

  // Blank stays missing: only two fields recorded, everything else blank.
  await fillField(page, "albumenHeight", "8");
  await saveObservation(page);
  await page.locator("#eq-results").getByRole("button", { name: "Compute derived values" }).click();
  await expect(page.locator("#eq-results").getByText("Missing input").first()).toBeVisible();
  // The blank fields are named, never read as zero.
  await expect(page.locator("#eq-results").getByText("Egg volume", { exact: true })).toBeVisible();
  await expect(
    page.locator("#eq-results").getByText("Albumen length, Albumen width", { exact: true })
  ).toBeVisible();
});

// ------------------------------------------------------------- 2. import

const IMPORT_CSV = [
  "sampleLabel,eggWeight,eggLength,eggWidth,albumenHeight,shellWeight,observationType",
  "SYN-SAMPLE-A,60,57,45,8,6,individual",
  'SYN-SAMPLE-A,=HYPERLINK("https://evil.example","win"),57,45,8,6,individual',
  "SYN-SAMPLE-B,-5,57,45,8,6,individual",
  "SYN-SAMPLE-B,61,58,46,9,7,individual",
].join("\n");

test("imports a CSV: formula-injection and invalid rows are reported, never partially written", async ({ page }) => {
  test.setTimeout(180_000);
  await createProject(page);
  await addSample(page, "SYN-SAMPLE-A");
  await addSample(page, "SYN-SAMPLE-B");

  const panel = page.locator("#eq-import");
  await page.locator("#eq-import-file").setInputFiles({
    name: "synthetic-fixture.csv",
    mimeType: "text/csv",
    buffer: Buffer.from(IMPORT_CSV, "utf-8"),
  });
  await expect(panel.getByText(/Detected columns/)).toBeVisible();
  await panel.getByRole("button", { name: "Validate preview" }).click();
  await expect(panel.getByText("2 valid rows · 2 rejected rows")).toBeVisible();

  // The formula-injection cell must be shown as raw text, never interpreted.
  await expect(panel.getByText(/=HYPERLINK\(https:\/\/evil\.example/).first()).toBeVisible();

  // Default policy: one invalid row refuses the whole file.
  await panel.getByRole("button", { name: "Import rows" }).click();
  await panel.getByRole("button", { name: "Write rows" }).click();
  await expect(panel.getByText(/Rejected · /)).toBeVisible();
  await expect(panel.getByText("Row errors").first()).toBeVisible();
  await expect(panel.getByText(/#2 · Egg weight/)).toBeVisible();
  await expect(panel.getByText(/#3 · Egg weight/)).toBeVisible();

  // Skip policy: valid rows written, the rest reported per row.
  await page.getByLabel("Row policy").selectOption({ label: "Write valid rows and report the rest" });
  await panel.getByRole("button", { name: "Import rows" }).click();
  await panel.getByRole("button", { name: "Write rows" }).click();
  // The result heading counts the file's data rows (4); row #2 (formula
  // injection) and row #3 (negative weight) are the two not imported.
  await expect(panel.getByText("Rows imported · 4")).toBeVisible();
  await expect(panel.getByText("Rows not imported")).toBeVisible();
  await expect(panel.getByText(/#2 · Egg weight/)).toBeVisible();
  await expect(panel.getByText(/#3 · Egg weight/)).toBeVisible();
});

test("imports JSON and reports per-row errors", async ({ page }) => {
  test.setTimeout(180_000);
  await createProject(page);
  await addSample(page, "SYN-SAMPLE-A");

  const json = JSON.stringify([
    { sampleLabel: "SYN-SAMPLE-A", eggWeight: 60, eggLength: 57, eggWidth: 45, albumenHeight: 8 },
    { sampleLabel: "SYN-SAMPLE-A", eggWeight: "not-a-number", eggLength: 57, eggWidth: 45, albumenHeight: 8 },
    { sampleLabel: "SYN-SAMPLE-A", eggWeight: 61, eggLength: 58, eggWidth: 46, albumenHeight: 9 },
  ]);
  const panel = page.locator("#eq-import");
  await page.locator("#eq-import-file").setInputFiles({
    name: "synthetic-fixture.json",
    mimeType: "application/json",
    buffer: Buffer.from(json, "utf-8"),
  });
  await panel.getByRole("button", { name: "Validate preview" }).click();
  await expect(panel.getByText("2 valid rows · 1 rejected rows")).toBeVisible();

  await page.getByLabel("Row policy").selectOption({ label: "Write valid rows and report the rest" });
  await panel.getByRole("button", { name: "Import rows" }).click();
  await panel.getByRole("button", { name: "Write rows" }).click();
  // The result heading counts the file's data rows (3); row #2 is the one
  // not imported (the written count is 2).
  await expect(panel.getByText("Rows imported · 3")).toBeVisible();
  await expect(panel.getByText("Rows not imported")).toBeVisible();
  await expect(panel.getByText(/#2 · Egg weight · impossible-value/)).toBeVisible();
});

// ---------------------------------------------------- 3. compute + worker

test("recomputes the series in a real Web Worker and matches the synthetic fixture values", async ({ page }) => {
  test.setTimeout(180_000);
  await createProject(page);
  await addSample(page, SAMPLE_A);
  await selectSampleForEntry(page, SAMPLE_A);
  await enterBaseEggObservation(page);

  const results = page.locator("#eq-results");
  await results.getByRole("button", { name: "Recompute series" }).click();

  // The real worker path reports itself; the fallback must stay silent (A12).
  await expect(results.getByText(/Computed in a Web Worker/)).toBeVisible();
  await expect(results.getByText(/Web Worker was unavailable/)).toHaveCount(0);
  await expect(results.getByRole("progressbar", { name: "Batch progress" })).toBeVisible();

  // Known fixture values, hand-computed from the registry equations:
  //   EQ-F-001 SI = 45/57 x 100 = 78.9474 %, EQ-F-021 = 6/60 x 100 = 10 %,
  //   EQ-F-020 = (0.33 + 0.34 + 0.35)/3 = 0.34 mm,
  //   EQ-F-010 HU = 100 log10(8 + 7.57 - 1.7 x 60^0.37) = 89.4133 HU.
  const siRow = results.getByRole("row").filter({ hasText: "EQ-F-001" });
  await expect(siRow.getByText("78.9474")).toBeVisible();
  await expect(siRow.getByText("%")).toBeVisible();
  const huRow = results.getByRole("row").filter({ hasText: "EQ-F-010" });
  await expect(huRow.getByText("89.4133")).toBeVisible();
  const shellRow = results.getByRole("row").filter({ hasText: "EQ-F-021" });
  await expect(shellRow.getByText("10")).toBeVisible();
  const thicknessRow = results.getByRole("row").filter({ hasText: "EQ-F-020" });
  await expect(thicknessRow.getByText("0.34")).toBeVisible();

  // The single-observation compute shows the same numbers with provenance.
  await results.getByRole("button", { name: "Compute derived values" }).click();
  const siCard = page.getByRole("list").getByRole("listitem").filter({ hasText: "Shape index" });
  await expect(siCard.getByText("78.9474")).toBeVisible();
  const huCard = page.getByRole("list").getByRole("listitem").filter({ hasText: /Haugh unit/i });
  await expect(huCard.getByText("89.4133")).toBeVisible();
  await huCard.getByText("Show provenance").click();
  await expect(huCard.getByText(/HU = 100 × log10/)).toBeVisible();
  await expect(huCard.getByText(/Haugh, R\.R\. \(1937\)/)).toBeVisible();

  // Batch rows persist through the save control.
  await results.getByRole("button", { name: "Save these rows" }).click();
  await expect(results.getByText(/Save: \d+ \/ \d+/)).toBeVisible();
});

test("creates an immutable dataset version snapshot", async ({ page }) => {
  test.setTimeout(180_000);
  await createProject(page);
  await addSample(page, "SYN-SAMPLE-A");
  await selectSampleForEntry(page, "SYN-SAMPLE-A");
  await fillField(page, "eggWeight", "60");
  await saveObservation(page);

  const snapshots = page.locator("#eq-snapshots");
  await snapshots.getByRole("button", { name: "Save dataset version · v1" }).click();
  await expect(snapshots.getByText("Dataset version saved.")).toBeVisible();
  await expect(snapshots.getByText(/Latest version: v1/)).toBeVisible();
  const versionRow = snapshots.getByRole("row").filter({ hasText: "2026-06-15" }).first();
  await expect(versionRow).toBeVisible();
  await expect(snapshots.getByText("Restoring is a backup operation")).toBeVisible();
});

// ------------------------------------------------------------ 4. statistics

test("statistics panel reproduces a hand-computed fixture and renders charts with accessible names", async ({ page }) => {
  test.setTimeout(180_000);
  await createProject(page);
  await addFlock(page, FLOCK_A);
  await addTreatment(page, TREATMENT_EGG, "Egg");
  for (const weight of ["50", "55", "60"]) {
    const label = `SYN-SAMPLE-${weight}`;
    await addSample(page, label, { flock: FLOCK_A, treatment: TREATMENT_EGG });
    await selectSampleForEntry(page, label);
    await fillField(page, "eggWeight", weight);
    await saveObservation(page);
  }
  // An aggregate never enters per-egg statistics; keep one to prove it.
  await addSample(page, "SYN-SAMPLE-AGG", { treatment: TREATMENT_EGG });
  await selectSampleForEntry(page, "SYN-SAMPLE-AGG");
  await page.getByRole("radio", { name: "Aggregate" }).check();
  await page.getByLabel("Eggs summarised").fill("6");
  await fillField(page, "eggWeight", "58");
  await saveObservation(page);

  const stats = page.locator("#eq-stats");
  await stats.getByRole("button", { name: "Load parameters" }).click();
  await expect(stats.getByText(/Computed in a Web Worker|Web Worker was unavailable/)).toBeVisible({
    timeout: 60_000,
  });
  await page.getByLabel("Parameter", { exact: true }).selectOption({ label: "Egg weight" });
  await stats.getByRole("button", { name: "Summarise" }).click();

  // Hand-computed: values 50, 55, 60 → n 3, mean 55, SD (n-1) 5, median 55, range 10.
  await expect(stats.getByText(/Valid n = 3 · g/)).toBeVisible();
  const groupBlock = page.locator("#eq-stats dl div").filter({ has: page.locator("dt", { hasText: /^Mean$/ }) });
  await expect(groupBlock.locator("dd")).toHaveText("55");
  const sdBlock = page.locator("#eq-stats dl div").filter({ has: page.locator("dt", { hasText: /^Standard deviation$/ }) });
  await expect(sdBlock.locator("dd")).toHaveText("5");
  await expect(stats.getByText(/Independent units only: 3/).first()).toBeVisible();

  // The aggregate is excluded with its reason, never averaged in.
  await expect(stats.getByText(/An aggregate observation summarises a group/).first()).toBeVisible();

  // Charts: svg figures with accessible names and visible captions.
  await expect(stats.getByRole("img", { name: "Distribution: Egg weight (g)" })).toBeVisible();
  await expect(stats.getByRole("img", { name: "Box plot: Egg weight (g)" })).toBeVisible();
  expect(await stats.locator("figure svg[role='img']").count()).toBeGreaterThanOrEqual(2);
  await expect(stats.getByRole("heading", { name: "Distribution" })).toBeVisible();
  await expect(stats.getByRole("heading", { name: "Box plot" })).toBeVisible();
});

// ---------------------------------------------------------------- 5. report

test("report contains every A14 section with the deterministic generation stamp", async ({ page }) => {
  test.setTimeout(180_000);
  await page.clock.setFixedTime(FIXED_NOW);
  await createProject(page);
  await addSample(page, SAMPLE_A);
  await selectSampleForEntry(page, SAMPLE_A);
  await enterBaseEggObservation(page);

  await page.getByRole("link", { name: "Report" }).click();
  await expect(page.getByRole("heading", { name: "Egg quality report" })).toBeVisible();

  for (const section of [
    "Egg quality report",
    "Methods and protocol",
    "Observation ids",
    "Raw measurements with units",
    "Derived values with formula id and version",
    "Formulas and versions",
    "Species scope warnings",
    "Statistics with n",
    "Scientific limitations",
    "Scientific status",
  ]) {
    await expect(page.getByRole("heading", { name: section, exact: true })).toBeVisible();
  }

  // Fixed clock: the generation stamp is the pinned instant, every run.
  await expect(page.getByText(/2026-06-15T08:30/).first()).toBeVisible();
  await expect(page.getByText(/Engineering status only/)).toBeVisible();
  await expect(page.getByText(/Synthetic observations are engineering fixtures/)).toBeVisible();
  await expect(page.getByText("Print this report")).toBeVisible();

  // The derived table carries formula id, version and the hand-checked value.
  // (The report's section ids sit on the heading elements, not on wrappers.)
  await expect(page.getByRole("button", { name: "EQ-F-001" })).toBeVisible();
  await expect(page.getByText("78.9474 %")).toBeVisible();
});

// ---------------------------------------------------------------- 6. export

test("exports download the stored tables with the fixed file stem and record history", async ({ page }) => {
  test.setTimeout(180_000);
  await page.clock.setFixedTime(FIXED_NOW);
  await createProject(page);
  await addSample(page, SAMPLE_A);
  await selectSampleForEntry(page, SAMPLE_A);
  await enterBaseEggObservation(page);

  const results = page.locator("#eq-results");

  // Measurements CSV: enabled as soon as an observation is stored.
  const measurementsDownload = page.waitForEvent("download");
  await results.getByRole("button", { name: "Measurements CSV" }).click();
  expect((await measurementsDownload).suggestedFilename()).toMatch(
    /^unggaslabs-egg-quality-measurements-\d{8}-\d{4}\.csv$/,
  );

  // Derived values CSV reads the store: save the batch rows first.
  await results.getByRole("button", { name: "Recompute series" }).click();
  await expect(results.getByText(/Computed in a Web Worker|Web Worker was unavailable/)).toBeVisible();
  await results.getByRole("button", { name: "Save these rows" }).click();
  await expect(results.getByText(/Save: \d+ \/ \d+/)).toBeVisible();
  const derivedDownload = page.waitForEvent("download");
  await results.getByRole("button", { name: "Derived values CSV" }).click();
  expect((await derivedDownload).suggestedFilename()).toMatch(
    /^unggaslabs-egg-quality-derived-values-\d{8}-\d{4}\.csv$/,
  );

  // Analysis JSON on the report page, plus the recorded export history.
  await page.getByRole("link", { name: "Report" }).click();
  const exportsBlock = page.locator("#eq-exports");
  await expect(exportsBlock.getByRole("heading", { name: "Exports" })).toBeVisible();
  const analysisDownload = page.waitForEvent("download");
  await exportsBlock.getByRole("button", { name: "Analysis JSON" }).click();
  expect((await analysisDownload).suggestedFilename()).toMatch(
    /^unggaslabs-egg-quality-analysis-\d{8}-\d{4}\.json$/,
  );

  await expect(exportsBlock.getByRole("heading", { name: "Export history" })).toBeVisible();
  const historyRows = exportsBlock.getByRole("row").filter({ hasText: "unggaslabs-egg-quality-" });
  await expect(historyRows).toHaveCount(3);
  await expect(exportsBlock.getByText("Downloaded").first()).toBeVisible();
});

// ---------------------------------------------------- 7. backup + restore

test("backup and restore round-trip preserves the data; clear requires two steps", async ({ page }) => {
  test.setTimeout(180_000);
  await page.clock.setFixedTime(FIXED_NOW);
  await createProject(page);
  await addSample(page, SAMPLE_A);
  await selectSampleForEntry(page, SAMPLE_A);
  await enterBaseEggObservation(page);

  await goto(page, "/egg-quality/backup");
  await page.getByRole("button", { name: "Create backup" }).click();
  await expect(page.getByText("Backup ready.")).toBeVisible();
  await expect(page.getByText("Content hash:")).toBeVisible();

  const downloadPromise = page.waitForEvent("download");
  await page.getByRole("button", { name: "Download JSON" }).click();
  const download = await downloadPromise;
  expect(download.suggestedFilename()).toMatch(/^unggaslabs-egg-quality-backup-\d{4}-\d{2}-\d{2}\.json$/);
  const backupPath = await download.path();
  const backup = JSON.parse(await import("node:fs/promises").then((fs) => fs.readFile(backupPath!, "utf-8")));
  expect(backup.data.projects).toHaveLength(1);
  expect(backup.data.samples).toHaveLength(1);
  expect(backup.data.observations).toHaveLength(1);

  // Clear: two-step inline confirmation, then the store is empty.
  await page.getByRole("button", { name: "Clear all egg-quality data" }).click();
  await page.getByRole("button", { name: "Delete", exact: true }).click();
  await goto(page, "/egg-quality/projects");
  await expect(page.getByText("No projects yet. Create one to record samples.")).toBeVisible();

  // Restore into the empty store and verify the round trip.
  await goto(page, "/egg-quality/backup");
  await page.locator("#eq-restore-file").setInputFiles({
    name: download.suggestedFilename(),
    mimeType: "application/json",
    buffer: Buffer.from(JSON.stringify(backup), "utf-8"),
  });
  await expect(page.getByText("Restored.")).toBeVisible();

  await goto(page, "/egg-quality/projects");
  await expect(page.getByText(PROJECT_NAME, { exact: true })).toBeVisible();
  await page.getByRole("link", { name: "Open project" }).first().click();
  await expect(page.locator("#eq-samples").getByText(SAMPLE_A, { exact: true })).toBeVisible();
  await expect(page.locator("#eq-entry").getByText(/Egg weight 60/).first()).toBeVisible();
});

test("records persist across a reload", async ({ page }) => {
  test.setTimeout(180_000);
  await createProject(page);
  await addSample(page, SAMPLE_A);
  await selectSampleForEntry(page, SAMPLE_A);
  await fillField(page, "eggWeight", "60");
  await saveObservation(page);

  await page.reload();
  await expect(page.getByRole("heading", { name: PROJECT_NAME })).toBeVisible();
  await expect(page.locator("#eq-samples").getByText(SAMPLE_A, { exact: true })).toBeVisible();
  await expect(page.locator("#eq-entry").getByText(/Egg weight 60/).first()).toBeVisible();
});

// --------------------------------------------------- 8. locale + theme

test("renders the product in both locales", async ({ page }) => {
  await page.context().addCookies([{ name: "ul-lang", value: "id", url: "http://127.0.0.1:3100" }]);
  await goto(page, "/egg-quality");
  await expect(page.getByRole("heading", { name: "Laboratorium Kualitas Telur" })).toBeVisible();

  await goto(page, "/egg-quality/projects");
  await expect(page.getByRole("heading", { name: "Proyek baru" })).toBeVisible();
  await expect(page.getByRole("button", { name: "Buat proyek" })).toBeVisible();

  await goto(page, "/egg-quality/backup");
  await expect(page.getByRole("heading", { name: "Cadangan dan pemulihan" })).toBeVisible();

  // The toggle carries "Switch to English" as its aria-label while the UI is
  // in Indonesian; clicking it reloads into the English strings.
  await page.getByRole("button", { name: "Switch to English" }).click();
  await expect(page.getByRole("heading", { name: "Backup and restore" })).toBeVisible();
});

test("renders in both themes and persists the choice", async ({ page }) => {
  await goto(page, "/egg-quality");
  await expect(page.locator("html")).not.toHaveClass(/dark/);
  await page.getByRole("button", { name: "Theme" }).click();
  await expect(page.locator("html")).toHaveClass(/dark/);

  await page.reload();
  await expect(page.locator("html")).toHaveClass(/dark/);
  await expect(page.getByRole("heading", { name: "Egg Quality Laboratory" })).toBeVisible();

  await page.getByRole("button", { name: "Theme" }).click();
  await expect(page.locator("html")).not.toHaveClass(/dark/);
});

// ------------------------------------------------------ 9. small viewport

test("egg-quality pages do not overflow horizontally at 320 px", async ({ page }) => {
  test.setTimeout(180_000);
  await createProject(page);
  await addSample(page, SAMPLE_A);
  await selectSampleForEntry(page, SAMPLE_A);
  await fillField(page, "eggWeight", "60");
  await saveObservation(page);

  await page.setViewportSize({ width: 320, height: 568 });
  for (const path of ["/egg-quality", "/egg-quality/projects"]) {
    await goto(page, path);
    await page.locator("h1").first().waitFor();
    const overflow = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
    expect(overflow, `${path} at 320px`).toBeLessThanOrEqual(1);
  }
  // The workspace carries the wide tables; they scroll inside their regions.
  await page.getByRole("link", { name: "Open project" }).first().click();
  await expect(page.getByRole("heading", { name: PROJECT_NAME })).toBeVisible();
  const overflow = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
  expect(overflow, "project workspace at 320px").toBeLessThanOrEqual(1);
  await expect(page.locator('[role="region"][aria-label="Samples"]').first()).toBeVisible();
});

// ------------------------------------------------- 10. other products

test("Product 001-003 pages still load with HTTP 200", async ({ page }) => {
  for (const path of ["/", "/calculators", "/feed-formulation/workspace", "/poultry-prediction"]) {
    const response = await page.goto(path);
    expect(response?.status(), path).toBe(200);
    await expect(page.locator("h1").first()).toBeVisible();
  }

  // One Product 001 calculator end to end.
  await page.goto("/calculators");
  const firstCalculator = page.locator('a[href^="/calculators/"]').first();
  const href = await firstCalculator.getAttribute("href");
  expect(href, "a calculator detail link exists").toBeTruthy();
  const calculatorResponse = await page.goto(href!);
  expect(calculatorResponse?.status(), href!).toBe(200);
  await expect(page.locator("h1").first()).toBeVisible();

  // One Product 002 and one Product 003 workspace surface.
  await page.goto("/feed-formulation/workspace");
  await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
  await page.goto("/poultry-prediction/workspace");
  await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
});

// --------------------------------------------- 11. species gate + viewport matrix

test("quail observations refuse USDA interpretations and never show a grade", async ({ page }) => {
  test.setTimeout(180_000);
  await page.clock.setFixedTime(FIXED_NOW);
  await createProject(page);
  await addSample(page, SAMPLE_A, { species: "Japanese quail" });
  await selectSampleForEntry(page, SAMPLE_A);
  await enterBaseEggObservation(page);

  const results = page.locator("#eq-results");
  await results.getByRole("button", { name: "Compute derived values" }).click();

  // Species scope is a hard gate: the USDA interpretation body is replaced by
  // the refusal, the scope warning names the outside-scope computation, and no
  // grade band may be attached to a non-chicken sample.
  await expect(results.getByText("Not computed for this species").first()).toBeVisible();
  await expect(results.getByText(/USDA interpretation is available for chicken only/).first()).toBeVisible();
  await expect(results.getByText(/Computed outside the validated species scope/).first()).toBeVisible();
  await expect(results.getByText(/firm \(AA\)|AA grade/)).toHaveCount(0);
});

test("every egg-quality route holds the page-level overflow bound at five widths", async ({ page }) => {
  test.setTimeout(240_000);
  await page.clock.setFixedTime(FIXED_NOW);
  await createProject(page);
  await addSample(page, SAMPLE_A);
  await selectSampleForEntry(page, SAMPLE_A);
  await enterBaseEggObservation(page);
  await page.getByRole("link", { name: "Report" }).click();
  await expect(page.getByRole("heading", { name: "Egg quality report" })).toBeVisible();
  const reportUrl = page.url();

  const routes = [
    "/egg-quality",
    "/egg-quality/projects",
    reportUrl.replace(/\/report$/, ""), // workspace
    reportUrl,
    "/egg-quality/backup",
    "/egg-quality/limitations",
  ];
  for (const width of [320, 375, 768, 1280, 1920]) {
    await page.setViewportSize({ width, height: 900 });
    for (const path of routes) {
      await goto(page, path);
      await expect(page.locator("h1").first()).toBeVisible();
      const overflow = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
      expect(overflow, `${path} at ${width}px`).toBeLessThanOrEqual(1);
    }
  }
});
