import type { DatasetAudit } from "./audit";
import { datasetMetadataSchema, type DatasetMetadata, type DatasetVersion, type ModelArtifact, type Observation } from "./schema";
import { auditObservations } from "./audit";

const DB_NAME = "unggaslabs-prediction";
const DB_VERSION = 2;

export interface StoredDatasetVersion extends DatasetVersion {
  key: string;
}

export interface StoredObservation extends Observation {
  key: string;
  datasetKey: string;
}

export interface ImportRecord {
  importId: string;
  datasetId: string;
  version: number;
  createdAt: string;
  format: "csv" | "json" | "manual";
  fileName: string | null;
  rowCount: number;
  errorCount: number;
  warningCount: number;
}

export interface StoredAudit extends DatasetAudit {
  datasetKey: string;
  datasetId: string;
  version: number;
  createdAt: string;
}

export interface DatasetBundle {
  metadata: DatasetMetadata;
  version: StoredDatasetVersion;
  observations: StoredObservation[];
  audit: StoredAudit;
  importRecord: ImportRecord;
}

export interface DatasetExport {
  schemaVersion: "1.0.0";
  dataset: DatasetMetadata;
  version: StoredDatasetVersion;
  observations: Observation[];
  audit: DatasetAudit;
}

let dbPromise: Promise<IDBDatabase> | null = null;

function openDb(): Promise<IDBDatabase> {
  if (typeof indexedDB === "undefined") return Promise.reject(new Error("IndexedDB is unavailable in this environment."));
  if (dbPromise) return dbPromise;
  dbPromise = new Promise((resolve, reject) => {
    const request = indexedDB.open(DB_NAME, DB_VERSION);
    request.onerror = () => { dbPromise = null; reject(request.error ?? new Error("Prediction storage could not open.")); };
    request.onblocked = () => { dbPromise = null; reject(new Error("Prediction storage upgrade is blocked by another open tab.")); };
    request.onupgradeneeded = () => {
      const db = request.result;
      const transaction = request.transaction;
      if (!transaction) return;
      const create = (name: string, keyPath: string) => db.objectStoreNames.contains(name) ? transaction.objectStore(name) : db.createObjectStore(name, { keyPath });
      const datasets = create("datasets", "datasetId");
      datasets.createIndex("updatedAt", "updatedAt");
      datasets.createIndex("name", "name");
      const versions = create("datasetVersions", "key");
      versions.createIndex("datasetId", "datasetId");
      versions.createIndex("datasetKey", "key");
      const observations = create("observations", "key");
      observations.createIndex("datasetKey", "datasetKey");
      observations.createIndex("datasetId", "datasetId");
      observations.createIndex("targetId", "targetId");
      observations.createIndex("species", "species");
      observations.createIndex("flockId", "flockId");
      const audits = create("audits", "datasetKey");
      audits.createIndex("datasetId", "datasetId");
      const imports = create("imports", "importId");
      imports.createIndex("datasetId", "datasetId");
      const models = create("models", "key");
      models.createIndex("datasetId", "trainingDatasetId");
      models.createIndex("targetId", "targetId");
      models.createIndex("scientificStatus", "scientificStatus");
      const predictions = create("predictions", "id");
      predictions.createIndex("modelId", "modelId");
      predictions.createIndex("datasetId", "datasetId");
      predictions.createIndex("createdAt", "createdAt");
    };
    request.onsuccess = () => {
      const db = request.result;
      const release = () => { dbPromise = null; };
      db.onversionchange = () => { db.close(); release(); };
      db.onclose = release;
      resolve(db);
    };
  });
  return dbPromise;
}

function requestToPromise<T>(request: IDBRequest<T>): Promise<T> {
  return new Promise((resolve, reject) => {
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error ?? new Error("IndexedDB request failed."));
  });
}

function transactionOutcome(transaction: IDBTransaction, label: string): Promise<void> {
  return new Promise((resolve, reject) => {
    transaction.oncomplete = () => resolve();
    transaction.onerror = () => reject(transaction.error ?? new Error(`${label} failed.`));
    transaction.onabort = () => reject(transaction.error ?? new Error(`${label} aborted.`));
  });
}

export async function initPredictionStorage(): Promise<void> {
  await openDb();
}

export async function listDatasets(): Promise<DatasetMetadata[]> {
  const db = await openDb();
  const rows = await requestToPromise(db.transaction("datasets", "readonly").objectStore("datasets").getAll());
  return (rows as DatasetMetadata[]).sort((a, b) => b.updatedAt.localeCompare(a.updatedAt));
}

export async function getDataset(datasetId: string): Promise<DatasetMetadata | null> {
  const db = await openDb();
  const row = await requestToPromise(db.transaction("datasets", "readonly").objectStore("datasets").get(datasetId));
  return (row as DatasetMetadata | undefined) ?? null;
}

