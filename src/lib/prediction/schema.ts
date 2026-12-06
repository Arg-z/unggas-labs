import { z } from "zod";
import {
  AGE_UNITS,
  LICENSE_STATUSES,
  MODEL_FAMILIES,
  OBSERVATION_TYPES,
  PRODUCTION_PHASES,
  PRODUCTION_PURPOSES,
  SCIENTIFIC_STATUSES,
  SEXES,
  SPECIES,
  TARGET_IDS,
  TARGETS,
  VALUE_STATUSES,
  VERIFICATION_STATUSES,
} from "./targets";
import { isSupportedUnit, normalizeValueForUnit } from "./units";

const finiteNumber = z.number().refine(Number.isFinite, "Value must be finite.");
const nonNegative = finiteNumber.refine((value) => value >= 0, "Value must be non-negative.");
const idString = z.string().trim().min(1).max(160);
const optionalText = z.string().trim().max(2000).nullable().optional();

const environmentSchema = z.record(
  z.string().max(80),
  z.union([z.string().max(500), finiteNumber, z.boolean(), z.null()]),
);

export const observationSchema = z
  .object({
    observationId: idString,
    datasetId: idString,
    datasetVersion: z.number().int().positive(),
    sourceId: idString,
    studyId: z.string().trim().max(160).nullable().optional(),
    flockId: z.string().trim().max(160).nullable().optional(),
    animalId: z.string().trim().max(160).nullable().optional(),
    species: z.enum(SPECIES),
    breedOrStrain: z.string().trim().max(160).nullable().optional(),
    sex: z.enum(SEXES),
    productionPurpose: z.enum(PRODUCTION_PURPOSES),
    productionPhase: z.enum(PRODUCTION_PHASES),
    ageValue: nonNegative,
    ageUnit: z.enum(AGE_UNITS),
    observationDate: z.string().trim().max(40).nullable().optional(),
    targetId: z.enum(TARGET_IDS),
    observedValue: finiteNumber.nullable(),
    valueStatus: z.enum(VALUE_STATUSES),
    measurementUnit: z.string().trim().min(1).max(40),
    sampleSize: z.number().int().positive().nullable(),
    observationType: z.enum(OBSERVATION_TYPES),
    treatmentGroup: z.string().trim().max(160).nullable().optional(),
    feedingContext: z.string().trim().max(500).nullable().optional(),
    environmentContext: environmentSchema.nullable().optional(),
    verificationStatus: z.enum(VERIFICATION_STATUSES),
    licenseStatus: z.enum(LICENSE_STATUSES),
    sourceUrl: z.string().trim().max(2000).nullable().optional(),
    sourceCitation: z.string().trim().max(1000).nullable().optional(),
    notes: optionalText,
    parentObservationId: z.string().trim().max(160).nullable().optional(),
    derivationMethod: z.string().trim().max(500).nullable().optional(),
    intervalStartAgeDays: nonNegative.nullable().optional(),
    intervalEndAgeDays: nonNegative.nullable().optional(),
    feedBasis: z.enum(["as_fed", "dry_matter", "not_applicable"]).nullable().optional(),
    isSynthetic: z.boolean(),
    originalValue: z.string().max(500).nullable().optional(),
    originalUnit: z.string().max(40).nullable().optional(),
  })
  .superRefine((value, ctx) => {
    if (value.valueStatus === "present" && value.observedValue === null) {
      ctx.addIssue({ code: "custom", path: ["observedValue"], message: "A present observation requires a numeric value." });
    }
    if (value.valueStatus !== "present" && value.observedValue !== null) {
      ctx.addIssue({ code: "custom", path: ["observedValue"], message: "Only a present observation may carry a numeric value." });
    }
    if (value.observedValue !== null) {
      try {
        normalizeValueForUnit(value.observedValue, value.measurementUnit);
      } catch {
        ctx.addIssue({ code: "custom", path: ["measurementUnit"], message: "Unsupported measurement unit." });
      }
      if (!isSupportedUnit(TARGETS[value.targetId].allowedUnits, value.measurementUnit)) {
        ctx.addIssue({ code: "custom", path: ["measurementUnit"], message: "Unsupported measurement unit." });
      }
    }
    if (["flock_mean", "treatment_mean", "published_summary"].includes(value.observationType) && value.sampleSize === null) {
      ctx.addIssue({ code: "custom", path: ["sampleSize"], message: "Group means require a sample size." });
    }
    if (value.targetId === "FCR" && value.valueStatus === "present") {
      if (value.observedValue !== null && value.observedValue <= 0) {
        ctx.addIssue({ code: "custom", path: ["observedValue"], message: "FCR must be positive." });
      }
      if (value.intervalStartAgeDays === null || value.intervalStartAgeDays === undefined || value.intervalEndAgeDays === null || value.intervalEndAgeDays === undefined) {
        ctx.addIssue({ code: "custom", path: ["intervalStartAgeDays"], message: "FCR requires interval start and end ages." });
      } else if (value.intervalEndAgeDays <= value.intervalStartAgeDays) {
        ctx.addIssue({ code: "custom", path: ["intervalEndAgeDays"], message: "FCR interval end must be after start." });
      }
      if (!value.feedBasis || value.feedBasis === "not_applicable") {
        ctx.addIssue({ code: "custom", path: ["feedBasis"], message: "FCR requires an as-fed or dry-matter basis." });
      }
    }
    if (value.observationDate) {
      const parsed = Date.parse(value.observationDate);
      if (Number.isNaN(parsed)) ctx.addIssue({ code: "custom", path: ["observationDate"], message: "Observation date is invalid." });
    }
  });

