import { describe, expect, it } from "vitest";
import { eggSampleSchema, type EggSample } from "@/lib/egg-quality/schema";
import { isIndependentExperimentalUnit, type SampleIdentity } from "@/lib/egg-quality/observation-contract";
import { summariseByTreatment } from "@/lib/egg-quality/stats";
import { EGG_QUALITY_DB_VERSION, EGG_QUALITY_STORES, describeEggQualitySchema } from "@/lib/egg-quality/db";
import { buildBackupBundle, emptyBackupData, parseBackupBundle } from "@/lib/egg-quality/backup";
import { FIXED_NOW, flock, project, sample, treatment } from "./fixtures";

/**
 * Pseudoreplication with a recorded bird/cage identifier.
 *
 * The guard answers one question: are these eggs independent replicates? A
 * recorded `clusterId` is the finest cluster the data can prove, so eggs that
 * share it inside one treatment are one cluster. Without an identifier the
 * guard keeps the conservative flock × treatment fallback — it never upgrades
 * "unknown" to "independent".
 */

function identity(overrides: Partial<SampleIdentity> & { id: string }): SampleIdentity {
  return { projectId: "p1", flockId: "f1", treatmentId: "t1", replicate: 1, ...overrides };
}

const birdTreatment = treatment({ id: "t1", experimentalUnit: "bird" });

describe("clusterId in the stored sample", () => {
  it("parses a recorded identifier and keeps blank or absent values out of the record", () => {
    const withId = eggSampleSchema.parse(sample({ clusterId: "  B-12  " }));
    expect(withId.clusterId).toBe("B-12");
    expect(eggSampleSchema.parse(sample({ clusterId: null })).clusterId).toBeNull();
    expect(eggSampleSchema.parse(sample()).clusterId).toBeUndefined();
    expect(eggSampleSchema.safeParse(sample({ clusterId: "   " })).success).toBe(false);
    expect(eggSampleSchema.safeParse(sample({ clusterId: "x".repeat(81) })).success).toBe(false);
  });

  it("survives a backup round trip", () => {
    const stored: EggSample = sample({ clusterId: "C-7" });
    const bundle = buildBackupBundle(
      {
        ...emptyBackupData(),
        projects: [project()],
        flocks: [flock()],
        treatments: [treatment()],
        samples: [stored],
      },
      FIXED_NOW,
    );
    const parsed = parseBackupBundle(bundle);
    expect(parsed.ok).toBe(true);
    if (!parsed.ok) return;
    expect(parsed.bundle.data.samples[0]?.clusterId).toBe("C-7");
  });
});

describe("storage compatibility of the new field", () => {
  it("needs no migration: version 1 and the same store layout", async () => {
    const { describeEggQualitySchema, EGG_QUALITY_DB_VERSION, EGG_QUALITY_STORES } =
      await import("@/lib/egg-quality/db");
    const schema = describeEggQualitySchema();
    expect(schema.version).toBe(1);
    expect(EGG_QUALITY_DB_VERSION).toBe(1);
    expect(schema.stores.map((store) => store.name)).toEqual([...EGG_QUALITY_STORES]);
    // `clusterId` is stored inside the sample row, so no index and no new store.
    const sampleIndexes = schema.stores
      .find((store) => store.name === "samples")
      ?.indexes.map((index) => index.name);
    expect(sampleIndexes).toEqual(["projectId", "flockId", "treatmentId", "projectSampleLabel"]);
  });
});

