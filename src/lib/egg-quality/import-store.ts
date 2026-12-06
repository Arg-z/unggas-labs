import { checkImportLimits } from "./constants";
import {
  EGG_QUALITY_SCHEMA_VERSION,
  MEASUREMENT_FIELDS,
  MEASUREMENT_FIELD_KEYS,
  importRecordSchema,
  observationSchema,
  type EggSample,
  type ImportRecord,
  type MeasurementFieldKey,
  type Observation,
  type ObservationType,
} from "./schema";
import {
  buildMeasurementRecord,
  canonicalValues,
  validateLocatedMeasurement,
  validateMeasurement,
  validateObservationDomain,
  type MeasurementValidation,
  type PlausibilityBounds,
} from "./validation";

/**
 * Import planning for the Egg Quality Laboratory (acceptance A7).
 *
 * The plan is the whole decision: which raw cells become which canonical
 * measurements, which rows are refused and why, and what the resulting
 * observations and import record look like. It is pure — no storage, no clock,
 * no file reading — so the rules can be tested exhaustively and the
 * transactional writer in `db.ts` only has to write what the plan approved.
 *
 * Two guarantees come from that split:
 *
 * 1. **Nothing is accepted silently.** Every rejected cell or row is returned
 *    with its row number, its field and a message. A blank cell is *missing*
 *    (A4), never zero; a row with no usable measurement is refused.
 * 2. **No partial acceptance.** By default one bad row rejects the whole
 *    import. The `skip-invalid` policy is opt-in, and then the refused rows are
 *    still listed in `skipped` — they are never dropped quietly.
 */

export type ImportRowPolicy = "reject-import" | "skip-invalid";

export type ImportFormatName = "csv" | "json";

export interface ImportRowInput {
  /** 1-based line number in the source file, used for the observation id and every message. */
  readonly rowNumber: number;
  /** Sample label of an existing sample of this project. */
  readonly sampleLabel: string;
  readonly observationType?: ObservationType;
  readonly aggregateSampleSize?: number | null;
  readonly notes?: string | null;
  /** Raw cell text per mapped measurement field; blank or absent means missing. */
  readonly cells: Readonly<Partial<Record<MeasurementFieldKey, string>>>;
}

export interface ImportPlanInput {
  readonly projectId: string;
  /** New immutable dataset version this import creates. */
  readonly datasetVersion: number;
  readonly format: ImportFormatName;
  readonly fileName: string | null;
  /** Injected clock: the single timestamp written to the rows and the import record. */
  readonly createdAt: string;
  readonly fileBytes: number;
  /** Id stem for the created observations; ids are `<prefix>-00001` per row number. */
  readonly observationIdPrefix: string;
  readonly rows: readonly ImportRowInput[];
  /** Samples of the project, as read inside the write transaction. */
  readonly samples: readonly EggSample[];
  /** Observation ids already stored for the project. */
  readonly existingObservationIds: readonly string[];
  /** Dataset version numbers already stored for the project. */
  readonly existingDatasetVersions: readonly number[];
  /** Unusual-but-valid bounds; a value outside them is stored with a warning (A5). */
  readonly bounds?: PlausibilityBounds;
  /** Defaults to `reject-import`. */
  readonly policy?: ImportRowPolicy;
}

export type ImportRowIssueCode =
  | "unknown-sample"
  | "empty-sample-label"
  | "no-measurements"
  | "impossible-value"
  | "unusual-value"
  | "schema"
  | "duplicate-id"
  | "duplicate-row-number"
  | "invalid-aggregate-size";

export interface ImportRowIssue {
  readonly rowNumber: number;
  readonly code: ImportRowIssueCode;
  /** The validator's own code when the issue came from `validation.ts`. */
  readonly validationCode: string | null;
  readonly field: MeasurementFieldKey | null;
  readonly message: string;
}

export type ImportRejectionCode =
  | "file-too-large"
  | "too-many-rows"
  | "no-rows"
  | "invalid-prefix"
  | "invalid-dataset-version"
  | "dataset-version-exists"
  | "rows-rejected";

