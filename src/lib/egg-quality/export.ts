import { csvRow } from "../csv-safety";
import {
  EGG_QUALITY_SCHEMA_VERSION,
  MEASUREMENT_FIELDS,
  type DatasetVersion,
  type DerivedValue,
  type EggSample,
  type LabProject,
  type MeasurementFieldKey,
  type Observation,
  type ObservationType,
} from "./schema";
import { REGISTRY_VERSION } from "./registry";
import { formulaProvenance, type ReferenceCitation } from "./provenance";
import {
  statisticDefinition,
  valueOrNull,
  type NumericSummary,
  type StatisticId,
  type StatisticValue,
  type TreatmentSummaryResult,
} from "./stats";

/**
 * Export serializers for the Egg Quality Laboratory (acceptance A7, A14).
 *
 * Two rules hold across every function here:
 *
 * 1. **Every CSV cell goes through `csv-safety`.** Sample labels, notes,
 *    citations and file names are user text; `csvRow` neutralizes a
 *    formula-leading cell and keeps quoting intact. Numbers are passed as
 *    numbers so a numeric cell is never rewritten.
 * 2. **Missing stays missing.** A missing value is an empty cell or `null`,
 *    never a zero (A4), and an undefined statistic carries its reason instead
 *    of a fabricated number (A13).
 *
 * The CSV shapes are long: one row per reading or per statistic. That keeps
 * every row self-describing (unit, protocol, quality, definition) at the cost of
 * repetition, which is the right trade for a lab file that will be read by a
 * person and a script.
 */

/** Kind tag of the portable analysis JSON; distinct from the whole-database backup. */
export const ANALYSIS_EXPORT_KIND = "egg-quality-analysis" as const;

/** Version of the analysis JSON layout (independent of the storage schema). */
export const ANALYSIS_EXPORT_VERSION = "1.0.0" as const;

/** The standing scientific-status statement every export carries (A14, B5, B7). */
export const ANALYSIS_SCIENTIFIC_STATUS =
  "Engineering status only. No formula in this product is biologically validated: every derived value rests on a recorded measurement and a cited equation, and validation against real flocks has not been achieved. These numbers are descriptive; no inferential statistic, grade or certification is claimed.";

const MEASUREMENTS_HEADERS = [
  "recordType",
  "projectId",
  "observationId",
  "sampleId",
  "sampleLabel",
  "observationType",
  "datasetVersion",
  "field",
  "registryId",
  "location",
  "value",
  "unit",
  "sourceUnit",
  "quality",
  "issues",
  "createdAt",
  "notes",
] as const;

const DERIVED_HEADERS = [
  "projectId",
  "observationId",
  "formulaId",
  "formulaVersion",
  "derivationClass",
  "status",
  "value",
  "unit",
  "missingInputs",
  "datasetVersion",
  "computedAt",
] as const;

const STATISTIC_HEADERS = [
  "projectId",
  "subjectId",
  "subjectLabel",
  "parameterKey",
  "parameterLabel",
  "unit",
  "protocolKey",
  "varianceBasis",
  "outlierRule",
  "n",
  "missing",
  "invalid",
  "statistic",
  "definition",
  "convention",
  "value",
  "status",
  "reason",
] as const;

const TREATMENT_HEADERS = [
  "projectId",
  "treatmentId",
  "treatmentLabel",
  "experimentalUnit",
  "policy",
  "observationsInGroup",
  "excludedFromGroup",
  "parameterKey",
  "unit",
  "protocolKey",
  "n",
  "missing",
  "invalid",
  "statistic",
  "value",
  "status",
  "reason",
  "pseudoreplicationWarning",
] as const;

/** One observation's stored measurements, long format. */
export interface MeasurementsCsvInput {
  readonly projectId: string;
  readonly samples: readonly EggSample[];
  readonly observations: readonly Observation[];
}

function sampleLabelFor(samples: readonly EggSample[], sampleId: string): string | null {
  const sample = samples.find((candidate) => candidate.id === sampleId);
  return sample ? sample.sampleLabel : null;
}

