import { describe, expect, it } from "vitest";
import {
  CASCADE_SCOPES,
  EGG_QUALITY_DB_NAME,
  EGG_QUALITY_DB_VERSION,
  EGG_QUALITY_STORES,
  EGG_QUALITY_STORE_SPECS,
  applySchemaUpgrade,
  buildDatasetVersionRecord,
  cascadePhases,
  describeEggQualitySchema,
  initEggQualityStorage,
  isIsolatedSchema,
  planDerivedValueWrites,
  type SchemaStoreHandle,
  type SchemaUpgradeTarget,
} from "@/lib/egg-quality/db";
import { derivedValue, observation, sample } from "./fixtures";

interface RecordedIndex {
  keyPath: string | readonly string[];
  unique: boolean;
}

interface RecordedStore {
  keyPath: string;
  indexes: Map<string, RecordedIndex>;
}

function recordingTarget() {
  const stores = new Map<string, RecordedStore>();
  const created: string[] = [];
  const handle = (name: string): SchemaStoreHandle => {
    const store = stores.get(name);
    if (!store) throw new Error(`openStore was called for a missing store: ${name}`);
    return {
      hasIndex: (index) => store.indexes.has(index),
      createIndex: (index, keyPath, options) => {
        store.indexes.set(index, { keyPath, unique: options?.unique ?? false });
      },
    };
  };
  const target: SchemaUpgradeTarget = {
    hasStore: (name) => stores.has(name),
    openStore: handle,
    createStore: (name, keyPath) => {
      created.push(name);
      stores.set(name, { keyPath, indexes: new Map() });
      return handle(name);
    },
  };
  return { target, stores, created };
}

function specFor(name: string) {
  const spec = EGG_QUALITY_STORE_SPECS.find((candidate) => candidate.name === name);
  if (!spec) throw new Error(`Missing store spec: ${name}`);
  return spec;
}

