import {
  EGG_QUALITY_DB_NAME,
  EGG_QUALITY_DB_VERSION,
  EGG_QUALITY_SCHEMA_VERSION,
  datasetVersionId,
  datasetVersionSchema,
  derivedValueSchema,
  eggSampleSchema,
  exportRecordSchema,
  flockSchema,
  importRecordSchema,
  labProjectSchema,
  observationSchema,
  treatmentSchema,
  type DatasetVersion,
  type DerivedValue,
  type EggSample,
  type ExportRecord,
  type Flock,
  type ImportRecord,
  type LabProject,
  type Observation,
  type ObservationType,
  type Treatment,
} from "./schema";
import { perEggEligibility, type ObservationContractReason } from "./observation-contract";
import { contentFingerprint } from "./hash";
import {
  planImport,
  type ImportPlan,
  type ImportRejectionCode,
  type ImportRowIssue,
  type ImportRowInput,
  type ImportRowPolicy,
} from "./import-store";
import type { PlausibilityBounds } from "./validation";
import {
  buildBackupBundle,
  parseBackupBundle,
  type EggQualityBackupBundle,
  type EggQualityBackupData,
} from "./backup";

export { EGG_QUALITY_DB_NAME, EGG_QUALITY_DB_VERSION };

/**
 * Isolated, versioned persistence for Product 004 (acceptance A6).
 *
 * The database `unggaslabs-egg-quality` belongs to this product alone: it is
 * namespaced apart from `unggaslabs-feed` and `unggaslabs-prediction`, opens
 * only its own seven-plus-two stores, and never reads or writes another
 * product's data. Migrations move forward only. Every multi-store write is one
 * transaction, every deletion is an explicit cascade, and restore is
 * all-or-nothing.
 */

export const EGG_QUALITY_STORES = [
  "projects",
  "flocks",
  "treatments",
  "samples",
  "observations",
  "derivedValues",
  "datasetVersions",
  "imports",
  "exports",
] as const;
export type EggQualityStoreName = (typeof EGG_QUALITY_STORES)[number];

export interface EggQualityIndexSpec {
  readonly name: string;
  readonly keyPath: string | readonly string[];
  readonly unique: boolean;
}

export interface EggQualityStoreSpec {
  readonly name: EggQualityStoreName;
  readonly keyPath: string;
  readonly indexes: readonly EggQualityIndexSpec[];
}

/**
 * Store and index layout. Unique indexes are the storage-level half of the
 * duplicate rules: one sample label, flock label or treatment label per
 * project, one derived value per formula version per observation, one dataset
 * version number per project.
 */
export const EGG_QUALITY_STORE_SPECS: readonly EggQualityStoreSpec[] = [
  {
    name: "projects",
    keyPath: "id",
    indexes: [
      { name: "name", keyPath: "name", unique: false },
      { name: "createdAt", keyPath: "createdAt", unique: false },
    ],
  },
  {
    name: "flocks",
    keyPath: "id",
    indexes: [
      { name: "projectId", keyPath: "projectId", unique: false },
      { name: "projectLabel", keyPath: ["projectId", "label"], unique: true },
    ],
  },
  {
    name: "treatments",
    keyPath: "id",
    indexes: [
      { name: "projectId", keyPath: "projectId", unique: false },
      { name: "projectLabel", keyPath: ["projectId", "label"], unique: true },
    ],
  },
  {
    name: "samples",
    keyPath: "id",
    indexes: [
      { name: "projectId", keyPath: "projectId", unique: false },
      { name: "flockId", keyPath: "flockId", unique: false },
      { name: "treatmentId", keyPath: "treatmentId", unique: false },
      { name: "projectSampleLabel", keyPath: ["projectId", "sampleLabel"], unique: true },
    ],
  },
  {
    name: "observations",
    keyPath: "id",
    indexes: [
      { name: "projectId", keyPath: "projectId", unique: false },
      { name: "sampleId", keyPath: "sampleId", unique: false },
      { name: "observationType", keyPath: "observationType", unique: false },
      { name: "datasetVersion", keyPath: "datasetVersion", unique: false },
    ],
  },
  {
    name: "derivedValues",
    keyPath: "id",
    indexes: [
      { name: "projectId", keyPath: "projectId", unique: false },
      { name: "observationId", keyPath: "observationId", unique: false },
      { name: "formulaId", keyPath: "formulaId", unique: false },
      {
        name: "observationFormulaVersion",
        keyPath: ["observationId", "formulaId", "formulaVersion"],
        unique: true,
      },
    ],
  },
  {
    name: "datasetVersions",
    keyPath: "id",
    indexes: [
      { name: "projectId", keyPath: "projectId", unique: false },
      { name: "projectVersion", keyPath: ["projectId", "version"], unique: true },
    ],
  },
  {
    name: "imports",
    keyPath: "id",
    indexes: [
      { name: "projectId", keyPath: "projectId", unique: false },
      { name: "createdAt", keyPath: "createdAt", unique: false },
    ],
  },
  {
    name: "exports",
    keyPath: "id",
    indexes: [
      { name: "projectId", keyPath: "projectId", unique: false },
      { name: "createdAt", keyPath: "createdAt", unique: false },
    ],
  },
];

export interface EggQualitySchemaDescription {
  readonly name: string;
  readonly version: number;
  readonly stores: readonly EggQualityStoreSpec[];
}

export function describeEggQualitySchema(): EggQualitySchemaDescription {
  return { name: EGG_QUALITY_DB_NAME, version: EGG_QUALITY_DB_VERSION, stores: EGG_QUALITY_STORE_SPECS };
}

/** True when an opened database holds exactly this product's stores and nothing else. */
export function isIsolatedSchema(storeNames: readonly string[]): boolean {
  if (storeNames.length !== EGG_QUALITY_STORES.length) return false;
  return EGG_QUALITY_STORES.every((name) => storeNames.includes(name));
}

export interface SchemaStoreHandle {
  hasIndex(name: string): boolean;
  createIndex(
    name: string,
    keyPath: string | readonly string[],
    options?: { readonly unique: boolean },
  ): void;
}

export interface SchemaUpgradeTarget {
  hasStore(name: string): boolean;
  openStore(name: string): SchemaStoreHandle;
  createStore(name: string, keyPath: string): SchemaStoreHandle;
}

/**
 * Forward-only upgrade plan. Version 1 creates every store and index; a later
 * version appends its own `if (oldVersion < N)` block and never edits an
 * earlier one. A stored version newer than this build is refused instead of
 * "repaired".
 */