export interface ImportPlan {
  readonly projectId: string;
  readonly datasetVersion: number;
  readonly createdAt: string;
  readonly policy: ImportRowPolicy;
  readonly observations: readonly Observation[];
  readonly importRecord: ImportRecord;
  /** Rows the plan refused; empty under `reject-import` because the plan then rejects outright. */
  readonly skipped: readonly ImportRowIssue[];
  /** Unusual-but-valid values that were stored with a warning flag (A5). */
  readonly warnings: readonly ImportRowIssue[];
  readonly rowCount: number;
  readonly acceptedCount: number;
}

export type ImportPlanOutcome =
  | { readonly status: "ok"; readonly plan: ImportPlan }
  | {
      readonly status: "rejected";
      readonly code: ImportRejectionCode;
      readonly message: string;
      readonly errors: readonly ImportRowIssue[];
    };

const ID_ROW_DIGITS = 5;

/** Deterministic observation id for one row: same file, same ids, same order. */
export function observationIdFor(prefix: string, rowNumber: number): string {
  return `${prefix}-${String(rowNumber).padStart(ID_ROW_DIGITS, "0")}`;
}

/** Deterministic import-record id: one import record per dataset version. */
export function importRecordIdFor(projectId: string, datasetVersion: number): string {
  return `import-${projectId}-v${datasetVersion}`;
}

function rejected(
  code: ImportRejectionCode,
  message: string,
  errors: readonly ImportRowIssue[] = [],
): ImportPlanOutcome {
  return { status: "rejected", code, message, errors };
}

interface RowOutcome {
  readonly observation: Observation | null;
  readonly issues: readonly ImportRowIssue[];
  readonly warnings: readonly ImportRowIssue[];
}

function validateCells(
  row: ImportRowInput,
  bounds: PlausibilityBounds | undefined,
): {
  readonly validations: readonly MeasurementValidation[];
  readonly issues: ImportRowIssue[];
  readonly warnings: ImportRowIssue[];
} {
  const validations: MeasurementValidation[] = [];
  const issues: ImportRowIssue[] = [];
  const warnings: ImportRowIssue[] = [];

  for (const field of MEASUREMENT_FIELD_KEYS) {
    const raw = row.cells[field];
    if (raw === undefined || raw === null) continue;
    const text = String(raw).trim();
    if (text.length === 0) continue;
    const definition = MEASUREMENT_FIELDS[field];
    const validation = definition.multiReading
      ? validateLocatedMeasurement({
          field,
          unit: definition.canonicalUnit,
          readings: [{ location: null, value: text }],
          bounds,
        })
      : validateMeasurement({ field, value: text, unit: definition.canonicalUnit, bounds });

    if (validation.status === "rejected") {
      for (const error of validation.errors) {
        issues.push({
          rowNumber: row.rowNumber,
          code: "impossible-value",
          validationCode: error.code,
          field,
          message: error.message,
        });
      }
      continue;
    }
    if (validation.status === "missing") continue;
    validations.push(validation);
    for (const warning of validation.warnings) {
      warnings.push({
        rowNumber: row.rowNumber,
        code: "unusual-value",
        validationCode: warning.code,
        field,
        message: warning.message,
      });
    }
  }

  return { validations, issues, warnings };
}

/**
 * One issue per row per distinct finding. A single bad cell can trip a
 * field-level rule and, as a consequence, leave the row without a usable
 * measurement; reporting both would count one defect twice, so consequences are
 * suppressed and identical findings are collapsed.
 */
function dedupeIssues(issues: readonly ImportRowIssue[]): ImportRowIssue[] {
  const seen = new Set<string>();
  const unique: ImportRowIssue[] = [];
  for (const issue of issues) {
    const key = [
      issue.rowNumber,
      issue.code,
      issue.validationCode ?? "",
      issue.field ?? "",
      issue.message,
    ].join("|");
    if (seen.has(key)) continue;
    seen.add(key);
    unique.push(issue);
  }
  return unique;
}

