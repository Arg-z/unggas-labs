"use client";

import { computeDerived, type ComputeDerivedInput, type ContractBlock } from "@/lib/egg-quality/engine";
import { partitionForPerEggStatistics } from "@/lib/egg-quality/observation-contract";
import type { DerivedValue, EggSample, Observation } from "@/lib/egg-quality/schema";
import {
  startBatchCompute,
  type BatchComputeHandle,
  type BatchProgressEvent,
  type BatchWorkerLike,
} from "@/lib/egg-quality/worker-client";

/**
 * Batch recompute bridge (acceptance A12).
 *
 * The worker runs `computeDerived` itself, so a batch row and a
 * single-observation row are the same function's output; this module only builds
 * the per-observation inputs, groups the rows back by observation and provides
 * the fallback.
 *
 * Fallback rule: if the worker cannot start (no `Worker` in this environment, a
 * module-resolution failure, a crashed worker) the synchronous engine path runs
 * instead and the caller is told which path produced the numbers. A silent
 * switch would hide that the interface is doing main-thread work.
 *
 * Every outcome carries the job token the caller compares, including the
 * fallback: a stale run is identified by its token, not by the status.
 *
 * Observation-type refusals (A8) travel beside the rows. The worker returns
 * persistable rows only, so a refused observation contributes no row and would
 * otherwise be indistinguishable from one that had nothing to compute; the
 * refusal is therefore carried as a typed `ContractBlock` per observation. It is
 * read from the engine's own `contractBlock` on the synchronous path, and from
 * `partitionForPerEggStatistics` — the same `perEggEligibility` the engine calls
 * — on the worker path, so the UI never re-states the rule or its wording.
 */

export interface SeriesComputation {
  readonly jobId: string;
  /**
   * `fallback` means the worker was unavailable and the synchronous engine ran
   * instead. `complete` means the worker answered.
   */
  readonly status: "complete" | "cancelled" | "error" | "fallback";
  readonly resultsByObservation: ReadonlyMap<string, readonly DerivedValue[]>;
  /** Observations the observation-type contract refused, by observation id. */
  readonly contractBlocks: ReadonlyMap<string, ContractBlock>;
  readonly rowCount: number;
  readonly message: string | null;
}

export interface SeriesComputeOptions {
  readonly observations: readonly Observation[];
  readonly samples: ReadonlyMap<string, EggSample>;
  readonly electOutsideScope?: boolean;
  readonly onProgress?: (progress: BatchProgressEvent) => void;
}

export interface SeriesComputeHandle {
  readonly jobId: string;
  readonly promise: Promise<SeriesComputation>;
  cancel(): void;
}

/** The engine input for one observation, from the record and its sample. */
export function observationInput(
  observation: Observation,
  sample: EggSample | undefined,
  electOutsideScope: boolean,
): ComputeDerivedInput {
  return {
    projectId: observation.projectId,
    observationId: observation.id,
    datasetVersion: observation.datasetVersion,
    species: sample?.species ?? "chicken",
    observationType: observation.observationType,
    measurements: observation.measurements,
    computedAt: observation.createdAt,
    albumenHeightPoints: sample?.protocol.albumenHeightPoints ?? null,
    electOutsideScope,
    includeInterpretations: false,
  };
}

/**
 * Refusals for a set of inputs, in the engine's own words.
 *
 * Used on the worker path, where only rows come back. `partitionForPerEggStatistics`
 * calls the same `perEggEligibility` the engine gate calls, so this is the
 * engine's answer obtained one call earlier, not a second rule.
 */
function contractBlocksFor(observations: readonly Observation[]): Map<string, ContractBlock> {
  const blocks = new Map<string, ContractBlock>();
  for (const rejection of partitionForPerEggStatistics(observations).excluded) {
    blocks.set(rejection.id, {
      observationType: rejection.observationType,
      reason: rejection.reason,
      message: rejection.message,
    });
  }
  return blocks;
}

function groupByObservation(results: readonly DerivedValue[]): Map<string, DerivedValue[]> {
  const grouped = new Map<string, DerivedValue[]>();
  for (const value of results) {
    const existing = grouped.get(value.observationId);
    if (existing) existing.push(value);
    else grouped.set(value.observationId, [value]);
  }
  return grouped;
}

/**
 * Runs the batch off the main thread and resolves one typed outcome.
 *
 * Cancellation is the worker client's job: it terminates the worker and
 * resolves `cancelled`, so no partly-computed result can reach the view.
 */
export function startSeriesCompute(options: SeriesComputeOptions): SeriesComputeHandle {
  const electOutsideScope = options.electOutsideScope ?? false;
  const inputs = options.observations.map((observation) =>
    observationInput(observation, options.samples.get(observation.sampleId), electOutsideScope),
  );

  let started: BatchComputeHandle;
  try {
    started = startBatchCompute(inputs, {
      onProgress: options.onProgress,
      // The literal `new Worker(new URL(...))` must live in this client module:
      // Turbopack only emits a compiled worker chunk when it sees the pattern
      // statically here. Routing it through a lib helper shipped the worker
      // source as an inert media asset in production builds (A12 defect).
      createWorker: () =>
        new Worker(new URL("../../workers/egg-quality.worker.ts", import.meta.url), {
          type: "module",
        }) as unknown as BatchWorkerLike,
    });
  } catch (error) {
    const reason = error instanceof Error ? error.message : "The batch worker could not start.";
    return {
      jobId: "sync",
      promise: Promise.resolve(runSynchronous(options, reason, "sync")),
      cancel: () => undefined,
    };
  }

  const jobId = started.jobId;
  const promise = started.promise
    .then((response): SeriesComputation => {
      if (response.status === "complete") {
        const results = response.results ?? [];
        return {
          jobId,
          status: "complete",
          resultsByObservation: groupByObservation(results),
          contractBlocks: contractBlocksFor(options.observations),
          rowCount: results.length,
          message: null,
        };
      }
      if (response.status === "cancelled") {
        return {
          jobId,
          status: "cancelled",
          resultsByObservation: new Map<string, readonly DerivedValue[]>(),
          contractBlocks: new Map<string, ContractBlock>(),
          rowCount: 0,
          message: null,
        };
      }
      return runSynchronous(options, response.error ?? "The batch worker failed.", jobId);
    })
    .catch((error: unknown): SeriesComputation =>
      runSynchronous(options, error instanceof Error ? error.message : "The batch worker failed.", jobId),
    );

  return { jobId, promise, cancel: () => started.cancel() };
}

/** The synchronous engine path, reported as `fallback` so the view can say so. */
function runSynchronous(
  options: SeriesComputeOptions,
  reason: string,
  jobId: string,
): SeriesComputation {
  const electOutsideScope = options.electOutsideScope ?? false;
  const results: DerivedValue[] = [];
  const blocks = new Map<string, ContractBlock>();
  try {
    for (const observation of options.observations) {
      const computed = computeDerived(
        observationInput(observation, options.samples.get(observation.sampleId), electOutsideScope),
      );
      results.push(...computed.derivedValues);
      if (computed.contractBlock) blocks.set(observation.id, computed.contractBlock);
    }
  } catch (error) {
    return {
      jobId,
      status: "error",
      resultsByObservation: new Map<string, readonly DerivedValue[]>(),
      contractBlocks: new Map<string, ContractBlock>(),
      rowCount: 0,
      message: error instanceof Error ? error.message : reason,
    };
  }
  return {
    jobId,
    status: "fallback",
    resultsByObservation: groupByObservation(results),
    contractBlocks: blocks,
    rowCount: results.length,
    message: reason,
  };
}
