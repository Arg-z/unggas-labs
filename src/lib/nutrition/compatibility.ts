import type { SpeciesId } from "@/types/calculator";
import type { NutrientBasisV2, NutrientIdV2, UnitV2 } from "./registry-v2";
import { getNutrientV2 } from "./registry-v2";
import { convertBasis, convertUnit, MissingDryMatterError, UnitConversionError } from "./units-v2";

export type VerificationStatusV2 =
  | "VERIFIED_PRIMARY"
  | "VERIFIED_REFERENCE_TABLE"
  | "VERIFIED_SECONDARY"
  | "PARTIALLY_VERIFIED"
  | "UNVERIFIED"
  | "CONFLICTING_SOURCE"
  | "HISTORICAL_REFERENCE"
  | "USER_PROVIDED";

export type LicenseStatusV2 =
  | "OPEN_COMMERCIAL"
  | "OPEN_NONCOMMERCIAL"
  | "ATTRIBUTION_REQUIRED"
  | "PERMISSION_REQUIRED"
  | "REDISTRIBUTION_RESTRICTED"
  | "PUBLIC_DOMAIN_CONFIRMED"
  | "LICENSE_UNRESOLVED";

export type CompatibilityStatus =
  | "COMPATIBLE"
  | "UNIT_CONVERSION_REQUIRED"
  | "BASIS_CONVERSION_REQUIRED"
  | "SCIENTIFIC_DEFINITION_MISMATCH"
  | "MISSING_CONVERSION_DATA"
  | "MISSING_NUTRIENT_DATA"
  | "SPECIES_MISMATCH"
  | "UNVERIFIED_DATA"
  | "LICENSE_RESTRICTED"
  | "LICENSE_UNRESOLVED";

export interface NutrientObservationV2 {
  nutrientId: NutrientIdV2;
  value: number | null;
  unit: UnitV2;
  basis: NutrientBasisV2;
  verificationStatus: VerificationStatusV2;
  licenseStatus: LicenseStatusV2;
  species: "all" | SpeciesId[];
  sourceId?: string;
  sourceUrl?: string;
  analyticalMethod?: string;
  ingredientIdentity?: string;
}

export interface CompatibilityContextV2 {
  dryMatterGPerKg?: number | null;
  species?: SpeciesId;
}

export interface CompatibilityResultV2 {
  status: CompatibilityStatus;
  compatible: boolean;
  coefficientValue: number | null;
  requirementValue: number | null;
  message: string;
}

const TRUSTED = new Set<VerificationStatusV2>([
  "VERIFIED_PRIMARY",
  "VERIFIED_REFERENCE_TABLE",
  "VERIFIED_SECONDARY",
]);
const OPEN_LICENSE = new Set<LicenseStatusV2>([
  "OPEN_COMMERCIAL",
  "PUBLIC_DOMAIN_CONFIRMED",
  "ATTRIBUTION_REQUIRED",
]);

function speciesMatches(observationSpecies: "all" | SpeciesId[], species?: SpeciesId): boolean {
  if (!species || observationSpecies === "all") return true;
  return observationSpecies.includes(species);
}

