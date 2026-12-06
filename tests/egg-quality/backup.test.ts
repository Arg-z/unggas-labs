import { describe, expect, it } from "vitest";
import {
  assertPlainJson,
  buildBackupBundle,
  checkBackupDataIntegrity,
  emptyBackupData,
  parseBackupBundle,
  type EggQualityBackupData,
} from "@/lib/egg-quality/backup";
import { canonicalJson, contentFingerprint } from "@/lib/egg-quality/hash";
import { restoreEggQualityBackup } from "@/lib/egg-quality/db";
import {
  FIXED_NOW,
  datasetVersion,
  derivedValue,
  exportRecord,
  flock,
  importRecord,
  observation,
  project,
  sample,
  treatment,
} from "./fixtures";

function fullData(): EggQualityBackupData {
  return {
    projects: [project()],
    flocks: [flock()],
    treatments: [treatment()],
    samples: [sample()],
    observations: [observation()],
    derivedValues: [derivedValue()],
    datasetVersions: [datasetVersion()],
    imports: [importRecord()],
    exports: [exportRecord()],
  };
}

describe("backup bundle", () => {
  it("names the product, stamps the schema version and fingerprints the payload", () => {
    const data = fullData();
    const bundle = buildBackupBundle(data, FIXED_NOW);
    expect(bundle.app).toBe("unggaslabs-egg-quality");
    expect(bundle.schemaVersion).toBe("1.0.0");
    expect(bundle.dbVersion).toBe(1);
    expect(bundle.createdAt).toBe(FIXED_NOW);
    expect(bundle.contentHash).toBe(contentFingerprint(data));
    expect(bundle.contentHash).toMatch(/^[0-9a-f]{16}$/);
  });

  it("round-trips a complete bundle as an object and as JSON text", () => {
    const data = fullData();
    const bundle = buildBackupBundle(data, FIXED_NOW);
    const fromObject = parseBackupBundle(bundle);
    expect(fromObject.ok).toBe(true);
    expect(fromObject.ok && fromObject.bundle.data).toEqual(data);

    const fromText = parseBackupBundle(JSON.stringify(bundle));
    expect(fromText.ok).toBe(true);
    expect(fromText.ok && fromText.bundle.contentHash).toBe(bundle.contentHash);
  });

  it("exports an empty database as a valid bundle with all nine stores", () => {
    const empty = emptyBackupData();
    expect(Object.keys(empty)).toEqual([
      "projects",
      "flocks",
      "treatments",
      "samples",
      "observations",
      "derivedValues",
      "datasetVersions",
      "imports",
      "exports",
    ]);
    expect(Object.values(empty).every((rows) => rows.length === 0)).toBe(true);
    expect(parseBackupBundle(buildBackupBundle(empty, FIXED_NOW)).ok).toBe(true);
  });
});

