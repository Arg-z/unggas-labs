import { readFileSync } from "node:fs";
import { afterEach, beforeEach, describe, expect, it as test } from "vitest";
import {
  resetBatchWorkerClient,
  setBatchWorkerFactory,
  startBatchCompute,
  type BatchWorkerLike,
} from "@/lib/egg-quality/worker-client";
import {
  BATCH_PROGRESS_CHUNK,
  type BatchComputeMessage,
  type BatchComputeRequest,
  type ObservationInput,
} from "@/lib/egg-quality/worker-protocol";
import { computeDerived } from "@/lib/egg-quality/engine";
import { FIXED_NOW, entry } from "./fixtures";

/**
 * Worker client tests (A12), with a mock Worker: node has no `Worker`, and the
 * point of these tests is the protocol — job ids, progress routing, stale-result
 * dropping, cancellation — not the browser's threading.
 */

class FakeWorker implements BatchWorkerLike {
  onmessage: ((event: { readonly data: BatchComputeMessage }) => void) | null = null;
  onerror: ((event: { readonly message?: string }) => void) | null = null;
  readonly posted: BatchComputeRequest[] = [];
  terminated = false;

  postMessage(message: BatchComputeRequest): void {
    this.posted.push(message);
  }

  terminate(): void {
    this.terminated = true;
  }

  emit(message: BatchComputeMessage): void {
    this.onmessage?.({ data: message });
  }

  fail(message?: string): void {
    this.onerror?.({ message });
  }
}

function observe(observationId: string): ObservationInput {
  return {
    projectId: "p1",
    observationId,
    datasetVersion: 1,
    species: "chicken",
    observationType: "individual",
    measurements: { eggWeight: entry(60, "g"), eggLength: entry(57, "mm"), eggWidth: entry(45, "mm") },
    computedAt: FIXED_NOW,
  };
}

interface Harness {
  readonly created: FakeWorker[];
  readonly restore: () => void;
}

let harness: Harness;

function installFactory(behaviour?: (worker: FakeWorker) => void): Harness {
  const created: FakeWorker[] = [];
  const previous = setBatchWorkerFactory(() => {
    const worker = new FakeWorker();
    created.push(worker);
    behaviour?.(worker);
    return worker;
  });
  return { created, restore: () => setBatchWorkerFactory(previous) };
}

beforeEach(() => {
  resetBatchWorkerClient();
  harness = installFactory();
});

afterEach(() => {
  harness.restore();
  resetBatchWorkerClient();
});

