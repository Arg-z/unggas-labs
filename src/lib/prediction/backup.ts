import { z } from "zod";
import { assertSafeJson, sha256Hex } from "./import";
import { datasetMetadataSchema, datasetVersionSchema, modelArtifactSchema, observationSchema } from "./schema";
import { exportPredictionData, restorePredictionData, type PredictionBackupData } from "./db";

const storedVersionSchema = datasetVersionSchema.extend({ key: z.string().min(1) });
const storedObservationSchema = observationSchema.extend({ key: z.string().min(1), datasetKey: z.string().min(1) });
const storedModelSchema = modelArtifactSchema.extend({ key: z.string().min(1) });
const importRecordSchema = z.object({
  importId: z.string().min(1), datasetId: z.string().min(1), version: z.number().int().positive(), createdAt: z.string(),
  format: z.enum(["csv", "json", "manual"]), fileName: z.string().nullable(), rowCount: z.number().int().nonnegative(),
  errorCount: z.number().int().nonnegative(), warningCount: z.number().int().nonnegative(),
});
const auditSchema = z.object({ datasetKey: z.string().min(1), datasetId: z.string().min(1), version: z.number().int().positive(), createdAt: z.string(), observationCount: z.number() }).loose();
const predictionSchema = z.object({
  id: z.string().min(1), modelId: z.string().min(1), modelVersion: z.string().min(1), datasetId: z.string().min(1),
  datasetVersion: z.number().int().positive(), targetId: z.string().min(1), input: z.record(z.string(), z.union([z.number(), z.string(), z.null()])),
  value: z.number(), interval: z.tuple([z.number(), z.number()]).nullable(), extrapolation: z.boolean(), createdAt: z.string(),
});

export interface PredictionBackup {
  schemaVersion: "1.0.0";
  app: "unggaslabs-prediction";
  createdAt: string;
  data: PredictionBackupData;
  contentHash: string;
}

export async function createPredictionBackup(): Promise<PredictionBackup> {
  const data = await exportPredictionData();
  return {
    schemaVersion: "1.0.0",
    app: "unggaslabs-prediction",
    createdAt: new Date().toISOString(),
    data,
    contentHash: await sha256Hex(JSON.stringify(data)),
  };
}

export async function parsePredictionBackup(text: string): Promise<PredictionBackup> {
  let parsed: unknown;
  try { parsed = JSON.parse(text); } catch { throw new Error("Backup JSON is malformed."); }
  assertSafeJson(parsed);
  if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) throw new Error("Backup root must be an object.");
  const root = parsed as Record<string, unknown>;
  if (root.schemaVersion !== "1.0.0" || root.app !== "unggaslabs-prediction") throw new Error("Unsupported backup schema or application.");
  if (typeof root.contentHash !== "string" || typeof root.createdAt !== "string") throw new Error("Backup metadata is incomplete.");
  const data = root.data as PredictionBackupData | undefined;
  if (!data || typeof data !== "object") throw new Error("Backup data is missing.");
  for (const key of ["datasets", "versions", "observations", "audits", "imports", "models", "predictions"] as const) {
    if (!Array.isArray(data[key])) throw new Error(`Backup store is missing: ${key}.`);
  }
  data.datasets.forEach((item) => datasetMetadataSchema.parse(item));
  data.versions.forEach((item) => storedVersionSchema.parse(item));
  data.observations.forEach((item) => storedObservationSchema.parse(item));
  data.models.forEach((item) => storedModelSchema.parse(item));
  data.imports.forEach((item) => importRecordSchema.parse(item));
  data.audits.forEach((item) => auditSchema.parse(item));
  data.predictions.forEach((item) => predictionSchema.parse(item));
  const expected = await sha256Hex(JSON.stringify(data));
  if (expected !== root.contentHash) throw new Error("Backup content hash does not match the payload.");
  return { schemaVersion: "1.0.0", app: "unggaslabs-prediction", createdAt: root.createdAt, data, contentHash: root.contentHash };
}

export async function restorePredictionBackup(text: string): Promise<PredictionBackup> {
  const backup = await parsePredictionBackup(text);
  await restorePredictionData(backup.data);
  return backup;
}
