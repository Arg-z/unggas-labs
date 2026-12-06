import { runBatchJob } from "@/lib/egg-quality/worker-protocol";
import type { BatchComputeMessage, BatchComputeRequest } from "@/lib/egg-quality/worker-protocol";

/**
 * Batch-compute worker (acceptance A12). The main thread stays interactive
 * while a whole project's derived values are recomputed here.
 *
 * The worker owns no state and no clock: it receives one request, runs the
 * synchronous engine over it in order, reports progress and posts the results.
 * Cancellation is `terminate()` on the client side, so a cancelled batch simply
 * stops; nothing is written from here.
 */

type WorkerScope = {
  onmessage: ((event: MessageEvent<BatchComputeRequest>) => void) | null;
  postMessage: (message: BatchComputeMessage) => void;
};

const scope = self as unknown as WorkerScope;

scope.onmessage = (event) => {
  const request = event.data;
  try {
    runBatchJob(request, (message) => scope.postMessage(message));
  } catch (error) {
    const message = error instanceof Error ? error.message : "Egg-quality batch worker failed.";
    scope.postMessage({ type: "error", jobId: request?.jobId ?? "", message });
  }
};
