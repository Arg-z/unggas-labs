import { afterEach, beforeEach, describe, expect, it } from "vitest";
import {
  computeDerived,
  engineInputForObservation,
  toDerivedValue,
  type ComputeDerivedInput,
} from "@/lib/egg-quality/engine";
import { formulaContractBlocked } from "@/lib/egg-quality/engine/outcome";
import { REGISTRY_FORMULAS } from "@/lib/egg-quality/registry";
import {
  closeEggQualityStorage,
  derivedWriteEligibility,
  DerivedWriteRejectedError,
  getObservation,
  initEggQualityStorage,
  listDerivedValues,
  saveObservation,
  saveProject,
  saveSample,
  writeDerivedValues,
} from "@/lib/egg-quality/db";
import { derivedValueId, type DerivedValue, type MeasurementRecord } from "@/lib/egg-quality/schema";
import {
  runBatchJob,
  type BatchComputeMessage,
  type ObservationInput,
} from "@/lib/egg-quality/worker-protocol";
import { installFakeIndexedDb, type FakeIndexedDbHandle } from "./fake-indexeddb";
import { FIXED_NOW, derivedValue, entry, observation, project, sample } from "./fixtures";

/**
 * Observation-type contract at the compute and storage level (A8, defect D-1).
 *
 * The contract used to be enforced only in the statistics layer: `computeDerived`
 * happily computed a per-egg number from an `aggregate` group mean and
 * `writeDerivedValues` stored it. These tests pin the gate at the two places
 * every caller must pass through — the engine (which the batch worker also runs)
 * and the writer — plus the pure predicate the UI can use.
 */

const AGGREGATE_ID = "agg-1";
const SYNTHETIC_ID = "syn-1";
const INDIVIDUAL_ID = "ind-1";

/** Every numeric registry entry: what a blocked compute must cover, in order. */
const NUMERIC_FORMULA_IDS = REGISTRY_FORMULAS.filter((formula) => formula.outputKind === "numeric").map(
  (formula) => formula.formulaId,
);

const MEASUREMENTS: MeasurementRecord = {
  eggWeight: entry(60, "g"),
  eggLength: entry(57, "mm"),
  eggWidth: entry(45, "mm"),
  albumenHeight: entry(8, "mm"),
};

function input(observationType: ComputeDerivedInput["observationType"]): ComputeDerivedInput {
  return {
    projectId: "p1",
    observationId: "o1",
    datasetVersion: 1,
    observationType,
    species: "chicken",
    measurements: MEASUREMENTS,
    computedAt: FIXED_NOW,
    albumenHeightPoints: 1,
  };
}

