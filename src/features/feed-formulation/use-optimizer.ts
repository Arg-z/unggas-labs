"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import type { FormulationInput, Ingredient, RequirementProfile, SolveResult } from "@/lib/nutrition/types";
import type { SensitivityReport } from "@/lib/optimization/sensitivity";
import type { WorkerRequest, WorkerResponse } from "@/workers/optimization.worker";
import { RequestGate } from "@/lib/optimization/request-gate";

interface OptimizerState {
  running: boolean;
  result: SolveResult | null;
  sensitivity: SensitivityReport | null;
  error: string | null;
}

const initial: OptimizerState = { running: false, result: null, sensitivity: null, error: null };

export function useOptimizer() {
  const [state, setState] = useState<OptimizerState>(initial);
  const workerRef = useRef<Worker | null>(null);
  const counter = useRef(0);
  const gate = useRef(new RequestGate()).current;

  const stop = useCallback(() => {
    gate.cancel();
    workerRef.current?.terminate();
    workerRef.current = null;
  }, [gate]);

  const cancel = useCallback(() => {
    stop();
    setState((current) => ({ ...current, running: false, error: "Optimization cancelled." }));
  }, [stop]);

  const invalidate = useCallback(() => {
    stop();
    setState({ running: false, result: null, sensitivity: null, error: null });
  }, [stop]);

  useEffect(() => () => stop(), [stop]);

  const post = useCallback((request: WorkerRequest) => {
    stop();
    setState((current) => ({ ...current, running: true, error: null }));
    gate.start(request.id);
    try {
      const worker = new Worker(new URL("../../workers/optimization.worker.ts", import.meta.url), {
        type: "module",
      });
      workerRef.current = worker;
      worker.onmessage = (event: MessageEvent<WorkerResponse>) => {
        const response = event.data;
        if (!gate.isCurrent(response.id) || workerRef.current !== worker) return;
        stop();
        if (!response.ok) {
          setState({ running: false, result: null, sensitivity: null, error: response.error });
          return;
        }
        setState({
          running: false,
          result: response.action === "solve" ? response.result : response.result.baseline,
          sensitivity: response.action === "sensitivity" ? response.result : null,
          error: null,
        });
      };
      worker.onerror = () => {
        if (workerRef.current !== worker) return;
        stop();
        setState({ running: false, result: null, sensitivity: null, error: "The optimization worker could not start." });
      };
      worker.postMessage(request);
    } catch {
      stop();
      setState({ running: false, result: null, sensitivity: null, error: "Web Workers are unavailable in this browser." });
    }
  }, [gate, stop]);

  const run = useCallback(
    (input: FormulationInput, catalogue: Ingredient[], profile: RequirementProfile | null) => {
      counter.current += 1;
      post({ id: `solve-${counter.current}`, action: "solve", input, catalogue, profile });
    },
    [post],
  );

  const runSensitivity = useCallback(
    (input: FormulationInput, catalogue: Ingredient[], profile: RequirementProfile | null) => {
      counter.current += 1;
      post({ id: `sensitivity-${counter.current}`, action: "sensitivity", input, catalogue, profile });
    },
    [post],
  );

  const reset = useCallback(() => {
    stop();
    setState(initial);
  }, [stop]);

  return { ...state, run, runSensitivity, cancel, invalidate, reset };
}
