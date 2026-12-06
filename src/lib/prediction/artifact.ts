import { assertSafeJson, sha256Hex } from "./import";
import { modelArtifactSchema, type ModelArtifact } from "./schema";
import { saveModelArtifact } from "./db";
import type { ModelRuntime } from "./models";

export interface ArtifactIntegrityResult {
  valid: boolean;
  actual: string;
  expected: string;
  errors: string[];
}

/**
 * The registered hash binds the fitted runtime payload to the dataset identity.
 * It is an integrity checksum, not a signature or scientific certification.
 */
export async function expectedArtifactHash(artifact: ModelArtifact): Promise<string> {
  return sha256Hex(`${artifact.runtime.model}${artifact.trainingDatasetId}${artifact.trainingDatasetVersion}${artifact.targetId}`);
}

export async function verifyModelArtifact(artifact: ModelArtifact): Promise<ArtifactIntegrityResult> {
  const expected = await expectedArtifactHash(artifact);
  const errors: string[] = [];
  if (expected !== artifact.artifactHash) errors.push("Artifact hash does not match the stored runtime payload and dataset identity.");
  try {
    const runtime = JSON.parse(artifact.runtime.model ?? "") as ModelRuntime;
    if (!runtime || typeof runtime !== "object") throw new Error("Runtime payload is not an object.");
    if (runtime.family !== artifact.modelFamily) errors.push("Runtime family does not match artifact family.");
    if (runtime.targetId !== artifact.targetId) errors.push("Runtime target does not match artifact target.");
    if (!Array.isArray(runtime.features) || JSON.stringify(runtime.features) !== JSON.stringify(artifact.features)) errors.push("Runtime features do not match artifact features.");
    if (runtime.family !== "gompertz" && runtime.family !== "logistic" && !Array.isArray(runtime.coefficients)) errors.push("Runtime coefficients are missing.");
  } catch (error) {
    errors.push(error instanceof Error ? error.message : "Runtime payload is invalid.");
  }
  if (artifact.productionEligible && (!artifact.review || !["production_eligible", "externally_validated"].includes(artifact.scientificStatus))) {
    errors.push("Production eligibility is not supported by review and scientific status.");
  }
  return { valid: errors.length === 0, actual: artifact.artifactHash, expected, errors };
}

export async function importModelArtifact(text: string): Promise<{ artifact: ModelArtifact; integrity: ArtifactIntegrityResult; warnings: string[] }> {
  let parsed: unknown;
  try {
    parsed = JSON.parse(text);
  } catch {
    throw new Error("Model artifact JSON is malformed.");
  }
  assertSafeJson(parsed);
  const normalized = normalizeImportedClaims(parsed);
  const artifact = modelArtifactSchema.parse(normalized.value);
  const integrity = await verifyModelArtifact(artifact);
  if (!integrity.valid) throw new Error(`Model artifact integrity check failed: ${integrity.errors.join(" ")}`);
  await saveModelArtifact(artifact);
  return { artifact, integrity, warnings: normalized.warnings };
}

/**
 * A JSON file cannot carry a review record by itself. Imported artifacts without
 * a review are downgraded to user_fitted and cannot remain production-eligible.
 */
function normalizeImportedClaims(value: unknown): { value: unknown; warnings: string[] } {
  if (!value || typeof value !== "object" || Array.isArray(value)) return { value, warnings: [] };
  const clone = { ...(value as Record<string, unknown>) };
  const warnings: string[] = [];
  if (!clone.review) {
    if (clone.productionEligible === true) { clone.productionEligible = false; warnings.push("Imported production eligibility was removed: no review record is present."); }
    if (clone.scientificStatus !== "user_fitted" && clone.scientificStatus !== "synthetic_demo") {
      clone.scientificStatus = "user_fitted";
      warnings.push("Imported scientific status was normalized to user_fitted: no review record is present.");
    }
  }
  return { value: clone, warnings };
}

export function artifactFile(artifact: ModelArtifact): string {
  return `${artifact.modelId}-${artifact.modelVersion}.json`;
}