export function applySchemaUpgrade(target: SchemaUpgradeTarget, oldVersion: number): void {
  if (!Number.isInteger(oldVersion) || oldVersion < 0) {
    throw new Error(
      `Egg-quality schema upgrade needs a non-negative integer previous version, got ${oldVersion}.`,
    );
  }
  if (oldVersion > EGG_QUALITY_DB_VERSION) {
    throw new Error(
      `Stored egg-quality schema version ${oldVersion} is newer than this build (${EGG_QUALITY_DB_VERSION}); refusing a backwards migration.`,
    );
  }
  if (oldVersion === EGG_QUALITY_DB_VERSION) return;
  if (oldVersion < 1) applyVersionOne(target);
}

function applyVersionOne(target: SchemaUpgradeTarget): void {
  for (const spec of EGG_QUALITY_STORE_SPECS) {
    const store = target.hasStore(spec.name)
      ? target.openStore(spec.name)
      : target.createStore(spec.name, spec.keyPath);
    for (const index of spec.indexes) {
      if (store.hasIndex(index.name)) continue;
      store.createIndex(index.name, index.keyPath, { unique: index.unique });
    }
  }
}

let dbPromise: Promise<IDBDatabase> | null = null;

function upgradeTarget(db: IDBDatabase, transaction: IDBTransaction): SchemaUpgradeTarget {
  const handle = (store: IDBObjectStore): SchemaStoreHandle => ({
    hasIndex: (name) => store.indexNames.contains(name),
    createIndex: (name, keyPath, options) => {
      const indexPath: string | string[] = typeof keyPath === "string" ? keyPath : [...keyPath];
      store.createIndex(name, indexPath, options ? { unique: options.unique } : undefined);
    },
  });
  return {
    hasStore: (name) => db.objectStoreNames.contains(name),
    openStore: (name) => handle(transaction.objectStore(name)),
    createStore: (name, keyPath) => handle(db.createObjectStore(name, { keyPath })),
  };
}

function openDb(): Promise<IDBDatabase> {
  if (typeof indexedDB === "undefined") {
    return Promise.reject(new Error("IndexedDB is unavailable in this environment."));
  }
  if (dbPromise) return dbPromise;
  dbPromise = new Promise<IDBDatabase>((resolve, reject) => {
    const request = indexedDB.open(EGG_QUALITY_DB_NAME, EGG_QUALITY_DB_VERSION);
    request.onerror = () => {
      dbPromise = null;
      reject(request.error ?? new Error("Egg-quality storage could not open."));
    };
    request.onblocked = () => {
      dbPromise = null;
      reject(
        new Error(
          "Egg-quality storage upgrade is blocked by another open tab. Close the other tabs and retry.",
        ),
      );
    };
    request.onupgradeneeded = (event) => {
      const transaction = request.transaction;
      if (!transaction) return;
      applySchemaUpgrade(upgradeTarget(request.result, transaction), event.oldVersion);
    };
    request.onsuccess = () => {
      const db = request.result;
      const release = () => {
        dbPromise = null;
      };
      db.onversionchange = () => {
        db.close();
        release();
      };
      db.onclose = release;
      resolve(db);
    };
  });
  return dbPromise;
}

function requestToPromise<T>(request: IDBRequest<T>): Promise<T> {
  return new Promise<T>((resolve, reject) => {
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error ?? new Error("IndexedDB request failed."));
  });
}

function transactionOutcome(transaction: IDBTransaction, label: string): Promise<void> {
  return new Promise<void>((resolve, reject) => {
    transaction.oncomplete = () => resolve();
    transaction.onerror = () => reject(transaction.error ?? new Error(`${label} failed.`));
    transaction.onabort = () => reject(transaction.error ?? new Error(`${label} aborted.`));
  });
}

async function abortAndThrow(
  transaction: IDBTransaction,
  outcome: Promise<void>,
  error: unknown,
  fallback: string,
): Promise<never> {
  try {
    transaction.abort();
  } catch {
    /* the transaction already finished; the outcome carries the real state */
  }
  await outcome.catch(() => undefined);
  throw error instanceof Error ? error : new Error(fallback);
}

// ---------------------------------------------------------------------------
// Pure planning helpers
// ---------------------------------------------------------------------------

export const CASCADE_SCOPES = ["project", "flock", "treatment", "sample"] as const;
export type CascadeScope = (typeof CASCADE_SCOPES)[number];

export interface CascadePhase {
  readonly action: "read" | "delete";
  readonly store: EggQualityStoreName;
  readonly lookup: "projectId" | "flockId" | "treatmentId" | "sampleId" | "observationId" | "id";
  readonly description: string;
}

/**
 * The explicit cascade for each deletion scope, children before parents.
 * Nothing is orphaned: every store that can reference the deleted row appears
 * here, and `db` executes the phases in this order inside one transaction.
 */
export function cascadePhases(scope: CascadeScope): readonly CascadePhase[] {
  switch (scope) {
    case "project":
      return [
        {
          action: "delete",
          store: "derivedValues",
          lookup: "projectId",
          description: "Derived values of the project.",
        },
        {
          action: "delete",
          store: "observations",
          lookup: "projectId",
          description: "Observations of the project.",
        },
        {
          action: "delete",
          store: "samples",
          lookup: "projectId",
          description: "Egg samples of the project.",
        },
        {
          action: "delete",
          store: "datasetVersions",
          lookup: "projectId",
          description: "Dataset versions of the project.",
        },
        {
          action: "delete",
          store: "imports",
          lookup: "projectId",
          description: "Import records of the project.",
        },
        {
          action: "delete",
          store: "exports",
          lookup: "projectId",
          description: "Export records of the project.",
        },
        {
          action: "delete",
          store: "treatments",
          lookup: "projectId",
          description: "Treatments of the project.",
        },
        { action: "delete", store: "flocks", lookup: "projectId", description: "Flocks of the project." },
        { action: "delete", store: "projects", lookup: "id", description: "The project itself." },
      ];
    case "flock":
      return [
        { action: "read", store: "samples", lookup: "flockId", description: "Samples of the flock." },
        {
          action: "read",
          store: "observations",
          lookup: "sampleId",
          description: "Observations of those samples.",
        },
        {
          action: "delete",
          store: "derivedValues",
          lookup: "observationId",
          description: "Derived values of those observations.",
        },
        { action: "delete", store: "observations", lookup: "id", description: "Those observations." },
        { action: "delete", store: "samples", lookup: "id", description: "Those samples." },
        { action: "delete", store: "flocks", lookup: "id", description: "The flock itself." },
      ];
    case "treatment":
      return [
        { action: "read", store: "samples", lookup: "treatmentId", description: "Samples of the treatment." },
        {
          action: "read",
          store: "observations",
          lookup: "sampleId",
          description: "Observations of those samples.",
        },
        {
          action: "delete",
          store: "derivedValues",
          lookup: "observationId",
          description: "Derived values of those observations.",
        },
        { action: "delete", store: "observations", lookup: "id", description: "Those observations." },
        { action: "delete", store: "samples", lookup: "id", description: "Those samples." },
        { action: "delete", store: "treatments", lookup: "id", description: "The treatment itself." },
      ];
    case "sample":
      return [
        {
          action: "read",
          store: "observations",
          lookup: "sampleId",
          description: "Observations of the sample.",
        },
        {
          action: "delete",
          store: "derivedValues",
          lookup: "observationId",
          description: "Derived values of those observations.",
        },
        { action: "delete", store: "observations", lookup: "id", description: "Those observations." },
        { action: "delete", store: "samples", lookup: "id", description: "The sample itself." },
      ];
  }
}

