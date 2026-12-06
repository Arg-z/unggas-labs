import { MILLIGRAMS_PER_GRAM, PERCENT_SCALE, SHELL_THICKNESS_MINIMUM_LOCATIONS } from "../constants";
import { REFERENCES, type ReferenceCitation } from "../provenance";
import { exceedsByRepresentation } from "../validation";
import {
  formulaDomainError,
  formulaMissing,
  formulaValue,
  gateFormula,
  requirePositiveInputs,
  resolveInputs,
  type DomainErrorCode,
  type FormulaContext,
  type FormulaResult,
} from "./outcome";

/**
 * Checkpoint E — shell parameters (registry EQ-F-020, EQ-F-021, EQ-F-022 and
 * the measured field EQ-M-013).
 *
 * EQ-F-023 (shell material density) is DEFERRED in the registry because no
 * published computation could be verified and its honest inputs cannot be
 * measured with this product's instruments. It is deliberately absent.
 *
 * Breaking strength is a MEASURED passthrough. Nothing here estimates strength
 * from thickness: `butcher-miles-2012` states that a thick shell is not
 * necessarily a strong one, and the registry has no strength equation.
 */

export interface ShellThicknessReading {
  readonly location: string | null;
  readonly valueMm: number | null;
}

/** EQ-F-020 — t̄ = (Σ t_i) / N, N ≥ 2 [mm]. */
export function meanShellThickness(
  input: { readonly readings: readonly ShellThicknessReading[] },
  context: FormulaContext,
): FormulaResult {
  const gate = gateFormula("EQ-F-020", context);
  if ("blocked" in gate) return gate.blocked;
  const warnings = [...gate.warnings];

  const invalid = input.readings.find((reading) => reading.valueMm !== null && !Number.isFinite(reading.valueMm));
  if (invalid) {
    return formulaDomainError("EQ-F-020", "invalid-measurement", "Every thickness reading must be a finite number.", warnings);
  }

  const located = input.readings.filter(
    (reading): reading is { readonly location: string | null; readonly valueMm: number } =>
      reading.valueMm !== null && Number.isFinite(reading.valueMm),
  );
  if (located.length === 0) return formulaMissing("EQ-F-020", ["shellThickness"], warnings);
  if (located.length < SHELL_THICKNESS_MINIMUM_LOCATIONS) {
    return formulaDomainError(
      "EQ-F-020",
      "protocol-reading-count",
      `The mean shell thickness requires at least ${SHELL_THICKNESS_MINIMUM_LOCATIONS} located readings; ${located.length} was recorded.`,
      warnings,
    );
  }
  const negativity = located.find((reading) => reading.valueMm <= 0);
  if (negativity) {
    return formulaDomainError(
      "EQ-F-020",
      "non-positive-input",
      `Shell thickness at "${negativity.location ?? "unnamed site"}" is ${negativity.valueMm} mm; thickness must be greater than zero.`,
      warnings,
    );
  }

  const total = located.reduce((sum, reading) => sum + reading.valueMm, 0);
  return formulaValue("EQ-F-020", {
    value: total / located.length,
    unit: "mm",
    warnings,
    notes: [
      "Arithmetic mean of the recorded locations: no weighting, no trimming, no estimation.",
      "Thickness is not strength; a thick shell is not necessarily a strong one (butcher-miles-2012).",
    ],
    components: {
      readingCount: located.length,
      thicknessSumMm: total,
    },
  });
}

/** EQ-F-021 — shell % = (shell weight / egg weight) × 100 [%]. */
export function shellPercentage(
  input: { readonly shellWeightG: number | null; readonly eggWeightG: number | null },
  context: FormulaContext,
): FormulaResult {
  const gate = gateFormula("EQ-F-021", context);
  if ("blocked" in gate) return gate.blocked;
  const warnings = [...gate.warnings];

  const inputs = resolveInputs([
    { id: "shellWeight", value: input.shellWeightG },
    { id: "eggWeight", value: input.eggWeightG },
  ]);
  if (inputs.status === "missing") return formulaMissing("EQ-F-021", inputs.missing, warnings);
  if (inputs.status === "invalid") {
    return formulaDomainError("EQ-F-021", "invalid-measurement", `${inputs.id} must be a finite number.`, warnings);
  }
  const shell = inputs.value("shellWeight");
  const egg = inputs.value("eggWeight");
  const positivity = requirePositiveInputs(
    "EQ-F-021",
    [
      ["shellWeight", shell],
      ["eggWeight", egg],
    ],
    warnings,
  );
  if (positivity) return positivity;
  if (exceedsByRepresentation(shell, egg)) {
    return formulaDomainError(
      "EQ-F-021",
      "impossible-relation",
      `Shell weight (${shell} g) exceeds the whole egg (${egg} g); the record is impossible.`,
      warnings,
    );
  }

  return formulaValue("EQ-F-021", {
    value: (shell / egg) * PERCENT_SCALE,
    unit: "%",
    warnings,
    notes: ["Depends on the shell drying and membrane protocol, which is recorded on the observation."],
    components: { shellWeightG: shell, eggWeightG: egg },
  });
}

export type SurfaceAreaFormulaId = "EQ-F-003" | "EQ-F-008";

