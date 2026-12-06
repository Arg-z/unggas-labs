import {
  UNSPECIFIED,
  type EggSample,
  type ExperimentalUnit,
  type MeasurementFieldKey,
  type MeasurementRecord,
  type ObservationType,
  type Treatment,
} from "./schema";

/**
 * Observation-type contract (acceptance A8) and the pseudoreplication guard.
 *
 * Only an `individual` observation is one egg and may enter per-egg formula
 * computation or per-egg statistics. An `aggregate` observation summarises a
 * group and exists as reference context; a `synthetic` observation is an
 * engineering fixture and is never evidence of anything biological
 * (PRODUCT_CHARTER.md §5–§6).
 *
 * The pseudoreplication guard answers one question: is this sample an
 * independent experimental unit, or is it another egg from the same bird, cage
 * or flock? Eggs that share an experimental unit are flagged non-independent
 * and must not be counted as n independent replicates.
 */

export type ObservationContractReason =
  "aggregate-not-per-egg" | "synthetic-not-per-egg" | "synthetic-not-evidence";

export type ObservationEligibility =
  | { readonly allowed: true }
  | { readonly allowed: false; readonly reason: ObservationContractReason; readonly message: string };

const ELIGIBILITY_MESSAGES: Readonly<Record<ObservationContractReason, string>> = {
  "aggregate-not-per-egg":
    "An aggregate observation summarises a group; it cannot enter per-egg computation or per-egg statistics.",
  "synthetic-not-per-egg":
    "A synthetic observation is an engineering fixture; it cannot enter per-egg computation or per-egg statistics.",
  "synthetic-not-evidence":
    "A synthetic observation is an engineering fixture and never counts as scientific evidence.",
};

function denied(reason: ObservationContractReason): ObservationEligibility {
  return { allowed: false, reason, message: ELIGIBILITY_MESSAGES[reason] };
}

/** Per-egg computation and per-egg statistics: `individual` only. */
export function perEggEligibility(observation: {
  readonly observationType: ObservationType;
}): ObservationEligibility {
  if (observation.observationType === "individual") return { allowed: true };
  return denied(
    observation.observationType === "aggregate" ? "aggregate-not-per-egg" : "synthetic-not-per-egg",
  );
}

/** Evidence views: `synthetic` is excluded, `aggregate` stays reference context. */
export function evidenceEligibility(observation: {
  readonly observationType: ObservationType;
}): ObservationEligibility {
  if (observation.observationType === "synthetic") return denied("synthetic-not-evidence");
  return { allowed: true };
}

export type ObservationRejection = {
  readonly id: string;
  readonly observationType: ObservationType;
  readonly reason: ObservationContractReason;
  readonly message: string;
};

export interface ObservationPartition {
  readonly eligible: ReadonlyArray<{ readonly id: string; readonly observationType: ObservationType }>;
  readonly excluded: readonly ObservationRejection[];
}

function partitionObservations(
  observations: readonly { readonly id: string; readonly observationType: ObservationType }[],
  check: (observation: { readonly observationType: ObservationType }) => ObservationEligibility,
): ObservationPartition {
  const eligible: Array<{ id: string; observationType: ObservationType }> = [];
  const excluded: ObservationRejection[] = [];
  for (const observation of observations) {
    const outcome = check(observation);
    if (outcome.allowed) {
      eligible.push({ id: observation.id, observationType: observation.observationType });
      continue;
    }
    excluded.push({
      id: observation.id,
      observationType: observation.observationType,
      reason: outcome.reason,
      message: outcome.message,
    });
  }
  return { eligible, excluded };
}

export function partitionForPerEggStatistics(
  observations: readonly { readonly id: string; readonly observationType: ObservationType }[],
): ObservationPartition {
  return partitionObservations(observations, perEggEligibility);
}

export function partitionForEvidence(
  observations: readonly { readonly id: string; readonly observationType: ObservationType }[],
): ObservationPartition {
  return partitionObservations(observations, evidenceEligibility);
}

export interface SampleIdentity {
  readonly id: string;
  readonly projectId: string;
  readonly flockId: string | null;
  readonly treatmentId: string | null;
  readonly replicate: number;
  /** Bird or cage identifier the operator recorded; absent or null when unknown. */
  readonly clusterId?: string | null;
}

