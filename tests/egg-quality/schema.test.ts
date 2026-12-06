import { describe, expect, it } from "vitest";
import {
  MEASUREMENT_FIELD_KEYS,
  MEASUREMENT_FIELDS,
  MEASUREMENT_REGISTRY_IDS,
  datasetVersionId,
  datasetVersionSchema,
  derivedValueId,
  derivedValueSchema,
  eggSampleSchema,
  exportRecordSchema,
  importRecordSchema,
  labProjectSchema,
  measurementEntrySchema,
  observationSchema,
  speciesSchema,
  treatmentSchema,
} from "@/lib/egg-quality/schema";
import { dimensionOf } from "@/lib/egg-quality/units";
import { datasetVersion, derivedValue, entry, exportRecord, importRecord, observation, project, sample, thicknessEntry, treatment } from "./fixtures";

describe("project, species and sampling schemas", () => {
  it("accepts a complete project and refuses a foreign schema version", () => {
    expect(labProjectSchema.safeParse(project()).success).toBe(true);
    expect(labProjectSchema.safeParse({ ...project(), schemaVersion: "2.0.0" }).success).toBe(false);
    expect(labProjectSchema.safeParse({ ...project(), name: "  " }).success).toBe(false);
  });

  it("keeps research metadata optional but explicit", () => {
    const anonymous = project({ research: { researcher: null, institution: null, notes: null } });
    expect(labProjectSchema.safeParse(anonymous).success).toBe(true);
  });

  it("allows only the five declared species and requires a label", () => {
    expect(speciesSchema.safeParse({ id: "quail", label: "Japanese quail" }).success).toBe(true);
    expect(speciesSchema.safeParse({ id: "turkey", label: "Turkey" }).success).toBe(false);
    expect(speciesSchema.safeParse({ id: "chicken", label: "" }).success).toBe(false);
  });

  it("declares the experimental unit on every treatment", () => {
    expect(treatmentSchema.safeParse({ ...treatment(), experimentalUnit: "cage" }).success).toBe(true);
    expect(treatmentSchema.safeParse({ ...treatment(), experimentalUnit: "pen" }).success).toBe(false);
  });

  it("validates an egg sample with protocol fields", () => {
    expect(eggSampleSchema.safeParse(sample()).success).toBe(true);
  });

  it("refuses impossible sample metadata", () => {
    expect(eggSampleSchema.safeParse(sample({ replicate: 0 })).success).toBe(false);
    expect(eggSampleSchema.safeParse(sample({ birdAgeDays: -1 })).success).toBe(false);
    expect(eggSampleSchema.safeParse(sample({ samplingDate: "2026-13-01" })).success).toBe(false);
    expect(eggSampleSchema.safeParse(sample({ samplingDate: "01/12/2026" })).success).toBe(false);
    expect(eggSampleSchema.safeParse(sample({ storageDurationDays: -2 })).success).toBe(false);
  });

  it("keeps a missing storage temperature missing instead of zero", () => {
    expect(eggSampleSchema.parse(sample({ storageTempC: null })).storageTempC).toBeNull();
    expect(eggSampleSchema.parse(sample({ storageTempC: -20 })).storageTempC).toBe(-20);
  });

  it("refuses contradictory protocol fields", () => {
    expect(
      eggSampleSchema.safeParse({ ...sample(), protocol: { ...sample().protocol, albumenHeightPoints: 2 } }).success,
    ).toBe(false);
    expect(
      eggSampleSchema.safeParse({
        ...sample(),
        protocol: { ...sample().protocol, thicknessLocations: ["blunt", "Blunt"] },
      }).success,
    ).toBe(false);
    expect(
      eggSampleSchema.safeParse({
        ...sample(),
        protocol: { ...sample().protocol, albumenHeightPoints: "unspecified", densityMethod: "unspecified" },
      }).success,
    ).toBe(true);
  });

  it("refuses a breed strain of another species", () => {
    const mismatched = sample({ breed: { id: "b1", label: "Coturnix", species: "quail", notes: null } });
    expect(eggSampleSchema.safeParse(mismatched).success).toBe(false);
    const consistent = sample({ breed: { id: "b1", label: "Lohmann Brown", species: "chicken", notes: null } });
    expect(eggSampleSchema.safeParse(consistent).success).toBe(true);
  });
});

