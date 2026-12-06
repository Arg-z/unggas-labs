import type { Observation } from "./schema";
import { TARGETS, type Species, type TargetId } from "./targets";
import { normalizeAgeDays } from "./units";

export interface DatasetAudit {
  observationCount: number;
  uniqueDatasets: number;
  uniqueSources: number;
  speciesCounts: Record<string, number>;
  strainCounts: Record<string, number>;
  targetCounts: Record<string, number>;
  ageMinDays: number | null;
  ageMaxDays: number | null;
  units: string[];
  missingValues: number;
  notApplicableValues: number;
  duplicateIds: number;
  duplicateContentCandidates: number;
  observationTypeCounts: Record<string, number>;
  studyCount: number;
  flockCount: number;
  treatmentGroupCount: number;
  repeatedMeasurementGroups: number;
  provenanceIncomplete: number;
  licensingIncomplete: number;
  syntheticCount: number;
  leakageWarnings: string[];
  applicableTargets: TargetId[];
  warnings: string[];
}

function increment(map: Record<string, number>, key: string): void {
  map[key] = (map[key] ?? 0) + 1;
}

function contentKey(observation: Observation): string {
  return JSON.stringify([
    observation.species,
    observation.breedOrStrain ?? "",
    observation.sex,
    observation.productionPhase,
    observation.ageValue,
    observation.ageUnit,
    observation.targetId,
    observation.observedValue,
    observation.measurementUnit,
    observation.flockId ?? "",
    observation.animalId ?? "",
  ]);
}

export function auditObservations(observations: Observation[]): DatasetAudit {
  const speciesCounts: Record<string, number> = {};
  const strainCounts: Record<string, number> = {};
  const targetCounts: Record<string, number> = {};
  const observationTypeCounts: Record<string, number> = {};
  const ids = new Set<string>();
  const contents = new Set<string>();
  const studies = new Set<string>();
  const flocks = new Set<string>();
  const treatments = new Set<string>();
  const repeated = new Map<string, Set<string>>();
  const flockStudies = new Map<string, Set<string>>();
  const units = new Set<string>();
  let duplicateIds = 0;
  let duplicateContentCandidates = 0;
  let missingValues = 0;
  let notApplicableValues = 0;
  let provenanceIncomplete = 0;
  let licensingIncomplete = 0;
  let syntheticCount = 0;
  let ageMinDays: number | null = null;
  let ageMaxDays: number | null = null;

  for (const observation of observations) {
    if (ids.has(observation.observationId)) duplicateIds += 1;
    ids.add(observation.observationId);
    const key = contentKey(observation);
    if (contents.has(key)) duplicateContentCandidates += 1;
    contents.add(key);
    increment(speciesCounts, observation.species);
    increment(strainCounts, observation.breedOrStrain?.trim() || "unspecified");
    increment(targetCounts, observation.targetId);
    increment(observationTypeCounts, observation.observationType);
    if (observation.studyId) studies.add(observation.studyId);
    if (observation.flockId) flocks.add(observation.flockId);
    if (observation.treatmentGroup) treatments.add(observation.treatmentGroup);
    if (observation.valueStatus === "missing") missingValues += 1;
    if (observation.valueStatus === "not_applicable") notApplicableValues += 1;
    if (!observation.sourceId || !observation.sourceCitation) provenanceIncomplete += 1;
    if (observation.licenseStatus === "LICENSE_UNRESOLVED") licensingIncomplete += 1;
    if (observation.isSynthetic) syntheticCount += 1;
    units.add(observation.measurementUnit);
    const ageDays = normalizeAgeDays(observation.ageValue, observation.ageUnit);
    ageMinDays = ageMinDays === null ? ageDays : Math.min(ageMinDays, ageDays);
    ageMaxDays = ageMaxDays === null ? ageDays : Math.max(ageMaxDays, ageDays);
    const group = observation.flockId || observation.animalId;
    if (group) {
      const ages = repeated.get(group) ?? new Set<string>();
      ages.add(`${ageDays}`);
      repeated.set(group, ages);
    }
    if (observation.flockId && observation.studyId) {
      const set = flockStudies.get(observation.flockId) ?? new Set<string>();
      set.add(observation.studyId);
      flockStudies.set(observation.flockId, set);
    }
  }

  const leakageWarnings: string[] = [];
  if (observations.some((observation) => observation.observationType === "repeated_measure" && !observation.flockId && !observation.animalId)) {
    leakageWarnings.push("Repeated measurements lack a flock or animal group identifier.");
  }
  for (const [flock, studySet] of flockStudies) {
    if (studySet.size > 1) leakageWarnings.push(`Flock ${flock} appears in multiple studies; group-aware splitting is required.`);
  }
  if (observations.length > 0 && studies.size === 0 && flocks.size === 0) {
    leakageWarnings.push("No study or flock grouping is present; random row-level splitting would be unsafe.");
  }
  if (observations.some((observation) => observation.isSynthetic)) {
    leakageWarnings.push("Dataset contains synthetic fixtures; exclude them from scientific validation.");
  }

  const applicableTargets = (Object.keys(TARGETS) as TargetId[]).filter((targetId) => {
    const target = TARGETS[targetId];
    return observations.some((observation) => observation.targetId === targetId && target.species.includes(observation.species as Species) && (observation.valueStatus === "present" || target.derivedFrom.length > 0));
  });

  return {
    observationCount: observations.length,
    uniqueDatasets: new Set(observations.map((observation) => observation.datasetId)).size,
    uniqueSources: new Set(observations.map((observation) => observation.sourceId)).size,
    speciesCounts,
    strainCounts,
    targetCounts,
    ageMinDays,
    ageMaxDays,
    units: [...units].sort(),
    missingValues,
    notApplicableValues,
    duplicateIds,
    duplicateContentCandidates,
    observationTypeCounts,
    studyCount: studies.size,
    flockCount: flocks.size,
    treatmentGroupCount: treatments.size,
    repeatedMeasurementGroups: [...repeated.values()].filter((ages) => ages.size > 1).length,
    provenanceIncomplete,
    licensingIncomplete,
    syntheticCount,
    leakageWarnings,
    applicableTargets,
    warnings: [
      ...(missingValues > 0 ? [`${missingValues} observation(s) have a missing value; no imputation was applied.`] : []),
      ...(licensingIncomplete > 0 ? ["Licences are unresolved; these data cannot support production-eligible models."] : []),
      ...(provenanceIncomplete > 0 ? [`${provenanceIncomplete} observation(s) lack complete source provenance.`] : []),
    ],
  };
}
