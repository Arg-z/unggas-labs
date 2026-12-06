import { z } from "zod";
import {
  EGG_UNITS,
  dimensionOf,
  isStorageUnit,
  type CanonicalUnit,
  type Dimension,
  type RecordedUnit,
} from "./units";

/**
 * Versioned data schemas of the Egg Quality Laboratory (Product 004).
 *
 * Every persisted record carries `schemaVersion`. Measurement field ids and
 * canonical units are transcribed from SCIENTIFIC_FORMULA_REGISTRY.md §A0 and
 * §4 (registry version 1.0.0); no field, unit or coefficient is invented here.
 * Measurement values are stored exactly as entered with their declared unit:
 * conversion is the units layer's job and is never silent (A3). A blank value
 * is an absent field, never a zero (A4).
 */

export const EGG_QUALITY_SCHEMA_VERSION = "1.0.0" as const;
export const MEASUREMENT_REGISTRY_VERSION = "1.0.0" as const;

/**
 * Storage identity. It lives here rather than in `db.ts` so the backup bundle
 * can name its product without importing the storage module that imports it;
 * `db.ts` re-exports both constants as its own configuration.
 */
export const EGG_QUALITY_DB_NAME = "unggaslabs-egg-quality" as const;
export const EGG_QUALITY_DB_VERSION = 1 as const;

/** Protocol fields accept this label when the source does not state the variant. */
export const UNSPECIFIED = "unspecified" as const;

const idString = z.string().trim().min(1).max(160);
const shortText = z.string().trim().min(1).max(160);
const finiteNumber = z.number().refine(Number.isFinite, "Value must be finite.");
const nonNegativeNumber = finiteNumber.refine((value) => value >= 0, "Value must be non-negative.");
const positiveInteger = z.number().int().positive();
const nonNegativeInteger = z.number().int().nonnegative();
const timestamp = z.string().datetime();
const schemaVersion = z.literal(EGG_QUALITY_SCHEMA_VERSION);
const nullableText = (max = 2000) => z.string().trim().max(max).nullable();
const isoDate = z
  .string()
  .trim()
  .regex(/^\d{4}-\d{2}-\d{2}$/, "Date must use the YYYY-MM-DD form.")
  .refine((value) => !Number.isNaN(Date.parse(`${value}T00:00:00Z`)), "Date is not a real calendar date.");

export const SPECIES_IDS = ["chicken", "quail", "duck", "goose", "other"] as const;
export type SpeciesId = (typeof SPECIES_IDS)[number];

export const speciesSchema = z.object({
  id: z.enum(SPECIES_IDS),
  label: shortText,
});
export type Species = z.infer<typeof speciesSchema>;

/** Optional strain record; never implies a formula is validated for it. */
export const breedStrainSchema = z.object({
  id: idString,
  label: shortText,
  species: z.enum(SPECIES_IDS),
  notes: nullableText(1000),
});
export type BreedStrain = z.infer<typeof breedStrainSchema>;

export const projectResearchSchema = z.object({
  researcher: nullableText(200),
  institution: nullableText(200),
  notes: nullableText(2000),
});
export type ProjectResearch = z.infer<typeof projectResearchSchema>;

export const labProjectSchema = z.object({
  schemaVersion,
  id: idString,
  name: shortText,
  createdAt: timestamp,
  research: projectResearchSchema,
});
export type LabProject = z.infer<typeof labProjectSchema>;

export const flockSchema = z.object({
  schemaVersion,
  id: idString,
  projectId: idString,
  label: shortText,
  createdAt: timestamp,
});
export type Flock = z.infer<typeof flockSchema>;

export const EXPERIMENTAL_UNITS = ["bird", "cage", "flock", "egg"] as const;
export type ExperimentalUnit = (typeof EXPERIMENTAL_UNITS)[number];

export const treatmentSchema = z.object({
  schemaVersion,
  id: idString,
  projectId: idString,
  label: shortText,
  description: nullableText(1000),
  experimentalUnit: z.enum(EXPERIMENTAL_UNITS),
  createdAt: timestamp,
});
export type Treatment = z.infer<typeof treatmentSchema>;