/** CSV of the raw measurements as recorded: every reading, its unit and its quality flag. */
export function measurementsCsv(input: MeasurementsCsvInput): string {
  const lines: string[] = [csvRow([...MEASUREMENTS_HEADERS])];
  const observations = [...input.observations]
    .filter((observation) => observation.projectId === input.projectId)
    .sort((left, right) => left.id.localeCompare(right.id));

  for (const observation of observations) {
    const sampleLabel = sampleLabelFor(input.samples, observation.sampleId);
    const fields = Object.keys(observation.measurements).sort() as MeasurementFieldKey[];
    for (const field of fields) {
      const entry = observation.measurements[field];
      if (!entry) continue;
      const definition = MEASUREMENT_FIELDS[field];
      for (const reading of entry.readings) {
        lines.push(
          csvRow([
            "measurement",
            observation.projectId,
            observation.id,
            observation.sampleId,
            sampleLabel,
            observation.observationType,
            observation.datasetVersion,
            field,
            definition.registryId,
            reading.location,
            reading.value,
            entry.unit,
            entry.sourceUnit,
            entry.quality,
            entry.issues.join("|"),
            observation.createdAt,
            observation.notes,
          ]),
        );
      }
    }
  }
  return `${lines.join("\n")}\n`;
}

/** CSV of stored derived values; a missing or refused value keeps an empty value cell. */
export function derivedValuesCsv(input: {
  readonly projectId: string;
  readonly derivedValues: readonly DerivedValue[];
}): string {
  const lines: string[] = [csvRow([...DERIVED_HEADERS])];
  const rows = [...input.derivedValues]
    .filter((value) => value.projectId === input.projectId)
    .sort((left, right) => left.id.localeCompare(right.id));
  for (const value of rows) {
    lines.push(
      csvRow([
        value.projectId,
        value.observationId,
        value.formulaId,
        value.formulaVersion,
        value.derivationClass,
        value.status,
        value.value,
        value.unit,
        value.missingInputs.join("|"),
        value.datasetVersion,
        value.computedAt,
      ]),
    );
  }
  return `${lines.join("\n")}\n`;
}

/** A named numeric summary: one project-level series or one treatment group. */
export interface StatisticSubject {
  readonly id: string;
  readonly label: string;
  readonly summary: NumericSummary;
}

/** Statistics a NumericSummary carries as a typed value or a count. */
export type SummaryStatisticId = Exclude<StatisticId, "pearson" | "spearman" | "outlierReview">;

const SUMMARY_STATISTICS: readonly SummaryStatisticId[] = [
  "n",
  "missing",
  "invalid",
  "mean",
  "median",
  "variance",
  "standardDeviation",
  "standardError",
  "min",
  "max",
  "range",
  "q1",
  "q3",
  "iqr",
  "cvPercent",
];

function statisticCells(id: SummaryStatisticId, summary: NumericSummary): readonly unknown[] {
  if (id === "n") return [summary.n, "defined", ""];
  if (id === "missing") return [summary.missing, "defined", ""];
  if (id === "invalid") return [summary.invalid, "defined", ""];
  const statistic: StatisticValue = summary[id];
  return [valueOrNull(statistic), statistic.status, statistic.status === "undefined" ? statistic.reason : ""];
}

function definitionCells(id: SummaryStatisticId): readonly unknown[] {
  const definition = statisticDefinition(id);
  return [definition?.definition ?? "", definition?.convention ?? ""];
}

/** CSV of descriptive statistics, one row per statistic, each row naming its definition. */
export function descriptiveStatisticsCsv(input: {
  readonly projectId: string;
  readonly subjects: readonly StatisticSubject[];
}): string {
  const lines: string[] = [csvRow([...STATISTIC_HEADERS])];
  for (const subject of [...input.subjects].sort((left, right) => left.id.localeCompare(right.id))) {
    const summary = subject.summary;
    for (const id of SUMMARY_STATISTICS) {
      const [value, status, reason] = statisticCells(id, summary);
      const [definition, convention] = definitionCells(id);
      lines.push(
        csvRow([
          input.projectId,
          subject.id,
          subject.label,
          summary.parameter.parameterKey,
          summary.parameter.label,
          summary.parameter.unit,
          summary.parameter.protocolKey,
          summary.varianceBasis,
          summary.outlierRule,
          summary.n,
          summary.missing,
          summary.invalid,
          id,
          definition,
          convention,
          value,
          status,
          reason,
        ]),
      );
    }
  }
  return `${lines.join("\n")}\n`;
}