export type DerivedWriteDecision = "insert" | "replace-same-version" | "unchanged" | "new-version";

export interface DerivedWritePlanItem {
  readonly decision: DerivedWriteDecision;
  readonly incoming: DerivedValue;
}

export interface DerivedWritePlan {
  /** Rows to write now: inserts and same-version replacements. */
  readonly toWrite: readonly DerivedValue[];
  /** Rows already stored with identical content. */
  readonly unchanged: readonly DerivedValue[];
  /** Rows computed under a formula version that has no stored value yet. */
  readonly newVersions: readonly DerivedValue[];
  /** Stored rows under a different formula version: kept, offered for recompute (A15). */
  readonly staleExisting: readonly DerivedValue[];
}

/**
 * Plan for writing derived values (A15). A value is keyed by observation,
 * formula and formula version, so a registry version bump adds a row and never
 * overwrites a historical value; stored values under an older version are
 * reported as stale so the UI can offer a recompute.
 */
export function planDerivedValueWrites(
  existing: readonly DerivedValue[],
  incoming: readonly DerivedValue[],
): DerivedWritePlan {
  const toWrite: DerivedValue[] = [];
  const unchanged: DerivedValue[] = [];
  const newVersions: DerivedValue[] = [];
  const staleExisting = new Map<string, DerivedValue>();

  for (const value of incoming) {
    const sameVersion = existing.find(
      (row) =>
        row.observationId === value.observationId &&
        row.formulaId === value.formulaId &&
        row.formulaVersion === value.formulaVersion,
    );
    if (sameVersion) {
      const identical =
        sameVersion.value === value.value &&
        sameVersion.status === value.status &&
        sameVersion.unit === value.unit &&
        sameVersion.derivationClass === value.derivationClass &&
        sameVersion.missingInputs.join(",") === value.missingInputs.join(",");
      if (identical) unchanged.push(value);
      else toWrite.push(value);
    } else {
      const olderVersions = existing.filter(
        (row) => row.observationId === value.observationId && row.formulaId === value.formulaId,
      );
      if (olderVersions.length > 0) {
        newVersions.push(value);
        for (const row of olderVersions) staleExisting.set(row.id, row);
      }
      toWrite.push(value);
    }
  }

  return {
    toWrite,
    unchanged,
    newVersions,
    staleExisting: Array.from(staleExisting.values()).sort((a, b) => a.id.localeCompare(b.id)),
  };
}

/** Why a derived-value write was refused (A8). */
export type DerivedWriteRejectionCode = "observation-not-individual";

export interface DerivedWriteRejection {
  readonly code: DerivedWriteRejectionCode;
  /** The observation the values were meant for. */
  readonly observationId: string;
  readonly observationType: ObservationType;
  readonly reason: ObservationContractReason;
  readonly message: string;
}

/**
 * Whether derived values may be stored for this observation (A8).
 *
 * Pure and reusable: the write path calls it inside its transaction and a UI can
 * call it before offering a save button, so the answer cannot drift between the
 * two. Only an `individual` observation is one egg; an `aggregate` summarises a
 * group and a `synthetic` is an engineering fixture.
 */
export function derivedWriteEligibility(observation: {
  readonly id: string;
  readonly observationType: ObservationType;
}): { readonly allowed: true } | { readonly allowed: false; readonly rejection: DerivedWriteRejection } {
  const eligibility = perEggEligibility(observation);
  if (eligibility.allowed) return { allowed: true };
  return {
    allowed: false,
    rejection: {
      code: "observation-not-individual",
      observationId: observation.id,
      observationType: observation.observationType,
      reason: eligibility.reason,
      message: eligibility.message,
    },
  };
}

/**
 * Typed refusal from the write path. A caller catches it with `instanceof` and
 * reads `code` (plus the reason and the message it can show), so a refused write
 * is never mistaken for a storage failure.
 */
export class DerivedWriteRejectedError extends Error {
  readonly code: DerivedWriteRejectionCode;
  readonly observationId: string;
  readonly observationType: ObservationType;
  readonly reason: ObservationContractReason;
  readonly rejection: DerivedWriteRejection;

  constructor(rejection: DerivedWriteRejection) {
    super(rejection.message);
    this.name = "DerivedWriteRejectedError";
    this.code = rejection.code;
    this.observationId = rejection.observationId;
    this.observationType = rejection.observationType;
    this.reason = rejection.reason;
    this.rejection = rejection;
  }
}

export interface DatasetSnapshotInput {
  readonly projectId: string;
  readonly version: number;
  readonly createdAt: string;
  readonly samples: readonly EggSample[];
  readonly observations: readonly Observation[];
  readonly derivedValues: readonly DerivedValue[];
}

/**
 * Immutable snapshot record for a dataset version. The fingerprint covers the
 * rows of this project only, sorted by id, so identical content yields the
 * identical hash regardless of read order.
 */