export const DENSITY_METHODS = ["displacement", "saline-flotation", "archimedes", UNSPECIFIED] as const;
export const STRENGTH_ORIENTATIONS = [
  "vertical-blunt-end-loaded",
  "horizontal-equator",
  "horizontal-platform",
  UNSPECIFIED,
] as const;

export const sampleProtocolSchema = z.object({
  /** Protocols I2: single-point (USDA breakout) or three-point averaging. */
  albumenHeightPoints: z.union([z.literal(1), z.literal(3), z.literal(UNSPECIFIED)]),
  /** Protocols S1: shell weighed with membranes or calcified shell only. */
  shellMembraneIncluded: z.union([z.literal(true), z.literal(false), z.literal(UNSPECIFIED)]),
  /** Protocols S2: named thickness sites, e.g. blunt / equator / sharp. */
  thicknessLocations: z.array(z.string().trim().min(1).max(80)).max(64),
  shellDryingProtocol: nullableText(200),
  /** Protocols S3: instrument, loading orientation and speed move the value. */
  strengthInstrument: nullableText(120),
  strengthOrientation: z.enum(STRENGTH_ORIENTATIONS),
  strengthLoadingSpeedMmPerMin: finiteNumber
    .refine((value) => value > 0, "Loading speed must be positive.")
    .nullable(),
  /** Protocols D1–D3: measured methods only, never pooled silently. */
  densityMethod: z.enum(DENSITY_METHODS),
});
export type SampleProtocol = z.infer<typeof sampleProtocolSchema>;

export const eggSampleSchema = z
  .object({
    schemaVersion,
    id: idString,
    projectId: idString,
    species: z.enum(SPECIES_IDS),
    breed: breedStrainSchema.nullable(),
    flockId: idString.nullable(),
    treatmentId: idString.nullable(),
    /**
     * Bird or cage identifier when the operator records one (pseudoreplication
     * key). Optional so a record captured before the field existed stays valid;
     * absent or null means "not recorded", never "one bird".
     */
    clusterId: z.string().trim().min(1).max(80).nullable().optional(),
    /** Egg index inside its experimental unit; part of the pseudoreplication key. */
    replicate: positiveInteger,
    sampleLabel: shortText,
    samplingDate: isoDate,
    birdAgeDays: nonNegativeNumber.nullable(),
    storageDurationDays: nonNegativeNumber.nullable(),
    storageTempC: finiteNumber.nullable(),
    protocol: sampleProtocolSchema,
    notes: nullableText(1000),
    createdAt: timestamp,
  })
  .superRefine((sample, ctx) => {
    if (sample.breed && sample.breed.species !== sample.species) {
      ctx.addIssue({
        code: "custom",
        path: ["breed", "species"],
        message: "Breed strain species must match the sample species.",
      });
    }
    const seen = new Set<string>();
    sample.protocol.thicknessLocations.forEach((location, index) => {
      const key = location.toLowerCase();
      if (seen.has(key)) {
        ctx.addIssue({
          code: "custom",
          path: ["protocol", "thicknessLocations", index],
          message: `Thickness location "${location}" is listed more than once.`,
        });
      }
      seen.add(key);
    });
  });
export type EggSample = z.infer<typeof eggSampleSchema>;

export interface MeasurementFieldDefinition {
  readonly key: MeasurementFieldKey;
  /** Registry id from §A0; null when the quantity exists only as a formula input. */
  readonly registryId: string | null;
  readonly definition: string;
  readonly dimension: Dimension;
  readonly canonicalUnit: CanonicalUnit | RecordedUnit;
  /** Physically mandatory positive quantity: zero or a negative is impossible. */
  readonly positive: boolean;
  /** Several located readings belong to one field (shell thickness). */
  readonly multiReading: boolean;
}

