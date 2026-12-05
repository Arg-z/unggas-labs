import type {
  FormulationInput,
  Ingredient,
  NutrientId,
  RequirementProfile,
  ScientificCheck,
  ScientificMetadata,
  ScientificValidationError,
  ScientificValidationResult,
} from "./types";
import type {
  CompatibilityStatus,
  LicenseStatusV2,
  NutrientObservationV2,
  VerificationStatusV2,
} from "./compatibility";
import { checkCompatibility, coefficientEligibility } from "./compatibility";
import { LEGACY_NUTRIENT_MAP } from "./migration-v2";
import { NUTRIENT_BY_ID_V2, type NutrientIdV2, type UnitV2 } from "./registry-v2";

const SCIENTIFIC_OK = new Set<CompatibilityStatus>([
  "COMPATIBLE",
  "UNIT_CONVERSION_REQUIRED",
  "BASIS_CONVERSION_REQUIRED",
]);

/** Draft may carry secondary data, but never a different scientific definition. */
const DRAFT_TOLERATED = new Set<CompatibilityStatus>([
  "UNVERIFIED_DATA",
  "LICENSE_UNRESOLVED",
  "LICENSE_RESTRICTED",
]);

const OPEN_LICENSE = new Set<LicenseStatusV2>([
  "OPEN_COMMERCIAL",
  "PUBLIC_DOMAIN_CONFIRMED",
  "ATTRIBUTION_REQUIRED",
]);

function legacyUnit(legacyId: NutrientId): UnitV2 {
  return legacyId === "me" ? "kcal/kg" : "g/kg";
}

export function definitionFor(owner: { scientific?: ScientificMetadata }, legacyId: NutrientId): NutrientIdV2 {
  return owner.scientific?.nutrientDefinitionsV2?.[legacyId] ?? LEGACY_NUTRIENT_MAP[legacyId].id;
}

function unitFor(owner: { scientific?: ScientificMetadata }, legacyId: NutrientId): UnitV2 {
  return owner.scientific?.nutrientUnitsV2?.[legacyId] ?? legacyUnit(legacyId);
}

function basisFor(owner: { scientific?: ScientificMetadata }, legacyId: NutrientId): "as_fed" | "dry_matter" {
  return owner.scientific?.nutrientBasesV2?.[legacyId] ?? "as_fed";
}

function verificationFor(status: Ingredient["verificationStatus"]): VerificationStatusV2 {
  if (status === "verified") return "VERIFIED_REFERENCE_TABLE";
  if (status === "secondary") return "VERIFIED_SECONDARY";
  return "UNVERIFIED";
}

function licenseFor(owner: { scientific?: ScientificMetadata }): LicenseStatusV2 {
  return owner.scientific?.licenseStatus ?? "LICENSE_UNRESOLVED";
}

function definitionText(id: string | null): string {
  if (!id) return "unmapped legacy identifier";
  const definition = NUTRIENT_BY_ID_V2[id];
  return definition ? `${definition.scientificName} [${id}]` : `unknown definition [${id}]`;
}

function correctiveAction(status: CompatibilityStatus): string {
  switch (status) {
    case "SCIENTIFIC_DEFINITION_MISMATCH":
      return "Use a coefficient with the same scientific definition as the requirement, or change the requirement.";
    case "MISSING_NUTRIENT_DATA":
      return "Add the missing coefficient from an eligible source, or remove the ingredient from the active constraint.";
    case "MISSING_CONVERSION_DATA":
      return "Provide dry matter or the conversion input required by the declared basis.";
    case "SPECIES_MISMATCH":
      return "Select a coefficient and requirement for the formulation species.";
    case "UNVERIFIED_DATA":
      return "Provide primary or reference-table verification evidence before production use.";
    case "LICENSE_RESTRICTED":
      return "Replace the source with one that permits commercial reuse.";
    case "LICENSE_UNRESOLVED":
      return "Record an evidenced license that permits commercial reuse.";
    default:
      return "Review the nutrient definition, unit and basis.";
  }
}

function makeError(params: {
  status: CompatibilityStatus | "UNMAPPED" | "UNKNOWN_NUTRIENT";
  nutrientId: NutrientId;
  nutrientIdV2: string | null;
  ingredientId?: string;
  coefficientId?: string | null;
  requirementId?: string | null;
  coefficientUnit: string;
  requirementUnit: string;
  explanation: string;
  productionOnly: boolean;
}): ScientificValidationError {
  return {
    code: params.status,
    nutrientId: params.nutrientId,
    nutrientIdV2: params.nutrientIdV2,
    ingredientId: params.ingredientId,
    expectedDefinition: definitionText(params.requirementId ?? params.nutrientIdV2),
    actualDefinition: definitionText(params.coefficientId ?? params.nutrientIdV2),
    expectedUnit: params.requirementUnit,
    actualUnit: params.coefficientUnit,
    expectedBasis: "as_fed",
    actualBasis: "as_fed",
    explanation: params.explanation,
    correctiveAction: correctiveAction(params.status as CompatibilityStatus),
    productionOnly: params.productionOnly,
  };
}

