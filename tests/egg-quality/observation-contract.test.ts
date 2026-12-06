import { describe, expect, it } from "vitest";
import {
  PROTOCOL_SENSITIVE_FIELDS,
  checkProtocolCompleteness,
  evidenceEligibility,
  isIndependentExperimentalUnit,
  partitionForEvidence,
  partitionForPerEggStatistics,
  perEggEligibility,
  type SampleIdentity,
} from "@/lib/egg-quality/observation-contract";
import { entry, protocol, sample, thicknessEntry, treatment } from "./fixtures";

const identity = (overrides: Partial<SampleIdentity> = {}): SampleIdentity => ({
  id: "s1",
  projectId: "p1",
  flockId: "f1",
  treatmentId: "t1",
  replicate: 1,
  ...overrides,
});

describe("observation-type contract (A8)", () => {
  it("lets only individual observations reach per-egg computation", () => {
    expect(perEggEligibility({ observationType: "individual" })).toEqual({ allowed: true });

    const aggregate = perEggEligibility({ observationType: "aggregate" });
    expect(aggregate.allowed).toBe(false);
    expect(aggregate.allowed === false && aggregate.reason).toBe("aggregate-not-per-egg");

    const synthetic = perEggEligibility({ observationType: "synthetic" });
    expect(synthetic.allowed).toBe(false);
    expect(synthetic.allowed === false && synthetic.reason).toBe("synthetic-not-per-egg");
  });

  it("keeps aggregates as reference context and excludes only synthetic rows from evidence", () => {
    expect(evidenceEligibility({ observationType: "individual" })).toEqual({ allowed: true });
    expect(evidenceEligibility({ observationType: "aggregate" })).toEqual({ allowed: true });
    const synthetic = evidenceEligibility({ observationType: "synthetic" });
    expect(synthetic.allowed).toBe(false);
    expect(synthetic.allowed === false && synthetic.reason).toBe("synthetic-not-evidence");
  });

  it("partitions observations for per-egg statistics without silently including a group mean", () => {
    const partition = partitionForPerEggStatistics([
      { id: "o1", observationType: "individual" },
      { id: "o2", observationType: "aggregate" },
      { id: "o3", observationType: "synthetic" },
    ]);
    expect(partition.eligible.map((row) => row.id)).toEqual(["o1"]);
    expect(partition.excluded.map((row) => row.id)).toEqual(["o2", "o3"]);
    expect(partition.excluded.map((row) => row.reason)).toEqual([
      "aggregate-not-per-egg",
      "synthetic-not-per-egg",
    ]);
  });

  it("partitions evidence views with the synthetic row excluded", () => {
    const partition = partitionForEvidence([
      { id: "o1", observationType: "individual" },
      { id: "o2", observationType: "aggregate" },
      { id: "o3", observationType: "synthetic" },
    ]);
    expect(partition.eligible.map((row) => row.id)).toEqual(["o1", "o2"]);
    expect(partition.excluded).toHaveLength(1);
    expect(partition.excluded[0].reason).toBe("synthetic-not-evidence");
  });
});

describe("pseudoreplication guard", () => {
  it("never claims independence when the experimental unit is unknown", () => {
    const assessment = isIndependentExperimentalUnit(identity());
    expect(assessment.independent).toBe(false);
    expect(assessment.unit).toBe("unknown");
    expect(assessment.reason).toBe("unknown-experimental-unit");
    expect(assessment.clusterKey).toBeNull();
  });

  it("treats each egg as independent when the treatment says the egg is the unit", () => {
    const assessment = isIndependentExperimentalUnit(identity(), {
      treatment: treatment({ experimentalUnit: "egg" }),
      siblings: [identity({ id: "s2" })],
    });
    expect(assessment.independent).toBe(true);
    expect(assessment.reason).toBe("egg-level-unit");
    expect(assessment.clusterKey).toContain("s1");
    expect(assessment.sharedWith).toEqual([]);
  });

  it("flags eggs that share a flock-level experimental unit", () => {
    const assessment = isIndependentExperimentalUnit(identity(), {
      treatment: treatment({ experimentalUnit: "flock" }),
      siblings: [identity({ id: "s2" }), identity({ id: "s3", flockId: "f2" })],
    });
    expect(assessment.independent).toBe(false);
    expect(assessment.unit).toBe("flock");
    expect(assessment.reason).toBe("shared-cluster-unit");
    expect(assessment.sharedWith).toEqual(["s2"]);
  });

  it("clusters bird-level units at the finest resolution the record can prove", () => {
    const sameCluster = isIndependentExperimentalUnit(identity(), {
      treatment: treatment({ experimentalUnit: "bird" }),
      siblings: [identity({ id: "s2" }), identity({ id: "s4", treatmentId: "t2" })],
    });
    expect(sameCluster.independent).toBe(false);
    expect(sameCluster.sharedWith).toEqual(["s2"]);
    expect(sameCluster.note).toContain("no bird identifier");

    const otherTreatment = isIndependentExperimentalUnit(identity(), {
      treatment: treatment({ experimentalUnit: "bird" }),
      siblings: [identity({ id: "s4", treatmentId: "t2" })],
    });
    expect(otherTreatment.independent).toBe(true);
    expect(otherTreatment.reason).toBe("single-unit");
  });

  it("treats a lone cage-level egg as independent and a second one as shared", () => {
    const alone = isIndependentExperimentalUnit(identity({ id: "s9" }), {
      treatment: treatment({ experimentalUnit: "cage" }),
      siblings: [],
    });
    expect(alone.independent).toBe(true);

    const shared = isIndependentExperimentalUnit(identity({ id: "s9" }), {
      treatment: treatment({ experimentalUnit: "cage" }),
      siblings: [identity({ id: "s10" })],
    });
    expect(shared.independent).toBe(false);
    expect(shared.sharedWith).toEqual(["s10"]);
  });
});

