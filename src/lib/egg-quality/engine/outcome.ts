import type { DerivedUnit, MeasurementFieldKey, ObservationType, SpeciesId } from "../schema";
import type { ObservationContractReason } from "../observation-contract";
import { toCanonical, conversionRecord, type ConversionRecord, type EggUnit } from "../units";
import { formulaProvenance, type FormulaProvenance } from "../provenance";
import type { RegistryDerivationClass } from "../registry";
import { evaluateSpeciesGate, type SpeciesGateOptions, type SpeciesGateWarningCode } from "../species-gate";

/**
 * The one result shape every Product 004 formula function returns (A1).
 *
 * Five outcomes, all typed: a value (status `ok`, or `estimate` when the
 * registry entry is estimate-labelled — the engine cannot choose), a
 * missing-input record, a domain error, a species block, or an observation-type
 * contract block (A8). No function returns NaN, Infinity or a clamped value, and
 * no function returns a bare number: a caller cannot use a value without also
 * holding its formula id, version, unit, derivation class and provenance (A2).
 */

export type FormulaInputId = MeasurementFieldKey | "geometricMeanDiameterMm" | "surfaceAreaCm2";

export type DomainErrorCode =
  | "non-positive-input"
  | "log-domain"
  | "impossible-relation"
  | "protocol-reading-count"
  | "unknown-water-density"
  | "invalid-measurement";

export type FormulaWarningCode =
  | SpeciesGateWarningCode
  | "estimate"
  | "protocol-unspecified"
  | "duplicate-height-input"
  | "convention-percent"
  | "prerequisite-not-recorded"
  | "by-difference";

export interface FormulaWarning {
  readonly code: FormulaWarningCode;
  readonly message: string;
}

export interface FormulaContext extends SpeciesGateOptions {
  readonly species: SpeciesId;
  /** EQ-F-022 only: which surface-area formula supplied the area. */
  readonly surfaceAreaFormulaId?: string | null;
}

export interface FormulaAlternateDisplay {
  readonly unit: DerivedUnit;
  readonly value: number;
  /** The convention, stated so a display variant is never mistaken for the primary value. */
  readonly stamped: string;
}

export interface FormulaValueResult {
  readonly status: "ok" | "estimate";
  readonly formulaId: string;
  readonly formulaVersion: string;
  readonly value: number;
  readonly unit: DerivedUnit;
  readonly derivationClass: RegistryDerivationClass;
  readonly estimateLabelled: boolean;
  readonly warnings: readonly FormulaWarning[];
  /** Unit conversions the engine applied, recorded rather than silent (A3). */
  readonly conversions: readonly ConversionRecord[];
  readonly notes: readonly string[];
  /** Intermediate quantities the formula actually used, for report provenance. */
  readonly components: Readonly<Record<string, number>>;
  readonly alternateDisplay: FormulaAlternateDisplay | null;
  readonly provenance: FormulaProvenance;
}

export interface FormulaMissingResult {
  readonly status: "missing-input";
  readonly formulaId: string;
  readonly formulaVersion: string;
  readonly missingInputs: readonly FormulaInputId[];
  readonly warnings: readonly FormulaWarning[];
  readonly provenance: FormulaProvenance;
}

export interface FormulaDomainErrorResult {
  readonly status: "domain-error";
  readonly formulaId: string;
  readonly formulaVersion: string;
  readonly code: DomainErrorCode;
  readonly message: string;
  readonly warnings: readonly FormulaWarning[];
  readonly provenance: FormulaProvenance;
}

export interface FormulaSpeciesBlockedResult {
  readonly status: "species-gated";
  readonly formulaId: string;
  readonly formulaVersion: string;
  readonly species: SpeciesId;
  readonly message: string;
  readonly warnings: readonly FormulaWarning[];
  readonly provenance: FormulaProvenance;
}

