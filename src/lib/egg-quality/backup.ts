import { z } from "zod";
import {
  EGG_QUALITY_DB_NAME,
  EGG_QUALITY_DB_VERSION,
  EGG_QUALITY_SCHEMA_VERSION,
  datasetVersionSchema,
  derivedValueSchema,
  eggSampleSchema,
  exportRecordSchema,
  flockSchema,
  importRecordSchema,
  labProjectSchema,
  observationSchema,
  treatmentSchema,
} from "./schema";
import { contentFingerprint } from "./hash";

/**
 * Whole-database backup bundle for the Egg Quality Laboratory (A6, A15).
 *
 * The bundle is the only supported interchange format: one JSON document,
 * schema-versioned, namespaced by the database name, and fingerprinted so a
 * truncated or edited payload is rejected instead of half-restored. Restore is
 * all-or-nothing: `parseBackupBundle` decides on a complete plain object
 * before `db.ts` opens a single transaction.
 */

const FORBIDDEN_KEYS = ["__proto__", "prototype", "constructor"];

/** Rejects prototype-polluting keys anywhere in parsed JSON. */
export function assertPlainJson(value: unknown, path = "$"): void {
  if (value === null || typeof value !== "object") return;
  if (Array.isArray(value)) {
    value.forEach((item, index) => assertPlainJson(item, `${path}[${index}]`));
    return;
  }
  for (const [key, child] of Object.entries(value)) {
    if (FORBIDDEN_KEYS.includes(key)) throw new Error(`Backup contains a forbidden key "${key}" at ${path}.`);
    assertPlainJson(child, `${path}.${key}`);
  }
}

export const eggQualityBackupDataSchema = z.object({
  projects: z.array(labProjectSchema),
  flocks: z.array(flockSchema),
  treatments: z.array(treatmentSchema),
  samples: z.array(eggSampleSchema),
  observations: z.array(observationSchema),
  derivedValues: z.array(derivedValueSchema),
  datasetVersions: z.array(datasetVersionSchema),
  imports: z.array(importRecordSchema),
  exports: z.array(exportRecordSchema),
});
export type EggQualityBackupData = z.infer<typeof eggQualityBackupDataSchema>;

export const eggQualityBackupSchema = z.object({
  schemaVersion: z.literal(EGG_QUALITY_SCHEMA_VERSION),
  app: z.literal(EGG_QUALITY_DB_NAME),
  dbVersion: z.number().int().positive(),
  createdAt: z.string().datetime(),
  data: eggQualityBackupDataSchema,
  contentHash: z.string().trim().regex(/^[0-9a-f]{16}$/),
});
export type EggQualityBackupBundle = z.infer<typeof eggQualityBackupSchema>;

export function emptyBackupData(): EggQualityBackupData {
  return {
    projects: [],
    flocks: [],
    treatments: [],
    samples: [],
    observations: [],
    derivedValues: [],
    datasetVersions: [],
    imports: [],
    exports: [],
  };
}

function duplicateIds(rows: readonly { readonly id: string }[]): string[] {
  const seen = new Set<string>();
  const duplicates = new Set<string>();
  for (const row of rows) {
    if (seen.has(row.id)) duplicates.add(row.id);
    seen.add(row.id);
  }
  return Array.from(duplicates).sort();
}

function duplicateComposite(rows: readonly { readonly [key: string]: unknown }[], keys: readonly string[]): string[] {
  const seen = new Set<string>();
  const duplicates = new Set<string>();
  for (const row of rows) {
    const composite = keys.map((key) => String(row[key])).join("\u0000");
    if (seen.has(composite)) duplicates.add(keys.map((key) => String(row[key])).join(" / "));
    seen.add(composite);
  }
  return Array.from(duplicates).sort();
}

/**
 * Referential integrity of a bundle. Every rule names the reference it checks,
 * because a silently repaired reference is a corrupted study.
 */