export function buildDatasetVersionRecord(input: DatasetSnapshotInput): DatasetVersion {
  const byId = <T extends { readonly id: string }>(rows: readonly T[]): T[] =>
    [...rows].sort((a, b) => a.id.localeCompare(b.id));
  const samples = byId(input.samples.filter((row) => row.projectId === input.projectId));
  const observations = byId(input.observations.filter((row) => row.projectId === input.projectId));
  const derivedValues = byId(input.derivedValues.filter((row) => row.projectId === input.projectId));
  return datasetVersionSchema.parse({
    schemaVersion: EGG_QUALITY_SCHEMA_VERSION,
    id: datasetVersionId(input.projectId, input.version),
    projectId: input.projectId,
    version: input.version,
    createdAt: input.createdAt,
    contentHash: contentFingerprint({ projectId: input.projectId, samples, observations, derivedValues }),
    sampleCount: samples.length,
    observationCount: observations.length,
    derivedValueCount: derivedValues.length,
    immutable: true,
  });
}

// ---------------------------------------------------------------------------
// Storage lifecycle
// ---------------------------------------------------------------------------

export interface EggQualityStorageInfo {
  readonly name: string;
  readonly version: number;
  readonly stores: readonly string[];
}

/** Opens (and if needed creates) the product database, asserting store isolation. */
export async function initEggQualityStorage(): Promise<EggQualityStorageInfo> {
  const db = await openDb();
  const stores = Array.from(db.objectStoreNames);
  if (!isIsolatedSchema(stores)) {
    throw new Error(
      `Egg-quality database ${EGG_QUALITY_DB_NAME} holds unexpected stores (${stores.join(", ")}); refusing to use it.`,
    );
  }
  return { name: db.name, version: db.version, stores };
}

export function closeEggQualityStorage(): void {
  const pending = dbPromise;
  dbPromise = null;
  if (!pending) return;
  void pending.then((db) => db.close()).catch(() => undefined);
}

/** Removes the whole product database. Explicit, and never touches another product's. */
export async function destroyEggQualityStorage(): Promise<void> {
  const pending = dbPromise;
  dbPromise = null;
  if (pending) {
    await pending.then((db) => db.close()).catch(() => undefined);
  }
  if (typeof indexedDB === "undefined") throw new Error("IndexedDB is unavailable in this environment.");
  await new Promise<void>((resolve, reject) => {
    const request = indexedDB.deleteDatabase(EGG_QUALITY_DB_NAME);
    request.onsuccess = () => resolve();
    request.onerror = () => reject(request.error ?? new Error("Egg-quality storage could not be deleted."));
    request.onblocked = () =>
      reject(new Error("Egg-quality storage deletion is blocked by another open tab."));
  });
}

async function readAll<T>(store: EggQualityStoreName): Promise<T[]> {
  const db = await openDb();
  return requestToPromise(db.transaction(store, "readonly").objectStore(store).getAll() as IDBRequest<T[]>);
}

async function readByIndex<T>(store: EggQualityStoreName, index: string, key: string): Promise<T[]> {
  const db = await openDb();
  const request = db.transaction(store, "readonly").objectStore(store).index(index).getAll(key);
  return requestToPromise(request as IDBRequest<T[]>);
}

async function readById<T>(store: EggQualityStoreName, id: string): Promise<T | null> {
  const db = await openDb();
  const row = await requestToPromise(
    db.transaction(store, "readonly").objectStore(store).get(id) as IDBRequest<T | undefined>,
  );
  return row ?? null;
}

// ---------------------------------------------------------------------------
// Projects, flocks, treatments, samples
// ---------------------------------------------------------------------------

export async function saveProject(project: LabProject): Promise<LabProject> {
  const parsed = labProjectSchema.parse(project);
  const db = await openDb();
  const transaction = db.transaction("projects", "readwrite");
  const done = transactionOutcome(transaction, "Save project");
  try {
    transaction.objectStore("projects").put(parsed);
    await done;
  } catch (error) {
    return abortAndThrow(transaction, done, error, "Project could not be saved.");
  }
  return parsed;
}

export async function listProjects(): Promise<LabProject[]> {
  const rows = await readAll<LabProject>("projects");
  return rows.sort((a, b) => b.createdAt.localeCompare(a.createdAt));
}

export async function getProject(projectId: string): Promise<LabProject | null> {
  return readById<LabProject>("projects", projectId);
}

export async function saveFlock(flock: Flock): Promise<Flock> {
  const parsed = flockSchema.parse(flock);
  const db = await openDb();
  const transaction = db.transaction(["projects", "flocks"], "readwrite");
  const done = transactionOutcome(transaction, "Save flock");
  try {
    const project = await requestToPromise(transaction.objectStore("projects").get(parsed.projectId));
    if (!project) throw new Error(`Flock references unknown project ${parsed.projectId}.`);
    const duplicate = await requestToPromise(
      transaction
        .objectStore("flocks")
        .index("projectLabel")
        .get([parsed.projectId, parsed.label]) as IDBRequest<Flock | undefined>,
    );
    if (duplicate && duplicate.id !== parsed.id) {
      throw new Error(`Flock label "${parsed.label}" is already used in this project.`);
    }
    transaction.objectStore("flocks").put(parsed);
    await done;
  } catch (error) {
    return abortAndThrow(transaction, done, error, "Flock could not be saved.");
  }
  return parsed;
}

export async function listFlocks(projectId: string): Promise<Flock[]> {
  const rows = await readByIndex<Flock>("flocks", "projectId", projectId);
  return rows.sort((a, b) => a.label.localeCompare(b.label));
}

export async function saveTreatment(treatment: Treatment): Promise<Treatment> {
  const parsed = treatmentSchema.parse(treatment);
  const db = await openDb();
  const transaction = db.transaction(["projects", "treatments"], "readwrite");
  const done = transactionOutcome(transaction, "Save treatment");
  try {
    const project = await requestToPromise(transaction.objectStore("projects").get(parsed.projectId));
    if (!project) throw new Error(`Treatment references unknown project ${parsed.projectId}.`);
    const duplicate = await requestToPromise(
      transaction
        .objectStore("treatments")
        .index("projectLabel")
        .get([parsed.projectId, parsed.label]) as IDBRequest<Treatment | undefined>,
    );
    if (duplicate && duplicate.id !== parsed.id) {
      throw new Error(`Treatment label "${parsed.label}" is already used in this project.`);
    }
    transaction.objectStore("treatments").put(parsed);
    await done;
  } catch (error) {
    return abortAndThrow(transaction, done, error, "Treatment could not be saved.");
  }
  return parsed;
}