export interface ExperimentalUnitContext {
  /** Treatment record that declares the experimental unit; absent when unknown. */
  readonly treatment?: Pick<Treatment, "id" | "experimentalUnit"> | null;
  /** Other samples of the same project used to detect a shared unit. */
  readonly siblings?: readonly SampleIdentity[];
}

export type PseudoreplicationReason =
  "egg-level-unit" | "shared-cluster-unit" | "unknown-experimental-unit" | "single-unit";

export interface PseudoreplicationAssessment {
  readonly independent: boolean;
  readonly unit: ExperimentalUnit | "unknown";
  readonly clusterKey: string | null;
  /** Recorded bird/cage identifier this assessment clustered on, when there is one. */
  readonly clusterId: string | null;
  readonly reason: PseudoreplicationReason;
  readonly sharedWith: readonly string[];
  readonly note: string;
}

/**
 * Cluster key for one sample under the declared unit.
 *
 * A recorded bird or cage identifier is the finest key the data can prove, so
 * eggs sharing it are one cluster inside a treatment. Without an identifier the
 * fallback stays flock × treatment: the record cannot tell two birds of one
 * flock apart, and pretending otherwise would claim independence the data does
 * not carry.
 */
function clusterKeyFor(sample: SampleIdentity, unit: ExperimentalUnit): string {
  if (unit === "egg") return `${sample.projectId}::egg::${sample.id}`;
  const clusterId = recordedClusterId(sample);
  if (clusterId !== null) {
    return `${sample.projectId}::${unit}::cluster::${clusterId}::${sample.treatmentId ?? "unassigned"}`;
  }
  if (unit === "flock") return `${sample.projectId}::flock::${sample.flockId ?? "unassigned"}`;
  return `${sample.projectId}::${unit}::${sample.flockId ?? "unassigned"}::${sample.treatmentId ?? "unassigned"}`;
}

/** The recorded identifier, trimmed, or null when it is absent, blank or not a string. */
function recordedClusterId(sample: SampleIdentity): string | null {
  const value = sample.clusterId;
  if (typeof value !== "string") return null;
  const trimmed = value.trim();
  return trimmed.length === 0 ? null : trimmed;
}

/**
 * Decides whether one sample is an independent experimental unit.
 *
 * `egg` declares every egg its own unit, so it is independent. `bird`, `cage`
 * and `flock` cluster the eggs that share the unit, and the sample record
 * carries no bird or cage identifier, so the finest cluster the stored data
 * can prove is flock × treatment. An unknown treatment yields `independent:
 * false`: independence is never assumed from absence of evidence.
 */
export function isIndependentExperimentalUnit(
  sample: SampleIdentity,
  context: ExperimentalUnitContext = {},
): PseudoreplicationAssessment {
  const treatment = context.treatment ?? null;
  if (!treatment) {
    return {
      independent: false,
      unit: "unknown",
      clusterKey: null,
      clusterId: recordedClusterId(sample),
      reason: "unknown-experimental-unit",
      sharedWith: [],
      note: "No treatment record declares the experimental unit, so independence cannot be established. Attach the treatment before treating this sample as a replicate.",
    };
  }

  const unit = treatment.experimentalUnit;
  const clusterKey = clusterKeyFor(sample, unit);
  if (unit === "egg") {
    return {
      independent: true,
      unit,
      clusterKey,
      clusterId: recordedClusterId(sample),
      reason: "egg-level-unit",
      sharedWith: [],
      note: "The treatment declares the egg as the experimental unit, so each egg is one independent replicate.",
    };
  }

  const siblings = context.siblings ?? [];
  const sharedWith = siblings
    .filter((sibling) => sibling.id !== sample.id)
    .filter((sibling) => clusterKeyFor(sibling, unit) === clusterKey)
    .map((sibling) => sibling.id)
    .sort();
  const clusterId = recordedClusterId(sample);
  const clusterLabel =
    clusterId !== null
      ? `${unit} (${clusterId})`
      : unit === "flock"
        ? "flock"
        : `flock × treatment cluster (the record carries no ${unit} identifier)`;

  if (sharedWith.length > 0) {
    return {
      independent: false,
      unit,
      clusterKey,
      clusterId,
      reason: "shared-cluster-unit",
      sharedWith,
      note: `Experimental unit is the ${unit}; ${sharedWith.length} other egg(s) of this project share the same ${clusterLabel}. They are not independent replicates.`,
    };
  }

  return {
    independent: true,
    unit,
    clusterKey,
    clusterId,
    reason: "single-unit",
    sharedWith: [],
    note: `Experimental unit is the ${unit} and no other egg in the supplied set shares it.`,
  };
}

