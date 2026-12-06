import type { DatasetAudit } from "./audit";
import { auditObservations } from "./audit";
import { canonicalObservationJson, sha256Hex } from "./import";
import type { DatasetMetadata, DatasetVersion, Observation } from "./schema";
import {
  saveDatasetBundle,
  type ImportRecord,
  type StoredAudit,
  type StoredDatasetVersion,
  type StoredObservation,
} from "./db";

export interface DatasetVersionPlan {
  metadata: DatasetMetadata;
  version: StoredDatasetVersion;
  observations: StoredObservation[];
  audit: StoredAudit;
  importRecord: ImportRecord;
}

/**
 * Builds an immutable snapshot for an existing dataset. The new version carries
 * forward all previous observations and appends the validated new rows. Existing
 * observation IDs are rejected instead of silently overwritten.
 */
export async function planDatasetVersion(input: {
  dataset: DatasetMetadata;
  currentObservations: Observation[];
  newObservations: Observation[];
  format: ImportRecord["format"];
  fileName: string | null;
  now?: string;
}): Promise<DatasetVersionPlan> {
  const { dataset, currentObservations, newObservations } = input;
  if (newObservations.length === 0) throw new Error("At least one new observation is required.");
  const now = input.now ?? new Date().toISOString();
  const version = dataset.currentVersion + 1;
  const existingIds = new Set(currentObservations.map((observation) => observation.observationId));
  const seen = new Set<string>();
  for (const observation of newObservations) {
    if (existingIds.has(observation.observationId)) throw new Error(`Observation ID already exists in this dataset: ${observation.observationId}.`);
    if (seen.has(observation.observationId)) throw new Error(`Duplicate observation ID in the appended data: ${observation.observationId}.`);
    seen.add(observation.observationId);
  }
  const combined = [...currentObservations, ...newObservations].map((observation) => ({
    ...observation,
    datasetId: dataset.datasetId,
    datasetVersion: version,
  }));
  const audit = auditObservations(combined);
  const contentHash = await sha256Hex(canonicalObservationJson(combined));
  const trust = combineTrust(dataset, combined);
  const metadata: DatasetMetadata = {
    ...dataset,
    updatedAt: now,
    currentVersion: version,
    isSynthetic: trust.isSynthetic,
    verificationStatus: trust.verificationStatus,
    licenseStatus: trust.licenseStatus,
  };
  const auditSummary = summariseAudit(audit);
  const versionRecord: StoredDatasetVersion = {
    datasetId: dataset.datasetId,
    version,
    createdAt: now,
    observationCount: combined.length,
    targetIds: [...new Set(combined.map((observation) => observation.targetId))],
    species: [...new Set(combined.map((observation) => observation.species))],
    contentHash,
    parentVersion: dataset.currentVersion,
    immutable: true,
    auditSummary,
    key: `${dataset.datasetId}@${version}`,
  };
  const observations: StoredObservation[] = combined.map((observation) => ({
    ...observation,
    key: `${dataset.datasetId}@${version}:${observation.observationId}`,
    datasetKey: `${dataset.datasetId}@${version}`,
  }));
  const storedAudit: StoredAudit = {
    ...audit,
    datasetKey: `${dataset.datasetId}@${version}`,
    datasetId: dataset.datasetId,
    version,
    createdAt: now,
  };
  const importRecord: ImportRecord = {
    importId: `import-${crypto.randomUUID()}`,
    datasetId: dataset.datasetId,
    version,
    createdAt: now,
    format: input.format,
    fileName: input.fileName,
    rowCount: newObservations.length,
    errorCount: 0,
    warningCount: audit.warnings.length,
  };
  return { metadata, version: versionRecord, observations, audit: storedAudit, importRecord };
}

export async function appendDatasetVersion(input: {
  dataset: DatasetMetadata;
  currentObservations: Observation[];
  newObservations: Observation[];
  format: ImportRecord["format"];
  fileName: string | null;
}): Promise<DatasetVersionPlan> {
  const plan = await planDatasetVersion(input);
  await saveDatasetBundle(plan);
  return plan;
}

export function summariseAudit(audit: DatasetAudit): DatasetVersion["auditSummary"] {
  return {
    observationCount: audit.observationCount,
    missingValues: audit.missingValues,
    duplicateIds: audit.duplicateIds,
    provenanceIncomplete: audit.provenanceIncomplete,
    licensingIncomplete: audit.licensingIncomplete,
    groupCount: audit.studyCount + audit.flockCount + audit.treatmentGroupCount,
    repeatedMeasurementGroups: audit.repeatedMeasurementGroups,
    leakageWarnings: audit.leakageWarnings,
  };
}

function combineTrust(dataset: DatasetMetadata, observations: Observation[]): Pick<DatasetMetadata, "isSynthetic" | "verificationStatus" | "licenseStatus"> {
  const isSynthetic = dataset.isSynthetic || observations.some((observation) => observation.isSynthetic);
  const verificationStatus = observations.some((observation) => observation.verificationStatus === "unverified")
    ? "unverified"
    : observations.some((observation) => observation.verificationStatus === "synthetic")
      ? "synthetic"
      : dataset.verificationStatus;
  const licenseStatus = observations.some((observation) => observation.licenseStatus === "LICENSE_UNRESOLVED")
    ? "LICENSE_UNRESOLVED"
    : dataset.licenseStatus;
  return { isSynthetic, verificationStatus, licenseStatus };
}