describe("computeDerived: observation-type gate (A8)", () => {
  it("refuses an aggregate observation with a typed block for every formula", () => {
    const result = computeDerived({ ...input("aggregate"), includeInterpretations: true });

    expect(result.contractBlock?.observationType).toBe("aggregate");
    expect(result.contractBlock?.reason).toBe("aggregate-not-per-egg");
    expect(result.contractBlock?.message).toContain("aggregate observation summarises a group");
    expect(result.evaluations.map((evaluation) => evaluation.formulaId)).toEqual([...NUMERIC_FORMULA_IDS]);
    for (const evaluation of result.evaluations) {
      expect(evaluation.status).toBe("contract-blocked");
      // No number, no unit, no components: a blocked evaluation cannot be read as a value.
      expect("value" in evaluation).toBe(false);
      expect("unit" in evaluation).toBe(false);
    }
    expect(result.derivedValues).toEqual([]);
    expect(result.skipped).toEqual([]);
    expect(result.blocked).toEqual([]);
  });

  it("refuses a synthetic observation with its own reason", () => {
    const result = computeDerived(input("synthetic"));
    expect(result.contractBlock?.reason).toBe("synthetic-not-per-egg");
    expect(result.contractBlock?.observationType).toBe("synthetic");
    expect(result.derivedValues).toEqual([]);
    expect(result.evaluations.every((evaluation) => evaluation.status === "contract-blocked")).toBe(true);
  });

  it("blocks the species-dependent interpretations too, without a label", () => {
    const result = computeDerived({ ...input("aggregate"), includeInterpretations: true });
    expect(result.interpretations.map((outcome) => outcome.formulaId)).toEqual(["EQ-X-001", "EQ-X-002"]);
    for (const outcome of result.interpretations) {
      expect(outcome.status).toBe("contract-blocked");
      expect("bandLabel" in outcome).toBe(false);
      expect("classLabel" in outcome).toBe(false);
    }
  });

  it("refuses before any arithmetic: an impossible input is still a contract block", () => {
    // -5 g would be a domain error on an individual egg; on an aggregate the gate
    // fires first, so the record never reaches a formula body at all.
    const result = computeDerived({
      ...input("aggregate"),
      measurements: { eggWeight: entry(-5, "g"), eggLength: entry(-57, "mm") },
      includeInterpretations: true,
    });
    const statuses = new Set(result.evaluations.map((evaluation) => evaluation.status));
    expect([...statuses]).toEqual(["contract-blocked"]);
    expect(result.interpretations.every((outcome) => outcome.status === "contract-blocked")).toBe(true);
    expect(JSON.stringify(result.derivedValues)).toBe("[]");
  });

  it("leaves an individual observation unchanged", () => {
    const result = computeDerived(input("individual"));
    expect(result.contractBlock).toBeNull();
    const statuses = new Set(result.evaluations.map((evaluation) => evaluation.status));
    expect(statuses.has("contract-blocked")).toBe(false);
    const haugh = result.evaluations.find((evaluation) => evaluation.formulaId === "EQ-F-010");
    expect(haugh?.status).toBe("ok");
    // Registry worked example, W = 60 g, H = 8 mm: the same value
    // engine-internal.test.ts:88 pins for the formula itself.
    if (haugh?.status === "ok") expect(haugh.value).toBeCloseTo(89.41331962054761, 10);
    expect(result.derivedValues.length).toBeGreaterThan(0);
    // One row per persisted outcome and nothing else: a block never becomes a row
    // (`DerivedValue.status` has no `contract-blocked` member at all).
    const persisted = new Set<string>(["ok", "estimate", "missing-input", "domain-error"]);
    expect(result.derivedValues).toHaveLength(
      result.evaluations.filter((evaluation) => persisted.has(evaluation.status)).length,
    );
  });

  it("never persists a contract-blocked evaluation", () => {
    const blocked = formulaContractBlocked(
      "EQ-F-001",
      "aggregate",
      "aggregate-not-per-egg",
      "An aggregate observation summarises a group; it cannot enter per-egg computation.",
    );
    expect(
      toDerivedValue(blocked, {
        projectId: "p1",
        observationId: "o1",
        datasetVersion: 1,
        computedAt: FIXED_NOW,
      }),
    ).toBeNull();
  });

  it("takes the type from the record through engineInputForObservation", () => {
    const record = observation({ id: AGGREGATE_ID, observationType: "aggregate", aggregateSampleSize: 12 });
    const built = engineInputForObservation(record, {
      species: "chicken",
      computedAt: FIXED_NOW,
      albumenHeightPoints: 1,
    });
    expect(built.observationType).toBe("aggregate");
    expect(built.observationId).toBe(AGGREGATE_ID);
    expect(computeDerived(built).derivedValues).toEqual([]);
  });
});

describe("batch worker: the gate travels with the engine (A12 + A8)", () => {
  function workerInput(
    observationId: string,
    observationType: ObservationInput["observationType"],
  ): ObservationInput {
    return { ...input(observationType), observationId };
  }

  function run(observations: readonly ObservationInput[]): {
    messages: BatchComputeMessage[];
    response: ReturnType<typeof runBatchJob>;
  } {
    const messages: BatchComputeMessage[] = [];
    const response = runBatchJob({ jobId: "job-1", observations }, (message) => messages.push(message));
    return { messages, response };
  }

  it("computes only the individual observation in a mixed batch", () => {
    const { response, messages } = run([
      workerInput(INDIVIDUAL_ID, "individual"),
      workerInput(AGGREGATE_ID, "aggregate"),
      workerInput(SYNTHETIC_ID, "synthetic"),
    ]);
    expect(response.status).toBe("complete");
    const results = response.results ?? [];
    expect(results.length).toBeGreaterThan(0);
    expect(new Set(results.map((row) => row.observationId))).toEqual(new Set([INDIVIDUAL_ID]));
    expect(messages.filter((message) => message.type === "progress")).toHaveLength(1);
  });

  it("returns no rows at all for a batch of aggregate and synthetic records", () => {
    const { response } = run([
      workerInput(AGGREGATE_ID, "aggregate"),
      workerInput(SYNTHETIC_ID, "synthetic"),
    ]);
    expect(response.status).toBe("complete");
    expect(response.results).toEqual([]);
  });
});