/**
 * Observation-type block (A8).
 *
 * An `aggregate` observation summarises a group and a `synthetic` observation is
 * an engineering fixture; neither is one egg, so neither may enter per-egg
 * computation. The gate runs before any arithmetic in `computeDerived`, so this
 * outcome means "refused", never "computed to nothing".
 */
export interface FormulaContractBlockedResult {
  readonly status: "contract-blocked";
  readonly formulaId: string;
  readonly formulaVersion: string;
  readonly observationType: ObservationType;
  readonly reason: ObservationContractReason;
  readonly message: string;
  readonly warnings: readonly FormulaWarning[];
  readonly provenance: FormulaProvenance;
}

export type FormulaResult =
  | FormulaValueResult
  | FormulaMissingResult
  | FormulaDomainErrorResult
  | FormulaSpeciesBlockedResult
  | FormulaContractBlockedResult;

function provenanceFor(formulaId: string): FormulaProvenance {
  const provenance = formulaProvenance(formulaId);
  if (!provenance) {
    // Engines only ever pass their own registry id; an unknown id is a
    // programming error and must never be swallowed into a data value.
    throw new Error(`Formula "${formulaId}" is not in the implemented registry.`);
  }
  return provenance;
}

export function formulaVersion(formulaId: string): string {
  return provenanceFor(formulaId).version;
}

export interface FormulaValueArgs {
  readonly value: number;
  readonly unit: DerivedUnit;
  readonly warnings?: readonly FormulaWarning[];
  readonly conversions?: readonly ConversionRecord[];
  readonly notes?: readonly string[];
  readonly components?: Readonly<Record<string, number>>;
  readonly alternateDisplay?: FormulaAlternateDisplay | null;
}

/**
 * Builds a value result. Status and derivation class come from the registry
 * entry, so an empirical estimate is `estimate` by construction (B4).
 */
export function formulaValue(formulaId: string, args: FormulaValueArgs): FormulaResult {
  const provenance = provenanceFor(formulaId);
  if (!Number.isFinite(args.value)) {
    return formulaDomainError(
      formulaId,
      "invalid-measurement",
      "Computed value is not finite; the record is outside the formula's domain.",
      args.warnings ?? [],
    );
  }
  const warnings = [...(args.warnings ?? [])];
  if (provenance.estimateLabelled) {
    warnings.push({
      code: "estimate",
      message: `${formulaId} is an empirical estimate: ${provenance.derivationClass}. It is labelled estimate wherever it is shown.`,
    });
  }
  return {
    status: provenance.estimateLabelled ? "estimate" : "ok",
    formulaId,
    formulaVersion: provenance.version,
    value: args.value,
    unit: args.unit,
    derivationClass: provenance.derivationClass,
    estimateLabelled: provenance.estimateLabelled,
    warnings,
    conversions: args.conversions ?? [],
    notes: args.notes ?? [],
    components: args.components ?? {},
    alternateDisplay: args.alternateDisplay ?? null,
    provenance,
  };
}

export function formulaMissing(
  formulaId: string,
  missingInputs: readonly FormulaInputId[],
  warnings: readonly FormulaWarning[] = [],
): FormulaMissingResult {
  return {
    status: "missing-input",
    formulaId,
    formulaVersion: formulaVersion(formulaId),
    missingInputs,
    warnings,
    provenance: provenanceFor(formulaId),
  };
}

export function formulaDomainError(
  formulaId: string,
  code: DomainErrorCode,
  message: string,
  warnings: readonly FormulaWarning[] = [],
): FormulaDomainErrorResult {
  return {
    status: "domain-error",
    formulaId,
    formulaVersion: formulaVersion(formulaId),
    code,
    message,
    warnings,
    provenance: provenanceFor(formulaId),
  };
}

export function formulaSpeciesBlocked(
  formulaId: string,
  species: SpeciesId,
  message: string,
  warnings: readonly FormulaWarning[] = [],
): FormulaSpeciesBlockedResult {
  return {
    status: "species-gated",
    formulaId,
    formulaVersion: formulaVersion(formulaId),
    species,
    message,
    warnings,
    provenance: provenanceFor(formulaId),
  };
}