export async function getDatasetVersion(datasetId: string, version: number): Promise<StoredDatasetVersion | null> {
  const db = await openDb();
  const row = await requestToPromise(db.transaction("datasetVersions", "readonly").objectStore("datasetVersions").get(`${datasetId}@${version}`));
  return (row as StoredDatasetVersion | undefined) ?? null;
}

export async function listDatasetVersions(datasetId: string): Promise<StoredDatasetVersion[]> {
  const db = await openDb();
  const rows = await requestToPromise(db.transaction("datasetVersions", "readonly").objectStore("datasetVersions").index("datasetId").getAll(datasetId));
  return (rows as StoredDatasetVersion[]).sort((a, b) => b.version - a.version);
}

export async function listObservations(datasetId: string, version: number): Promise<StoredObservation[]> {
  const db = await openDb();
  const rows = await requestToPromise(db.transaction("observations", "readonly").objectStore("observations").index("datasetKey").getAll(`${datasetId}@${version}`));
  return (rows as StoredObservation[]).sort((a, b) => a.observationId.localeCompare(b.observationId));
}

export async function getAudit(datasetId: string, version: number): Promise<StoredAudit | null> {
  const db = await openDb();
  const row = await requestToPromise(db.transaction("audits", "readonly").objectStore("audits").get(`${datasetId}@${version}`));
  return (row as StoredAudit | undefined) ?? null;
}

export async function saveDatasetBundle(bundle: DatasetBundle): Promise<void> {
  const db = await openDb();
  const transaction = db.transaction(["datasets", "datasetVersions", "observations", "audits", "imports"], "readwrite");
  const done = transactionOutcome(transaction, "Save dataset");
  try {
    const versions = transaction.objectStore("datasetVersions");
    const existing = await requestToPromise(versions.get(bundle.version.key));
    if (existing) throw new Error("This dataset version already exists and is immutable.");
    const datasetStore = transaction.objectStore("datasets");
    const current = await requestToPromise(datasetStore.get(bundle.metadata.datasetId));
    const metadata = datasetMetadataSchema.parse(current ? { ...bundle.metadata, createdAt: (current as DatasetMetadata).createdAt } : bundle.metadata);
    datasetStore.put(metadata);
    versions.add(bundle.version);
    const observationStore = transaction.objectStore("observations");
    for (const observation of bundle.observations) observationStore.add(observation);
    transaction.objectStore("audits").put(bundle.audit);
    transaction.objectStore("imports").put(bundle.importRecord);
    await done;
  } catch (error) {
    try { transaction.abort(); } catch { /* outcome carries the real state */ }
    await done.catch(() => undefined);
    throw error instanceof Error ? error : new Error("Dataset could not be saved.");
  }
}

export async function deleteDataset(datasetId: string): Promise<void> {
  const db = await openDb();
  const transaction = db.transaction(["datasets", "datasetVersions", "observations", "audits", "imports", "models"], "readwrite");
  const done = transactionOutcome(transaction, "Delete dataset");
  try {
    const referenced = await requestToPromise(transaction.objectStore("models").index("datasetId").getAllKeys(datasetId));
    if (referenced.length > 0) throw new Error(`Dataset is referenced by ${referenced.length} model artifact(s); delete those artifacts first.`);
    transaction.objectStore("datasets").delete(datasetId);
    for (const storeName of ["datasetVersions", "observations", "audits", "imports"] as const) {
      const store = transaction.objectStore(storeName);
      const keys = await requestToPromise(store.index("datasetId").getAllKeys(datasetId));
      for (const key of keys) store.delete(key);
    }
    await done;
  } catch (error) {
    try { transaction.abort(); } catch { /* outcome carries the real state */ }
    await done.catch(() => undefined);
    throw error instanceof Error ? error : new Error("Dataset could not be deleted.");
  }
}

export async function exportDataset(datasetId: string, version: number): Promise<DatasetExport | null> {
  const [dataset, versionRecord, observations, audit] = await Promise.all([
    getDataset(datasetId),
    getDatasetVersion(datasetId, version),
    listObservations(datasetId, version),
    getAudit(datasetId, version),
  ]);
  if (!dataset || !versionRecord || !audit) return null;
  return {
    schemaVersion: "1.0.0",
    dataset,
    version: versionRecord,
    observations: observations.map(({ key: _key, datasetKey: _datasetKey, ...observation }) => observation),
    audit,
  };
}