export type Observation = z.infer<typeof observationSchema>;

export const datasetMetadataSchema = z.object({
  datasetId: idString,
  name: z.string().trim().min(2).max(160),
  description: z.string().trim().max(2000),
  createdAt: z.string().datetime(),
  updatedAt: z.string().datetime(),
  sourceName: z.string().trim().max(200),
  sourceUrl: z.string().trim().max(2000).nullable(),
  licenseStatus: z.enum(LICENSE_STATUSES),
  verificationStatus: z.enum(VERIFICATION_STATUSES),
  schemaVersion: z.literal("1.0.0"),
  isSynthetic: z.boolean(),
  currentVersion: z.number().int().positive(),
});

export type DatasetMetadata = z.infer<typeof datasetMetadataSchema>;

export const datasetVersionSchema = z.object({
  datasetId: idString,
  version: z.number().int().positive(),
  createdAt: z.string().datetime(),
  observationCount: z.number().int().nonnegative(),
  targetIds: z.array(z.enum(TARGET_IDS)),
  species: z.array(z.enum(SPECIES)),
  contentHash: z.string().trim().min(1).max(128),
  parentVersion: z.number().int().positive().nullable(),
  immutable: z.literal(true),
  auditSummary: z.object({
    observationCount: z.number().int().nonnegative(),
    missingValues: z.number().int().nonnegative(),
    duplicateIds: z.number().int().nonnegative(),
    provenanceIncomplete: z.number().int().nonnegative(),
    licensingIncomplete: z.number().int().nonnegative(),
    groupCount: z.number().int().nonnegative(),
    repeatedMeasurementGroups: z.number().int().nonnegative(),
    leakageWarnings: z.array(z.string()),
  }),
});

export type DatasetVersion = z.infer<typeof datasetVersionSchema>;

export const featureDefinitionSchema = z.object({
  id: idString,
  label: z.string().trim().min(1).max(160),
  sourceField: z.string().trim().min(1).max(160),
  type: z.enum(["numeric", "categorical"]),
  unit: z.string().trim().max(40).nullable(),
  requiredAtPrediction: z.boolean(),
  missingPolicy: z.enum(["reject", "allow"]),
  description: z.string().trim().max(500).optional(),
});

export type FeatureDefinition = z.infer<typeof featureDefinitionSchema>;

const allocationSchema = z.object({
  train: z.number().min(0).max(1),
  validation: z.number().min(0).max(1),
  test: z.number().min(0).max(1),
});

export const trainingConfigSchema = z
  .object({
    targetId: z.enum(TARGET_IDS),
    targetField: z.literal("observedValue"),
    features: z.array(featureDefinitionSchema).min(1).max(50),
    groupField: z.string().trim().max(80).nullable(),
    timeField: z.string().trim().max(80).nullable(),
    splitStrategy: z.enum(["group", "temporal", "random_independent"]),
    independenceAttested: z.boolean().optional(),
    allocation: allocationSchema,
    preprocessing: z.object({
      numeric: z.enum(["none", "median_impute", "mean_impute", "standardize"]),
      categorical: z.enum(["none", "mode_impute", "one_hot"]),
    }),
    randomSeed: z.number().int().nonnegative(),
  })
  .superRefine((config, ctx) => {
    const total = config.allocation.train + config.allocation.validation + config.allocation.test;
    if (Math.abs(total - 1) > 1e-9) {
      ctx.addIssue({ code: "custom", path: ["allocation"], message: "Train, validation and test allocations must sum to 1." });
    }
    const forbidden = new Set(["observationId", "datasetId", "sourceId", "studyId", "flockId", "animalId", "observedValue", "targetId"]);
    for (const feature of config.features) {
      if (forbidden.has(feature.sourceField)) {
        ctx.addIssue({ code: "custom", path: ["features"], message: `Forbidden feature: ${feature.sourceField}.` });
      }
    }
    if (config.features.some((feature) => feature.sourceField === config.targetField)) {
      ctx.addIssue({ code: "custom", path: ["features"], message: "The target variable cannot be an input feature." });
    }
    if (config.splitStrategy === "group" && !config.groupField) {
      ctx.addIssue({ code: "custom", path: ["groupField"], message: "Group splitting requires a group field." });
    }
    if (config.splitStrategy === "temporal" && !config.timeField) {
      ctx.addIssue({ code: "custom", path: ["timeField"], message: "Temporal splitting requires a time field." });
    }
    if (config.splitStrategy === "random_independent" && config.independenceAttested !== true) {
      ctx.addIssue({ code: "custom", path: ["splitStrategy"], message: "Random splitting requires explicit independence attestation." });
    }
  });

