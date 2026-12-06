import { afterEach, beforeEach, describe, expect, it } from "vitest";
import {
  applyImport,
  buildDatasetVersionRecord,
  closeEggQualityStorage,
  initEggQualityStorage,
  saveObservation,
  saveProject,
  saveSample,
  snapshotDatasetVersion,
  type ImportApplyInput,
} from "@/lib/egg-quality/db";
import { EGG_QUALITY_DB_NAME, EGG_QUALITY_STORES } from "@/lib/egg-quality/db";
import { MAX_IMPORT_FILE_BYTES } from "@/lib/egg-quality/constants";
import type { EggSample, Observation } from "@/lib/egg-quality/schema";
import { installFakeIndexedDb, type FakeIndexedDbHandle } from "./fake-indexeddb";
import { FIXED_NOW, observation, project, sample } from "./fixtures";

/**
 * Transactional import write-path tests (A7).
 *
 * These run against the in-memory IndexedDB double, so the assertions are about
 * the real code path in `db.ts`: one transaction over the six stores, a
 * rollback on every rejection, the unique-index duplicate rules, and a dataset
 * version that fingerprints the rows that are actually stored.
 */

let handle: FakeIndexedDbHandle;

beforeEach(async () => {
  handle = installFakeIndexedDb();
  closeEggQualityStorage();
  await initEggQualityStorage();
  await saveProject(project());
  await saveSample(sample({ id: "s1", sampleLabel: "E-001", flockId: null, treatmentId: null }));
  await saveSample(
    sample({ id: "s2", sampleLabel: "E-002", replicate: 2, flockId: null, treatmentId: null }),
  );
});

afterEach(() => {
  closeEggQualityStorage();
  handle.reset();
});

function importInput(overrides: Partial<ImportApplyInput> = {}): ImportApplyInput {
  return {
    projectId: "p1",
    datasetVersion: 1,
    format: "csv",
    fileName: "eggs.csv",
    createdAt: FIXED_NOW,
    fileBytes: 2048,
    observationIdPrefix: "imp",
    rows: [
      { rowNumber: 1, sampleLabel: "E-001", cells: { eggWeight: "60", eggLength: "57", eggWidth: "45" } },
      { rowNumber: 2, sampleLabel: "E-002", cells: { eggWeight: "55" } },
    ],
    ...overrides,
  };
}

describe("applyImport", () => {
  it("writes observations, the import record and one dataset version together", async () => {
    const result = await applyImport(importInput());
    expect(result.status).toBe("applied");
    if (result.status !== "applied") return;
    expect(result.observations).toHaveLength(2);
    expect(result.importRecord.rowCount).toBe(2);
    expect(result.datasetVersion.version).toBe(1);
    expect(result.datasetVersion.observationCount).toBe(2);
    expect(result.datasetVersion.sampleCount).toBe(2);
    expect(result.datasetVersion.contentHash).toMatch(/^[0-9a-f]{16}$/);

    expect(handle.rows("observations")).toHaveLength(2);
    expect(handle.rows("imports")).toHaveLength(1);
    expect(handle.rows("datasetVersions")).toHaveLength(1);
    expect(
      handle
        .rows("observations")
        .map((row) => row.id)
        .sort(),
    ).toEqual(["imp-00001", "imp-00002"]);
  });

  it("fingerprints exactly the rows that are stored", async () => {
    const result = await applyImport(importInput());
    expect(result.status).toBe("applied");
    if (result.status !== "applied") return;
    const expected = buildDatasetVersionRecord({
      projectId: "p1",
      version: 1,
      createdAt: FIXED_NOW,
      samples: handle.rows("samples") as unknown as EggSample[],
      observations: handle.rows("observations") as unknown as Observation[],
      derivedValues: [],
    });
    expect(result.datasetVersion.contentHash).toBe(expected.contentHash);
    expect(result.datasetVersion).toEqual(expected);
  });

  it("rolls everything back when a later row is impossible", async () => {
    const result = await applyImport(
      importInput({
        rows: [
          { rowNumber: 1, sampleLabel: "E-001", cells: { eggWeight: "60" } },
          { rowNumber: 2, sampleLabel: "E-002", cells: { eggWeight: "-5" } },
        ],
      }),
    );
    expect(result.status).toBe("rejected");
    if (result.status !== "rejected") return;
    expect(result.code).toBe("rows-rejected");
    // Deduplicated contract (dev-run 3): one defect, one finding — the missing
    // measurement is a consequence of the rejected cell, not a second error.
    expect(result.errors).toHaveLength(1);
    expect(result.errors[0]).toMatchObject({
      rowNumber: 2,
      code: "impossible-value",
      validationCode: "non-positive-measurement",
      field: "eggWeight",
    });
    // Nothing landed: no observation, no import record, no dataset version.
    expect(handle.rows("observations")).toHaveLength(0);
    expect(handle.rows("imports")).toHaveLength(0);
    expect(handle.rows("datasetVersions")).toHaveLength(0);
  });

  it("refuses a dataset version that already exists and writes nothing new", async () => {
    const first = await applyImport(importInput());
    expect(first.status).toBe("applied");
    const second = await applyImport(
      importInput({ rows: [{ rowNumber: 3, sampleLabel: "E-001", cells: { eggWeight: "61" } }] }),
    );
    expect(second.status).toBe("rejected");
    if (second.status === "rejected") expect(second.code).toBe("dataset-version-exists");
    expect(handle.rows("observations")).toHaveLength(2);
    expect(handle.rows("datasetVersions")).toHaveLength(1);
  });

  it("refuses an unknown project before writing anything", async () => {
    const result = await applyImport(importInput({ projectId: "p9" }));
    expect(result.status).toBe("rejected");
    if (result.status === "rejected") expect(result.code).toBe("unknown-project");
    expect(handle.rows("observations")).toHaveLength(0);
  });

  it("records skipped rows under the skip-invalid policy and still snapshots", async () => {
    const result = await applyImport(
      importInput({
        policy: "skip-invalid",
        rows: [
          { rowNumber: 1, sampleLabel: "E-001", cells: { eggWeight: "60" } },
          { rowNumber: 2, sampleLabel: "E-999", cells: { eggWeight: "62" } },
          { rowNumber: 3, sampleLabel: "E-002", cells: { eggWeight: "58" } },
        ],
      }),
    );
    expect(result.status).toBe("applied");
    if (result.status !== "applied") return;
    expect(result.observations.map((observation) => observation.id)).toEqual(["imp-00001", "imp-00003"]);
    expect(result.skipped.map((issue) => issue.code)).toEqual(["unknown-sample"]);
    expect(result.importRecord.errorCount).toBe(1);
    expect(result.datasetVersion.observationCount).toBe(2);
    expect(handle.rows("observations")).toHaveLength(2);
  });

  it("rejects an oversized file with a typed code and no writes", async () => {
    const result = await applyImport(importInput({ fileBytes: MAX_IMPORT_FILE_BYTES + 1 }));
    expect(result.status).toBe("rejected");
    if (result.status === "rejected") expect(result.code).toBe("file-too-large");
    expect(handle.rows("observations")).toHaveLength(0);
  });

  it("opens only the product database and its nine stores", () => {
    expect(new Set(handle.openedNames)).toEqual(new Set([EGG_QUALITY_DB_NAME]));
    expect([...handle.storeNames()].sort()).toEqual([...EGG_QUALITY_STORES].sort());
  });

  it("refuses an observation id that is already stored", async () => {
    await applyImport(importInput());
    const second = await applyImport(
      importInput({
        datasetVersion: 2,
        rows: [{ rowNumber: 1, sampleLabel: "E-001", cells: { eggWeight: "61" } }],
      }),
    );
    expect(second.status).toBe("rejected");
    if (second.status === "rejected") {
      expect(second.code).toBe("rows-rejected");
      expect(second.errors[0]?.code).toBe("duplicate-id");
    }
    expect(handle.rows("observations")).toHaveLength(2);
  });
});

