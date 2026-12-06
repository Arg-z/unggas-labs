"use client";

import {
  BATCH_PROGRESS_CHUNK,
  type BatchComputeMessage,
  type BatchComputeRequest,
  type EggBatchComputeResponse,
  type ObservationInput,
} from "./worker-protocol";

/**
 * Main-thread half of the batch-compute worker (acceptance A12).
 *
 * `startBatchCompute` spawns one module worker per job, streams progress back,
 * and resolves a typed response. Three behaviours the UI depends on:
 *
 * 1. **One current job.** Starting a batch supersedes the previous one: the old
 *    worker is terminated and its promise resolves `cancelled`, so a fast second
 *    click cannot leave a stale promise hanging.
 * 2. **Stale results are dropped.** A message whose `jobId` is not the current
 *    job id is ignored, even if it arrives after the worker was terminated.
 * 3. **No clock, no randomness in the id.** Job ids come from a module counter,
 *    so the same sequence of calls produces the same ids in tests.
 *
 * The worker constructor is injectable (`setBatchWorkerFactory`) because the
 * unit tests run in node, where `Worker` does not exist.
 */

export interface BatchProgressEvent {
  readonly jobId: string;
  readonly done: number;
  readonly total: number;
}

export interface BatchComputeOptions {
  readonly onProgress?: (progress: BatchProgressEvent) => void;
  readonly signal?: AbortSignal;
  /**
   * Production callers pass a factory whose body is the literal
   * `new Worker(new URL("../../workers/egg-quality.worker.ts", import.meta.url), { type: "module" })`
   * written in a client module (e.g. src/features/egg-quality/batch-compute.ts).
   * Turbopack only emits a compiled worker chunk when it sees that literal
   * statically in a client module; constructing the URL in this lib file alone
   * made the production build ship the worker source as an inert media asset.
   * When omitted, this module falls back to the same literal expression here.
   */
  readonly createWorker?: () => BatchWorkerLike;
}

export interface BatchComputeHandle {
  readonly jobId: string;
  readonly promise: Promise<EggBatchComputeResponse>;
  cancel(): void;
}

/** The subset of the DOM `Worker` surface this client uses. */
export interface BatchWorkerLike {
  onmessage: ((event: { readonly data: BatchComputeMessage }) => void) | null;
  onerror: ((event: { readonly message?: string }) => void) | null;
  postMessage(message: BatchComputeRequest): void;
  terminate(): void;
}

export type BatchWorkerFactory = (url: URL, options: { readonly type: "module" }) => BatchWorkerLike;

/**
 * Test seam only: `null` means "use the production worker path", which is the
 * literal `new Worker(new URL("../../workers/egg-quality.worker.ts",
 * import.meta.url), { type: "module" })` expression written out in
 * `startBatchCompute`.
 *
 * That literal is not decoration. Next/Turbopack only emits a real worker chunk
 * when it can see the `new Worker(new URL("...", import.meta.url))` pattern
 * statically; spawning through an indirection made the production build copy
 * the worker source into a media asset instead of bundling a worker.
 */
let workerFactory: BatchWorkerFactory | null = null;
let jobCounter = 0;
let currentJobId: string | null = null;
const activeJobs = new Map<string, () => void>();

/**
 * Replaces the worker constructor; returns the previous one so a test can
 * restore it. `null` restores the production worker path.
 */
export function setBatchWorkerFactory(factory: BatchWorkerFactory | null): BatchWorkerFactory | null {
  const previous = workerFactory;
  workerFactory = factory;
  return previous;
}

/** Clears the job counter and any live job. Test seam; not used by the UI. */
export function resetBatchWorkerClient(): void {
  for (const cancel of [...activeJobs.values()]) cancel();
  activeJobs.clear();
  currentJobId = null;
  jobCounter = 0;
  workerFactory = null;
}

function settleJob(
  jobId: string,
  resolve: (response: EggBatchComputeResponse) => void,
  response: EggBatchComputeResponse,
): void {
  activeJobs.delete(jobId);
  if (currentJobId === jobId) currentJobId = null;
  resolve(response);
}

