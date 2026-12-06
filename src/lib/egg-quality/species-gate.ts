import { validatedSpeciesFor } from "./provenance";
import { registryFormula } from "./registry";
import type { SpeciesId } from "./schema";

/**
 * The species gate (B2). Every formula declares, in the registry, for which
 * species it is `approved`, `outside-validated-scope` (computed with a
 * permanent warning), `blocked` (no published evidence of application), or a
 * `chicken-reference` interpretation (chicken only, no override).
 *
 * A blocked formula is never computed silently: it needs the caller's explicit
 * `electOutsideScope` and then still carries the permanent warning. A
 * chicken-reference interpretation cannot be elected at all; the gate is hard.
 */

export type SpeciesGateWarningCode = "species-outside-validated-scope" | "species-elected-outside-scope";

export interface SpeciesGateWarning {
  readonly code: SpeciesGateWarningCode;
  readonly message: string;
}

export type SpeciesGateDecision =
  | {
      readonly status: "allowed";
      readonly applicability: "approved" | "chicken-reference";
      readonly warnings: readonly SpeciesGateWarning[];
    }
  | {
      readonly status: "allowed-with-warning";
      readonly applicability: "outside-validated-scope";
      readonly warnings: readonly SpeciesGateWarning[];
    }
  | {
      readonly status: "blocked";
      readonly applicability: "blocked";
      readonly message: string;
      readonly warnings: readonly SpeciesGateWarning[];
    };

export interface SpeciesGateOptions {
  /** User election for a species outside the formula's validated scope. */
  readonly electOutsideScope?: boolean;
  /** EQ-F-022 only: the surface-area formula the caller supplied ("EQ-F-003" geometric). */
  readonly surfaceAreaFormulaId?: string | null;
}

const SPECIES_LABELS: Readonly<Record<SpeciesId, string>> = {
  chicken: "chicken",
  quail: "Japanese quail",
  duck: "duck",
  goose: "goose",
  other: "other poultry",
};

function scopeText(formulaId: string): string {
  const validated = validatedSpeciesFor(formulaId);
  return validated.length > 0 ? validated.join(", ") : "no species";
}

function outsideScopeWarning(formulaId: string, species: SpeciesId): SpeciesGateWarning {
  return {
    code: "species-outside-validated-scope",
    message: `${formulaId}: ${SPECIES_LABELS[species]} is outside this formula's validated scope (validated for: ${scopeText(formulaId)}). The value is computed for comparison only and carries the permanent note "outside validated scope for this species"; no cross-species threshold or benchmark applies.`,
  };
}

function electedWarning(formulaId: string, species: SpeciesId): SpeciesGateWarning {
  return {
    code: "species-elected-outside-scope",
    message: `${formulaId}: ${SPECIES_LABELS[species]} has no published evidence of application for this formula. The user elected the computation explicitly; the value carries the permanent note "outside validated scope for this species" and must never be compared across species.`,
  };
}

const DUCK_GEOMETRIC_SURFACE_AREA_EXCEPTION = "EQ-F-022";

/** Decides whether a formula may run for a species, and with which warnings. */
export function evaluateSpeciesGate(
  formulaId: string,
  species: SpeciesId,
  options: SpeciesGateOptions = {},
): SpeciesGateDecision {
  const formula = registryFormula(formulaId);
  if (!formula) {
    return {
      status: "blocked",
      applicability: "blocked",
      message: `Formula "${formulaId}" is not in the implemented registry, so no species scope is declared for it.`,
      warnings: [],
    };
  }

  const applicability = formula.speciesScope[species];
  if (applicability === "approved") {
    return { status: "allowed", applicability: "approved", warnings: [] };
  }
  if (applicability === "chicken-reference") {
    // The registry only marks chicken as the reference species; a reference
    // label can never be attached to another species.
    return { status: "allowed", applicability: "chicken-reference", warnings: [] };
  }
  if (applicability === "outside-validated-scope") {
    return {
      status: "allowed-with-warning",
      applicability: "outside-validated-scope",
      warnings: [outsideScopeWarning(formulaId, species)],
    };
  }

  if (
    formulaId === DUCK_GEOMETRIC_SURFACE_AREA_EXCEPTION &&
    species === "duck" &&
    options.surfaceAreaFormulaId === "EQ-F-003"
  ) {
    return {
      status: "allowed-with-warning",
      applicability: "outside-validated-scope",
      warnings: [
        {
          code: "species-outside-validated-scope",
          message: `${formulaId}: duck is restricted to the geometric surface area (EQ-F-003) elected and labelled as an estimate. The chicken-fitted ESA (EQ-F-008) is not approved for duck. The value carries the permanent note "outside validated scope for this species".`,
        },
      ],
    };
  }

  // A chicken-reference interpretation has no override: AMS 56 §56.200(a) is a
  // regulatory scope, not a preference. Election applies only to formulas.
  if (isChickenReference(formulaId)) {
    return {
      status: "blocked",
      applicability: "blocked",
      message: `${formulaId} is a chicken-only reference interpretation and cannot be attached to ${SPECIES_LABELS[species]}. AMS 56 §56.200(a) applies the standards only to eggs of the domesticated chicken hen.`,
      warnings: [],
    };
  }

  if (options.electOutsideScope === true) {
    return {
      status: "allowed-with-warning",
      applicability: "outside-validated-scope",
      warnings: [electedWarning(formulaId, species)],
    };
  }

  const scopeNote = formula.speciesScopeNotes[species];
  return {
    status: "blocked",
    applicability: "blocked",
    message: `${formulaId} is not approved for ${SPECIES_LABELS[species]}.${
      formula.restriction ? ` ${formula.restriction}` : " No published evidence of application was read for this species."
    }${scopeNote ? ` ${scopeNote}` : ""}`,
    warnings: [],
  };
}

/** True for the two chicken-only reference interpretations (EQ-X-001, EQ-X-002). */
export function isChickenReference(formulaId: string): boolean {
  const formula = registryFormula(formulaId);
  if (!formula) return false;
  return Object.values(formula.speciesScope).includes("chicken-reference");
}

export type ChickenReferenceGate =
  | { readonly allowed: true }
  | { readonly allowed: false; readonly message: string };

/**
 * Hard gate for the USDA interpretations. Not overridable: AMS 56 states the
 * standards apply only to eggs of the domesticated chicken hen (B2).
 */
export function requireChickenReference(formulaId: string, species: SpeciesId): ChickenReferenceGate {
  if (species === "chicken") return { allowed: true };
  return {
    allowed: false,
    message: `${formulaId} is a chicken-only reference interpretation and cannot be attached to ${SPECIES_LABELS[species]}. AMS 56 §56.200(a) applies the standards only to eggs of the domesticated chicken hen.`,
  };
}