export const MEASUREMENT_FIELD_KEYS = [
  "eggWeight",
  "eggLength",
  "eggWidth",
  "eggVolume",
  "albumenWeight",
  "albumenHeight",
  "albumenLength",
  "albumenWidth",
  "yolkWeight",
  "yolkHeight",
  "yolkDiameter",
  "shellWeight",
  "shellThickness",
  "breakingStrength",
  "airCellDepth",
  "submergedWeight",
  "waterTemperatureC",
] as const;
export type MeasurementFieldKey = (typeof MEASUREMENT_FIELD_KEYS)[number];

export const MEASUREMENT_FIELDS: Readonly<Record<MeasurementFieldKey, MeasurementFieldDefinition>> = {
  eggWeight: {
    key: "eggWeight",
    registryId: "EQ-M-001",
    definition: "Whole egg weight before breakout.",
    dimension: "mass",
    canonicalUnit: "g",
    positive: true,
    multiReading: false,
  },
  eggLength: {
    key: "eggLength",
    registryId: "EQ-M-002",
    definition: "Longest axis of the egg.",
    dimension: "length",
    canonicalUnit: "mm",
    positive: true,
    multiReading: false,
  },
  eggWidth: {
    key: "eggWidth",
    registryId: "EQ-M-003",
    definition: "Maximum equatorial (transverse) diameter.",
    dimension: "length",
    canonicalUnit: "mm",
    positive: true,
    multiReading: false,
  },
  eggVolume: {
    key: "eggVolume",
    registryId: "EQ-M-004",
    definition: "Direct displacement volume of the whole egg.",
    dimension: "volume",
    canonicalUnit: "cm3",
    positive: true,
    multiReading: false,
  },
  albumenWeight: {
    key: "albumenWeight",
    registryId: "EQ-M-005",
    definition: "Albumen weight after breakout.",
    dimension: "mass",
    canonicalUnit: "g",
    positive: true,
    multiReading: false,
  },
  albumenHeight: {
    key: "albumenHeight",
    registryId: "EQ-M-006",
    definition: "Albumen height at the protocol measurement point.",
    dimension: "length",
    canonicalUnit: "mm",
    positive: true,
    multiReading: false,
  },
  albumenLength: {
    key: "albumenLength",
    registryId: "EQ-M-007",
    definition: "Length of the thick albumen spread.",
    dimension: "length",
    canonicalUnit: "mm",
    positive: true,
    multiReading: false,
  },
  albumenWidth: {
    key: "albumenWidth",
    registryId: "EQ-M-007",
    definition: "Width of the thick albumen spread.",
    dimension: "length",
    canonicalUnit: "mm",
    positive: true,
    multiReading: false,
  },
  yolkWeight: {
    key: "yolkWeight",
    registryId: "EQ-M-008",
    definition: "Yolk weight.",
    dimension: "mass",
    canonicalUnit: "g",
    positive: true,
    multiReading: false,
  },
  yolkHeight: {
    key: "yolkHeight",
    registryId: "EQ-M-009",
    definition: "Yolk height.",
    dimension: "length",
    canonicalUnit: "mm",
    positive: true,
    multiReading: false,
  },
  yolkDiameter: {
    key: "yolkDiameter",
    registryId: "EQ-M-010",
    definition: "Yolk diameter.",
    dimension: "length",
    canonicalUnit: "mm",
    positive: true,
    multiReading: false,
  },
  shellWeight: {
    key: "shellWeight",
    registryId: "EQ-M-011",
    definition: "Dried shell weight; membrane state is a protocol field.",
    dimension: "mass",
    canonicalUnit: "g",
    positive: true,
    multiReading: false,
  },
  shellThickness: {
    key: "shellThickness",
    registryId: "EQ-M-012",
    definition: "Shell thickness per named site.",
    dimension: "length",
    canonicalUnit: "mm",
    positive: true,
    multiReading: true,
  },
  breakingStrength: {
    key: "breakingStrength",
    registryId: "EQ-M-013",
    definition: "Breaking strength; instrument, orientation and unit are protocol fields.",
    dimension: "force",
    canonicalUnit: "N",
    positive: true,
    multiReading: false,
  },
  airCellDepth: {
    key: "airCellDepth",
    registryId: "EQ-M-014",
    definition: "Air-cell depth from candling; other candling factors stay qualitative.",
    dimension: "length",
    canonicalUnit: "mm",
    positive: true,
    multiReading: false,
  },
  submergedWeight: {
    key: "submergedWeight",
    registryId: null,
    definition: "Egg weight submerged in fresh water: EQ-F-007 input m_sub, which must be positive.",
    dimension: "mass",
    canonicalUnit: "g",
    positive: true,
    multiReading: false,
  },
  waterTemperatureC: {
    key: "waterTemperatureC",
    registryId: null,
    definition: "Water temperature during underwater weighing: EQ-F-007 recorded parameter.",
    dimension: "temperature",
    canonicalUnit: "degC",
    positive: false,
    multiReading: false,
  },
};

