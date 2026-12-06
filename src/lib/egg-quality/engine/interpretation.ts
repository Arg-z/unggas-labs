import {
  EGGS_PER_DOZEN,
  GRAMS_PER_OUNCE,
  USDA_BREAKOUT_TEMPERATURE_MAX_C,
  USDA_BREAKOUT_TEMPERATURE_MIN_C,
  USDA_HU_GRADE_A_MIN,
  USDA_HU_GRADE_AA_MIN,
  USDA_LOT_TOLERANCE_PERCENT,
  USDA_WEIGHT_CLASS_INDIVIDUAL_EGG_OZ_PER_DOZEN,
  USDA_WEIGHT_CLASS_LOT_OZ_PER_DOZEN,
} from "../constants";
import { formulaProvenance, type FormulaProvenance } from "../provenance";
import type { ObservationType, SpeciesId } from "../schema";
import type { ObservationContractReason } from "../observation-contract";
import { requireChickenReference } from "../species-gate";
import type { DomainErrorCode, FormulaInputId } from "./outcome";

/**
 * Species-dependent interpretations (registry EQ-X-001, EQ-X-002).
 *
 * Both are RESTRICTED to chicken in the registry, and AMS 56 §56.200(a) states
 * the standards apply only to eggs of the domesticated chicken hen. The gate
 * here is hard: another species receives a typed refusal, never a label, and
 * there is no override switch (B2).
 *
 * Neither function returns a quality verdict. EQ-X-001 returns the AMS 56
 * §56.210 HU reference band and says that candled factors also determine a
 * grade; EQ-X-002 returns the AMS 56 Table I consumer weight class and says
 * that lot rules do not apply to a single egg.
 */

export type UsdaHaughBand = "AA" | "A" | "B";

export type UsdaWeightClass =
  "jumbo" | "extra-large" | "large" | "medium" | "small" | "peewee" | "outside-standard";

export type InterpretationWarningCode =
  | "not-a-grade"
  | "temperature-outside-standard"
  | "temperature-not-recorded"
  | "single-egg-basis"
  | "outside-standard-classes";

export interface InterpretationWarning {
  readonly code: InterpretationWarningCode;
  readonly message: string;
}

export type InterpretationStatus =
  "interpretation" | "species-gated" | "missing-input" | "domain-error" | "contract-blocked";

/**
 * Observation-type refusal (A8). An aggregate or synthetic observation can never
 * receive a grade or a weight class, because both are read off per-egg values the
 * contract forbids computing.
 */
export interface InterpretationContractBlocked {
  readonly status: "contract-blocked";
  readonly formulaId: string;
  readonly observationType: ObservationType;
  readonly reason: ObservationContractReason;
  readonly message: string;
  readonly provenance: FormulaProvenance;
}

export interface InterpretationBlocked {
  readonly status: "species-gated";
  readonly formulaId: string;
  readonly species: SpeciesId;
  readonly message: string;
  readonly provenance: FormulaProvenance;
}

export interface InterpretationMissing {
  readonly status: "missing-input";
  readonly formulaId: string;
  readonly missingInputs: readonly FormulaInputId[];
  readonly provenance: FormulaProvenance;
}

export interface InterpretationDomainError {
  readonly status: "domain-error";
  readonly formulaId: string;
  readonly code: DomainErrorCode;
  readonly message: string;
  readonly provenance: FormulaProvenance;
}

export interface UsdaHaughInterpretation {
  readonly status: "interpretation";
  readonly formulaId: "EQ-X-001";
  readonly formulaVersion: string;
  readonly derivationClass: "species-dependent-interpretation";
  readonly species: "chicken";
  readonly band: UsdaHaughBand;
  readonly bandLabel: string;
  readonly haughUnit: number;
  readonly referenceText: string;
  readonly warnings: readonly InterpretationWarning[];
  readonly provenance: FormulaProvenance;
}

export interface UsdaWeightClassInterpretation {
  readonly status: "interpretation";
  readonly formulaId: "EQ-X-002";
  readonly formulaVersion: string;
  readonly derivationClass: "species-dependent-interpretation";
  readonly species: "chicken";
  readonly classId: UsdaWeightClass;
  readonly classLabel: string;
  readonly eggWeightG: number;
  readonly perDozenEquivalentOz: number;
  readonly basis: string;
  readonly referenceText: string;
  readonly warnings: readonly InterpretationWarning[];
  readonly provenance: FormulaProvenance;
}