describe("measurement fields and entries", () => {
  it("keeps the measurement registry consistent with the canonical units", () => {
    expect(MEASUREMENT_FIELD_KEYS).toHaveLength(17);
    for (const key of MEASUREMENT_FIELD_KEYS) {
      const field = MEASUREMENT_FIELDS[key];
      expect(field.key).toBe(key);
      expect(dimensionOf(field.canonicalUnit)).toBe(field.dimension);
    }
    expect(MEASUREMENT_REGISTRY_IDS).toHaveLength(14);
    for (let index = 1; index <= 14; index += 1) {
      expect(MEASUREMENT_REGISTRY_IDS).toContain(`EQ-M-${String(index).padStart(3, "0")}`);
    }
  });

  it("accepts a canonical reading and refuses an input unit", () => {
    expect(measurementEntrySchema.safeParse(entry(60, "g")).success).toBe(true);
    expect(measurementEntrySchema.safeParse(entry(1, "kg")).success).toBe(false);
    expect(measurementEntrySchema.safeParse(entry(1, "g/L")).success).toBe(false);
  });

  it("keeps the entered unit as the source unit of a converted reading", () => {
    expect(measurementEntrySchema.safeParse({ ...entry(2500, "g"), sourceUnit: "kg" }).success).toBe(true);
    expect(measurementEntrySchema.safeParse({ ...entry(60, "g"), sourceUnit: "cm" }).success).toBe(false);
  });

  it("pairs the quality flag with the issue codes", () => {
    expect(
      measurementEntrySchema.safeParse({ ...entry(60, "g"), quality: "ok", issues: ["above-plausibility-bound"] }).success,
    ).toBe(false);
    expect(measurementEntrySchema.safeParse({ ...entry(60, "g"), quality: "unusual", issues: [] }).success).toBe(false);
    expect(
      measurementEntrySchema.safeParse({ ...entry(60, "g"), quality: "unusual", issues: ["above-plausibility-bound"] })
        .success,
    ).toBe(true);
  });

  it("requires at least one reading and rejects non-finite values", () => {
    expect(measurementEntrySchema.safeParse({ ...entry(60, "g"), readings: [] }).success).toBe(false);
    expect(measurementEntrySchema.safeParse({ ...entry(Number.NaN, "g") }).success).toBe(false);
  });
});

describe("observation schema", () => {
  it("accepts an individual observation with a partial measurement record", () => {
    expect(observationSchema.safeParse(observation({ measurements: { eggWeight: entry(60, "g") } })).success).toBe(true);
  });

  it("keeps an unmeasured field absent, not zero", () => {
    const parsed = observationSchema.parse(observation());
    expect(parsed.measurements.yolkWeight).toBeUndefined();
    expect(Object.keys(parsed.measurements).sort()).toEqual(["eggLength", "eggWeight", "eggWidth"]);
  });

  it("refuses unknown measurement keys and empty records", () => {
    expect(observationSchema.safeParse({ ...observation(), measurements: { eggColour: entry(1, "g") } }).success).toBe(false);
    expect(observationSchema.safeParse({ ...observation(), measurements: {} }).success).toBe(false);
  });

  it("refuses a wrong number of readings or a located scalar value", () => {
    const twoReadings = {
      ...entry(60, "g"),
      readings: [
        { location: null, value: 60 },
        { location: null, value: 61 },
      ],
    };
    expect(observationSchema.safeParse({ ...observation(), measurements: { eggWeight: twoReadings } }).success).toBe(false);
    const located = { ...entry(60, "g"), readings: [{ location: "blunt", value: 60 }] };
    expect(observationSchema.safeParse({ ...observation(), measurements: { eggWeight: located } }).success).toBe(false);
  });

  it("accepts located shell thickness and refuses a repeated site", () => {
    const good = observation({
      measurements: {
        shellThickness: thicknessEntry([
          { location: "blunt", value: 0.32 },
          { location: "equator", value: 0.36 },
        ]),
      },
    });
    expect(observationSchema.safeParse(good).success).toBe(true);
    const repeated = observation({
      measurements: {
        shellThickness: thicknessEntry([
          { location: "equator", value: 0.32 },
          { location: "Equator", value: 0.36 },
        ]),
      },
    });
    expect(observationSchema.safeParse(repeated).success).toBe(false);
  });

  it("holds the aggregate contract: group size only for aggregates", () => {
    const aggregate = observation({
      observationType: "aggregate",
      aggregateSampleSize: 30,
      sourceCitation: "Published mean of 30 eggs",
      measurements: { eggWeight: entry(60, "g") },
    });
    expect(observationSchema.safeParse(aggregate).success).toBe(true);
    expect(observationSchema.safeParse({ ...aggregate, aggregateSampleSize: null }).success).toBe(false);
    expect(observationSchema.safeParse({ ...observation(), aggregateSampleSize: 30 }).success).toBe(false);
    expect(observationSchema.safeParse({ ...observation(), observationType: "published" }).success).toBe(false);
  });

  it("requires a positive dataset version", () => {
    expect(observationSchema.safeParse({ ...observation(), datasetVersion: 0 }).success).toBe(false);
  });
});