/** CSV of treatment-level summaries, one row per group and statistic. */
export function treatmentSummariesCsv(input: {
  readonly projectId: string;
  readonly result: TreatmentSummaryResult;
}): string {
  const lines: string[] = [csvRow([...TREATMENT_HEADERS])];
  for (const group of input.result.groups) {
    const summary = group.summary;
    for (const id of SUMMARY_STATISTICS) {
      const [value, status, reason] = statisticCells(id, summary);
      lines.push(
        csvRow([
          input.projectId,
          group.treatmentId,
          group.treatmentLabel,
          group.independence.experimentalUnit,
          input.result.policy,
          group.observationsInGroup,
          group.excludedFromGroup.length,
          summary.parameter.parameterKey,
          summary.parameter.unit,
          summary.parameter.protocolKey,
          summary.n,
          summary.missing,
          summary.invalid,
          id,
          value,
          status,
          reason,
          group.independence.pseudoreplicationWarning,
        ]),
      );
    }
  }
  return `${lines.join("\n")}\n`;
}

// ---------------------------------------------------------------------------
// Portable analysis JSON (A14)
// ---------------------------------------------------------------------------

export interface AnalysisReference {
  readonly id: string;
  readonly citation: string;
  readonly doiOrUrl: string;
  readonly licence: string;
}

export interface AnalysisDerivedValue {
  readonly id: string;
  readonly formulaId: string;
  readonly formulaVersion: string;
  readonly derivationClass: string;
  readonly status: string;
  readonly value: number | null;
  readonly unit: string;
  readonly missingInputs: readonly string[];
  readonly computedAt: string;
  /** Null when the formula is unknown to this build; never a guessed citation. */
  readonly provenance: {
    readonly registryVersion: string;
    readonly title: string;
    readonly equation: string;
    readonly status: string;
    readonly limitationCount: number;
    readonly references: readonly AnalysisReference[];
  } | null;
}

export interface AnalysisMeasurement {
  readonly field: MeasurementFieldKey;
  readonly registryId: string | null;
  readonly unit: string;
  readonly sourceUnit: string;
  readonly quality: string;
  readonly issues: readonly string[];
  readonly readings: readonly { readonly location: string | null; readonly value: number }[];
}

export interface AnalysisObservation {
  readonly id: string;
  readonly sampleId: string;
  readonly sampleLabel: string | null;
  readonly observationType: ObservationType;
  readonly datasetVersion: number;
  readonly aggregateSampleSize: number | null;
  readonly createdAt: string;
  readonly notes: string | null;
  readonly measurements: readonly AnalysisMeasurement[];
  readonly derived: readonly AnalysisDerivedValue[];
}

export interface AnalysisSample {
  readonly id: string;
  readonly sampleLabel: string;
  readonly species: string;
  readonly breed: string | null;
  readonly flockId: string | null;
  readonly treatmentId: string | null;
  /** Bird or cage identifier when one was recorded; null when the record does not carry one. */
  readonly clusterId: string | null;
  readonly replicate: number;
  readonly samplingDate: string;
  readonly birdAgeDays: number | null;
  readonly storageDurationDays: number | null;
  readonly storageTempC: number | null;
  readonly protocol: EggSample["protocol"];
}

export interface AnalysisStatistics {
  readonly id: string;
  readonly label: string;
  readonly parameterKey: string;
  readonly parameterLabel: string;
  readonly unit: string;
  readonly protocolKey: string;
  readonly varianceBasis: string;
  readonly outlierRule: string;
  readonly n: number;
  readonly missing: number;
  readonly invalid: number;
  readonly notes: readonly string[];
  readonly outliers: readonly {
    readonly index: number;
    readonly value: number;
    readonly direction: string;
  }[];
  /**
   * One entry per statistic. The app's "when is this not defined" clause is
   * documentation the UI renders from `STATISTIC_DEFINITIONS` itself, so it is
   * not duplicated into the portable payload: `definition`, `convention`,
   * `minimumN`, the typed `status` and the machine-readable `reason` carry the
   * whole machine contract, and nothing here is an English copy of a rule.
   */
  readonly values: readonly {
    readonly statistic: StatisticId;
    readonly value: number | null;
    readonly status: "defined" | "undefined";
    readonly reason: string | null;
    readonly definition: string;
    readonly convention: string | null;
    readonly minimumN: number;
  }[];
}