export function checkCompatibility(
  coefficient: NutrientObservationV2,
  requirement: NutrientObservationV2,
  context: CompatibilityContextV2 = {},
): CompatibilityResultV2 {
  const result = (
    status: CompatibilityStatus,
    compatible: boolean,
    message: string,
    coefficientValue: number | null = coefficient.value,
    requirementValue: number | null = requirement.value,
  ): CompatibilityResultV2 => ({ status, compatible, coefficientValue, requirementValue, message });

  if (coefficient.nutrientId !== requirement.nutrientId) {
    return result(
      "SCIENTIFIC_DEFINITION_MISMATCH",
      false,
      `Coefficient ${coefficient.nutrientId} cannot satisfy requirement ${requirement.nutrientId}.`,
    );
  }
  let definition;
  try {
    definition = getNutrientV2(coefficient.nutrientId);
  } catch {
    return result("SCIENTIFIC_DEFINITION_MISMATCH", false, "Unknown nutrient definition.");
  }
  if (coefficient.value === null || requirement.value === null) {
    return result("MISSING_NUTRIENT_DATA", false, "A required nutrient value is missing; missing is not zero.");
  }
  if (!speciesMatches(coefficient.species, context.species)) {
    return result("SPECIES_MISMATCH", false, "Coefficient species does not match the requirement species.");
  }
  if (!speciesMatches(requirement.species, context.species)) {
    return result("SPECIES_MISMATCH", false, "Requirement species does not match the formulation species.");
  }

  let coefficientValue = coefficient.value;
  try {
    coefficientValue = convertUnit(coefficient.value, coefficient.unit, requirement.unit, definition.dimension);
  } catch (error) {
    if (error instanceof UnitConversionError) {
      return result("SCIENTIFIC_DEFINITION_MISMATCH", false, error.message);
    }
    throw error;
  }
  const unitChanged = coefficient.unit !== requirement.unit;

  const requirementValue = requirement.value;
  let basisChanged = false;
  if (coefficient.basis !== requirement.basis) {
    try {
      coefficientValue = convertBasis(
        coefficientValue,
        coefficient.basis,
        requirement.basis,
        context.dryMatterGPerKg,
      );
      basisChanged = true;
    } catch (error) {
      if (error instanceof MissingDryMatterError) {
        return result("MISSING_CONVERSION_DATA", false, error.message);
      }
      if (error instanceof UnitConversionError) {
        return result("SCIENTIFIC_DEFINITION_MISMATCH", false, error.message);
      }
      throw error;
    }
  }

  if (!TRUSTED.has(coefficient.verificationStatus) || !TRUSTED.has(requirement.verificationStatus)) {
    return result("UNVERIFIED_DATA", false, "Unverified or conflicting data cannot enter the production model.", coefficientValue, requirementValue);
  }
  if (!OPEN_LICENSE.has(coefficient.licenseStatus) || !OPEN_LICENSE.has(requirement.licenseStatus)) {
    if (coefficient.licenseStatus === "LICENSE_UNRESOLVED" || requirement.licenseStatus === "LICENSE_UNRESOLVED") {
      return result("LICENSE_UNRESOLVED", false, "License status is unresolved.", coefficientValue, requirementValue);
    }
    return result("LICENSE_RESTRICTED", false, "License does not permit this use.", coefficientValue, requirementValue);
  }
  if (basisChanged) {
    return result("BASIS_CONVERSION_REQUIRED", true, "Basis converted; dry matter used.", coefficientValue, requirementValue);
  }
  if (unitChanged) {
    return result("UNIT_CONVERSION_REQUIRED", true, "Physical unit converted within the same definition.", coefficientValue, requirementValue);
  }
  return result("COMPATIBLE", true, "Compatible nutrient definition, basis, unit and policy.", coefficientValue, requirementValue);
}

export interface EligibilityResultV2 {
  eligible: boolean;
  reasons: string[];
}

/** Coefficient-level production eligibility. Being numerically verified is not enough. */
export function coefficientEligibility(observation: NutrientObservationV2): EligibilityResultV2 {
  const reasons: string[] = [];
  if (observation.value === null || !Number.isFinite(observation.value)) reasons.push("missing numerical value");
  if (!observation.sourceId) reasons.push("missing source id");
  if (!observation.sourceUrl) reasons.push("missing source URL");
  if (!observation.ingredientIdentity) reasons.push("missing ingredient identity");
  if (!observation.analyticalMethod) reasons.push("missing analytical method or definition source");
  if (!["VERIFIED_PRIMARY", "VERIFIED_REFERENCE_TABLE"].includes(observation.verificationStatus)) {
    reasons.push(`verification status ${observation.verificationStatus} is not production-grade`);
  }
  if (!["OPEN_COMMERCIAL", "PUBLIC_DOMAIN_CONFIRMED", "ATTRIBUTION_REQUIRED"].includes(observation.licenseStatus)) {
    reasons.push(`license status ${observation.licenseStatus} does not establish commercial reuse`);
  }
  if (observation.verificationStatus === "USER_PROVIDED") reasons.push("user-provided data is not independently verified");
  if (observation.nutrientId === "energy_me_unspecified") reasons.push("nitrogen-correction basis is unspecified");
  return { eligible: reasons.length === 0, reasons };
}
