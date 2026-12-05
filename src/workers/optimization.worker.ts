import type { FormulationInput, Ingredient, RequirementProfile, SolveResult } from "@/lib/nutrition/types";
import { solveFormulation } from "@/lib/optimization/solver";
import { runSensitivity, type SensitivityReport } from "@/lib/optimization/sensitivity";
import { inspectWorkerPayload } from "@/lib/nutrition/validation-v2";

export type WorkerRequest =
  | { id: string; action: "solve"; input: FormulationInput; catalogue: Ingredient[]; profile: RequirementProfile | null }
  | { id: string; action: "sensitivity"; input: FormulationInput; catalogue: Ingredient[]; profile: RequirementProfile | null };

export type WorkerResponse =
  | { id: string; ok: true; action: "solve"; result: SolveResult }
  | { id: string; ok: true; action: "sensitivity"; result: SensitivityReport }
  | { id: string; ok: false; error: string };

const ctx = self as unknown as {
  onmessage: ((event: MessageEvent<WorkerRequest>) => void) | null;
  postMessage: (data: WorkerResponse) => void;
};

ctx.onmessage = async (event: MessageEvent<WorkerRequest>) => {
  const request = event.data;
  try {
    const invalid = inspectWorkerPayload(request);
    if (invalid) {
      ctx.postMessage({ id: request.id, ok: false, error: invalid } as WorkerResponse);
      return;
    }
    const result =
      request.action === "solve"
        ? await solveFormulation(request.input, request.catalogue, request.profile)
        : await runSensitivity(request.input, request.catalogue, request.profile);
    ctx.postMessage({ id: request.id, ok: true, action: request.action, result } as WorkerResponse);
  } catch (error) {
    ctx.postMessage({
      id: request.id,
      ok: false,
      error: error instanceof Error ? error.message : "The optimization worker failed.",
    });
  }
};