function planRow(
  row: ImportRowInput,
  input: ImportPlanInput,
  samplesByLabel: ReadonlyMap<string, EggSample>,
  takenIds: Set<string>,
): RowOutcome {
  const issues: ImportRowIssue[] = [];
  const warnings: ImportRowIssue[] = [];
  const label = typeof row.sampleLabel === "string" ? row.sampleLabel.trim() : "";
  if (label.length === 0) {
    return {
      observation: null,
      issues: [
        {
          rowNumber: row.rowNumber,
          code: "empty-sample-label",
          validationCode: null,
          field: null,
          message: "The row has no sample label.",
        },
      ],
      warnings,
    };
  }
  const sample = samplesByLabel.get(label);
  if (!sample) {
    return {
      observation: null,
      issues: [
        {
          rowNumber: row.rowNumber,
          code: "unknown-sample",
          validationCode: null,
          field: null,
          message: `No sample labelled "${label}" exists in this project. Create the samples before importing their measurements.`,
        },
      ],
      warnings,
    };
  }

  const observationType: ObservationType = row.observationType ?? "individual";
  const aggregateSampleSize = row.aggregateSampleSize ?? null;
  if (observationType === "aggregate") {
    if (
      typeof aggregateSampleSize !== "number" ||
      !Number.isInteger(aggregateSampleSize) ||
      aggregateSampleSize <= 0
    ) {
      return {
        observation: null,
        issues: [
          {
            rowNumber: row.rowNumber,
            code: "invalid-aggregate-size",
            validationCode: null,
            field: null,
            message: "An aggregate row must state the positive group size it summarises.",
          },
        ],
        warnings,
      };
    }
  } else if (aggregateSampleSize !== null) {
    return {
      observation: null,
      issues: [
        {
          rowNumber: row.rowNumber,
          code: "invalid-aggregate-size",
          validationCode: null,
          field: null,
          message: "Only an aggregate row carries a group size.",
        },
      ],
      warnings,
    };
  }

  const cells = validateCells(row, input.bounds);
  issues.push(...cells.issues);
  warnings.push(...cells.warnings);

  const built = buildMeasurementRecord(cells.validations);
  if (Object.keys(built.record).length === 0) {
    // When a rejected cell already explains the row, "no usable measurement" is
    // its consequence, not a second defect.
    const explained = issues.length > 0;
    return {
      observation: null,
      issues: dedupeIssues(
        explained
          ? issues
          : [
              ...issues,
              {
                rowNumber: row.rowNumber,
                code: "no-measurements",
                validationCode: null,
                field: null,
                message: "The row holds no usable measurement; blank cells are missing, never zero.",
              },
            ],
      ),
      warnings,
    };
  }

  for (const error of validateObservationDomain(canonicalValues(built.record)).errors) {
    issues.push({
      rowNumber: row.rowNumber,
      code: "impossible-value",
      validationCode: error.code,
      field: error.field === "cross-field" ? null : error.field,
      message: error.message,
    });
  }
  if (issues.length > 0) return { observation: null, issues: dedupeIssues(issues), warnings };

  const id = observationIdFor(input.observationIdPrefix, row.rowNumber);
  if (takenIds.has(id)) {
    return {
      observation: null,
      issues: [
        {
          rowNumber: row.rowNumber,
          code: "duplicate-id",
          validationCode: null,
          field: null,
          message: `Observation id "${id}" already exists or repeats in this import.`,
        },
      ],
      warnings,
    };
  }

  const parsed = observationSchema.safeParse({
    schemaVersion: EGG_QUALITY_SCHEMA_VERSION,
    id,
    projectId: input.projectId,
    sampleId: sample.id,
    observationType,
    measurements: built.record,
    aggregateSampleSize,
    sourceCitation: null,
    notes: row.notes ?? null,
    datasetVersion: input.datasetVersion,
    createdAt: input.createdAt,
  });
  if (!parsed.success) {
    return {
      observation: null,
      issues: parsed.error.issues.map((issue) => ({
        rowNumber: row.rowNumber,
        code: "schema" as const,
        validationCode: null,
        field: null,
        message: `${issue.path.join(".") || "$"}: ${issue.message}`,
      })),
      warnings,
    };
  }

  takenIds.add(id);
  return { observation: parsed.data, issues: [], warnings };
}