export type ProtocolIssueCode =
  | "albumen-height-points-unspecified"
  | "shell-membrane-state-unspecified"
  | "thickness-locations-unspecified"
  | "thickness-location-unlisted"
  | "strength-instrument-missing"
  | "strength-orientation-unspecified"
  | "density-method-unspecified";

export interface ProtocolIssue {
  readonly code: ProtocolIssueCode;
  readonly field: MeasurementFieldKey;
  readonly message: string;
}

/**
 * Records-protocol completeness for stored measurements (acceptance B6):
 * a value whose protocol variant can move it must carry that variant.
 */
export function checkProtocolCompleteness(
  sample: Pick<EggSample, "protocol">,
  record: MeasurementRecord,
): readonly ProtocolIssue[] {
  const issues: ProtocolIssue[] = [];
  const protocol = sample.protocol;

  if (record.albumenHeight && protocol.albumenHeightPoints === UNSPECIFIED) {
    issues.push({
      code: "albumen-height-points-unspecified",
      field: "albumenHeight",
      message:
        "Albumen height is stored without its point count (1 or 3); the measurement is not comparable across protocols.",
    });
  }

  if ((record.shellWeight || record.shellThickness) && protocol.shellMembraneIncluded === UNSPECIFIED) {
    issues.push({
      code: "shell-membrane-state-unspecified",
      field: record.shellThickness ? "shellThickness" : "shellWeight",
      message:
        "Shell measurements are stored without the membrane state; membrane-inclusive and calcified-only values are not interchangeable.",
    });
  }

  const thickness = record.shellThickness;
  const declared = new Set(protocol.thicknessLocations.map((location) => location.toLowerCase()));
  if (thickness && declared.size === 0) {
    issues.push({
      code: "thickness-locations-unspecified",
      field: "shellThickness",
      message:
        "Shell thickness is stored without its site list, so the mean is not comparable across protocols.",
    });
  }
  if (thickness && declared.size > 0) {
    for (const reading of thickness.readings) {
      if (reading.location === null) continue;
      if (!declared.has(reading.location.toLowerCase())) {
        issues.push({
          code: "thickness-location-unlisted",
          field: "shellThickness",
          message: `Thickness site "${reading.location}" is not in the protocol site list.`,
        });
      }
    }
  }

  if (record.breakingStrength) {
    if (!protocol.strengthInstrument) {
      issues.push({
        code: "strength-instrument-missing",
        field: "breakingStrength",
        message: "Breaking strength is stored without the instrument type.",
      });
    }
    if (protocol.strengthOrientation === UNSPECIFIED) {
      issues.push({
        code: "strength-orientation-unspecified",
        field: "breakingStrength",
        message:
          "Breaking strength is stored without the loading orientation; orientation changes the value by large factors.",
      });
    }
  }

  if ((record.eggVolume || record.submergedWeight) && protocol.densityMethod === UNSPECIFIED) {
    issues.push({
      code: "density-method-unspecified",
      field: record.submergedWeight ? "submergedWeight" : "eggVolume",
      message:
        "A density input is stored without the measurement method; the methods are not interchangeable.",
    });
  }

  return issues;
}

/** Measurement fields whose protocol variant can move the stored value (B6 grouping keys). */
export const PROTOCOL_SENSITIVE_FIELDS: readonly MeasurementFieldKey[] = [
  "albumenHeight",
  "shellWeight",
  "shellThickness",
  "breakingStrength",
  "eggVolume",
  "submergedWeight",
];