describe("derived values and provenance (A15)", () => {
  it("composes the derived-value key from observation, formula and version", () => {
    expect(derivedValueId("o1", "EQ-F-010", "1.0.0")).toBe("o1::EQ-F-010::1.0.0");
    expect(derivedValueSchema.safeParse(derivedValue()).success).toBe(true);
  });

  it("ties the number to the status", () => {
    expect(derivedValueSchema.safeParse(derivedValue({ status: "ok", value: null })).success).toBe(false);
    const missing = {
      status: "missing-input" as const,
      missingInputs: ["albumenHeight" as const],
      inputFields: ["eggWeight" as const, "albumenHeight" as const],
    };
    expect(derivedValueSchema.safeParse(derivedValue({ ...missing, value: null })).success).toBe(true);
    expect(derivedValueSchema.safeParse(derivedValue({ ...missing, value: 12 })).success).toBe(false);
    expect(derivedValueSchema.safeParse(derivedValue({ status: "domain-error", value: 0 })).success).toBe(false);
  });

  it("names the missing inputs, and only real formula inputs", () => {
    expect(derivedValueSchema.safeParse(derivedValue({ status: "missing-input", value: null })).success).toBe(false);
    expect(
      derivedValueSchema.safeParse(
        derivedValue({ status: "missing-input", value: null, missingInputs: ["yolkWeight"], inputFields: ["eggWeight"] }),
      ).success,
    ).toBe(false);
  });

  it("keeps estimate values empirical or interpretative", () => {
    expect(
      derivedValueSchema.safeParse(
        derivedValue({ formulaId: "EQ-F-003", status: "estimate", derivationClass: "empirical-estimate" }),
      ).success,
    ).toBe(true);
    expect(
      derivedValueSchema.safeParse(
        derivedValue({ formulaId: "EQ-F-003", status: "estimate", derivationClass: "deterministically-derived" }),
      ).success,
    ).toBe(false);
  });

  it("refuses a formula id outside the registry form", () => {
    expect(derivedValueSchema.safeParse(derivedValue({ formulaId: "EQ-Q-001" })).success).toBe(false);
    expect(derivedValueSchema.safeParse(derivedValue({ formulaId: "shelf-life" })).success).toBe(false);
    expect(
      derivedValueSchema.safeParse(
        derivedValue({ formulaId: "EQ-X-001", derivationClass: "species-dependent-interpretation" }),
      ).success,
    ).toBe(true);
  });
});

describe("dataset versions, imports and exports", () => {
  it("keeps a dataset version immutable with a fingerprint", () => {
    expect(datasetVersion().id).toBe(datasetVersionId("p1", 1));
    expect(datasetVersionSchema.safeParse(datasetVersion()).success).toBe(true);
    expect(datasetVersionSchema.safeParse({ ...datasetVersion(), immutable: false }).success).toBe(false);
    expect(datasetVersionSchema.safeParse(datasetVersion({ contentHash: "not-a-hash" })).success).toBe(false);
    expect(datasetVersionSchema.safeParse(datasetVersion({ version: 0 })).success).toBe(false);
  });

  it("records imports with formats and counts", () => {
    expect(importRecordSchema.safeParse(importRecord()).success).toBe(true);
    expect(importRecordSchema.safeParse({ ...importRecord(), format: "xlsx" }).success).toBe(false);
    expect(importRecordSchema.safeParse({ ...importRecord(), errorCount: -1 }).success).toBe(false);
  });

  it("records exports including whole-database backups", () => {
    expect(exportRecordSchema.safeParse(exportRecord({ format: "backup" })).success).toBe(true);
    expect(exportRecordSchema.safeParse({ ...exportRecord({ format: "csv" }), datasetVersion: null }).success).toBe(true);
  });
});