export function isMeasurementFieldKey(value: string): value is MeasurementFieldKey {
  return (MEASUREMENT_FIELD_KEYS as readonly string[]).includes(value);
}

/** Registry ids this schema records, for the registry–implementation parity check (B3). */
export const MEASUREMENT_REGISTRY_IDS: readonly string[] = Array.from(
  new Set(
    MEASUREMENT_FIELD_KEYS.map((key) => MEASUREMENT_FIELDS[key].registryId).filter(
      (id): id is string => id !== null,
    ),
  ),
).sort();

/** Only warnings reach storage: an impossible value is rejected before it is written. */
export const MEASUREMENT_ISSUE_CODES = ["below-plausibility-bound", "above-plausibility-bound"] as const;
export type MeasurementIssueCode = (typeof MEASUREMENT_ISSUE_CODES)[number];

export const MEASUREMENT_QUALITIES = ["ok", "unusual"] as const;
export type MeasurementQuality = (typeof MEASUREMENT_QUALITIES)[number];

export const measurementReadingSchema = z.object({
  /** Site name for multi-reading fields (e.g. blunt); null for single readings. */
  location: z.string().trim().min(1).max(80).nullable(),
  value: finiteNumber,
});
export type MeasurementReading = z.infer<typeof measurementReadingSchema>;

export const measurementEntrySchema = z
  .object({
    /** Storage unit: canonical for the field's dimension, or degC. */
    unit: z.enum(EGG_UNITS),
    /** Unit the operator entered; kept so the conversion is recoverable and never silent. */
    sourceUnit: z.enum(EGG_UNITS),
    readings: z.array(measurementReadingSchema).min(1).max(64),
    quality: z.enum(MEASUREMENT_QUALITIES),
    issues: z.array(z.enum(MEASUREMENT_ISSUE_CODES)),
  })
  .superRefine((entry, ctx) => {
    if (entry.quality === "ok" && entry.issues.length > 0) {
      ctx.addIssue({ code: "custom", path: ["issues"], message: "An ok measurement cannot carry warnings." });
    }
    if (entry.quality === "unusual" && entry.issues.length === 0) {
      ctx.addIssue({
        code: "custom",
        path: ["issues"],
        message: "An unusual measurement requires an issue code.",
      });
    }
    if (!isStorageUnit(entry.unit)) {
      ctx.addIssue({
        code: "custom",
        path: ["unit"],
        message: `${entry.unit} is an input unit; measurements are stored in canonical units (A3).`,
      });
    }
    if (dimensionOf(entry.sourceUnit) !== dimensionOf(entry.unit)) {
      ctx.addIssue({
        code: "custom",
        path: ["sourceUnit"],
        message: `Source unit ${entry.sourceUnit} does not share the dimension of storage unit ${entry.unit}.`,
      });
    }
  });
export type MeasurementEntry = z.infer<typeof measurementEntrySchema>;

export type MeasurementRecord = Partial<Record<MeasurementFieldKey, MeasurementEntry>>;

/** Value of a single-reading entry, or null when the entry has no reading. */
export function primaryValue(entry: MeasurementEntry): number | null {
  const first = entry.readings.at(0);
  return first ? first.value : null;
}

