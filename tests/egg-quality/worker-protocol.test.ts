import { describe, expect, it } from "vitest";
import {
  BATCH_PROGRESS_CHUNK,
  runBatchJob,
  type BatchComputeMessage,
  type BatchComputeRequest,
  type ObservationInput,
} from "@/lib/egg-quality/worker-protocol";
import { computeDerived } from "@/lib/egg-quality/engine";
import type { MeasurementRecord } from "@/lib/egg-quality/schema";
import { FIXED_NOW, entry } from "./fixtures";

/**
 * Worker protocol tests (A12). The worker file itself is a ten-line adapter over
 * `runBatchJob`; what matters is that the loop produces the same values as the
 * synchronous engine and that progress, completion and failure are typed.
 */

function input(
  observationId: string,
  measurements: MeasurementRecord = measurementsFor(60),
): ObservationInput {
  return {
    projectId: "p1",
    observationId,
    datasetVersion: 2,
    species: "chicken",
    observationType: "individual",
    measurements,
    computedAt: FIXED_NOW,
    albumenHeightPoints: 3,
  };
}

function measurementsFor(weight: number): MeasurementRecord {
  return {
    eggWeight: entry(weight, "g"),
    eggLength: entry(57, "mm"),
    eggWidth: entry(45, "mm"),
    albumenHeight: entry(8, "mm"),
  };
}

function collector(): {
  readonly messages: BatchComputeMessage[];
  readonly post: (message: BatchComputeMessage) => void;
} {
  const messages: BatchComputeMessage[] = [];
  return { messages, post: (message) => messages.push(message) };
}

function request(
  observations: readonly ObservationInput[],
  overrides: Partial<BatchComputeRequest> = {},
): BatchComputeRequest {
  return { jobId: "job-1", observations, ...overrides };
}

describe("batch worker protocol", () => {
  it("returns exactly the synchronous engine results, in input order", () => {
    const observations = [input("o1", measurementsFor(60)), input("o2", measurementsFor(50)), input("o3")];
    const sink = collector();
    const response = runBatchJob(request(observations), sink.post);

    const synchronous = observations.flatMap((observation) => computeDerived(observation).derivedValues);
    expect(response.status).toBe("complete");
    expect(response.jobId).toBe("job-1");
    expect(JSON.stringify(response.results)).toBe(JSON.stringify(synchronous));
    expect(response.results?.length).toBeGreaterThan(0);
    // Every persisted row belongs to one of the supplied observations, in order.
    const ids = new Set(response.results?.map((value) => value.observationId));
    expect([...ids].sort()).toEqual(["o1", "o2", "o3"]);
  });

  it("posts progress once per chunk and a final complete message", () => {
    const sink = collector();
    const response = runBatchJob(
      request([input("o1"), input("o2"), input("o3"), input("o4"), input("o5")], { chunkSize: 2 }),
      sink.post,
    );
    const progress = sink.messages.filter((message) => message.type === "progress");
    expect(progress.map((message) => (message.type === "progress" ? message.done : 0))).toEqual([2, 4, 5]);
    expect(sink.messages.at(-1)?.type).toBe("complete");
    expect(response.status).toBe("complete");
  });

  it("uses the fixed default chunk size", () => {
    const sink = collector();
    const observations = Array.from({ length: BATCH_PROGRESS_CHUNK + 1 }, (_, index) =>
      input(`o${index + 1}`),
    );
    runBatchJob(request(observations), sink.post);
    const progress = sink.messages.filter((message) => message.type === "progress");
    expect(progress).toHaveLength(2);
    expect(progress[0]?.type === "progress" ? progress[0].done : 0).toBe(BATCH_PROGRESS_CHUNK);
  });

  it("completes an empty batch without a progress message", () => {
    const sink = collector();
    const response = runBatchJob(request([]), sink.post);
    expect(response).toEqual({ jobId: "job-1", status: "complete", results: [] });
    expect(sink.messages.map((message) => message.type)).toEqual(["complete"]);
  });

  it("refuses an empty job id with a typed error", () => {
    const sink = collector();
    const response = runBatchJob(request([input("o1")], { jobId: "   " }), sink.post);
    expect(response.status).toBe("error");
    expect(response.error).toContain("job id");
    expect(sink.messages[0]?.type).toBe("error");
  });

  it("reports an engine failure as an error message instead of throwing", () => {
    const sink = collector();
    const broken = { ...input("o1"), measurements: null } as unknown as ObservationInput;
    const response = runBatchJob(request([broken]), sink.post);
    expect(response.status).toBe("error");
    expect(response.error?.length).toBeGreaterThan(0);
    expect(sink.messages.at(-1)?.type).toBe("error");
  });

  it("is deterministic: the same request produces identical messages", () => {
    const observations = [input("o1"), input("o2")];
    const first = collector();
    const second = collector();
    runBatchJob(request(observations), first.post);
    runBatchJob(request(observations), second.post);
    expect(JSON.stringify(first.messages)).toBe(JSON.stringify(second.messages));
  });
});