export interface AnalysisJson {
  readonly kind: typeof ANALYSIS_EXPORT_KIND;
  readonly exportVersion: typeof ANALYSIS_EXPORT_VERSION;
  readonly schemaVersion: string;
  readonly registryVersion: string;
  readonly exportedAt: string;
  readonly appVersion: string;
  readonly scientificStatus: string;
  readonly project: {
    readonly id: string;
    readonly name: string;
    readonly createdAt: string;
    readonly researcher: string | null;
    readonly institution: string | null;
    readonly notes: string | null;
  };
  readonly datasetVersions: readonly DatasetVersion[];
  readonly samples: readonly AnalysisSample[];
  readonly observations: readonly AnalysisObservation[];
  readonly statistics: readonly AnalysisStatistics[];
  readonly treatmentSummaries: readonly TreatmentSummaryResult[];
}

export interface AnalysisJsonInput {
  readonly project: LabProject;
  readonly samples: readonly EggSample[];
  readonly observations: readonly Observation[];
  readonly derivedValues: readonly DerivedValue[];
  readonly datasetVersions?: readonly DatasetVersion[];
  readonly statistics?: readonly StatisticSubject[];
  readonly treatmentSummaries?: readonly TreatmentSummaryResult[];
  /** Injected clock: the export timestamp. */
  readonly exportedAt: string;
  /** Product version, supplied by the caller so the library carries no build constant. */
  readonly appVersion: string;
}

function analysisReference(reference: ReferenceCitation): AnalysisReference {
  return {
    id: reference.id,
    citation: reference.citation,
    doiOrUrl: reference.doiOrUrl,
    licence: reference.licence,
  };
}

function analysisDerivedValue(value: DerivedValue): AnalysisDerivedValue {
  const provenance = formulaProvenance(value.formulaId);
  return {
    id: value.id,
    formulaId: value.formulaId,
    formulaVersion: value.formulaVersion,
    derivationClass: value.derivationClass,
    status: value.status,
    value: value.value,
    unit: value.unit,
    missingInputs: value.missingInputs,
    computedAt: value.computedAt,
    provenance: provenance
      ? {
          registryVersion: provenance.registryVersion,
          title: provenance.title,
          equation: provenance.equation,
          status: provenance.status,
          limitationCount: provenance.limitations.length,
          references: provenance.references.map(analysisReference),
        }
      : null,
  };
}

function analysisObservation(
  observation: Observation,
  sampleLabel: string | null,
  derivedValues: readonly DerivedValue[],
): AnalysisObservation {
  const fields = Object.keys(observation.measurements).sort() as MeasurementFieldKey[];
  return {
    id: observation.id,
    sampleId: observation.sampleId,
    sampleLabel,
    observationType: observation.observationType,
    datasetVersion: observation.datasetVersion,
    aggregateSampleSize: observation.aggregateSampleSize,
    createdAt: observation.createdAt,
    notes: observation.notes,
    measurements: fields.flatMap((field) => {
      const entry = observation.measurements[field];
      if (!entry) return [];
      return [
        {
          field,
          registryId: MEASUREMENT_FIELDS[field].registryId,
          unit: entry.unit,
          sourceUnit: entry.sourceUnit,
          quality: entry.quality,
          issues: entry.issues,
          readings: entry.readings.map((reading) => ({ location: reading.location, value: reading.value })),
        },
      ];
    }),
    derived: derivedValues
      .filter((value) => value.observationId === observation.id)
      .sort((left, right) => left.id.localeCompare(right.id))
      .map(analysisDerivedValue),
  };
}

function analysisSample(sample: EggSample): AnalysisSample {
  return {
    id: sample.id,
    sampleLabel: sample.sampleLabel,
    species: sample.species,
    breed: sample.breed ? sample.breed.label : null,
    flockId: sample.flockId,
    treatmentId: sample.treatmentId,
    clusterId: sample.clusterId ?? null,
    replicate: sample.replicate,
    samplingDate: sample.samplingDate,
    birdAgeDays: sample.birdAgeDays,
    storageDurationDays: sample.storageDurationDays,
    storageTempC: sample.storageTempC,
    protocol: sample.protocol,
  };
}