describe("protocol completeness (B6)", () => {
  it("demands the albumen-height point count where the height is stored", () => {
    const unspecified = sample({ protocol: protocol({ albumenHeightPoints: "unspecified" }) });
    const issues = checkProtocolCompleteness(unspecified, { albumenHeight: entry(8, "mm") });
    expect(issues.map((issue) => issue.code)).toEqual(["albumen-height-points-unspecified"]);

    const declared = sample({ protocol: protocol({ albumenHeightPoints: 1 }) });
    expect(checkProtocolCompleteness(declared, { albumenHeight: entry(8, "mm") })).toHaveLength(0);
  });

  it("demands the shell membrane state and the site list", () => {
    const unspecifiedMembrane = sample({ protocol: protocol({ shellMembraneIncluded: "unspecified" }) });
    const issues = checkProtocolCompleteness(unspecifiedMembrane, {
      shellThickness: thicknessEntry([{ location: "equator", value: 0.34 }]),
    });
    expect(issues.map((issue) => issue.code)).toContain("shell-membrane-state-unspecified");

    const noSites = sample({ protocol: protocol({ thicknessLocations: [] }) });
    expect(
      checkProtocolCompleteness(noSites, { shellThickness: thicknessEntry([{ location: "equator", value: 0.34 }]) }).map(
        (issue) => issue.code,
      ),
    ).toContain("thickness-locations-unspecified");

    const complete = checkProtocolCompleteness(sample(), {
      shellThickness: thicknessEntry([
        { location: "blunt", value: 0.32 },
        { location: "equator", value: 0.36 },
      ]),
    });
    expect(complete).toHaveLength(0);
  });

  it("reports a thickness site the protocol never declared", () => {
    const issues = checkProtocolCompleteness(sample(), {
      shellThickness: thicknessEntry([{ location: "air-cell", value: 0.3 }]),
    });
    expect(issues.map((issue) => issue.code)).toEqual(["thickness-location-unlisted"]);
  });

  it("demands instrument and orientation for breaking strength", () => {
    const issues = checkProtocolCompleteness(sample(), { breakingStrength: entry(35, "N") });
    expect(issues.map((issue) => issue.code).sort()).toEqual([
      "strength-instrument-missing",
      "strength-orientation-unspecified",
    ]);

    const complete = sample({
      protocol: protocol({ strengthInstrument: "universal testing machine", strengthOrientation: "horizontal-equator" }),
    });
    expect(checkProtocolCompleteness(complete, { breakingStrength: entry(35, "N") })).toHaveLength(0);
  });

  it("demands a density method where a density input is stored", () => {
    const unspecified = sample({ protocol: protocol({ densityMethod: "unspecified" }) });
    expect(checkProtocolCompleteness(unspecified, { eggVolume: entry(56, "cm3") }).map((issue) => issue.code)).toEqual([
      "density-method-unspecified",
    ]);
    expect(checkProtocolCompleteness(unspecified, { submergedWeight: entry(55, "g") }).map((issue) => issue.code)).toEqual([
      "density-method-unspecified",
    ]);
    expect(checkProtocolCompleteness(sample(), { eggVolume: entry(56, "cm3") })).toHaveLength(0);
  });

  it("lists the fields a protocol change can move", () => {
    expect(PROTOCOL_SENSITIVE_FIELDS).toContain("albumenHeight");
    expect(PROTOCOL_SENSITIVE_FIELDS).toContain("shellThickness");
    expect(PROTOCOL_SENSITIVE_FIELDS).not.toContain("eggWeight");
  });
});