function requirementEligibility(profile: RequirementProfile | null): { eligible: boolean; reasons: string[] } {
  if (!profile) return { eligible: false, reasons: ["custom constraints are user-provided, not a verified profile"] };
  const reasons: string[] = [];
  if (profile.verificationStatus !== "verified") reasons.push(`profile verification is ${profile.verificationStatus}`);
  if (!OPEN_LICENSE.has(licenseFor(profile))) reasons.push(`profile license is ${licenseFor(profile)}`);
  if (!profile.sourceRef.trim()) reasons.push("profile has no source reference");
  if (!profile.scientific?.sourceUrl) reasons.push("profile has no source URL evidence");
  return { eligible: reasons.length === 0, reasons };
}

export interface ValidationOptions {
  /** Only validate enabled constraints. Default true, matching the solver. */
  activeOnly?: boolean;
}

/**
 * Single scientific validation pipeline. Every formulation path must pass
 * through this function before a mathematical model is constructed.
 */
export function validateFormulation(
  input: FormulationInput,
  catalogue: Ingredient[],
  profile: RequirementProfile | null,
  options: ValidationOptions = {},
): ScientificValidationResult {
  const production = input.dataPolicy === "production";
  const errors: ScientificValidationError[] = [];
  const warnings: string[] = [];
  const checks: ScientificCheck[] = [];
  const normalized: Record<string, number> = {};
  let totalCoefficients = 0;
  let eligibleCoefficients = 0;

  const byId = Object.fromEntries(catalogue.map((ingredient) => [ingredient.id, ingredient]));
  const ingredients = input.selections
    .filter((selection) => selection.enabled)
    .map((selection) => byId[selection.ingredientId])
    .filter((ingredient): ingredient is Ingredient => Boolean(ingredient));
  const constraints = input.constraints.filter((constraint) =>
    options.activeOnly === false ? true : constraint.enabled,
  );

  const profileEligibility = requirementEligibility(profile);
  let profileErrorEmitted = false;

  for (const constraint of constraints) {
    const legacyId = constraint.nutrientId;
    const mapping = LEGACY_NUTRIENT_MAP[legacyId];
    const requirementId = definitionFor(profile ?? {}, legacyId);
    if (!mapping || !NUTRIENT_BY_ID_V2[requirementId]) {
      errors.push(
        makeError({
          status: "UNMAPPED",
          nutrientId: legacyId,
          nutrientIdV2: requirementId ?? null,
          requirementId,
          coefficientUnit: unitFor(profile ?? {}, legacyId),
          requirementUnit: unitFor(profile ?? {}, legacyId),
          explanation: `Legacy nutrient ${legacyId} has no registered V2 definition.`,
          productionOnly: false,
        }),
      );
      continue;
    }

    const requirementValue = constraint.min ?? constraint.max ?? constraint.target ?? null;
    if (requirementValue === null) {
      if (constraint.enabled) warnings.push(`${legacyId}: enabled constraint has no bound or target and cannot be validated.`);
      continue;
    }

    const requirementUnit = unitFor(profile ?? {}, legacyId);
    if (production && !profileEligibility.eligible && !profileErrorEmitted) {
      profileErrorEmitted = true;
      errors.push(
        makeError({
          status: "UNVERIFIED_DATA",
          nutrientId: legacyId,
          nutrientIdV2: requirementId,
          requirementId,
          coefficientUnit: requirementUnit,
          requirementUnit,
          explanation: `Production requirements are not eligible: ${profileEligibility.reasons.join("; ")}.`,
          productionOnly: true,
        }),
      );
    }

    for (const ingredient of ingredients) {
      totalCoefficients += 1;
      const coefficientId = definitionFor(ingredient, legacyId);
      const coefficientUnit = unitFor(ingredient, legacyId);
      const raw = ingredient.nutrients[legacyId];

      if (!NUTRIENT_BY_ID_V2[coefficientId]) {
        errors.push(
          makeError({
            status: "UNKNOWN_NUTRIENT",
            nutrientId: legacyId,
            nutrientIdV2: coefficientId,
            ingredientId: ingredient.id,
            coefficientId,
            requirementId,
            coefficientUnit,
            requirementUnit,
            explanation: `${ingredient.name.en} declares an unregistered V2 nutrient ${coefficientId}.`,
            productionOnly: false,
          }),
        );
        continue;
      }

      if (raw === null || raw === undefined || !Number.isFinite(raw)) {
        errors.push(
          makeError({
            status: "MISSING_NUTRIENT_DATA",
            nutrientId: legacyId,
            nutrientIdV2: requirementId,
            ingredientId: ingredient.id,
            coefficientId,
            requirementId,
            coefficientUnit,
            requirementUnit,
            explanation: `${ingredient.name.en}: no ${legacyId} value for an active constraint. Missing is not zero.`,
            productionOnly: false,
          }),
        );
        continue;
      }

      const coefficient: NutrientObservationV2 = {
        nutrientId: coefficientId,
        value: raw,
        unit: coefficientUnit,
        basis: basisFor(ingredient, legacyId),
        verificationStatus: verificationFor(ingredient.verificationStatus),
        licenseStatus: licenseFor(ingredient),
        species: "all",
        sourceId: ingredient.scientific?.sourceId ?? ingredient.sourceRef,
        sourceUrl: ingredient.scientific?.sourceUrl,
        analyticalMethod: ingredient.scientific?.analyticalMethod,
        ingredientIdentity: ingredient.id,
      };
      const requirement: NutrientObservationV2 = {
        nutrientId: requirementId,
        value: requirementValue,
        unit: requirementUnit,
        basis: basisFor(profile ?? {}, legacyId),
        verificationStatus: profile ? verificationFor(profile.verificationStatus) : "USER_PROVIDED",
        licenseStatus: licenseFor(profile ?? {}),
        species: "all",
        sourceId: profile?.sourceRef,
        sourceUrl: profile?.scientific?.sourceUrl,
        analyticalMethod: profile?.scientific?.analyticalMethod,
        ingredientIdentity: profile?.id,
      };

      const result = checkCompatibility(coefficient, requirement, {
        dryMatterGPerKg: ingredient.scientific?.dryMatterGPerKg ?? null,
        species: profile?.species,
      });
      const scientificOk = SCIENTIFIC_OK.has(result.status);
      const tolerated = !production && DRAFT_TOLERATED.has(result.status);
      const coefficientEligible = coefficientEligibility(coefficient).eligible;
      if (coefficientEligible && scientificOk) eligibleCoefficients += 1;

      if (!scientificOk && !tolerated) {
        errors.push(
          makeError({
            status: result.status,
            nutrientId: legacyId,
            nutrientIdV2: requirementId,
            ingredientId: ingredient.id,
            coefficientId,
            requirementId,
            coefficientUnit,
            requirementUnit,
            explanation: `${ingredient.name.en}: ${result.message}`,
            productionOnly: false,
          }),
        );
      } else if (!scientificOk) {
        warnings.push(`${ingredient.name.en}: ${result.message} Draft mode allows this coefficient but production does not.`);
      }

      if (production) {
        const eligibility = coefficientEligibility(coefficient);
        if (!eligibility.eligible) {
          errors.push(
            makeError({
              status: result.status === "LICENSE_RESTRICTED" ? "LICENSE_RESTRICTED" : "UNVERIFIED_DATA",
              nutrientId: legacyId,
              nutrientIdV2: requirementId,
              ingredientId: ingredient.id,
              coefficientId,
              requirementId,
              coefficientUnit,
              requirementUnit,
              explanation: `${ingredient.name.en}: coefficient is not production-eligible: ${eligibility.reasons.join("; ")}.`,
              productionOnly: true,
            }),
          );
        }
      }

      if (scientificOk && result.coefficientValue !== null && Number.isFinite(result.coefficientValue)) {
        normalized[`${ingredient.id}:${legacyId}`] = result.coefficientValue;
      }

      checks.push({
        ingredientId: ingredient.id,
        nutrientId: legacyId,
        nutrientIdV2: requirementId,
        status: result.status,
        compatible: scientificOk,
        coefficientValue: result.coefficientValue,
        requirementValue: result.requirementValue,
        productionEligible: coefficientEligible,
        message: result.message,
      });
    }
  }

  return {
    ok: errors.length === 0,
    mode: production ? "production" : "draft",
    registryVersion: "2.0.0",
    errors,
    warnings,
    checks,
    normalized,
    eligibleCoefficients,
    totalCoefficients,
  };
}

