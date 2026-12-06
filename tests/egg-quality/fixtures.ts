import {
  derivedValueId,
  datasetVersionId,
  type DatasetVersion,
  type DerivedValue,
  type EggSample,
  type ExportRecord,
  type Flock,
  type ImportRecord,
  type LabProject,
  type MeasurementEntry,
  type Observation,
  type SampleProtocol,
  type Treatment,
} from "@/lib/egg-quality/schema";
import type { EggUnit } from "@/lib/egg-quality/units";

/** Fixed instant used by every fixture: no test depends on the wall clock. */
export const FIXED_NOW = "2026-12-06T09:00:00.000Z";

export function project(overrides: Partial<LabProject> = {}): LabProject {
  const base: LabProject = {
    schemaVersion: "1.0.0",
    id: "p1",
    name: "Egg lab 2026",
    createdAt: FIXED_NOW,
    research: { researcher: "Researcher", institution: "Institution", notes: null },
  };
  return { ...base, ...overrides };
}

export function flock(overrides: Partial<Flock> = {}): Flock {
  const base: Flock = {
    schemaVersion: "1.0.0",
    id: "f1",
    projectId: "p1",
    label: "Flock A",
    createdAt: FIXED_NOW,
  };
  return { ...base, ...overrides };
}

export function treatment(overrides: Partial<Treatment> = {}): Treatment {
  const base: Treatment = {
    schemaVersion: "1.0.0",
    id: "t1",
    projectId: "p1",
    label: "Control",
    description: null,
    experimentalUnit: "egg",
    createdAt: FIXED_NOW,
  };
  return { ...base, ...overrides };
}

export function protocol(overrides: Partial<SampleProtocol> = {}): SampleProtocol {
  const base: SampleProtocol = {
    albumenHeightPoints: 3,
    shellMembraneIncluded: false,
    thicknessLocations: ["blunt", "equator", "sharp"],
    shellDryingProtocol: "70 C overnight",
    strengthInstrument: null,
    strengthOrientation: "unspecified",
    strengthLoadingSpeedMmPerMin: null,
    densityMethod: "displacement",
  };
  return { ...base, ...overrides };
}

export function sample(overrides: Partial<EggSample> = {}): EggSample {
  const base: EggSample = {
    schemaVersion: "1.0.0",
    id: "s1",
    projectId: "p1",
    species: "chicken",
    breed: null,
    flockId: "f1",
    treatmentId: "t1",
    replicate: 1,
    sampleLabel: "E-001",
    samplingDate: "2026-12-01",
    birdAgeDays: 200,
    storageDurationDays: 1,
    storageTempC: 4,
    protocol: protocol(),
    notes: null,
    createdAt: FIXED_NOW,
  };
  return { ...base, ...overrides };
}

export function entry(value: number, unit: EggUnit = "g"): MeasurementEntry {
  return { unit, sourceUnit: unit, readings: [{ location: null, value }], quality: "ok", issues: [] };
}

export function thicknessEntry(readings: ReadonlyArray<{ location: string | null; value: number }>): MeasurementEntry {
  return {
    unit: "mm",
    sourceUnit: "mm",
    readings: readings.map((reading) => ({ location: reading.location, value: reading.value })),
    quality: "ok",
    issues: [],
  };
}

export function observation(overrides: Partial<Observation> = {}): Observation {
  const base: Observation = {
    schemaVersion: "1.0.0",
    id: "o1",
    projectId: "p1",
    sampleId: "s1",
    observationType: "individual",
    measurements: {
      eggWeight: entry(60, "g"),
      eggLength: entry(57, "mm"),
      eggWidth: entry(45, "mm"),
    },
    aggregateSampleSize: null,
    sourceCitation: null,
    notes: null,
    datasetVersion: 1,
    createdAt: FIXED_NOW,
  };
  return { ...base, ...overrides };
}

export function derivedValue(overrides: Partial<DerivedValue> = {}): DerivedValue {
  const base: DerivedValue = {
    schemaVersion: "1.0.0",
    id: derivedValueId("o1", "EQ-F-001", "1.0.0"),
    projectId: "p1",
    observationId: "o1",
    formulaId: "EQ-F-001",
    formulaVersion: "1.0.0",
    derivationClass: "deterministically-derived",
    value: 78.94736842105263,
    unit: "%",
    status: "ok",
    inputFields: ["eggLength", "eggWidth"],
    missingInputs: [],
    datasetVersion: 1,
    computedAt: FIXED_NOW,
  };
  return { ...base, ...overrides };
}

export function datasetVersion(overrides: Partial<DatasetVersion> = {}): DatasetVersion {
  const base: DatasetVersion = {
    schemaVersion: "1.0.0",
    id: datasetVersionId("p1", 1),
    projectId: "p1",
    version: 1,
    createdAt: FIXED_NOW,
    contentHash: "0123456789abcdef",
    sampleCount: 1,
    observationCount: 1,
    derivedValueCount: 1,
    immutable: true,
  };
  return { ...base, ...overrides };
}

export function importRecord(overrides: Partial<ImportRecord> = {}): ImportRecord {
  const base: ImportRecord = {
    schemaVersion: "1.0.0",
    id: "i1",
    projectId: "p1",
    createdAt: FIXED_NOW,
    format: "csv",
    fileName: "eggs.csv",
    rowCount: 3,
    errorCount: 0,
    warningCount: 1,
    datasetVersion: 1,
  };
  return { ...base, ...overrides };
}

export function exportRecord(overrides: Partial<ExportRecord> = {}): ExportRecord {
  const base: ExportRecord = {
    schemaVersion: "1.0.0",
    id: "x1",
    projectId: "p1",
    createdAt: FIXED_NOW,
    format: "json",
    fileName: null,
    rowCount: 3,
    datasetVersion: 1,
  };
  return { ...base, ...overrides };
}
