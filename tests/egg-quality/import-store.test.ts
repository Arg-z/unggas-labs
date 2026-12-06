import { describe, expect, it } from "vitest";
import {
  importRecordIdFor,
  observationIdFor,
  planImport,
  type ImportPlanInput,
  type ImportRowInput,
} from "@/lib/egg-quality/import-store";
import { MAX_IMPORT_FILE_BYTES, MAX_IMPORT_ROWS } from "@/lib/egg-quality/constants";
import type { MeasurementFieldKey } from "@/lib/egg-quality/schema";
import { FIXED_NOW, sample } from "./fixtures";

/**
 * Import planner tests (A7). The planner is where an import is decided: which
 * rows become observations, which are refused and why. The transactional writer
 * calls this function inside its transaction, so everything asserted here is
 * what actually lands in the store.
 */

const SAMPLES = [
  sample({ id: "s1", sampleLabel: "E-001", replicate: 1 }),
  sample({ id: "s2", sampleLabel: "E-002", replicate: 2 }),
  sample({ id: "s3", projectId: "p2", sampleLabel: "E-001" }),
];

function row(
  rowNumber: number,
  sampleLabel: string,
  cells: Partial<Record<MeasurementFieldKey, string>>,
  overrides: Partial<ImportRowInput> = {},
): ImportRowInput {
  return { rowNumber, sampleLabel, cells, ...overrides };
}

function planInput(overrides: Partial<ImportPlanInput> = {}): ImportPlanInput {
  return {
    projectId: "p1",
    datasetVersion: 2,
    format: "csv",
    fileName: "eggs.csv",
    createdAt: FIXED_NOW,
    fileBytes: 2048,
    observationIdPrefix: "imp",
    rows: [row(1, "E-001", { eggWeight: "60", eggLength: "57", eggWidth: "45" })],
    samples: SAMPLES,
    existingObservationIds: [],
    existingDatasetVersions: [1],
    ...overrides,
  };
}