export type InterpretationOutcome<T> =
  | T
  | InterpretationBlocked
  | InterpretationMissing
  | InterpretationDomainError
  | InterpretationContractBlocked;

const BAND_LABELS: Readonly<Record<UsdaHaughBand, string>> = {
  AA: "firm (AA)",
  A: "reasonably firm (A)",
  B: "weak and watery (B)",
};

const CLASS_LABELS: Readonly<Record<UsdaWeightClass, string>> = {
  jumbo: "Jumbo",
  "extra-large": "Extra Large",
  large: "Large",
  medium: "Medium",
  small: "Small",
  peewee: "Peewee",
  "outside-standard": "Outside the AMS 56 classes",
};

type WeightClassWithMinimum = Exclude<UsdaWeightClass, "outside-standard">;

const CLASS_ORDER: readonly WeightClassWithMinimum[] = ["jumbo", "extra-large", "large", "medium", "small"];

function provenanceOrThrow(formulaId: string): FormulaProvenance {
  const provenance = formulaProvenance(formulaId);
  if (!provenance) throw new Error(`Formula "${formulaId}" is not in the implemented registry.`);
  return provenance;
}

const NOT_A_GRADE: InterpretationWarning = {
  code: "not-a-grade",
  message:
    "USDA reference interpretation only: it is not a certification, grade stamp or quality verdict, and it never leaves the chicken species.",
};

export interface UsdaHaughInput {
  readonly haughUnit: number | null;
  readonly species: SpeciesId;
  /** Egg internal temperature at breakout, °C, when the operator recorded it. */
  readonly measurementTemperatureC?: number | null;
}

/** EQ-X-001 — AMS 56 §56.210 HU reference band, chicken only. */
export function usdaHaughGrade(input: UsdaHaughInput): InterpretationOutcome<UsdaHaughInterpretation> {
  const provenance = provenanceOrThrow("EQ-X-001");
  const gate = requireChickenReference("EQ-X-001", input.species);
  if (!gate.allowed) {
    return {
      status: "species-gated",
      formulaId: "EQ-X-001",
      species: input.species,
      message: gate.message,
      provenance,
    };
  }
  if (input.haughUnit === null) {
    return { status: "missing-input", formulaId: "EQ-X-001", missingInputs: ["albumenHeight"], provenance };
  }
  if (!Number.isFinite(input.haughUnit) || input.haughUnit < 0) {
    return {
      status: "domain-error",
      formulaId: "EQ-X-001",
      code: "invalid-measurement",
      message: `A Haugh unit value must be a finite non-negative number; ${input.haughUnit} is not.`,
      provenance,
    };
  }

  const warnings: InterpretationWarning[] = [NOT_A_GRADE];
  const temperature = input.measurementTemperatureC ?? null;
  if (temperature === null) {
    warnings.push({
      code: "temperature-not-recorded",
      message: `The standard states its Haugh-unit bands for eggs broken out at ${USDA_BREAKOUT_TEMPERATURE_MIN_C}–${USDA_BREAKOUT_TEMPERATURE_MAX_C} °C (45–60 °F); the measurement temperature was not recorded.`,
    });
  } else if (temperature < USDA_BREAKOUT_TEMPERATURE_MIN_C || temperature > USDA_BREAKOUT_TEMPERATURE_MAX_C) {
    warnings.push({
      code: "temperature-outside-standard",
      message: `The recorded measurement temperature ${temperature} °C is outside the standard's stated ${USDA_BREAKOUT_TEMPERATURE_MIN_C}–${USDA_BREAKOUT_TEMPERATURE_MAX_C} °C (45–60 °F); the bands are shown as reference and are not applicable to this reading.`,
    });
  }

  const band: UsdaHaughBand =
    input.haughUnit >= USDA_HU_GRADE_AA_MIN ? "AA" : input.haughUnit >= USDA_HU_GRADE_A_MIN ? "A" : "B";

  return {
    status: "interpretation",
    formulaId: "EQ-X-001",
    formulaVersion: provenance.version,
    derivationClass: "species-dependent-interpretation",
    species: "chicken",
    band,
    bandLabel: BAND_LABELS[band],
    haughUnit: input.haughUnit,
    referenceText: `AMS 56 §56.210 (chicken): HU ≥ ${USDA_HU_GRADE_AA_MIN} firm (AA), ${USDA_HU_GRADE_A_MIN} ≤ HU < ${USDA_HU_GRADE_AA_MIN} reasonably firm (A), HU < ${USDA_HU_GRADE_A_MIN} weak and watery (B). Grade also depends on candled shell, air-cell and yolk factors.`,
    warnings,
    provenance,
  };
}

