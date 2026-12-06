import { computeDerived, type ComputeDerivedInput } from "./engine";
import type { DerivedValue } from "./schema";

/**
 * Message protocol for the batch-compute worker (acceptance A12).
 *
 * The worker runs the same `computeDerived` the main thread runs, one
 * observation at a time, in input order. That is the whole determinism
 * argument: the results are the synchronous results because it *is* the
 * synchronous function, and the tests compare the two paths byte for byte.
 *
 * This module is pure and DOM-free so the protocol can be tested without a
 * Worker: `runBatchJob` takes a `post` sink and does the loop, the worker file
 * is a thin adapter over `self.postMessage`.
 */

/** Exactly what the engine needs for one observation; no storage access, no clock of its own. */
export type ObservationInput = ComputeDerivedInput;

/** Progress reporting granularity. Fixed so a progress sequence is reproducible. */
export const BATCH_PROGRESS_CHUNK = 25;

export interface BatchProgress {
  readonly jobId: string;
  readonly done: number;
  readonly total: number;
}

export interface BatchComputeRequest {
  readonly jobId: string;
  readonly observations: readonly ObservationInput[];
  /** Overrides BATCH_PROGRESS_CHUNK; clamped to >= 1. */
  readonly chunkSize?: number;
}

export type BatchComputeMessage =
  | { readonly type: "progress"; readonly jobId: string; readonly done: number; readonly total: number }
  | { readonly type: "complete"; readonly jobId: string; readonly results: DerivedValue[] }
  | { readonly type: "error"; readonly jobId: string; readonly message: string };

/**
 * The response the client resolves with. Pinned shape: the frontend codes
 * against this, including the mutable `results` array type.
 */
export interface EggBatchComputeResponse {
  jobId: string;
  status: "complete" | "cancelled" | "error";
  results?: DerivedValue[];
  error?: string;
}

/**
 * Runs one batch and posts progress, complete or error messages as it goes.
 * Pure with respect to the outside world: the caller owns the sink and the
 * job id, so the same request always produces the same messages and results.
 *
 * The worker holds no gate of its own on purpose: it calls `computeDerived`, so
 * the observation-type contract (A8) is enforced once, in the engine, for the
 * main thread and the worker alike. An `aggregate` or `synthetic` input therefore
 * contributes no derived rows to `results` — never a group mean turned into a
 * per-egg value.
 */
export function runBatchJob(
  request: BatchComputeRequest,
  post: (message: BatchComputeMessage) => void,
): EggBatchComputeResponse {
  const jobId = request.jobId;
  if (typeof jobId !== "string" || jobId.trim().length === 0) {
    const message = "A batch job needs a non-empty job id.";
    post({ type: "error", jobId: typeof jobId === "string" ? jobId : "", message });
    return { jobId: typeof jobId === "string" ? jobId : "", status: "error", error: message };
  }

  const total = request.observations.length;
  const requestedChunk = request.chunkSize ?? BATCH_PROGRESS_CHUNK;
  const chunkSize = Number.isFinite(requestedChunk)
    ? Math.max(1, Math.floor(requestedChunk))
    : BATCH_PROGRESS_CHUNK;
  const results: DerivedValue[] = [];

  try {
    for (let index = 0; index < total; index += 1) {
      const observation = request.observations[index];
      const computed = computeDerived(observation);
      results.push(...computed.derivedValues);
      const done = index + 1;
      if (done % chunkSize === 0 || done === total) {
        post({ type: "progress", jobId, done, total });
      }
    }
    post({ type: "complete", jobId, results });
    return { jobId, status: "complete", results };
  } catch (error) {
    const message = error instanceof Error ? error.message : "Batch computation failed.";
    post({ type: "error", jobId, message });
    return { jobId, status: "error", error: message };
  }
}