export function startBatchCompute(
  observations: readonly ObservationInput[],
  options: BatchComputeOptions = {},
): BatchComputeHandle {
  jobCounter += 1;
  const jobId = `egg-batch-${jobCounter}`;
  for (const [otherId, cancelOther] of [...activeJobs]) {
    if (otherId !== jobId) cancelOther();
  }
  currentJobId = jobId;

  let settled = false;
  let worker: BatchWorkerLike | null = null;
  let detachSignal = (): void => undefined;
  let resolvePromise: (response: EggBatchComputeResponse) => void = () => undefined;
  const promise = new Promise<EggBatchComputeResponse>((resolve) => {
    resolvePromise = resolve;
  });

  const settle = (response: EggBatchComputeResponse): void => {
    if (settled) return;
    settled = true;
    detachSignal();
    settleJob(jobId, resolvePromise, response);
  };

  const stopWorker = (): void => {
    if (!worker) return;
    try {
      worker.terminate();
    } catch {
      /* the worker already exited; settling below is what the caller observes */
    }
    worker = null;
  };

  const cancel = (): void => {
    if (settled) return;
    stopWorker();
    settle({ jobId, status: "cancelled" });
  };
  activeJobs.set(jobId, cancel);

  if (options.signal?.aborted) {
    settle({ jobId, status: "cancelled" });
    return { jobId, promise, cancel };
  }

  let activeWorker: BatchWorkerLike;
  try {
    if (workerFactory) {
      // Injected factory: unit tests run in node, where `Worker` does not exist.
      activeWorker = workerFactory(new URL("../../workers/egg-quality.worker.ts", import.meta.url), {
        type: "module",
      });
    } else if (options.createWorker) {
      // Production path from client modules: the literal `new Worker(new URL(...))`
      // lives in the caller so the bundler emits a real worker chunk.
      activeWorker = options.createWorker();
    } else {
      if (typeof Worker === "undefined") {
        throw new Error("Web Workers are unavailable here; batch computation needs a browser worker.");
      }
      // The literal pattern Next/Turbopack detects; do not route this through a
      // variable or a helper, or the build stops emitting a worker chunk. The
      // cast only bridges lib.dom's `onmessage(MessageEvent)` signature to the
      // typed payload this client reads; the runtime surface is the same.
      activeWorker = new Worker(new URL("../../workers/egg-quality.worker.ts", import.meta.url), {
        type: "module",
      }) as unknown as BatchWorkerLike;
    }
  } catch (error) {
    settle({
      jobId,
      status: "error",
      error: error instanceof Error ? error.message : "Batch worker could not start.",
    });
    return { jobId, promise, cancel };
  }
  worker = activeWorker;
  activeWorker.onmessage = (event) => {
    const message = event.data;
    if (settled || message.jobId !== jobId || currentJobId !== jobId) return;
    if (message.type === "progress") {
      options.onProgress?.({ jobId, done: message.done, total: message.total });
      return;
    }
    stopWorker();
    if (message.type === "complete") {
      settle({ jobId, status: "complete", results: message.results });
      return;
    }
    settle({ jobId, status: "error", error: message.message });
  };
  activeWorker.onerror = (event) => {
    if (settled || currentJobId !== jobId) return;
    stopWorker();
    settle({
      jobId,
      status: "error",
      error:
        typeof event.message === "string" && event.message.length > 0
          ? event.message
          : "Batch worker crashed.",
    });
  };

  if (options.signal) {
    const signal = options.signal;
    const onAbort = (): void => cancel();
    signal.addEventListener("abort", onAbort, { once: true });
    detachSignal = () => signal.removeEventListener("abort", onAbort);
  }

  const request: BatchComputeRequest = {
    jobId,
    observations: [...observations],
    chunkSize: BATCH_PROGRESS_CHUNK,
  };
  try {
    activeWorker.postMessage(request);
  } catch (error) {
    stopWorker();
    settle({
      jobId,
      status: "error",
      error: error instanceof Error ? error.message : "Batch request could not be posted to the worker.",
    });
  }

  return { jobId, promise, cancel };
}