export type TrainingConfig = z.infer<typeof trainingConfigSchema>;

export const modelArtifactSchema = z
  .object({
    modelId: idString,
    modelVersion: z.string().trim().min(1).max(80),
    artifactSchemaVersion: z.literal("1.0.0"),
    createdAt: z.string().datetime(),
    modelFamily: z.enum(MODEL_FAMILIES),
    modelClass: z.enum(["mathematical", "statistical", "ml", "derived"]),
    targetId: z.enum(TARGET_IDS),
    targetUnit: z.string().trim().min(1).max(40),
    equation: z.string().trim().max(3000).nullable(),
    parameters: z.array(
      z.object({
        name: z.string().trim().min(1).max(80),
        value: finiteNumber,
        unit: z.string().trim().min(1).max(40),
        standardError: finiteNumber.nullable(),
        atBoundary: z.boolean(),
      }),
    ),
    features: z.array(featureDefinitionSchema),
    trainingDatasetId: idString,
    trainingDatasetVersion: z.number().int().positive(),
    validationDatasetIds: z.array(z.string().trim().min(1).max(160)),
    preprocessing: z.record(z.string(), z.union([z.string(), z.number(), z.boolean(), z.null()])),
    evaluation: z.object({
      splitStrategy: z.string().trim().min(1).max(80),
      metrics: z.record(z.string(), finiteNumber),
      independent: z.boolean(),
      reportId: z.string().trim().max(160).nullable(),
    }),
    ageRangeDays: z.tuple([nonNegative, nonNegative]),
    inputRanges: z.record(z.string(), z.tuple([finiteNumber, finiteNumber])),
    uncertaintyMethod: z.enum(["none", "asymptotic", "residual_bootstrap", "conformal", "ensemble"]),
    limitations: z.array(z.string().trim().min(1).max(500)),
    references: z.array(z.string().trim().min(1).max(500)),
    license: z.object({
      artifact: z.string().trim().min(1).max(120),
      datasets: z.array(z.enum(LICENSE_STATUSES)),
    }),
    scientificStatus: z.enum(SCIENTIFIC_STATUSES),
    productionEligible: z.boolean(),
    review: z
      .object({
        reviewer: z.string().trim().min(1).max(160),
        reviewedAt: z.string().datetime(),
        scope: z.string().trim().min(1).max(1000),
      })
      .nullable(),
    artifactHash: z.string().trim().min(1).max(160),
    softwareVersion: z.string().trim().min(1).max(80),
    runtime: z.record(z.string(), z.string()).default({}),
  })
  .superRefine((artifact, ctx) => {
    if (artifact.ageRangeDays[1] <= artifact.ageRangeDays[0]) {
      ctx.addIssue({ code: "custom", path: ["ageRangeDays"], message: "Age range end must be after start." });
    }
    if (artifact.modelClass === "mathematical" && !artifact.equation) {
      ctx.addIssue({ code: "custom", path: ["equation"], message: "Mathematical models require an equation." });
    }
    if (artifact.productionEligible) {
      if (artifact.scientificStatus !== "production_eligible" && artifact.scientificStatus !== "externally_validated") {
        ctx.addIssue({ code: "custom", path: ["scientificStatus"], message: "Production eligibility requires external validation." });
      }
      if (!artifact.review) {
        ctx.addIssue({ code: "custom", path: ["review"], message: "Production eligibility requires scientific review." });
      }
      if (artifact.license.datasets.includes("LICENSE_UNRESOLVED")) {
        ctx.addIssue({ code: "custom", path: ["license"], message: "Unresolved dataset licensing blocks production eligibility." });
      }
    }
  });

export type ModelArtifact = z.infer<typeof modelArtifactSchema>;

export const importBundleSchema = z.object({
  schemaVersion: z.literal("1.0.0"),
  dataset: z.object({
    name: z.string().trim().min(2).max(160),
    description: z.string().trim().max(2000),
    sourceName: z.string().trim().max(200),
    sourceUrl: z.string().trim().max(2000).nullable(),
    isSynthetic: z.boolean(),
  }),
  observations: z.array(observationSchema).min(1),
});

export type ImportBundle = z.infer<typeof importBundleSchema>;

export interface DatasetImportResult {
  observations: Observation[];
  errors: string[];
  warnings: string[];
}