export function checkBackupDataIntegrity(data: EggQualityBackupData): readonly string[] {
  const errors: string[] = [];

  const stores: ReadonlyArray<{ readonly label: string; readonly rows: readonly { readonly id: string }[] }> = [
    { label: "project", rows: data.projects },
    { label: "flock", rows: data.flocks },
    { label: "treatment", rows: data.treatments },
    { label: "sample", rows: data.samples },
    { label: "observation", rows: data.observations },
    { label: "derived value", rows: data.derivedValues },
    { label: "dataset version", rows: data.datasetVersions },
    { label: "import record", rows: data.imports },
    { label: "export record", rows: data.exports },
  ];
  for (const store of stores) {
    for (const id of duplicateIds(store.rows)) errors.push(`Duplicate ${store.label} id "${id}".`);
  }

  const projectIds = new Set(data.projects.map((project) => project.id));
  const flockById = new Map(data.flocks.map((flock) => [flock.id, flock]));
  const treatmentById = new Map(data.treatments.map((treatment) => [treatment.id, treatment]));
  const sampleById = new Map(data.samples.map((sample) => [sample.id, sample]));
  const observationById = new Map(data.observations.map((observation) => [observation.id, observation]));

  for (const flock of data.flocks) {
    if (!projectIds.has(flock.projectId)) errors.push(`Flock "${flock.id}" references unknown project "${flock.projectId}".`);
  }
  for (const treatment of data.treatments) {
    if (!projectIds.has(treatment.projectId)) {
      errors.push(`Treatment "${treatment.id}" references unknown project "${treatment.projectId}".`);
    }
  }
  for (const duplicate of duplicateComposite(data.flocks, ["projectId", "label"])) {
    errors.push(`Duplicate flock label in one project: "${duplicate}".`);
  }
  for (const duplicate of duplicateComposite(data.treatments, ["projectId", "label"])) {
    errors.push(`Duplicate treatment label in one project: "${duplicate}".`);
  }

  for (const sample of data.samples) {
    if (!projectIds.has(sample.projectId)) {
      errors.push(`Sample "${sample.id}" references unknown project "${sample.projectId}".`);
    }
    if (sample.flockId !== null) {
      const flock = flockById.get(sample.flockId);
      if (!flock) errors.push(`Sample "${sample.id}" references unknown flock "${sample.flockId}".`);
      else if (flock.projectId !== sample.projectId) {
        errors.push(`Sample "${sample.id}" references flock "${flock.id}" of another project.`);
      }
    }
    if (sample.treatmentId !== null) {
      const treatment = treatmentById.get(sample.treatmentId);
      if (!treatment) errors.push(`Sample "${sample.id}" references unknown treatment "${sample.treatmentId}".`);
      else if (treatment.projectId !== sample.projectId) {
        errors.push(`Sample "${sample.id}" references treatment "${treatment.id}" of another project.`);
      }
    }
  }
  for (const duplicate of duplicateComposite(data.samples, ["projectId", "sampleLabel"])) {
    errors.push(`Duplicate sample label in one project: "${duplicate}".`);
  }

  for (const observation of data.observations) {
    if (!projectIds.has(observation.projectId)) {
      errors.push(`Observation "${observation.id}" references unknown project "${observation.projectId}".`);
    }
    const sample = sampleById.get(observation.sampleId);
    if (!sample) errors.push(`Observation "${observation.id}" references unknown sample "${observation.sampleId}".`);
    else if (sample.projectId !== observation.projectId) {
      errors.push(
        `Observation "${observation.id}" and sample "${sample.id}" belong to different projects (${observation.projectId} / ${sample.projectId}).`,
      );
    }
  }

  for (const derived of data.derivedValues) {
    if (!projectIds.has(derived.projectId)) {
      errors.push(`Derived value "${derived.id}" references unknown project "${derived.projectId}".`);
    }
    const observation = observationById.get(derived.observationId);
    if (!observation) {
      errors.push(`Derived value "${derived.id}" references unknown observation "${derived.observationId}".`);
      continue;
    }
    if (observation.projectId !== derived.projectId) {
      errors.push(`Derived value "${derived.id}" belongs to a project other than its observation.`);
    }
    if (observation.datasetVersion !== derived.datasetVersion) {
      errors.push(
        `Derived value "${derived.id}" was computed on dataset version ${derived.datasetVersion}, but its observation belongs to ${observation.datasetVersion}.`,
      );
    }
  }

  for (const version of data.datasetVersions) {
    if (!projectIds.has(version.projectId)) {
      errors.push(`Dataset version "${version.id}" references unknown project "${version.projectId}".`);
    }
  }
  for (const duplicate of duplicateComposite(data.datasetVersions, ["projectId", "version"])) {
    errors.push(`Duplicate dataset version number in one project: "${duplicate}".`);
  }

  for (const record of data.imports) {
    if (!projectIds.has(record.projectId)) errors.push(`Import record "${record.id}" references unknown project.`);
  }
  for (const record of data.exports) {
    if (!projectIds.has(record.projectId)) errors.push(`Export record "${record.id}" references unknown project.`);
  }

  return errors;
}

