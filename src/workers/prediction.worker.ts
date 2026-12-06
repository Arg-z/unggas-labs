import { trainPredictionModel } from "@/lib/prediction/engine";
import type { TrainWorkerRequest, TrainWorkerResponse } from "@/lib/prediction/worker-types";

type WorkerScope = {
  onmessage: ((event: MessageEvent<TrainWorkerRequest>) => void) | null;
  postMessage: (message: TrainWorkerResponse) => void;
};

const scope = self as unknown as WorkerScope;

scope.onmessage = (event) => {
  void (async () => {
    const { id, observations, request, dataset } = event.data;
    try {
      const result = await trainPredictionModel(observations, request, dataset);
      scope.postMessage({ id, result });
    } catch (error) {
      scope.postMessage({ id, error: error instanceof Error ? error.message : "Prediction worker failed." });
    }
  })();
};