function analysisStatistics(subject: StatisticSubject): AnalysisStatistics {
  const summary = subject.summary;
  return {
    id: subject.id,
    label: subject.label,
    parameterKey: summary.parameter.parameterKey,
    parameterLabel: summary.parameter.label,
    unit: summary.parameter.unit,
    protocolKey: summary.parameter.protocolKey,
    varianceBasis: summary.varianceBasis,
    outlierRule: summary.outlierRule,
    n: summary.n,
    missing: summary.missing,
    invalid: summary.invalid,
    notes: summary.notes,
    outliers: summary.outliers.map((flag) => ({
      index: flag.index,
      value: flag.value,
      direction: flag.direction,
    })),
    values: SUMMARY_STATISTICS.map((id) => {
      const definition = statisticDefinition(id);
      if (id === "n" || id === "missing" || id === "invalid") {
        const count = id === "n" ? summary.n : id === "missing" ? summary.missing : summary.invalid;
        return {
          statistic: id,
          value: count,
          status: "defined" as const,
          reason: null,
          definition: definition?.definition ?? "",
          convention: definition?.convention ?? null,
          minimumN: definition?.minimumN ?? 0,
        };
      }
      const statistic: StatisticValue = summary[id];
      return {
        statistic: id,
        value: valueOrNull(statistic),
        status: statistic.status,
        reason: statistic.status === "undefined" ? statistic.reason : null,
        definition: definition?.definition ?? "",
        convention: definition?.convention ?? null,
        minimumN: definition?.minimumN ?? 0,
      };
    }),
  };
}

/**
 * Portable analysis document: metadata, samples, observations with their raw
 * measurements, derived values with provenance, statistics with definitions and
 * the treatment summaries. Plain JSON: every missing value is `null`, never a
 * zero and never `undefined`.
 */
export function buildAnalysisJson(input: AnalysisJsonInput): AnalysisJson {
  const samples = input.samples.filter((sample) => sample.projectId === input.project.id);
  const observations = input.observations
    .filter((observation) => observation.projectId === input.project.id)
    .sort((left, right) => left.id.localeCompare(right.id));
  const labels = new Map(samples.map((sample) => [sample.id, sample.sampleLabel]));

  return {
    kind: ANALYSIS_EXPORT_KIND,
    exportVersion: ANALYSIS_EXPORT_VERSION,
    schemaVersion: EGG_QUALITY_SCHEMA_VERSION,
    registryVersion: REGISTRY_VERSION,
    exportedAt: input.exportedAt,
    appVersion: input.appVersion,
    scientificStatus: ANALYSIS_SCIENTIFIC_STATUS,
    project: {
      id: input.project.id,
      name: input.project.name,
      createdAt: input.project.createdAt,
      researcher: input.project.research.researcher,
      institution: input.project.research.institution,
      notes: input.project.research.notes,
    },
    datasetVersions: [...(input.datasetVersions ?? [])].sort((left, right) => right.version - left.version),
    samples: samples
      .map(analysisSample)
      .sort((left, right) => left.sampleLabel.localeCompare(right.sampleLabel)),
    observations: observations.map((observation) =>
      analysisObservation(observation, labels.get(observation.sampleId) ?? null, input.derivedValues),
    ),
    statistics: (input.statistics ?? []).map(analysisStatistics),
    treatmentSummaries: input.treatmentSummaries ?? [],
  };
}

/** The analysis document as pretty-printed JSON text, ready to download. */
export function analysisJsonText(input: AnalysisJsonInput): string {
  return `${JSON.stringify(buildAnalysisJson(input), null, 2)}\n`;
}

/** Re-exported for callers that only need the header list (template, tests). */
export const EXPORT_CSV_HEADERS = {
  measurements: MEASUREMENTS_HEADERS,
  derivedValues: DERIVED_HEADERS,
  statistics: STATISTIC_HEADERS,
  treatmentSummaries: TREATMENT_HEADERS,
} as const;