export async function listTreatments(projectId: string): Promise<Treatment[]> {
  const rows = await readByIndex<Treatment>("treatments", "projectId", projectId);
  return rows.sort((a, b) => a.label.localeCompare(b.label));
}

/**
 * Stores an egg sample. Referential integrity is checked inside the write
 * transaction, and the unique `projectSampleLabel` index refuses a duplicate
 * label even if two tabs write at the same time.
 */
export async function saveSample(sample: EggSample): Promise<EggSample> {
  const parsed = eggSampleSchema.parse(sample);
  const db = await openDb();
  const transaction = db.transaction(["projects", "flocks", "treatments", "samples"], "readwrite");
  const done = transactionOutcome(transaction, "Save sample");
  try {
    const project = await requestToPromise(transaction.objectStore("projects").get(parsed.projectId));
    if (!project) throw new Error(`Sample references unknown project ${parsed.projectId}.`);
    if (parsed.flockId !== null) {
      const flock = await requestToPromise(
        transaction.objectStore("flocks").get(parsed.flockId) as IDBRequest<Flock | undefined>,
      );
      if (!flock) throw new Error(`Sample references unknown flock ${parsed.flockId}.`);
      if (flock.projectId !== parsed.projectId)
        throw new Error(`Sample references a flock of another project.`);
    }
    if (parsed.treatmentId !== null) {
      const treatment = await requestToPromise(
        transaction.objectStore("treatments").get(parsed.treatmentId) as IDBRequest<Treatment | undefined>,
      );
      if (!treatment) throw new Error(`Sample references unknown treatment ${parsed.treatmentId}.`);
      if (treatment.projectId !== parsed.projectId)
        throw new Error(`Sample references a treatment of another project.`);
    }
    const duplicate = await requestToPromise(
      transaction
        .objectStore("samples")
        .index("projectSampleLabel")
        .get([parsed.projectId, parsed.sampleLabel]) as IDBRequest<EggSample | undefined>,
    );
    if (duplicate && duplicate.id !== parsed.id) {
      throw new Error(`Sample label "${parsed.sampleLabel}" is already used in this project.`);
    }
    transaction.objectStore("samples").put(parsed);
    await done;
  } catch (error) {
    return abortAndThrow(transaction, done, error, "Sample could not be saved.");
  }
  return parsed;
}

export async function getSample(sampleId: string): Promise<EggSample | null> {
  return readById<EggSample>("samples", sampleId);
}

export async function listSamples(projectId: string): Promise<EggSample[]> {
  const rows = await readByIndex<EggSample>("samples", "projectId", projectId);
  return rows.sort((a, b) => a.sampleLabel.localeCompare(b.sampleLabel));
}

// ---------------------------------------------------------------------------
// Observations and derived values
// ---------------------------------------------------------------------------

export async function saveObservation(observation: Observation): Promise<Observation> {
  const parsed = observationSchema.parse(observation);
  const db = await openDb();
  const transaction = db.transaction(["samples", "observations"], "readwrite");
  const done = transactionOutcome(transaction, "Save observation");
  try {
    const sample = await requestToPromise(
      transaction.objectStore("samples").get(parsed.sampleId) as IDBRequest<EggSample | undefined>,
    );
    if (!sample) throw new Error(`Observation references unknown sample ${parsed.sampleId}.`);
    if (sample.projectId !== parsed.projectId)
      throw new Error("Observation and sample belong to different projects.");
    transaction.objectStore("observations").put(parsed);
    await done;
  } catch (error) {
    return abortAndThrow(transaction, done, error, "Observation could not be saved.");
  }
  return parsed;
}

export async function getObservation(observationId: string): Promise<Observation | null> {
  return readById<Observation>("observations", observationId);
}

export async function listObservations(sampleId: string): Promise<Observation[]> {
  const rows = await readByIndex<Observation>("observations", "sampleId", sampleId);
  return rows.sort((a, b) => a.createdAt.localeCompare(b.createdAt));
}

export async function listProjectObservations(projectId: string): Promise<Observation[]> {
  const rows = await readByIndex<Observation>("observations", "projectId", projectId);
  return rows.sort((a, b) => a.id.localeCompare(b.id));
}

export async function listDerivedValues(observationId: string): Promise<DerivedValue[]> {
  const rows = await readByIndex<DerivedValue>("derivedValues", "observationId", observationId);
  return rows.sort((a, b) => a.id.localeCompare(b.id));
}

export async function listProjectDerivedValues(projectId: string): Promise<DerivedValue[]> {
  const rows = await readByIndex<DerivedValue>("derivedValues", "projectId", projectId);
  return rows.sort((a, b) => a.id.localeCompare(b.id));
}

export interface DerivedWriteResult {
  readonly written: readonly DerivedValue[];
  readonly unchanged: readonly DerivedValue[];
  readonly staleExisting: readonly DerivedValue[];
}

/**
 * Stores derived values for one observation in a single transaction. Values are
 * never overwritten across formula versions: an older version stays queryable
 * and is reported as stale for the recompute offer (A15).
 *
 * A8 defense in depth: the engine already refuses non-individual observations, and
 * this writer refuses them again from the stored row (throwing a typed
 * `DerivedWriteRejectedError`), so a caller that skipped the engine cannot persist
 * a per-egg number for a group mean or a fixture.
 */
export async function writeDerivedValues(
  observationId: string,
  values: readonly DerivedValue[],
): Promise<DerivedWriteResult> {
  const parsed = values.map((value) => derivedValueSchema.parse(value));
  if (parsed.some((value) => value.observationId !== observationId)) {
    throw new Error("Every derived value must belong to the observation being written.");
  }
  const db = await openDb();
  const transaction = db.transaction(["observations", "derivedValues"], "readwrite");
  const done = transactionOutcome(transaction, "Write derived values");
  try {
    const observation = await requestToPromise(
      transaction.objectStore("observations").get(observationId) as IDBRequest<Observation | undefined>,
    );
    if (!observation) throw new Error(`Unknown observation ${observationId}.`);
    // A8 storage guard: the observation is loaded inside this transaction, so the
    // decision is made on the stored row, not on what the caller claims. A refused
    // write throws, the transaction aborts and nothing is persisted.
    const eligibility = derivedWriteEligibility(observation);
    if (!eligibility.allowed) throw new DerivedWriteRejectedError(eligibility.rejection);
    const existing = await requestToPromise(
      transaction.objectStore("derivedValues").index("observationId").getAll(observationId) as IDBRequest<
        DerivedValue[]
      >,
    );
    const plan = planDerivedValueWrites(existing, parsed);
    const store = transaction.objectStore("derivedValues");
    for (const value of plan.toWrite) store.put(value);
    await done;
    return { written: plan.toWrite, unchanged: plan.unchanged, staleExisting: plan.staleExisting };
  } catch (error) {
    return abortAndThrow(transaction, done, error, "Derived values could not be written.");
  }
}