export interface SurfaceAreaInput {
  readonly valueCm2: number | null;
  /** Which registry entry produced the area; the SWUSA value inherits its class. */
  readonly formulaId: SurfaceAreaFormulaId;
}

/** EQ-F-022 — SWUSA = shell weight [mg] / surface area [cm²] [mg/cm²], RESTRICTED, estimate. */
export function shellWeightPerSurfaceArea(
  input: { readonly shellWeightG: number | null; readonly surfaceArea: SurfaceAreaInput },
  context: FormulaContext,
): FormulaResult {
  const gate = gateFormula("EQ-F-022", { ...context, surfaceAreaFormulaId: input.surfaceArea.formulaId });
  if ("blocked" in gate) return gate.blocked;
  const warnings = [...gate.warnings];

  const inputs = resolveInputs([
    { id: "shellWeight", value: input.shellWeightG },
    { id: "surfaceAreaCm2", value: input.surfaceArea.valueCm2 },
  ]);
  if (inputs.status === "missing") return formulaMissing("EQ-F-022", inputs.missing, warnings);
  if (inputs.status === "invalid") {
    return formulaDomainError("EQ-F-022", "invalid-measurement", `${inputs.id} must be a finite number.`, warnings);
  }
  const shell = inputs.value("shellWeight");
  const area = inputs.value("surfaceAreaCm2");
  const positivity = requirePositiveInputs(
    "EQ-F-022",
    [
      ["shellWeight", shell],
      ["surfaceAreaCm2", area],
    ],
    warnings,
  );
  if (positivity) return positivity;

  const shellMilligrams = shell * MILLIGRAMS_PER_GRAM;
  return formulaValue("EQ-F-022", {
    value: shellMilligrams / area,
    unit: "mg/cm2",
    warnings,
    notes: [
      `Surface area source: ${input.surfaceArea.formulaId}. The value's class is that of its surface-area input, which is an estimate.`,
      "Units are mg/cm²; mg/mm² would be a 100× error.",
    ],
    components: {
      shellWeightMg: shellMilligrams,
      surfaceAreaCm2: area,
    },
  });
}

export interface BreakingStrengthInput {
  /** Measured breaking strength in newtons (EQ-M-013); never derived from thickness. */
  readonly breakingStrengthN: number | null;
  readonly instrument?: string | null;
  readonly orientation?: string | null;
  readonly loadingSpeedMmPerMin?: number | null;
}

export type BreakingStrengthResult =
  | {
      readonly status: "measured";
      readonly fieldId: "EQ-M-013";
      readonly valueN: number;
      readonly unit: "N";
      readonly derivationClass: "measured";
      readonly instrument: string | null;
      readonly orientation: string | null;
      readonly loadingSpeedMmPerMin: number | null;
      readonly notes: readonly string[];
      readonly references: readonly ReferenceCitation[];
    }
  | {
      readonly status: "missing";
      readonly fieldId: "EQ-M-013";
      readonly notes: readonly string[];
      readonly references: readonly ReferenceCitation[];
    }
  | {
      readonly status: "domain-error";
      readonly fieldId: "EQ-M-013";
      readonly code: DomainErrorCode;
      readonly message: string;
      readonly references: readonly ReferenceCitation[];
    };

const STRENGTH_REFERENCES: readonly ReferenceCitation[] = [
  REFERENCES["butcher-miles-2012"],
  REFERENCES["wang-2021"],
  REFERENCES["konca-2026"],
  REFERENCES["pashaei-2026"],
  REFERENCES["bermudez-2026"],
].filter((reference): reference is ReferenceCitation => reference !== undefined);

/**
 * EQ-M-013 — measured passthrough. Returns the instrument, loading orientation
 * and speed alongside the value because they change it by large factors, and
 * states plainly that no strength estimate is derived from shell thickness.
 */
export function breakingStrengthPassthrough(input: BreakingStrengthInput): BreakingStrengthResult {
  const notes = [
    "Measured breaking strength, reported in newtons with the unit recorded (kgf is converted only by the input layer, never silently).",
    "No estimate of strength from shell thickness exists in this product: thickness is not strength (butcher-miles-2012).",
    "Orientation, instrument and loading speed change the value by large factors; series measured differently are not pooled.",
  ];
  if (input.breakingStrengthN === null) {
    return { status: "missing", fieldId: "EQ-M-013", notes, references: STRENGTH_REFERENCES };
  }
  if (!Number.isFinite(input.breakingStrengthN)) {
    return {
      status: "domain-error",
      fieldId: "EQ-M-013",
      code: "invalid-measurement",
      message: "Breaking strength must be a finite number.",
      references: STRENGTH_REFERENCES,
    };
  }
  if (input.breakingStrengthN <= 0) {
    return {
      status: "domain-error",
      fieldId: "EQ-M-013",
      code: "non-positive-input",
      message: `Breaking strength must be greater than zero; ${input.breakingStrengthN} N is impossible.`,
      references: STRENGTH_REFERENCES,
    };
  }
  return {
    status: "measured",
    fieldId: "EQ-M-013",
    valueN: input.breakingStrengthN,
    unit: "N",
    derivationClass: "measured",
    instrument: input.instrument ?? null,
    orientation: input.orientation ?? null,
    loadingSpeedMmPerMin: input.loadingSpeedMmPerMin ?? null,
    notes,
    references: STRENGTH_REFERENCES,
  };
}