describe("import planner", () => {
  it("plans canonical observations, an import record and no skipped rows", () => {
    const outcome = planImport(
      planInput({
        rows: [
          row(1, "E-001", { eggWeight: "60", eggLength: "57", eggWidth: "45" }),
          row(2, "E-002", { eggWeight: "55", albumenHeight: "9" }),
        ],
      }),
    );
    expect(outcome.status).toBe("ok");
    if (outcome.status !== "ok") return;
    const plan = outcome.plan;
    expect(plan.observations).toHaveLength(2);
    expect(plan.observations.map((observation) => observation.id)).toEqual(["imp-00001", "imp-00002"]);
    expect(plan.observations[0]?.sampleId).toBe("s1");
    expect(plan.observations[1]?.sampleId).toBe("s2");
    expect(plan.observations[0]?.measurements.eggWeight?.readings[0]?.value).toBe(60);
    expect(plan.observations[0]?.measurements.eggWeight?.unit).toBe("g");
    expect(plan.observations[0]?.datasetVersion).toBe(2);
    expect(plan.observations[0]?.createdAt).toBe(FIXED_NOW);
    expect(plan.importRecord).toEqual({
      schemaVersion: "1.0.0",
      id: importRecordIdFor("p1", 2),
      projectId: "p1",
      createdAt: FIXED_NOW,
      format: "csv",
      fileName: "eggs.csv",
      rowCount: 2,
      errorCount: 0,
      warningCount: 0,
      datasetVersion: 2,
    });
    expect(plan.skipped).toEqual([]);
  });

  it("keeps a blank cell missing instead of writing a zero", () => {
    const outcome = planImport(planInput({ rows: [row(1, "E-001", { eggWeight: "", eggLength: "57" })] }));
    expect(outcome.status).toBe("ok");
    if (outcome.status !== "ok") return;
    const measurements = outcome.plan.observations[0]?.measurements;
    expect(measurements?.eggWeight).toBeUndefined();
    expect(measurements?.eggLength?.readings[0]?.value).toBe(57);
  });

  it("rejects the whole file when one row is impossible", () => {
    const outcome = planImport(
      planInput({
        rows: [row(1, "E-001", { eggWeight: "60" }), row(2, "E-001", { eggWeight: "-5" })],
      }),
    );
    expect(outcome.status).toBe("rejected");
    if (outcome.status !== "rejected") return;
    expect(outcome.code).toBe("rows-rejected");
    expect(outcome.errors).toHaveLength(1);
    expect(outcome.errors[0]).toMatchObject({
      rowNumber: 2,
      code: "impossible-value",
      validationCode: "non-positive-measurement",
      field: "eggWeight",
    });
  });

  it("reports one issue per row per finding, never the same defect twice", () => {
    const oneCell = planImport(planInput({ rows: [row(1, "E-001", { eggWeight: "-5" })] }));
    expect(oneCell.status).toBe("rejected");
    if (oneCell.status !== "rejected") return;
    // One rejected cell is one finding: "no usable measurement" is its
    // consequence, so it must not be reported as a second defect.
    expect(oneCell.errors).toHaveLength(1);
    expect(oneCell.errors[0]).toMatchObject({
      rowNumber: 1,
      code: "impossible-value",
      validationCode: "non-positive-measurement",
      field: "eggWeight",
    });

    const twoCells = planImport(
      planInput({ rows: [row(1, "E-001", { eggWeight: "-5", eggLength: "-57" })] }),
    );
    expect(twoCells.status).toBe("rejected");
    if (twoCells.status !== "rejected") return;
    // Two rejected cells stay two findings: deduplication is per finding, not
    // per row, and never hides a distinct defect.
    expect(twoCells.errors).toHaveLength(2);
    expect(twoCells.errors.map((issue) => issue.field).sort()).toEqual(["eggLength", "eggWeight"]);
    expect(twoCells.errors.every((issue) => issue.code === "impossible-value")).toBe(true);
  });

  it("names an empty row once, as a row without a usable measurement", () => {
    const outcome = planImport(planInput({ rows: [row(1, "E-001", {})] }));
    expect(outcome.status).toBe("rejected");
    if (outcome.status !== "rejected") return;
    expect(outcome.errors).toHaveLength(1);
    expect(outcome.errors[0]?.code).toBe("no-measurements");
  });

  it("rejects a width larger than the length through the cross-field rule", () => {
    const outcome = planImport(planInput({ rows: [row(1, "E-001", { eggLength: "40", eggWidth: "50" })] }));
    expect(outcome.status).toBe("rejected");
    if (outcome.status !== "rejected") return;
    expect(outcome.errors[0]?.validationCode).toBe("width-exceeds-length");
  });

  it("refuses a row whose sample does not exist, and skips it only on request", () => {
    const strict = planImport(planInput({ rows: [row(1, "E-999", { eggWeight: "60" })] }));
    expect(strict.status).toBe("rejected");
    if (strict.status === "rejected") expect(strict.errors[0]?.code).toBe("unknown-sample");

    const skipping = planImport(
      planInput({
        policy: "skip-invalid",
        rows: [row(1, "E-001", { eggWeight: "60" }), row(2, "E-999", { eggWeight: "62" })],
      }),
    );
    expect(skipping.status).toBe("ok");
    if (skipping.status !== "ok") return;
    expect(skipping.plan.observations).toHaveLength(1);
    expect(skipping.plan.skipped.map((issue) => issue.code)).toEqual(["unknown-sample"]);
    expect(skipping.plan.importRecord.errorCount).toBe(1);
  });

  it("never imports a row twice: duplicate observation ids are refused", () => {
    const outcome = planImport(
      planInput({ rows: [row(1, "E-001", { eggWeight: "60" })], existingObservationIds: ["imp-00001"] }),
    );
    expect(outcome.status).toBe("rejected");
    if (outcome.status !== "rejected") return;
    expect(outcome.errors[0]?.code).toBe("duplicate-id");
  });

  it("refuses two rows that claim the same row number", () => {
    const outcome = planImport(
      planInput({ rows: [row(1, "E-001", { eggWeight: "60" }), row(1, "E-002", { eggWeight: "61" })] }),
    );
    expect(outcome.status).toBe("rejected");
    if (outcome.status !== "rejected") return;
    expect(outcome.errors.map((issue) => issue.code)).toEqual(["duplicate-row-number"]);
  });

  it("refuses an existing dataset version, an empty file and a bad prefix", () => {
    const version = planImport(planInput({ datasetVersion: 1 }));
    expect(version.status === "rejected" ? version.code : "").toBe("dataset-version-exists");

    const empty = planImport(planInput({ rows: [] }));
    expect(empty.status === "rejected" ? empty.code : "").toBe("no-rows");

    const prefix = planImport(planInput({ observationIdPrefix: "  " }));
    expect(prefix.status === "rejected" ? prefix.code : "").toBe("invalid-prefix");

    const badVersion = planImport(planInput({ datasetVersion: 0 }));
    expect(badVersion.status === "rejected" ? badVersion.code : "").toBe("invalid-dataset-version");
  });

  it("enforces the file and row limits with a typed rejection", () => {
    const tooBig = planImport(planInput({ fileBytes: MAX_IMPORT_FILE_BYTES + 1 }));
    expect(tooBig.status).toBe("rejected");
    if (tooBig.status === "rejected") {
      expect(tooBig.code).toBe("file-too-large");
      expect(tooBig.message).toContain(String(MAX_IMPORT_FILE_BYTES));
    }

    const rows = Array.from({ length: MAX_IMPORT_ROWS + 1 }, (_, index) =>
      row(index + 1, "E-001", { eggWeight: "60" }),
    );
    const tooMany = planImport(planInput({ rows }));
    expect(tooMany.status).toBe("rejected");
    if (tooMany.status === "rejected") expect(tooMany.code).toBe("too-many-rows");
  });

  it("requires a group size on an aggregate row and refuses one elsewhere", () => {
    const aggregate = planImport(
      planInput({
        rows: [
          row(1, "E-001", { eggWeight: "60" }, { observationType: "aggregate", aggregateSampleSize: 10 }),
        ],
      }),
    );
    expect(aggregate.status).toBe("ok");
    if (aggregate.status === "ok") {
      expect(aggregate.plan.observations[0]?.observationType).toBe("aggregate");
      expect(aggregate.plan.observations[0]?.aggregateSampleSize).toBe(10);
    }

    const missingSize = planImport(
      planInput({ rows: [row(1, "E-001", { eggWeight: "60" }, { observationType: "aggregate" })] }),
    );
    expect(missingSize.status).toBe("rejected");
    if (missingSize.status === "rejected") expect(missingSize.errors[0]?.code).toBe("invalid-aggregate-size");

    const straySize = planImport(
      planInput({ rows: [row(1, "E-001", { eggWeight: "60" }, { aggregateSampleSize: 4 })] }),
    );
    expect(straySize.status).toBe("rejected");
    if (straySize.status === "rejected") expect(straySize.errors[0]?.code).toBe("invalid-aggregate-size");
  });

  it("keeps an unusual but valid value with a warning flag (A5)", () => {
    const outcome = planImport(
      planInput({
        bounds: { eggWeight: { min: 40, max: 55 } },
        rows: [row(1, "E-001", { eggWeight: "70" })],
      }),
    );
    expect(outcome.status).toBe("ok");
    if (outcome.status !== "ok") return;
    expect(outcome.plan.warnings).toHaveLength(1);
    expect(outcome.plan.warnings[0]).toMatchObject({
      rowNumber: 1,
      field: "eggWeight",
      validationCode: "above-plausibility-bound",
    });
    expect(outcome.plan.importRecord.warningCount).toBe(1);
    const entry = outcome.plan.observations[0]?.measurements.eggWeight;
    expect(entry?.quality).toBe("unusual");
    expect(entry?.issues).toEqual(["above-plausibility-bound"]);
  });

  it("rejects a non-numeric cell instead of guessing a number", () => {
    const outcome = planImport(planInput({ rows: [row(1, "E-001", { eggWeight: "60 g" })] }));
    expect(outcome.status).toBe("rejected");
    if (outcome.status === "rejected") {
      expect(outcome.errors[0]?.validationCode).toBe("not-a-number");
    }
  });

  it("refuses a row with no usable measurement", () => {
    const outcome = planImport(planInput({ rows: [row(1, "E-001", { eggWeight: "  " })] }));
    expect(outcome.status).toBe("rejected");
    if (outcome.status === "rejected") expect(outcome.errors[0]?.code).toBe("no-measurements");
  });

  it("stores a thickness cell as one unlocated reading and keeps its unit", () => {
    const outcome = planImport(planInput({ rows: [row(1, "E-001", { shellThickness: "0.34" })] }));
    expect(outcome.status).toBe("ok");
    if (outcome.status !== "ok") return;
    const entry = outcome.plan.observations[0]?.measurements.shellThickness;
    expect(entry?.unit).toBe("mm");
    expect(entry?.readings).toEqual([{ location: null, value: 0.34 }]);
  });

  it("survives the sample-label round trip and ignores samples of another project", () => {
    // `s3` carries label "E-001" but belongs to p2, so it must never stand in for p1's E-001.
    const outcome = planImport(planInput({ rows: [row(1, "E-001", { eggWeight: "60" })] }));
    expect(outcome.status).toBe("ok");
    if (outcome.status !== "ok") return;
    expect(outcome.plan.observations[0]?.sampleId).toBe("s1");
  });

  it("is deterministic: the same input plans byte-identical output", () => {
    const input = planInput({
      rows: [row(1, "E-001", { eggWeight: "60" }), row(2, "E-002", { eggWeight: "62" })],
    });
    expect(JSON.stringify(planImport(input))).toBe(JSON.stringify(planImport(input)));
  });

  it("builds row ids and the import id from the row number and version", () => {
    expect(observationIdFor("imp", 7)).toBe("imp-00007");
    expect(observationIdFor("imp", 123456)).toBe("imp-123456");
    expect(importRecordIdFor("p1", 3)).toBe("import-p1-v3");
  });
});
