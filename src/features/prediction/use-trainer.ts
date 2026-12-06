"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import type { DatasetMetadata, Observation } from "@/lib/prediction/schema";
import type { TrainRequest, TrainResult } from "@/lib/prediction/engine";
import type { TrainWorkerRequest, TrainWorkerResponse } from "@/lib/prediction/worker-types";

export type TrainerStatus = "idle" | "training" | "completed" | "failed" | "cancelled";

export interface TrainerState {
  status: TrainerStatus;
  result: TrainResult | null;
  error: string | null;
}

export function usePredictionTrainer() {
  const workerRef = useRef<Worker | null>(null);
  const requestRef = useRef(0);
  const [state, setState] = useState<TrainerState>({ status: "idle", result: null, error: null });

  const stop = useCallback(() => {
    workerRef.current?.terminate();
    workerRef.current = null;
    requestRef.current += 1;
  }, []);

  const cancel = useCallback(() => {
    stop();
    setState({ status: "cancelled", result: null, error: "Training cancelled." });
  }, [stop]);

  const train = useCallback((observations: Observation[], request: TrainRequest, dataset: DatasetMetadata) => {
    stop();
    const id = `train-${Date.now()}-${requestRef.current + 1}`;
    const worker = new Worker(new URL("../../workers/prediction.worker.ts", import.meta.url), { type: "module" });
    workerRef.current = worker;
    requestRef.current += 1;
    const requestId = requestRef.current;
    setState({ status: "training", result: null, error: null });
    return new Promise<TrainResult>((resolve) => {
      worker.onmessage = (event: MessageEvent<TrainWorkerResponse>) => {
        if (requestId !== requestRef.current) return;
        worker.terminate();
        if (workerRef.current === worker) workerRef.current = null;
        if ("error" in event.data) {
          setState({ status: "failed", result: null, error: event.data.error });
          resolve({ status: "failed", message: event.data.error, diagnostics: [], durationMs: 0 });
          return;
        }
        if (event.data.result.status === "completed") {
          setState({ status: "completed", result: event.data.result, error: null });
        } else {
          setState({ status: "failed", result: event.data.result, error: event.data.result.message });
        }
        resolve(event.data.result);
      };
      worker.onerror = (event) => {
        if (requestId !== requestRef.current) return;
        worker.terminate();
        if (workerRef.current === worker) workerRef.current = null;
        const message = event.message || "Prediction worker crashed.";
        setState({ status: "failed", result: null, error: message });
        resolve({ status: "failed", message, diagnostics: [], durationMs: 0 });
      };
      const message: TrainWorkerRequest = { id, observations, request, dataset };
      worker.postMessage(message);
    });
  }, [stop]);

  useEffect(() => () => stop(), [stop]);

  return { ...state, train, cancel };
}