// ---------------------------------------------------------------------------
// Dataset versions, imports, exports
// ---------------------------------------------------------------------------

/** Stores an immutable dataset version; an existing version number is refused. */
export async function saveDatasetVersion(record: DatasetVersion): Promise<DatasetVersion> {
  const parsed = datasetVersionSchema.parse(record);
  const db = await openDb();
  const transaction = db.transaction(["projects", "datasetVersions"], "readwrite");
  const done = transactionOutcome(transaction, "Save dataset version");
  try {
    const project = await requestToPromise(transaction.objectStore("projects").get(parsed.projectId));
    if (!project) throw new Error(`Dataset version references unknown project ${parsed.projectId}.`);
    const existing = await requestToPromise(
      transaction.objectStore("datasetVersions").get(parsed.id) as IDBRequest<DatasetVersion | undefined>,
    );
    if (existing)
      throw new Error(`Dataset version ${parsed.version} of this project already exists and is immutable.`);
    transaction.objectStore("datasetVersions").put(parsed);
    await done;
  } catch (error) {
    return abortAndThrow(transaction, done, error, "Dataset version could not be saved.");
  }
  return parsed;
}

export async function listDatasetVersions(projectId: string): Promise<DatasetVersion[]> {
  const rows = await readByIndex<DatasetVersion>("datasetVersions", "projectId", projectId);
  return rows.sort((a, b) => b.version - a.version);
}

export async function recordImport(record: ImportRecord): Promise<ImportRecord> {
  const parsed = importRecordSchema.parse(record);
  const db = await openDb();
  const transaction = db.transaction(["projects", "imports"], "readwrite");
  const done = transactionOutcome(transaction, "Record import");
  try {
    const project = await requestToPromise(transaction.objectStore("projects").get(parsed.projectId));
    if (!project) throw new Error(`Import record references unknown project ${parsed.projectId}.`);
    transaction.objectStore("imports").put(parsed);
    await done;
  } catch (error) {
    return abortAndThrow(transaction, done, error, "Import record could not be saved.");
  }
  return parsed;
}

export async function listImports(projectId: string): Promise<ImportRecord[]> {
  const rows = await readByIndex<ImportRecord>("imports", "projectId", projectId);
  return rows.sort((a, b) => b.createdAt.localeCompare(a.createdAt));
}

export async function recordExport(record: ExportRecord): Promise<ExportRecord> {
  const parsed = exportRecordSchema.parse(record);
  const db = await openDb();
  const transaction = db.transaction(["projects", "exports"], "readwrite");
  const done = transactionOutcome(transaction, "Record export");
  try {
    const project = await requestToPromise(transaction.objectStore("projects").get(parsed.projectId));
    if (!project) throw new Error(`Export record references unknown project ${parsed.projectId}.`);
    transaction.objectStore("exports").put(parsed);
    await done;
  } catch (error) {
    return abortAndThrow(transaction, done, error, "Export record could not be saved.");
  }
  return parsed;
}

export async function listExports(projectId: string): Promise<ExportRecord[]> {
  const rows = await readByIndex<ExportRecord>("exports", "projectId", projectId);
  return rows.sort((a, b) => b.createdAt.localeCompare(a.createdAt));
}

// ---------------------------------------------------------------------------
// Explicit deletion
// ---------------------------------------------------------------------------

async function deleteSampleDescendants(
  transaction: IDBTransaction,
  sampleKeys: readonly IDBValidKey[],
): Promise<void> {
  for (const sampleKey of sampleKeys) {
    const observationKeys = await requestToPromise(
      transaction.objectStore("observations").index("sampleId").getAllKeys(sampleKey),
    );
    for (const observationKey of observationKeys) {
      const derivedKeys = await requestToPromise(
        transaction.objectStore("derivedValues").index("observationId").getAllKeys(observationKey),
      );
      for (const derivedKey of derivedKeys) transaction.objectStore("derivedValues").delete(derivedKey);
      transaction.objectStore("observations").delete(observationKey);
    }
    transaction.objectStore("samples").delete(sampleKey);
  }
}

/** Deletes a project and everything that references it, in one transaction. */
export async function deleteProject(projectId: string): Promise<void> {
  const db = await openDb();
  const transaction = db.transaction([...EGG_QUALITY_STORES], "readwrite");
  const done = transactionOutcome(transaction, "Delete project");
  try {
    for (const phase of cascadePhases("project")) {
      const store = transaction.objectStore(phase.store);
      if (phase.lookup === "id") {
        store.delete(projectId);
        continue;
      }
      const keys = await requestToPromise(store.index(phase.lookup).getAllKeys(projectId));
      for (const key of keys) store.delete(key);
    }
    await done;
  } catch (error) {
    return abortAndThrow(transaction, done, error, "Project could not be deleted.");
  }
}

export async function deleteFlock(flockId: string): Promise<void> {
  const db = await openDb();
  const transaction = db.transaction([...EGG_QUALITY_STORES], "readwrite");
  const done = transactionOutcome(transaction, "Delete flock");
  try {
    const sampleKeys = await requestToPromise(
      transaction.objectStore("samples").index("flockId").getAllKeys(flockId),
    );
    await deleteSampleDescendants(transaction, sampleKeys);
    transaction.objectStore("flocks").delete(flockId);
    await done;
  } catch (error) {
    return abortAndThrow(transaction, done, error, "Flock could not be deleted.");
  }
}

export async function deleteTreatment(treatmentId: string): Promise<void> {
  const db = await openDb();
  const transaction = db.transaction([...EGG_QUALITY_STORES], "readwrite");
  const done = transactionOutcome(transaction, "Delete treatment");
  try {
    const sampleKeys = await requestToPromise(
      transaction.objectStore("samples").index("treatmentId").getAllKeys(treatmentId),
    );
    await deleteSampleDescendants(transaction, sampleKeys);
    transaction.objectStore("treatments").delete(treatmentId);
    await done;
  } catch (error) {
    return abortAndThrow(transaction, done, error, "Treatment could not be deleted.");
  }
}