export const OBSERVATION_TYPES = ["individual", "aggregate", "synthetic"] as const;
export type ObservationType = (typeof OBSERVATION_TYPES)[number];

export const observationSchema = z
  .object({
    schemaVersion,
    id: idString,
    projectId: idString,
    sampleId: idString,
    observationType: z.enum(OBSERVATION_TYPES),
    measurements: z.partialRecord(z.enum(MEASUREMENT_FIELD_KEYS), measurementEntrySchema),
    /** Group size the aggregate summarises; required for aggregate, null otherwise. */
    aggregateSampleSize: positiveInteger.nullable(),
    sourceCitation: nullableText(1000),
    notes: nullableText(1000),
    datasetVersion: positiveInteger,
    createdAt: timestamp,
  })
  .superRefine((observation, ctx) => {
    const entries = Object.entries(observation.measurements);
    if (entries.length === 0) {
      ctx.addIssue({
        code: "custom",
        path: ["measurements"],
        message: "An observation needs at least one measurement.",
      });
    }
    for (const [key, entry] of entries) {
      if (!isMeasurementFieldKey(key)) continue;
      const field = MEASUREMENT_FIELDS[key];
      if (dimensionOf(entry.unit) !== field.dimension) {
        ctx.addIssue({
          code: "custom",
          path: ["measurements", key, "unit"],
          message: `${entry.unit} is not a ${field.dimension} unit for ${field.key}.`,
        });
      }
      if (!field.multiReading && entry.readings.length !== 1) {
        ctx.addIssue({
          code: "custom",
          path: ["measurements", key, "readings"],
          message: `${field.key} takes exactly one reading.`,
        });
      }
      if (!field.multiReading && entry.readings.some((reading) => reading.location !== null)) {
        ctx.addIssue({
          code: "custom",
          path: ["measurements", key, "readings"],
          message: `${field.key} readings carry no location.`,
        });
      }
      if (field.multiReading) {
        const sites = new Set<string>();
        entry.readings.forEach((reading, index) => {
          const site = reading.location?.toLowerCase() ?? null;
          if (site === null) return;
          if (sites.has(site)) {
            ctx.addIssue({
              code: "custom",
              path: ["measurements", key, "readings", index, "location"],
              message: `Thickness site "${reading.location}" appears more than once.`,
            });
          }
          sites.add(site);
        });
      }
    }
    if (observation.observationType === "aggregate" && observation.aggregateSampleSize === null) {
      ctx.addIssue({
        code: "custom",
        path: ["aggregateSampleSize"],
        message: "An aggregate observation must state the group size it summarises.",
      });
    }
    if (observation.observationType !== "aggregate" && observation.aggregateSampleSize !== null) {
      ctx.addIssue({
        code: "custom",
        path: ["aggregateSampleSize"],
        message: "Only an aggregate observation carries a group size.",
      });
    }
  });
export type Observation = z.infer<typeof observationSchema>;

export const DERIVED_STATUSES = ["ok", "missing-input", "domain-error", "estimate"] as const;
export type DerivedStatus = (typeof DERIVED_STATUSES)[number];

/** Registry §1 derivation classes that can appear on a derived value. */
export const DERIVATION_CLASSES = [
  "deterministically-derived",
  "empirical-estimate",
  "species-dependent-interpretation",
] as const;
export type DerivationClass = (typeof DERIVATION_CLASSES)[number];

export const DERIVED_UNITS = ["%", "mm", "cm2", "cm3", "g/cm3", "g/L", "g", "HU", "mg/cm2", "ratio"] as const;
export type DerivedUnit = (typeof DERIVED_UNITS)[number];