export async function saveModelArtifact(artifact: ModelArtifact): Promise<void> {
  const db = await openDb();
  const key = `${artifact.modelId}@${artifact.modelVersion}`;
  const transaction = db.transaction("models", "readwrite");
  const done = transactionOutcome(transaction, "Save model artifact");
  const store = transaction.objectStore("models");
  const existing = await requestToPromise(store.get(key));
  if (existing) {
    transaction.abort();
    throw new Error("Model artifact versions are immutable.");
  }
  store.put({ ...artifact, key });
  await done;
}

export async function getModelArtifact(key: string): Promise<ModelArtifact | null> {
  const db = await openDb();
  const row = await requestToPromise(db.transaction("models", "readonly").objectStore("models").get(key));
  return (row as ModelArtifact | undefined) ?? null;
}

export async function listModelArtifacts(): Promise<ModelArtifact[]> {
  const db = await openDb();
  const rows = (await requestToPromise(db.transaction("models", "readonly").objectStore("models").getAll())) as (ModelArtifact & { key?: string })[];
  return rows.sort((a, b) => b.createdAt.localeCompare(a.createdAt));
}

export async function deleteModelArtifact(key: string): Promise<void> {
  const db = await openDb();
  const transaction = db.transaction("models", "readwrite");
  transaction.objectStore("models").delete(key);
  await transactionOutcome(transaction, "Delete model artifact");
}

export interface PredictionHistoryRecord {
  id: string;
  modelId: string;
  modelVersion: string;
  datasetId: string;
  datasetVersion: number;
  targetId: string;
  input: Record<string, number | string | null>;
  value: number;
  interval: [number, number] | null;
  extrapolation: boolean;
  createdAt: string;
}

export async function savePredictionHistory(record: PredictionHistoryRecord): Promise<void> {
  const db = await openDb();
  const transaction = db.transaction("predictions", "readwrite");
  transaction.objectStore("predictions").put(record);
  await transactionOutcome(transaction, "Save prediction history");
}

export async function listPredictionHistory(): Promise<PredictionHistoryRecord[]> {
  const db = await openDb();
  const rows = await requestToPromise(db.transaction("predictions", "readonly").objectStore("predictions").getAll());
  return (rows as PredictionHistoryRecord[]).sort((a, b) => b.createdAt.localeCompare(a.createdAt));
}

export async function deletePrediction(id: string): Promise<void> {
  const db = await openDb();
  const transaction = db.transaction("predictions", "readwrite");
  transaction.objectStore("predictions").delete(id);
  await transactionOutcome(transaction, "Delete prediction");
}

export function buildAuditForObservations(observations: Observation[]): DatasetAudit {
  return auditObservations(observations);
}

export interface StoredModelArtifact extends ModelArtifact {
  key: string;
}

export interface PredictionBackupData {
  datasets: DatasetMetadata[];
  versions: StoredDatasetVersion[];
  observations: StoredObservation[];
  audits: StoredAudit[];
  imports: ImportRecord[];
  models: StoredModelArtifact[];
  predictions: PredictionHistoryRecord[];
}

export async function exportPredictionData(): Promise<PredictionBackupData> {
  const db = await openDb();
  const store = (name: string) => requestToPromise(db.transaction(name, "readonly").objectStore(name).getAll());
  const [datasets, versions, observations, audits, imports, models, predictions] = await Promise.all([
    store("datasets"), store("datasetVersions"), store("observations"), store("audits"), store("imports"), store("models"), store("predictions"),
  ]);
  return {
    datasets: datasets as DatasetMetadata[],
    versions: versions as StoredDatasetVersion[],
    observations: observations as StoredObservation[],
    audits: audits as StoredAudit[],
    imports: imports as ImportRecord[],
    models: models as StoredModelArtifact[],
    predictions: predictions as PredictionHistoryRecord[],
  };
}

/**
 * Restores a complete backup into an empty prediction store in one transaction.
 * Refusing non-empty stores avoids partial merges and accidental overwrites.
 */
export async function restorePredictionData(data: PredictionBackupData): Promise<void> {
  const db = await openDb();
  const names = ["datasets", "datasetVersions", "observations", "audits", "imports", "models", "predictions"] as const;
  const transaction = db.transaction(names, "readwrite");
  const done = transactionOutcome(transaction, "Restore prediction backup");
  try {
    const counts = await Promise.all(names.map((name) => requestToPromise(transaction.objectStore(name).count())));
    if (counts.some((count) => count > 0)) throw new Error("Restore requires an empty prediction store. Export and clear existing data first.");
    for (const name of names) {
      const store = transaction.objectStore(name);
      const rows = data[name === "datasetVersions" ? "versions" : name] as unknown[];
      for (const row of rows) store.put(row);
    }
    await done;
  } catch (error) {
    try { transaction.abort(); } catch { /* outcome carries the real state */ }
    await done.catch(() => undefined);
    throw error instanceof Error ? error : new Error("Prediction backup could not be restored.");
  }
}