export async function deleteSample(sampleId: string): Promise<void> {
  const db = await openDb();
  const transaction = db.transaction([...EGG_QUALITY_STORES], "readwrite");
  const done = transactionOutcome(transaction, "Delete sample");
  try {
    await deleteSampleDescendants(transaction, [sampleId]);
    await done;
  } catch (error) {
    return abortAndThrow(transaction, done, error, "Sample could not be deleted.");
  }
}

export async function deleteObservation(observationId: string): Promise<void> {
  const db = await openDb();
  const transaction = db.transaction(["observations", "derivedValues"], "readwrite");
  const done = transactionOutcome(transaction, "Delete observation");
  try {
    const derivedKeys = await requestToPromise(
      transaction.objectStore("derivedValues").index("observationId").getAllKeys(observationId),
    );
    for (const key of derivedKeys) transaction.objectStore("derivedValues").delete(key);
    transaction.objectStore("observations").delete(observationId);
    await done;
  } catch (error) {
    return abortAndThrow(transaction, done, error, "Observation could not be deleted.");
  }
}

// ---------------------------------------------------------------------------
// Import write path (A7)
// ---------------------------------------------------------------------------

export interface ImportApplyInput {
  readonly projectId: string;
  /** New immutable dataset version the import creates. */
  readonly datasetVersion: number;
  readonly format: "csv" | "json";
  readonly fileName: string | null;
  /** Injected clock: the one timestamp written to every row of this import. */
  readonly createdAt: string;
  readonly fileBytes: number;
  readonly observationIdPrefix: string;
  readonly rows: readonly ImportRowInput[];
  readonly bounds?: PlausibilityBounds;
  readonly policy?: ImportRowPolicy;
}

export type ImportApplyRejectionCode =
  ImportRejectionCode | "unknown-project" | "import-record-exists" | "storage-unavailable";

export type ImportApplyResult =
  | {
      readonly status: "applied";
      readonly observations: readonly Observation[];
      readonly importRecord: ImportRecord;
      readonly datasetVersion: DatasetVersion;
      /** Rows the plan refused under `skip-invalid`; always empty under `reject-import`. */
      readonly skipped: readonly ImportRowIssue[];
      /** Unusual-but-valid values stored with a warning flag (A5). */
      readonly warnings: readonly ImportRowIssue[];
      readonly rowCount: number;
    }
  | {
      readonly status: "rejected";
      readonly code: ImportApplyRejectionCode;
      readonly message: string;
      readonly errors: readonly ImportRowIssue[];
    };

/** A rejection raised inside the write transaction so it can abort with a typed reason. */
class ImportRejectedError extends Error {
  constructor(
    readonly code: ImportApplyRejectionCode,
    message: string,
    readonly errors: readonly ImportRowIssue[] = [],
  ) {
    super(message);
    this.name = "ImportRejectedError";
  }
}

/**
 * Applies one import atomically (A7).
 *
 * Everything happens inside a single read-write transaction: the project and
 * the samples are re-read, the plan is built from those rows, the observations
 * and the import record are written, and the dataset version is fingerprinted
 * from the rows now in the store. Any rejection or storage error aborts the
 * whole transaction, so an import either lands completely or not at all — there
 * is no half-imported file to clean up afterwards.
 */
export async function applyImport(input: ImportApplyInput): Promise<ImportApplyResult> {
  if (typeof indexedDB === "undefined") {
    return {
      status: "rejected",
      code: "storage-unavailable",
      message: "IndexedDB is unavailable in this environment.",
      errors: [],
    };
  }
  let db: IDBDatabase;
  try {
    db = await openDb();
  } catch (error) {
    return {
      status: "rejected",
      code: "storage-unavailable",
      message: error instanceof Error ? error.message : "Egg-quality storage could not open.",
      errors: [],
    };
  }
  let transaction: IDBTransaction;
  try {
    transaction = db.transaction(
      ["projects", "samples", "observations", "derivedValues", "imports", "datasetVersions"],
      "readwrite",
    );
  } catch (error) {
    return {
      status: "rejected",
      code: "storage-unavailable",
      message: error instanceof Error ? error.message : "The import transaction could not start.",
      errors: [],
    };
  }
  const done = transactionOutcome(transaction, "Apply import");
  try {
    const project = await requestToPromise(transaction.objectStore("projects").get(input.projectId));
    if (!project) {
      throw new ImportRejectedError("unknown-project", `Unknown project ${input.projectId}.`);
    }

    const duplicateVersion = await requestToPromise(
      transaction
        .objectStore("datasetVersions")
        .index("projectVersion")
        .get([input.projectId, input.datasetVersion]) as IDBRequest<DatasetVersion | undefined>,
    );
    if (duplicateVersion) {
      throw new ImportRejectedError(
        "dataset-version-exists",
        `Dataset version ${input.datasetVersion} of this project already exists and is immutable.`,
      );
    }

    const samples = await requestToPromise(
      transaction.objectStore("samples").index("projectId").getAll(input.projectId) as IDBRequest<
        EggSample[]
      >,
    );
    // Observation ids are the store's primary key, so a collision across projects
    // would overwrite another project's row: collect every id, not just this
    // project's, and let the planner refuse the duplicate.
    const existingObservationIds = (
      await requestToPromise(transaction.objectStore("observations").getAllKeys())
    ).map(String);
    const existingVersions = await requestToPromise(
      transaction.objectStore("datasetVersions").index("projectId").getAll(input.projectId) as IDBRequest<
        DatasetVersion[]
      >,
    );

    const outcome = planImport({
      projectId: input.projectId,
      datasetVersion: input.datasetVersion,
      format: input.format,
      fileName: input.fileName,
      createdAt: input.createdAt,
      fileBytes: input.fileBytes,
      observationIdPrefix: input.observationIdPrefix,
      rows: input.rows,
      samples,
      existingObservationIds,
      existingDatasetVersions: existingVersions.map((record) => record.version),
      bounds: input.bounds,
      policy: input.policy,
    });
    if (outcome.status === "rejected") {
      throw new ImportRejectedError(outcome.code, outcome.message, outcome.errors);
    }

    const plan: ImportPlan = outcome.plan;
    const observationStore = transaction.objectStore("observations");
    for (const observation of plan.observations) observationStore.put(observation);
    transaction.objectStore("imports").put(plan.importRecord);

    const storedObservations = await requestToPromise(
      observationStore.index("projectId").getAll(input.projectId) as IDBRequest<Observation[]>,
    );
    const derivedValues = await requestToPromise(
      transaction.objectStore("derivedValues").index("projectId").getAll(input.projectId) as IDBRequest<
        DerivedValue[]
      >,
    );
    const record = buildDatasetVersionRecord({
      projectId: input.projectId,
      version: plan.datasetVersion,
      createdAt: plan.createdAt,
      samples,
      observations: storedObservations,
      derivedValues,
    });
    transaction.objectStore("datasetVersions").put(record);
    await done;

    return {
      status: "applied",
      observations: plan.observations,
      importRecord: plan.importRecord,
      datasetVersion: record,
      skipped: plan.skipped,
      warnings: plan.warnings,
      rowCount: plan.rowCount,
    };
  } catch (error) {
    try {
      transaction.abort();
    } catch {
      /* the transaction already finished; the rejection below carries the reason */
    }
    await done.catch(() => undefined);
    if (error instanceof ImportRejectedError) {
      return { status: "rejected", code: error.code, message: error.message, errors: error.errors };
    }
    return {
      status: "rejected",
      code: "storage-unavailable",
      message: error instanceof Error ? error.message : "Import could not be written.",
      errors: [],
    };
  }
}