export const derivedValueSchema = z
  .object({
    schemaVersion,
    id: idString,
    projectId: idString,
    observationId: idString,
    formulaId: z
      .string()
      .trim()
      .regex(/^EQ-[FX]-\d{3}$/, "Formula id must match the registry form EQ-F-### or EQ-X-###."),
    formulaVersion: z.string().trim().min(1).max(40),
    derivationClass: z.enum(DERIVATION_CLASSES),
    value: finiteNumber.nullable(),
    unit: z.enum(DERIVED_UNITS),
    status: z.enum(DERIVED_STATUSES),
    /** Measurement fields the formula read, whether present or missing. */
    inputFields: z.array(z.enum(MEASUREMENT_FIELD_KEYS)),
    /** Subset of inputFields that was missing, which is why the value is missing. */
    missingInputs: z.array(z.enum(MEASUREMENT_FIELD_KEYS)),
    datasetVersion: positiveInteger,
    computedAt: timestamp,
  })
  .superRefine((derived, ctx) => {
    const computable = derived.status === "ok" || derived.status === "estimate";
    if (computable && derived.value === null) {
      ctx.addIssue({
        code: "custom",
        path: ["value"],
        message: `A ${derived.status} value requires a number.`,
      });
    }
    if (!computable && derived.value !== null) {
      ctx.addIssue({
        code: "custom",
        path: ["value"],
        message: `A ${derived.status} value carries no number.`,
      });
    }
    if (derived.status === "missing-input" && derived.missingInputs.length === 0) {
      ctx.addIssue({
        code: "custom",
        path: ["missingInputs"],
        message: "A missing-input value must name its missing inputs.",
      });
    }
    if (derived.status !== "missing-input" && derived.missingInputs.length > 0) {
      ctx.addIssue({
        code: "custom",
        path: ["missingInputs"],
        message: "Only a missing-input value names missing inputs.",
      });
    }
    if (derived.status === "estimate" && derived.derivationClass === "deterministically-derived") {
      ctx.addIssue({
        code: "custom",
        path: ["status"],
        message:
          "A deterministic result is not an estimate; estimate values are empirical or interpretative.",
      });
    }
    for (const field of derived.missingInputs) {
      if (!derived.inputFields.includes(field)) {
        ctx.addIssue({
          code: "custom",
          path: ["missingInputs"],
          message: `${field} is not among the formula inputs.`,
        });
      }
    }
  });
export type DerivedValue = z.infer<typeof derivedValueSchema>;

export function derivedValueId(observationId: string, formulaId: string, formulaVersion: string): string {
  return `${observationId}::${formulaId}::${formulaVersion}`;
}

export const datasetVersionSchema = z.object({
  schemaVersion,
  id: idString,
  projectId: idString,
  version: positiveInteger,
  createdAt: timestamp,
  /** FNV-1a 64-bit fingerprint of the snapshot content; see hash.ts. */
  contentHash: z
    .string()
    .trim()
    .regex(/^[0-9a-f]{16}$/),
  sampleCount: nonNegativeInteger,
  observationCount: nonNegativeInteger,
  derivedValueCount: nonNegativeInteger,
  immutable: z.literal(true),
});
export type DatasetVersion = z.infer<typeof datasetVersionSchema>;

export function datasetVersionId(projectId: string, version: number): string {
  return `${projectId}@${version}`;
}

export const IMPORT_FORMATS = ["csv", "json", "manual"] as const;
export const EXPORT_FORMATS = ["csv", "json", "backup"] as const;

export const importRecordSchema = z.object({
  schemaVersion,
  id: idString,
  projectId: idString,
  createdAt: timestamp,
  format: z.enum(IMPORT_FORMATS),
  fileName: nullableText(240),
  rowCount: nonNegativeInteger,
  errorCount: nonNegativeInteger,
  warningCount: nonNegativeInteger,
  datasetVersion: positiveInteger,
});
export type ImportRecord = z.infer<typeof importRecordSchema>;

export const exportRecordSchema = z.object({
  schemaVersion,
  id: idString,
  projectId: idString,
  createdAt: timestamp,
  format: z.enum(EXPORT_FORMATS),
  fileName: nullableText(240),
  rowCount: nonNegativeInteger,
  datasetVersion: positiveInteger.nullable(),
});
export type ExportRecord = z.infer<typeof exportRecordSchema>;