export function formatScientificError(error: ScientificValidationError): string {
  const owner = error.ingredientId ? `${error.ingredientId}: ` : "";
  return `${owner}${error.code} — ${error.explanation} ${error.correctiveAction}`;
}

/** Defense in depth: reject malformed worker requests before they reach the solver. */
export function inspectWorkerPayload(request: unknown): string | null {
  if (!request || typeof request !== "object") return "Worker request must be an object.";
  const value = request as { action?: unknown; input?: unknown; catalogue?: unknown };
  if (value.action !== "solve" && value.action !== "sensitivity") return "Unknown worker action.";
  if (!value.input || typeof value.input !== "object") return "Worker request has no formulation input.";
  if (!Array.isArray(value.catalogue)) return "Worker request has no ingredient catalogue.";
  const input = value.input as Partial<FormulationInput>;
  if (!Array.isArray(input.selections) || !Array.isArray(input.constraints)) {
    return "Formulation input is missing selections or constraints.";
  }
  for (const constraint of input.constraints) {
    if (!constraint || !(constraint.nutrientId in LEGACY_NUTRIENT_MAP)) {
      return "Formulation input contains an unknown legacy nutrient identifier.";
    }
    const definition = LEGACY_NUTRIENT_MAP[constraint.nutrientId];
    if (!definition) return `Nutrient ${constraint.nutrientId} has no V2 definition.`;
  }
  for (const selection of input.selections) {
    if (!selection || typeof selection.ingredientId !== "string") return "Selection is malformed.";
  }
  return null;
}