/** Builds a fingerprint-consistent bundle from already-typed rows. */
export function buildBackupBundle(data: EggQualityBackupData, createdAt: string): EggQualityBackupBundle {
  const parsed = eggQualityBackupDataSchema.parse(data);
  return {
    schemaVersion: EGG_QUALITY_SCHEMA_VERSION,
    app: EGG_QUALITY_DB_NAME,
    dbVersion: EGG_QUALITY_DB_VERSION,
    createdAt,
    data: parsed,
    contentHash: contentFingerprint(parsed),
  };
}

export type BackupParseResult =
  | { readonly ok: true; readonly bundle: EggQualityBackupBundle }
  | { readonly ok: false; readonly errors: readonly string[] };

/** Validates a bundle without touching storage; never throws on bad input. */
export function parseBackupBundle(input: unknown): BackupParseResult {
  let root: unknown = input;

  if (typeof input === "string") {
    try {
      root = JSON.parse(input);
    } catch {
      return { ok: false, errors: ["Backup JSON is malformed."] };
    }
  }

  try {
    assertPlainJson(root);
  } catch (error) {
    return { ok: false, errors: [error instanceof Error ? error.message : "Backup JSON is unsafe."] };
  }

  if (!root || typeof root !== "object" || Array.isArray(root)) {
    return { ok: false, errors: ["Backup root must be an object."] };
  }

  const record = root as Record<string, unknown>;
  if (record.schemaVersion !== EGG_QUALITY_SCHEMA_VERSION) {
    return { ok: false, errors: [`Unsupported backup schema version: ${String(record.schemaVersion)}.`] };
  }
  if (record.app !== EGG_QUALITY_DB_NAME) {
    return { ok: false, errors: [`Backup belongs to another product: ${String(record.app)}.`] };
  }
  if (typeof record.dbVersion !== "number" || !Number.isInteger(record.dbVersion) || record.dbVersion > EGG_QUALITY_DB_VERSION) {
    return {
      ok: false,
      errors: [`Backup database version ${String(record.dbVersion)} cannot be restored by this build (${EGG_QUALITY_DB_VERSION}).`],
    };
  }

  const parsed = eggQualityBackupSchema.safeParse(root);
  if (!parsed.success) {
    const errors = parsed.error.issues.map((issue) => {
      const path = issue.path.length > 0 ? issue.path.join(".") : "$";
      return `${path}: ${issue.message}`;
    });
    return { ok: false, errors };
  }

  const integrityErrors = checkBackupDataIntegrity(parsed.data.data);
  if (integrityErrors.length > 0) return { ok: false, errors: integrityErrors };

  const expected = contentFingerprint(parsed.data.data);
  if (expected !== parsed.data.contentHash) {
    return { ok: false, errors: ["Backup content fingerprint does not match the payload."] };
  }

  return { ok: true, bundle: parsed.data };
}