describe("cross-project id safety", () => {
  it("refuses an id that belongs to another project and leaves that row intact", async () => {
    await saveProject(project({ id: "p2", name: "Another study" }));
    await saveSample(
      sample({ id: "s9", projectId: "p2", sampleLabel: "E-001", flockId: null, treatmentId: null }),
    );
    await saveObservation(
      observation({ id: "imp-00001", projectId: "p2", sampleId: "s9", datasetVersion: 1 }),
    );

    const result = await applyImport(importInput());
    expect(result.status).toBe("rejected");
    if (result.status === "rejected") {
      expect(result.code).toBe("rows-rejected");
      expect(result.errors[0]?.code).toBe("duplicate-id");
    }
    const rows = handle.rows("observations");
    expect(rows).toHaveLength(1);
    expect(rows[0]?.projectId).toBe("p2");
  });
});

describe("transaction rollback mechanism", () => {
  it("restores the rows when a transaction is aborted", () => {
    const database = handle.database();
    if (!database) throw new Error("No database was opened.");
    const transaction = database.transaction(["observations"], "readwrite");
    transaction.objectStore("observations").put({ id: "x1", projectId: "p1", value: 1 });
    transaction.abort();
    expect(handle.rows("observations")).toHaveLength(0);
  });

  it("keeps the rows when a transaction completes", () => {
    expect(handle.rows("samples")).toHaveLength(2);
  });
});

describe("storage unavailable", () => {
  it("rejects with a typed code instead of throwing when IndexedDB is missing", async () => {
    handle.reset();
    const result = await applyImport(importInput());
    expect(result.status).toBe("rejected");
    if (result.status === "rejected") expect(result.code).toBe("storage-unavailable");
  });
});

describe("snapshotDatasetVersion", () => {
  it("snapshots the stored project rows and refuses a second snapshot of the same version", async () => {
    const record = await snapshotDatasetVersion("p1", 1, FIXED_NOW);
    expect(record.version).toBe(1);
    expect(record.observationCount).toBe(0);
    expect(record.sampleCount).toBe(2);
    expect(record.immutable).toBe(true);
    expect(handle.rows("datasetVersions")).toHaveLength(1);

    await expect(snapshotDatasetVersion("p1", 1, FIXED_NOW)).rejects.toThrow(/immutable/);
    expect(handle.rows("datasetVersions")).toHaveLength(1);
  });

  it("refuses a version for an unknown project", async () => {
    await expect(snapshotDatasetVersion("p9", 1, FIXED_NOW)).rejects.toThrow(/unknown project/);
    expect(handle.rows("datasetVersions")).toHaveLength(0);
  });
});