describe("database identity and schema (A6)", () => {
  it("names its own database and version", () => {
    const schema = describeEggQualitySchema();
    expect(schema.name).toBe("unggaslabs-egg-quality");
    expect(schema.version).toBe(1);
    expect(schema.name).toBe(EGG_QUALITY_DB_NAME);
    expect(schema.version).toBe(EGG_QUALITY_DB_VERSION);
    expect(EGG_QUALITY_DB_VERSION).toBe(1);
  });

  it("declares exactly the nine required stores", () => {
    expect([...EGG_QUALITY_STORES]).toEqual([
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
    expect(EGG_QUALITY_STORE_SPECS.map((spec) => spec.name)).toEqual([...EGG_QUALITY_STORES]);
    for (const spec of EGG_QUALITY_STORE_SPECS) expect(spec.keyPath).toBe("id");
  });

  it("is namespaced apart from the other products", () => {
    expect(EGG_QUALITY_DB_NAME).not.toBe("unggaslabs-feed");
    expect(EGG_QUALITY_DB_NAME).not.toBe("unggaslabs-prediction");
    expect(EGG_QUALITY_DB_NAME.startsWith("unggaslabs-")).toBe(true);
  });

  it("accepts only its own store set", () => {
    expect(isIsolatedSchema([...EGG_QUALITY_STORES])).toBe(true);
    expect(isIsolatedSchema([...EGG_QUALITY_STORES, "formulations"])).toBe(false);
    expect(isIsolatedSchema(EGG_QUALITY_STORES.slice(0, 8))).toBe(false);
    expect(isIsolatedSchema(EGG_QUALITY_STORES.map((name) => (name === "samples" ? "eggs" : name)))).toBe(false);
  });

  it("declares the uniqueness rules as indexes", () => {
    const unique = (store: string, index: string) =>
      specFor(store).indexes.find((candidate) => candidate.name === index)?.unique ?? false;

    expect(unique("samples", "projectSampleLabel")).toBe(true);
    expect(unique("flocks", "projectLabel")).toBe(true);
    expect(unique("treatments", "projectLabel")).toBe(true);
    expect(unique("derivedValues", "observationFormulaVersion")).toBe(true);
    expect(unique("datasetVersions", "projectVersion")).toBe(true);
    expect(unique("samples", "projectId")).toBe(false);

    const sampleLabelIndex = specFor("samples").indexes.find((index) => index.name === "projectSampleLabel");
    expect(sampleLabelIndex?.keyPath).toEqual(["projectId", "sampleLabel"]);
  });
});

describe("forward-only schema migration", () => {
  it("creates every store and index from scratch", () => {
    const { target, stores, created } = recordingTarget();
    applySchemaUpgrade(target, 0);

    expect(created).toEqual([...EGG_QUALITY_STORES]);
    for (const spec of EGG_QUALITY_STORE_SPECS) {
      const store = stores.get(spec.name);
      expect(store?.keyPath).toBe(spec.keyPath);
      expect(Array.from(store?.indexes.keys() ?? [])).toEqual(spec.indexes.map((index) => index.name));
      for (const index of spec.indexes) {
        expect(store?.indexes.get(index.name)).toEqual({ keyPath: index.keyPath, unique: index.unique });
      }
    }
  });

  it("does nothing when the stored version already matches", () => {
    const { target, created } = recordingTarget();
    applySchemaUpgrade(target, 1);
    expect(created).toEqual([]);
  });

  it("refuses a database written by a newer build instead of migrating backwards", () => {
    const { target } = recordingTarget();
    expect(() => applySchemaUpgrade(target, 2)).toThrow(/newer than this build/);
  });

  it("is idempotent: running the first step twice creates nothing twice", () => {
    const { target, stores, created } = recordingTarget();
    applySchemaUpgrade(target, 0);
    const firstPass = new Map(Array.from(stores.entries()).map(([name, store]) => [name, Array.from(store.indexes.keys())]));
    applySchemaUpgrade(target, 0);
    expect(created).toEqual([...EGG_QUALITY_STORES]);
    for (const [name, indexes] of firstPass) {
      expect(Array.from(stores.get(name)?.indexes.keys() ?? [])).toEqual(indexes);
    }
  });

  it("rejects an impossible previous version", () => {
    const { target } = recordingTarget();
    expect(() => applySchemaUpgrade(target, -1)).toThrow(/non-negative integer/);
    expect(() => applySchemaUpgrade(target, 0.5)).toThrow(/non-negative integer/);
  });
});

describe("explicit cascade deletion", () => {
  it("plans project deletion children-first and ends with the project", () => {
    const phases = cascadePhases("project");
    expect(phases[0]).toMatchObject({ action: "delete", store: "derivedValues", lookup: "projectId" });
    expect(phases.at(-1)).toMatchObject({ action: "delete", store: "projects", lookup: "id" });

    const stores = phases.map((phase) => phase.store);
    for (const store of ["observations", "samples", "treatments", "flocks", "imports", "exports", "datasetVersions"] as const) {
      expect(stores).toContain(store);
    }
    expect(stores.indexOf("samples")).toBeLessThan(stores.indexOf("flocks"));
    expect(stores.indexOf("observations")).toBeLessThan(stores.indexOf("samples"));
    expect(stores.indexOf("derivedValues")).toBeLessThan(stores.indexOf("observations"));
  });

  it("resolves sample and observation keys before deleting them", () => {
    const samplePhases = cascadePhases("sample");
    expect(samplePhases[0]).toMatchObject({ action: "read", store: "observations", lookup: "sampleId" });
    expect(samplePhases.some((phase) => phase.store === "derivedValues" && phase.lookup === "observationId")).toBe(true);
    expect(samplePhases.at(-1)).toMatchObject({ action: "delete", store: "samples", lookup: "id" });

    const flockPhases = cascadePhases("flock");
    expect(flockPhases[0]).toMatchObject({ action: "read", store: "samples", lookup: "flockId" });

    const treatmentPhases = cascadePhases("treatment");
    expect(treatmentPhases[0]).toMatchObject({ action: "read", store: "samples", lookup: "treatmentId" });
  });

  it("covers every scope", () => {
    for (const scope of CASCADE_SCOPES) {
      expect(cascadePhases(scope).length).toBeGreaterThan(1);
    }
  });
});

describe("immutable dataset snapshots (A15)", () => {
  const samples = [sample(), sample({ id: "s2", sampleLabel: "E-002" }), sample({ id: "s9", projectId: "p2" })];
  const observations = [observation(), observation({ id: "o2", sampleId: "s2" })];
  const derivedValues = [derivedValue()];

  it("fingerprints the project content independently of read order", () => {
    const first = buildDatasetVersionRecord({
      projectId: "p1",
      version: 1,
      createdAt: "2026-12-06T09:00:00.000Z",
      samples,
      observations,
      derivedValues,
    });
    const second = buildDatasetVersionRecord({
      projectId: "p1",
      version: 1,
      createdAt: "2026-12-06T09:00:00.000Z",
      samples: [...samples].reverse(),
      observations: [...observations].reverse(),
      derivedValues: [...derivedValues].reverse(),
    });
    expect(first.contentHash).toBe(second.contentHash);
    expect(first.contentHash).toMatch(/^[0-9a-f]{16}$/);
    expect(first).toMatchObject({
      id: "p1@1",
      projectId: "p1",
      version: 1,
      sampleCount: 2,
      observationCount: 2,
      derivedValueCount: 1,
      immutable: true,
    });
  });

  it("changes the fingerprint when content changes", () => {
    const base = { projectId: "p1", version: 1, createdAt: "2026-12-06T09:00:00.000Z", observations, derivedValues };
    const original = buildDatasetVersionRecord({ ...base, samples });
    const changed = buildDatasetVersionRecord({ ...base, samples: [sample({ id: "s2", sampleLabel: "E-099" })] });
    expect(original.contentHash).not.toBe(changed.contentHash);
    expect(changed.sampleCount).toBe(1);
  });
});

describe("derived-value write plan (A15)", () => {
  const stored = derivedValue();

  it("inserts a value that has no stored row", () => {
    const plan = planDerivedValueWrites([], [stored]);
    expect(plan.toWrite).toHaveLength(1);
    expect(plan.unchanged).toHaveLength(0);
    expect(plan.newVersions).toHaveLength(0);
    expect(plan.staleExisting).toHaveLength(0);
  });

  it("leaves an identical value untouched", () => {
    const plan = planDerivedValueWrites([stored], [{ ...stored }]);
    expect(plan.toWrite).toHaveLength(0);
    expect(plan.unchanged).toHaveLength(1);
  });

  it("replaces a same-version value whose number changed", () => {
    const plan = planDerivedValueWrites([stored], [{ ...stored, value: 80 }]);
    expect(plan.toWrite).toHaveLength(1);
    expect(plan.toWrite[0].value).toBe(80);
  });

  it("adds a new formula version and keeps the historical value", () => {
    const bumped = { ...stored, id: "o1::EQ-F-001::1.1.0", formulaVersion: "1.1.0", value: 79.1 };
    const plan = planDerivedValueWrites([stored], [bumped]);
    expect(plan.toWrite).toEqual([bumped]);
    expect(plan.newVersions).toEqual([bumped]);
    expect(plan.staleExisting).toEqual([stored]);
    expect(plan.toWrite.some((value) => value.formulaVersion === stored.formulaVersion)).toBe(false);
  });
});

describe("storage lifecycle guard", () => {
  it("reports a missing IndexedDB instead of pretending to persist", async () => {
    await expect(initEggQualityStorage()).rejects.toThrow(/IndexedDB is unavailable/);
  });
});
