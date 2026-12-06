import {
  getProject,
  initEggQualityStorage,
  listDatasetVersions,
  listExports,
  listFlocks,
  listProjectDerivedValues,
  listProjectObservations,
  listSamples,
  listTreatments,
} from "@/lib/egg-quality/db";
import type {
  DatasetVersion,
  DerivedValue,
  EggSample,
  ExportRecord,
  Flock,
  LabProject,
  Observation,
  SpeciesId,
  Treatment,
} from "@/lib/egg-quality/schema";

/**
 * Read-side glue for the workspace views.
 *
 * Every view loads one project bundle through here so the pages never touch the
 * storage module directly and the store is opened exactly once per navigation.
 * Nothing in this file writes; writes stay in the section components beside the
 * control that performs them.
 */

export interface ProjectBundle {
  readonly project: LabProject;
  readonly flocks: readonly Flock[];
  readonly treatments: readonly Treatment[];
  readonly samples: readonly EggSample[];
  readonly observations: readonly Observation[];
  readonly datasetVersions: readonly DatasetVersion[];
}

export async function loadProjectBundle(projectId: string): Promise<ProjectBundle | null> {
  await initEggQualityStorage();
  const project = await getProject(projectId);
  if (!project) return null;
  const [flocks, treatments, samples, observations, datasetVersions] = await Promise.all([
    listFlocks(projectId),
    listTreatments(projectId),
    listSamples(projectId),
    listProjectObservations(projectId),
    listDatasetVersions(projectId),
  ]);
  return { project, flocks, treatments, samples, observations, datasetVersions };
}

/**
 * Every derived value stored for the project.
 *
 * The bundle does not carry derived values because no panel shows them all at
 * once; the exports that need them ask for them at click time, so the file
 * describes the store as it is when the button is pressed.
 */
export async function loadDerivedValues(projectId: string): Promise<readonly DerivedValue[]> {
  await initEggQualityStorage();
  return listProjectDerivedValues(projectId);
}

/** Recorded exports for the project, newest first. Read-only. */
export async function loadProjectExports(projectId: string): Promise<readonly ExportRecord[]> {
  await initEggQualityStorage();
  return listExports(projectId);
}

/**
 * Dataset version stamped on a new observation.
 *
 * Snapshots are taken explicitly, so until the first one exists the records
 * carry version 1. A stored observation keeps the version it was written with;
 * nothing here rewrites history (A15).
 */
export function currentDatasetVersionNumber(versions: readonly DatasetVersion[]): number {
  return versions.reduce((highest, record) => Math.max(highest, record.version), 0) || 1;
}

export function groupObservationsBySample(observations: readonly Observation[]): ReadonlyMap<string, readonly Observation[]> {
  const grouped = new Map<string, Observation[]>();
  for (const observation of observations) {
    const existing = grouped.get(observation.sampleId);
    if (existing) existing.push(observation);
    else grouped.set(observation.sampleId, [observation]);
  }
  return grouped;
}

export function sampleIndex(samples: readonly EggSample[]): ReadonlyMap<string, EggSample> {
  return new Map(samples.map((sample) => [sample.id, sample]));
}

/** Species of an observation is the species of the sample it belongs to. */
export function speciesForObservation(observation: Observation, samples: ReadonlyMap<string, EggSample>): SpeciesId {
  return samples.get(observation.sampleId)?.species ?? "chicken";
}