describe("malformed bundles are rejected, not repaired", () => {
  const rejection = (input: unknown): readonly string[] => {
    const result = parseBackupBundle(input);
    expect(result.ok).toBe(false);
    return result.ok ? [] : result.errors;
  };

  it("rejects broken JSON and a non-object root", () => {
    expect(rejection("{not json")).toEqual(["Backup JSON is malformed."]);
    expect(rejection(42)).toEqual(["Backup root must be an object."]);
    expect(rejection([])).toEqual(["Backup root must be an object."]);
  });

  it("rejects another product, another schema version and a newer database", () => {
    const bundle = buildBackupBundle(fullData(), FIXED_NOW);
    expect(rejection({ ...bundle, app: "unggaslabs-feed" }).join(" ")).toContain("another product");
    expect(rejection({ ...bundle, schemaVersion: "2.0.0" }).join(" ")).toContain("Unsupported backup schema version");
    expect(rejection({ ...bundle, dbVersion: 9 }).join(" ")).toContain("cannot be restored by this build");
  });

  it("rejects a missing store and an invalid record", () => {
    const bundle = buildBackupBundle(fullData(), FIXED_NOW);
    const missingStore = { ...bundle, data: { ...bundle.data, flocks: undefined } };
    expect(rejection(missingStore).join(" ")).toContain("flocks");

    const invalidSample = {
      ...bundle,
      data: { ...bundle.data, samples: [{ ...sample(), replicate: 0 }] },
    };
    expect(rejection(invalidSample).join(" ")).toContain("samples.0.replicate");
  });

  it("rejects dangling references", () => {
    const bundle = buildBackupBundle(fullData(), FIXED_NOW);
    const danglingFlock = { ...bundle, data: { ...bundle.data, samples: [sample({ flockId: "f9" })] } };
    expect(rejection(danglingFlock).join(" ")).toContain('unknown flock "f9"');

    const danglingSample = { ...bundle, data: { ...bundle.data, observations: [observation({ sampleId: "s9" })] } };
    expect(rejection(danglingSample).join(" ")).toContain('unknown sample "s9"');

    const danglingObservation = {
      ...bundle,
      data: { ...bundle.data, derivedValues: [derivedValue({ observationId: "o9" })] },
    };
    expect(rejection(danglingObservation).join(" ")).toContain('unknown observation "o9"');
  });

  it("rejects duplicates the storage indexes would also refuse", () => {
    const bundle = buildBackupBundle(fullData(), FIXED_NOW);
    const duplicateLabel = {
      ...bundle,
      data: { ...bundle.data, samples: [sample(), sample({ id: "s2" })] },
    };
    expect(rejection(duplicateLabel).join(" ")).toContain("Duplicate sample label");

    const duplicateId = { ...bundle, data: { ...bundle.data, flocks: [flock(), flock({ label: "Flock B" })] } };
    expect(rejection(duplicateId).join(" ")).toContain('Duplicate flock id "f1"');
  });

  it("rejects a derived value computed on another dataset version", () => {
    const bundle = buildBackupBundle(fullData(), FIXED_NOW);
    const drifted = {
      ...bundle,
      data: { ...bundle.data, derivedValues: [derivedValue({ datasetVersion: 2 })] },
    };
    expect(rejection(drifted).join(" ")).toContain("was computed on dataset version 2");
  });

  it("rejects a payload that no longer matches its fingerprint", () => {
    const bundle = buildBackupBundle(fullData(), FIXED_NOW);
    const tampered = { ...bundle, data: { ...bundle.data, samples: [sample({ sampleLabel: "E-777" })] } };
    expect(rejection(tampered)).toEqual(["Backup content fingerprint does not match the payload."]);
  });

  it("rejects prototype-polluting keys", () => {
    expect(rejection('{"__proto__": {"polluted": true}}').join(" ")).toContain("forbidden key");
    expect(() => assertPlainJson(JSON.parse('{"a":{"constructor":1}}'))).toThrow(/forbidden key/);
  });
});

describe("restore is all-or-nothing", () => {
  it("refuses a malformed bundle before any storage is opened", async () => {
    await expect(restoreEggQualityBackup({ schemaVersion: "1.0.0" })).rejects.toThrow(/Backup rejected/);
  });

  it("accepts a valid bundle only to reach the storage layer, which is absent in this environment", async () => {
    const bundle = buildBackupBundle(fullData(), FIXED_NOW);
    await expect(restoreEggQualityBackup(bundle)).rejects.toThrow(/IndexedDB is unavailable/);
  });
});

describe("integrity checks are explicit", () => {
  it("accepts a consistent data set and reports each broken rule by name", () => {
    expect(checkBackupDataIntegrity(fullData())).toHaveLength(0);
    const broken: EggQualityBackupData = {
      ...fullData(),
      projects: [],
    };
    const errors = checkBackupDataIntegrity(broken);
    expect(errors.some((error) => error.includes("unknown project"))).toBe(true);
  });
});

describe("content fingerprint", () => {
  it("is order-independent and stable", () => {
    expect(canonicalJson({ b: 1, a: [2, 3] })).toBe('{"a":[2,3],"b":1}');
    expect(contentFingerprint({ a: 1, b: 2 })).toBe(contentFingerprint({ b: 2, a: 1 }));
    expect(contentFingerprint({ a: 1 })).not.toBe(contentFingerprint({ a: 2 }));
    expect(contentFingerprint({ a: 1 })).toMatch(/^[0-9a-f]{16}$/);
  });

  it("refuses to canonicalize a non-finite number", () => {
    expect(() => canonicalJson({ a: Number.NaN })).toThrow(/non-finite/);
    expect(() => canonicalJson({ a: Number.POSITIVE_INFINITY })).toThrow(/non-finite/);
  });
});