/**
 * Snapshots the project's stored rows as one immutable dataset version, in a
 * single transaction. The fingerprint comes from the rows as they are, so two
 * snapshots of unchanged data produce the same hash and an existing version
 * number is refused rather than overwritten.
 */
export async function snapshotDatasetVersion(
  projectId: string,
  version: number,
  createdAt: string,
): Promise<DatasetVersion> {
  const db = await openDb();
  const transaction = db.transaction(
    ["projects", "samples", "observations", "derivedValues", "datasetVersions"],
    "readwrite",
  );
  const done = transactionOutcome(transaction, "Snapshot dataset version");
  try {
    const project = await requestToPromise(transaction.objectStore("projects").get(projectId));
    if (!project) throw new Error(`Dataset version references unknown project ${projectId}.`);
    const existing = await requestToPromise(
      transaction.objectStore("datasetVersions").get(datasetVersionId(projectId, version)) as IDBRequest<
        DatasetVersion | undefined
      >,
    );
    if (existing)
      throw new Error(`Dataset version ${version} of this project already exists and is immutable.`);
    const samples = await requestToPromise(
      transaction.objectStore("samples").index("projectId").getAll(projectId) as IDBRequest<EggSample[]>,
    );
    const observations = await requestToPromise(
      transaction.objectStore("observations").index("projectId").getAll(projectId) as IDBRequest<
        Observation[]
      >,
    );
    const derivedValues = await requestToPromise(
      transaction.objectStore("derivedValues").index("projectId").getAll(projectId) as IDBRequest<
        DerivedValue[]
      >,
    );
    const record = buildDatasetVersionRecord({
      projectId,
      version,
      createdAt,
      samples,
      observations,
      derivedValues,
    });
    transaction.objectStore("datasetVersions").put(record);
    await done;
    return record;
  } catch (error) {
    return abortAndThrow(transaction, done, error, "Dataset version could not be snapshotted.");
  }
}

// ---------------------------------------------------------------------------
// Backup and restore
// ---------------------------------------------------------------------------

export async function exportEggQualityBackupData(): Promise<EggQualityBackupData> {
  const db = await openDb();
  const read = <T>(store: EggQualityStoreName) =>
    requestToPromise(db.transaction(store, "readonly").objectStore(store).getAll() as IDBRequest<T[]>);
  const [
    projects,
    flocks,
    treatments,
    samples,
    observations,
    derivedValues,
    datasetVersions,
    imports,
    exports,
  ] = await Promise.all([
    read<LabProject>("projects"),
    read<Flock>("flocks"),
    read<Treatment>("treatments"),
    read<EggSample>("samples"),
    read<Observation>("observations"),
    read<DerivedValue>("derivedValues"),
    read<DatasetVersion>("datasetVersions"),
    read<ImportRecord>("imports"),
    read<ExportRecord>("exports"),
  ]);
  return {
    projects,
    flocks,
    treatments,
    samples,
    observations,
    derivedValues,
    datasetVersions,
    imports,
    exports,
  };
}

/** Full JSON bundle with schema version and content fingerprint. */
export async function createEggQualityBackup(createdAt: string): Promise<EggQualityBackupBundle> {
  const data = await exportEggQualityBackupData();
  return buildBackupBundle(data, createdAt);
}

/**
 * Restores a bundle atomically into an empty database. The bundle is validated
 * completely before the transaction opens, and every store is written inside
 * one transaction: a malformed or partially valid bundle restores nothing.
 */
export async function restoreEggQualityBackup(input: unknown): Promise<EggQualityBackupBundle> {
  const parsed = parseBackupBundle(input);
  if (!parsed.ok) {
    throw new Error(`Backup rejected: ${parsed.errors.join(" ")}`);
  }
  const bundle = parsed.bundle;
  const db = await openDb();
  const transaction = db.transaction([...EGG_QUALITY_STORES], "readwrite");
  const done = transactionOutcome(transaction, "Restore egg-quality backup");
  try {
    const counts = await Promise.all(
      EGG_QUALITY_STORES.map((name) => requestToPromise(transaction.objectStore(name).count())),
    );
    if (counts.some((count) => count > 0)) {
      throw new Error(
        "Restore requires an empty egg-quality database. Export and clear existing data first.",
      );
    }
    for (const name of EGG_QUALITY_STORES) {
      const rows: readonly { readonly id: string }[] = bundle.data[name];
      const store = transaction.objectStore(name);
      for (const row of rows) store.put(row);
    }
    await done;
  } catch (error) {
    return abortAndThrow(transaction, done, error, "Egg-quality backup could not be restored.");
  }
  return bundle;
}

/** Empties every product store. The database and its schema version stay. */
export async function clearEggQualityData(): Promise<void> {
  const db = await openDb();
  const transaction = db.transaction([...EGG_QUALITY_STORES], "readwrite");
  const done = transactionOutcome(transaction, "Clear egg-quality data");
  try {
    for (const name of EGG_QUALITY_STORES) transaction.objectStore(name).clear();
    await done;
  } catch (error) {
    return abortAndThrow(transaction, done, error, "Egg-quality data could not be cleared.");
  }
}
