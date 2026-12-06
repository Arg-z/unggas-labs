import type { DatasetMetadata, Observation } from "./schema";
import type { TrainRequest, TrainResult } from "./engine";

export interface TrainWorkerRequest {
  id: string;
  observations: Observation[];
  request: TrainRequest;
  dataset: DatasetMetadata;
}

export type TrainWorkerResponse =
  | { id: string; result: TrainResult }
  | { id: string; error: string };