describe("derived-value storage guard (A8)", () => {
  let handle: FakeIndexedDbHandle;

  beforeEach(async () => {
    handle = installFakeIndexedDb();
    closeEggQualityStorage();
    await initEggQualityStorage();
    await saveProject(project());
    await saveSample(sample({ id: "s1", sampleLabel: "E-001", flockId: null, treatmentId: null }));
    await saveObservation(
      observation({ id: AGGREGATE_ID, observationType: "aggregate", aggregateSampleSize: 12 }),
    );
    await saveObservation(observation({ id: SYNTHETIC_ID, observationType: "synthetic" }));
    await saveObservation(observation({ id: INDIVIDUAL_ID, observationType: "individual" }));
  });

  afterEach(() => {
    closeEggQualityStorage();
    handle.reset();
  });

  function rowsFor(observationId: string): DerivedValue[] {
    return [derivedValue({ id: derivedValueId(observationId, "EQ-F-001", "1.0.0"), observationId })];
  }

  it("stores the three observation types as data", async () => {
    // Storing an aggregate observation is legitimate; only per-egg *computation*
    // on it is forbidden.
    expect((await getObservation(AGGREGATE_ID))?.observationType).toBe("aggregate");
    expect((await getObservation(SYNTHETIC_ID))?.observationType).toBe("synthetic");
  });

  it("refuses to store derived values for an aggregate observation", async () => {
    const failure = await writeDerivedValues(AGGREGATE_ID, rowsFor(AGGREGATE_ID)).catch(
      (error: unknown) => error,
    );
    expect(failure).toBeInstanceOf(DerivedWriteRejectedError);
    const rejection = failure as DerivedWriteRejectedError;
    expect(rejection.code).toBe("observation-not-individual");
    expect(rejection.observationId).toBe(AGGREGATE_ID);
    expect(rejection.observationType).toBe("aggregate");
    expect(rejection.reason).toBe("aggregate-not-per-egg");
    expect(rejection.message).toContain("aggregate observation summarises a group");
    // Nothing was persisted by the aborted transaction.
    expect(handle.rows("derivedValues")).toHaveLength(0);
    expect(await listDerivedValues(AGGREGATE_ID)).toEqual([]);
  });

  it("refuses to store derived values for a synthetic observation", async () => {
    const failure = await writeDerivedValues(SYNTHETIC_ID, rowsFor(SYNTHETIC_ID)).catch(
      (error: unknown) => error,
    );
    expect(failure).toBeInstanceOf(DerivedWriteRejectedError);
    expect((failure as DerivedWriteRejectedError).reason).toBe("synthetic-not-per-egg");
    expect(handle.rows("derivedValues")).toHaveLength(0);
  });

  it("still stores derived values for an individual observation", async () => {
    const written = await writeDerivedValues(INDIVIDUAL_ID, rowsFor(INDIVIDUAL_ID));
    expect(written.written).toHaveLength(1);
    expect(handle.rows("derivedValues")).toHaveLength(1);
    expect((await listDerivedValues(INDIVIDUAL_ID)).map((row) => row.observationId)).toEqual([INDIVIDUAL_ID]);
  });

  it("exposes the same decision as a pure predicate", () => {
    expect(derivedWriteEligibility({ id: "o1", observationType: "individual" })).toEqual({ allowed: true });
    const aggregate = derivedWriteEligibility({ id: AGGREGATE_ID, observationType: "aggregate" });
    expect(aggregate.allowed).toBe(false);
    if (aggregate.allowed) return;
    expect(aggregate.rejection.code).toBe("observation-not-individual");
    expect(aggregate.rejection.reason).toBe("aggregate-not-per-egg");
    expect(aggregate.rejection.observationId).toBe(AGGREGATE_ID);
    const synthetic = derivedWriteEligibility({ id: SYNTHETIC_ID, observationType: "synthetic" });
    expect(synthetic.allowed).toBe(false);
    if (synthetic.allowed) return;
    expect(synthetic.rejection.reason).toBe("synthetic-not-per-egg");
  });
});