export interface UsdaWeightClassInput {
  readonly eggWeightG: number | null;
  readonly species: SpeciesId;
}

/**
 * EQ-X-002 — AMS 56 Table I consumer weight class, chicken only.
 *
 * A single egg is matched against the standard's individual-egg minima at the
 * rate per dozen; the lot minima and the 3.3 % lot tolerance are lot rules and
 * are never applied to one egg.
 */
export function usdaWeightClass(
  input: UsdaWeightClassInput,
): InterpretationOutcome<UsdaWeightClassInterpretation> {
  const provenance = provenanceOrThrow("EQ-X-002");
  const gate = requireChickenReference("EQ-X-002", input.species);
  if (!gate.allowed) {
    return {
      status: "species-gated",
      formulaId: "EQ-X-002",
      species: input.species,
      message: gate.message,
      provenance,
    };
  }
  if (input.eggWeightG === null) {
    return { status: "missing-input", formulaId: "EQ-X-002", missingInputs: ["eggWeight"], provenance };
  }
  if (!Number.isFinite(input.eggWeightG) || input.eggWeightG <= 0) {
    return {
      status: "domain-error",
      formulaId: "EQ-X-002",
      code: "non-positive-input",
      message: `Egg weight must be a finite positive number; ${input.eggWeightG} g is outside the formula's domain.`,
      provenance,
    };
  }

  const perDozenEquivalentOz = (input.eggWeightG * EGGS_PER_DOZEN) / GRAMS_PER_OUNCE;
  let classId: UsdaWeightClass = "outside-standard";
  for (const candidate of CLASS_ORDER) {
    const minimum = USDA_WEIGHT_CLASS_INDIVIDUAL_EGG_OZ_PER_DOZEN[candidate];
    if (minimum === null) continue;
    if (perDozenEquivalentOz >= minimum) {
      classId = candidate;
      break;
    }
  }
  if (classId === "outside-standard") {
    const peeweeLotMinimum = USDA_WEIGHT_CLASS_LOT_OZ_PER_DOZEN.peewee;
    if (peeweeLotMinimum !== null && perDozenEquivalentOz >= peeweeLotMinimum) classId = "peewee";
  }

  const warnings: InterpretationWarning[] = [
    NOT_A_GRADE,
    {
      code: "single-egg-basis",
      message: `A single egg is matched against the AMS 56 Table I individual-egg minimum at the rate per dozen; the lot minima and the ${USDA_LOT_TOLERANCE_PERCENT} % lot tolerance are lot-level rules and are not applied to one egg.`,
    },
  ];
  if (classId === "outside-standard") {
    warnings.push({
      code: "outside-standard-classes",
      message: `The per-dozen equivalent ${perDozenEquivalentOz} oz is below every AMS 56 class minimum, including Peewee's ${USDA_WEIGHT_CLASS_LOT_OZ_PER_DOZEN.peewee} oz lot minimum; the standard's classes do not cover it.`,
    });
  }

  return {
    status: "interpretation",
    formulaId: "EQ-X-002",
    formulaVersion: provenance.version,
    derivationClass: "species-dependent-interpretation",
    species: "chicken",
    classId,
    classLabel: CLASS_LABELS[classId],
    eggWeightG: input.eggWeightG,
    perDozenEquivalentOz,
    basis: "individual-egg minimum at the rate per dozen (AMS 56 Table I)",
    referenceText:
      "AMS 56 §56.218 Table I (chicken): consumer weight classes per dozen. Reference display only.",
    warnings,
    provenance,
  };
}

/**
 * Builds the A8 refusal for one interpretation. It is produced by the engine, not
 * by the interpretation function, because the block happens before the grade or
 * class body runs at all.
 */
export function interpretationContractBlocked(
  formulaId: string,
  observationType: ObservationType,
  reason: ObservationContractReason,
  message: string,
): InterpretationContractBlocked {
  return {
    status: "contract-blocked",
    formulaId,
    observationType,
    reason,
    message,
    provenance: provenanceOrThrow(formulaId),
  };
}

/** True when the interpretation produced a label; narrows the union for callers. */
export function isInterpretation<T extends { readonly status: string }>(
  outcome: InterpretationOutcome<T>,
): outcome is T {
  return outcome.status === "interpretation";
}