describe("startBatchCompute", () => {
  test("posts one request carrying the job id, the inputs and the chunk size", () => {
    const handle = startBatchCompute([observe("o1"), observe("o2")]);
    expect(harness.created).toHaveLength(1);
    const posted = harness.created[0]?.posted[0];
    expect(posted?.jobId).toBe(handle.jobId);
    expect(posted?.observations.map((observation) => observation.observationId)).toEqual(["o1", "o2"]);
    expect(posted?.chunkSize).toBe(BATCH_PROGRESS_CHUNK);
    expect(handle.jobId).toBe("egg-batch-1");
  });

  test("forwards progress for the current job and drops any other job id", () => {
    const progress: { jobId: string; done: number; total: number }[] = [];
    const handle = startBatchCompute([observe("o1")], { onProgress: (event) => progress.push(event) });
    const worker = harness.created[0];
    if (!worker) throw new Error("No worker was created.");
    worker.emit({ type: "progress", jobId: "someone-else", done: 1, total: 4 });
    worker.emit({ type: "progress", jobId: handle.jobId, done: 1, total: 2 });
    worker.emit({ type: "progress", jobId: handle.jobId, done: 2, total: 2 });
    expect(progress).toEqual([
      { jobId: handle.jobId, done: 1, total: 2 },
      { jobId: handle.jobId, done: 2, total: 2 },
    ]);
  });

  test("resolves results identical to the synchronous engine", async () => {
    const observations = [observe("o1"), observe("o2")];
    const handle = startBatchCompute(observations);
    const worker = harness.created[0];
    if (!worker) throw new Error("No worker was created.");
    const synchronous = observations.flatMap((observation) => computeDerived(observation).derivedValues);
    worker.emit({ type: "complete", jobId: handle.jobId, results: synchronous });
    const response = await handle.promise;
    expect(response.status).toBe("complete");
    expect(JSON.stringify(response.results)).toBe(JSON.stringify(synchronous));
    expect(worker.terminated).toBe(true);
  });

  test("resolves an error when the worker reports one", async () => {
    const handle = startBatchCompute([observe("o1")]);
    const worker = harness.created[0];
    if (!worker) throw new Error("No worker was created.");
    worker.emit({ type: "error", jobId: handle.jobId, message: "boom" });
    await expect(handle.promise).resolves.toEqual({ jobId: handle.jobId, status: "error", error: "boom" });
  });

  test("resolves an error when the worker crashes", async () => {
    const handle = startBatchCompute([observe("o1")]);
    harness.created[0]?.fail("worker crashed");
    await expect(handle.promise).resolves.toEqual({
      jobId: handle.jobId,
      status: "error",
      error: "worker crashed",
    });
    harness.created[0]?.fail();
    expect(harness.created[0]?.terminated).toBe(true);
  });

  test("cancel terminates the worker and ignores later messages", async () => {
    const handle = startBatchCompute([observe("o1")]);
    const worker = harness.created[0];
    if (!worker) throw new Error("No worker was created.");
    handle.cancel();
    expect(worker.terminated).toBe(true);
    await expect(handle.promise).resolves.toEqual({ jobId: handle.jobId, status: "cancelled" });
    worker.emit({ type: "complete", jobId: handle.jobId, results: [] });
    await expect(handle.promise).resolves.toEqual({ jobId: handle.jobId, status: "cancelled" });
  });

  test("a second batch supersedes the first and its late results are dropped", async () => {
    const first = startBatchCompute([observe("o1")]);
    const firstWorker = harness.created[0];
    const second = startBatchCompute([observe("o2")]);
    const secondWorker = harness.created[1];
    if (!firstWorker || !secondWorker) throw new Error("Both workers were expected.");
    await expect(first.promise).resolves.toEqual({ jobId: first.jobId, status: "cancelled" });
    expect(firstWorker.terminated).toBe(true);
    expect(second.jobId).not.toBe(first.jobId);

    firstWorker.emit({ type: "complete", jobId: first.jobId, results: [] });
    secondWorker.emit({ type: "complete", jobId: second.jobId, results: [] });
    await expect(second.promise).resolves.toEqual({ jobId: second.jobId, status: "complete", results: [] });
  });

  test("an aborted signal cancels the batch", async () => {
    const controller = new AbortController();
    const handle = startBatchCompute([observe("o1")], { signal: controller.signal });
    controller.abort();
    await expect(handle.promise).resolves.toEqual({ jobId: handle.jobId, status: "cancelled" });
    expect(harness.created[0]?.terminated).toBe(true);
  });

  test("an already-aborted signal never starts a worker", async () => {
    const controller = new AbortController();
    controller.abort();
    const handle = startBatchCompute([observe("o1")], { signal: controller.signal });
    expect(harness.created).toHaveLength(0);
    await expect(handle.promise).resolves.toEqual({ jobId: handle.jobId, status: "cancelled" });
  });

  test("a worker that cannot start resolves a typed error", async () => {
    setBatchWorkerFactory(() => {
      throw new Error("no workers here");
    });
    const handle = startBatchCompute([observe("o1")]);
    await expect(handle.promise).resolves.toEqual({
      jobId: handle.jobId,
      status: "error",
      error: "no workers here",
    });
  });

  test("spawns the production worker with the literal pattern Next bundles (A12)", () => {
    // A `new Worker(new URL("...", import.meta.url), { type: "module" })` written
    // as a literal expression is what makes Next/Turbopack emit a worker chunk
    // instead of copying the worker source into a media asset. A refactor that
    // routes this through a variable or a helper silently breaks the build.
    const source = readFileSync(
      new URL("../../src/lib/egg-quality/worker-client.ts", import.meta.url),
      "utf8",
    );
    // Strip comments first: the docstring quotes the pattern, and a comment must
    // never be able to satisfy this check.
    const code = source.replace(/\/\*[\s\S]*?\*\//g, "").replace(/^\s*\/\/.*$/gm, "");
    expect(code).toMatch(
      /=\s*new Worker\(\s*new URL\("\.\.\/\.\.\/workers\/egg-quality\.worker\.ts",\s*import\.meta\.url\)\s*,\s*\{\s*type:\s*"module",?\s*\}\)/,
    );
  });

  test.skipIf(typeof Worker !== "undefined")(
    "reports a typed error when the production path has no Worker",
    async () => {
      setBatchWorkerFactory(null);
      const handle = startBatchCompute([observe("o1")]);
      await expect(handle.promise).resolves.toEqual({
        jobId: handle.jobId,
        status: "error",
        error: "Web Workers are unavailable here; batch computation needs a browser worker.",
      });
      expect(harness.created).toHaveLength(0);
    },
  );

  test("job ids come from a counter, so they are stable across runs", () => {
    startBatchCompute([observe("o1")]);
    const second = startBatchCompute([observe("o2")]);
    expect(second.jobId).toBe("egg-batch-2");
  });
});