/** Builds the A8 refusal for one formula; it carries no number by construction. */
export function formulaContractBlocked(
  formulaId: string,
  observationType: ObservationType,
  reason: ObservationContractReason,
  message: string,
): FormulaContractBlockedResult {
  return {
    status: "contract-blocked",
    formulaId,
    formulaVersion: formulaVersion(formulaId),
    observationType,
    reason,
    message,
    warnings: [],
    provenance: provenanceFor(formulaId),
  };
}

export type GateOutcome =
  { readonly blocked: FormulaSpeciesBlockedResult } | { readonly warnings: readonly FormulaWarning[] };

/**
 * Applies the species gate before any arithmetic (B2). A blocked species never
 * reaches the formula body, so no out-of-scope number can leak into a value.
 */
export function gateFormula(formulaId: string, context: FormulaContext): GateOutcome {
  const decision = evaluateSpeciesGate(formulaId, context.species, {
    electOutsideScope: context.electOutsideScope,
    surfaceAreaFormulaId: context.surfaceAreaFormulaId ?? null,
  });
  if (decision.status === "blocked") {
    return { blocked: formulaSpeciesBlocked(formulaId, context.species, decision.message) };
  }
  return {
    warnings: decision.warnings.map((warning) => ({ code: warning.code, message: warning.message })),
  };
}

export interface RequiredInput {
  readonly id: FormulaInputId;
  readonly value: number | null | undefined;
}

export type InputResolution =
  | { readonly status: "ok"; readonly value: (id: FormulaInputId) => number }
  | { readonly status: "missing"; readonly missing: readonly FormulaInputId[] }
  | { readonly status: "invalid"; readonly id: FormulaInputId };

/**
 * Resolves declared inputs. An absent input stays missing (A4); a present but
 * non-finite value is invalid and becomes a domain error, never a number.
 */
export function resolveInputs(required: readonly RequiredInput[]): InputResolution {
  const missing: FormulaInputId[] = [];
  for (const input of required) {
    if (input.value === null || input.value === undefined) {
      missing.push(input.id);
      continue;
    }
    if (!Number.isFinite(input.value)) return { status: "invalid", id: input.id };
  }
  if (missing.length > 0) return { status: "missing", missing };
  const values = new Map<FormulaInputId, number>();
  for (const input of required) {
    if (input.value === null || input.value === undefined) continue;
    values.set(input.id, input.value);
  }
  return {
    status: "ok",
    value: (id) => {
      const found = values.get(id);
      if (found === undefined) throw new Error(`Input "${id}" was not declared as required.`);
      return found;
    },
  };
}

/** Returns a domain error when any of the given inputs is not strictly positive. */
export function requirePositiveInputs(
  formulaId: string,
  entries: ReadonlyArray<readonly [FormulaInputId, number]>,
  warnings: readonly FormulaWarning[],
): FormulaDomainErrorResult | null {
  for (const [id, value] of entries) {
    if (value <= 0) {
      return formulaDomainError(
        formulaId,
        "non-positive-input",
        `${id} must be greater than zero; ${value} is outside the formula's domain.`,
        warnings,
      );
    }
  }
  return null;
}

export interface CanonicalizedValue {
  readonly value: number;
  readonly conversion: ConversionRecord | null;
}

/** Converts an engine intermediate to its canonical unit through the unit layer (A3). */
export function canonicalizeEngineValue(
  formulaId: string,
  value: number,
  fromUnit: EggUnit,
): CanonicalizedValue | FormulaDomainErrorResult {
  const outcome = toCanonical(value, fromUnit);
  if (outcome.status === "ok") return { value: outcome.value, conversion: conversionRecord(outcome) };
  return formulaDomainError(
    formulaId,
    "invalid-measurement",
    outcome.status === "rejected" ? outcome.message : "Value is missing.",
  );
}