/**
 * Validates every row and decides what one import writes. Pure: the caller
 * supplies the samples, existing ids and versions it read.
 */
export function planImport(input: ImportPlanInput): ImportPlanOutcome {
  const policy = input.policy ?? "reject-import";
  const limits = checkImportLimits(input.fileBytes, input.rows.length);
  if (!limits.ok)
    return rejected(
      limits.code === "file-too-large" ? "file-too-large" : "too-many-rows",
      limits.message ?? "Import exceeds a resource limit.",
    );
  if (input.rows.length === 0) return rejected("no-rows", "The import has no data rows.");

  const prefix = input.observationIdPrefix.trim();
  if (prefix.length === 0 || prefix.length > 120) {
    return rejected("invalid-prefix", "The observation id prefix must be between 1 and 120 characters.");
  }
  if (!Number.isInteger(input.datasetVersion) || input.datasetVersion <= 0) {
    return rejected("invalid-dataset-version", "The dataset version must be a positive integer.");
  }
  if (input.existingDatasetVersions.includes(input.datasetVersion)) {
    return rejected(
      "dataset-version-exists",
      `Dataset version ${input.datasetVersion} of this project already exists and is immutable.`,
    );
  }

  const samplesByLabel = new Map<string, EggSample>();
  for (const sample of input.samples) {
    if (sample.projectId !== input.projectId) continue;
    samplesByLabel.set(sample.sampleLabel.trim(), sample);
  }

  const takenIds = new Set(input.existingObservationIds);
  const seenRowNumbers = new Set<number>();
  const observations: Observation[] = [];
  const skipped: ImportRowIssue[] = [];
  const warnings: ImportRowIssue[] = [];

  for (const row of input.rows) {
    if (!Number.isInteger(row.rowNumber) || row.rowNumber <= 0) {
      skipped.push({
        rowNumber: row.rowNumber,
        code: "duplicate-row-number",
        validationCode: null,
        field: null,
        message: "A row number must be a positive integer.",
      });
      continue;
    }
    if (seenRowNumbers.has(row.rowNumber)) {
      skipped.push({
        rowNumber: row.rowNumber,
        code: "duplicate-row-number",
        validationCode: null,
        field: null,
        message: `Row number ${row.rowNumber} appears more than once; row numbers are the observation id key.`,
      });
      continue;
    }
    seenRowNumbers.add(row.rowNumber);

    const outcome = planRow(row, input, samplesByLabel, takenIds);
    warnings.push(...outcome.warnings);
    if (outcome.observation) {
      observations.push(outcome.observation);
      continue;
    }
    skipped.push(...outcome.issues);
  }

  if (skipped.length > 0 && policy === "reject-import") {
    return rejected(
      "rows-rejected",
      `${skipped.length} row error(s); nothing was imported. Fix the rows or choose to skip invalid rows.`,
      skipped,
    );
  }
  if (observations.length === 0) {
    return rejected("rows-rejected", "No row could be imported; nothing was written.", skipped);
  }

  const importRecord = importRecordSchema.parse({
    schemaVersion: EGG_QUALITY_SCHEMA_VERSION,
    id: importRecordIdFor(input.projectId, input.datasetVersion),
    projectId: input.projectId,
    createdAt: input.createdAt,
    format: input.format,
    fileName: input.fileName,
    rowCount: observations.length,
    errorCount: skipped.length,
    warningCount: warnings.length,
    datasetVersion: input.datasetVersion,
  });

  return {
    status: "ok",
    plan: {
      projectId: input.projectId,
      datasetVersion: input.datasetVersion,
      createdAt: input.createdAt,
      policy,
      observations,
      importRecord,
      skipped,
      warnings,
      rowCount: input.rows.length,
      acceptedCount: observations.length,
    },
  };
}

/** Re-exported so callers of the planner do not import from `schema` directly. */
export type { ImportRecord };