describe("independence with a recorded cluster", () => {
  it("flags eggs that share one bird even when they sit in different flocks", () => {
    const first = identity({ id: "s1", flockId: "f1", clusterId: "B-12" });
    const second = identity({ id: "s2", flockId: "f9", clusterId: "B-12" });
    const assessment = isIndependentExperimentalUnit(first, {
      treatment: birdTreatment,
      siblings: [first, second],
    });
    expect(assessment.independent).toBe(false);
    expect(assessment.reason).toBe("shared-cluster-unit");
    expect(assessment.clusterId).toBe("B-12");
    expect(assessment.sharedWith).toEqual(["s2"]);
    expect(assessment.clusterKey).toContain("B-12");
    expect(assessment.note).toContain("B-12");
  });

  it("keeps eggs with different identifiers independent", () => {
    const first = identity({ id: "s1", clusterId: "B-12" });
    const second = identity({ id: "s2", clusterId: "B-13" });
    for (const current of [first, second]) {
      const assessment = isIndependentExperimentalUnit(current, {
        treatment: birdTreatment,
        siblings: [first, second],
      });
      expect(assessment.independent).toBe(true);
      expect(assessment.reason).toBe("single-unit");
    }
  });

  it("scopes the cluster to a treatment", () => {
    const first = identity({ id: "s1", treatmentId: "t1", clusterId: "B-12" });
    const second = identity({ id: "s2", treatmentId: "t2", clusterId: "B-12" });
    const assessment = isIndependentExperimentalUnit(first, {
      treatment: birdTreatment,
      siblings: [first, second],
    });
    expect(assessment.independent).toBe(true);
  });

  it("falls back to the flock x treatment cluster when no identifier is recorded", () => {
    const first = identity({ id: "s1", flockId: "f1" });
    const second = identity({ id: "s2", flockId: "f1" });
    const assessment = isIndependentExperimentalUnit(first, {
      treatment: birdTreatment,
      siblings: [first, second],
    });
    expect(assessment.independent).toBe(false);
    expect(assessment.clusterId).toBeNull();
    expect(assessment.note).toContain("carries no bird identifier");
  });

  it("ignores the identifier when the treatment declares the egg as its unit", () => {
    const eggLevel = treatment({ id: "t1", experimentalUnit: "egg" });
    const first = identity({ id: "s1", clusterId: "B-12" });
    const second = identity({ id: "s2", clusterId: "B-12" });
    const assessment = isIndependentExperimentalUnit(first, {
      treatment: eggLevel,
      siblings: [first, second],
    });
    expect(assessment.independent).toBe(true);
    expect(assessment.reason).toBe("egg-level-unit");
  });

  it("still refuses independence when no treatment is attached", () => {
    const assessment = isIndependentExperimentalUnit(identity({ id: "s1", clusterId: "B-12" }), {});
    expect(assessment.independent).toBe(false);
    expect(assessment.reason).toBe("unknown-experimental-unit");
    expect(assessment.clusterId).toBe("B-12");
  });
});

describe("treatment summaries with a recorded cluster", () => {
  const parameter = {
    parameterKey: "measurement:eggWeight",
    label: "Egg weight",
    unit: "g",
    protocolKey: "whole-egg",
  } as const;

  const rows = [
    {
      observationId: "o1",
      observationType: "individual" as const,
      sample: identity({ id: "s1", clusterId: "B-12" }),
      value: 60,
    },
    {
      observationId: "o2",
      observationType: "individual" as const,
      sample: identity({ id: "s2", clusterId: "B-12" }),
      value: 62,
    },
    {
      observationId: "o3",
      observationType: "individual" as const,
      sample: identity({ id: "s3", clusterId: "B-13" }),
      value: 55,
    },
  ];

  it("counts only the eggs whose cluster is unique, by default", () => {
    const result = summariseByTreatment({
      projectId: "p1",
      parameter,
      treatments: [birdTreatment],
      observations: rows,
    });
    const group = result.groups[0];
    expect(group?.independence.experimentalUnit).toBe("bird");
    expect(group?.independence.nonIndependentCount).toBe(2);
    expect(group?.independence.independentCount).toBe(1);
    expect(group?.summary.n).toBe(1);
    expect(group?.excludedFromGroup.map((exclusion) => exclusion.observationId)).toEqual(["o1", "o2"]);
    expect(group?.independence.pseudoreplicationWarning).toContain("not independent experimental units");
  });

  it("counts every egg under the explicit include-with-warning policy", () => {
    const result = summariseByTreatment({
      projectId: "p1",
      parameter,
      treatments: [birdTreatment],
      observations: rows,
      policy: "include-with-warning",
    });
    const group = result.groups[0];
    expect(group?.summary.n).toBe(3);
    expect(group?.independence.includedNonIndependent).toBe(2);
    expect(group?.inferentialClaimsBlocked).toBe(true);
  });
});
