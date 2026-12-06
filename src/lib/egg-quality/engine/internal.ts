import {
  HAUGH_ADDITIVE_MM,
  HAUGH_WEIGHT_COEFFICIENT,
  HAUGH_WEIGHT_EXPONENT,
  PERCENT_SCALE,
} from "../constants";
import type { SampleProtocol } from "../schema";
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
  type FormulaInputId,
  type FormulaResult,
  type FormulaWarning,
} from "./outcome";

/**
 * Checkpoint D — interior indices (registry EQ-F-010, EQ-F-012…EQ-F-017).
 *
 * The Haugh unit implemented here is the verified 7.57 / 1.7 / 0.37
 * parameterization only. The 1937 variant (EQ-F-011) is DEFERRED in the
 * registry because its constants could not be verified, and it is deliberately
 * absent: there is no second HU function in this codebase.
 *
 * Albumen height follows the recorded protocol: a single conventional point
 * (USDA AH 75) or the mean of three locations (zhang-2026). A record whose
 * point count contradicts its readings is a domain error, never a guess.
 */

export type AlbumenHeightPointCount = SampleProtocol["albumenHeightPoints"];

export interface AlbumenHeightInput {
  /** Single conventional-point measurement, mm (EQ-M-006). */
  readonly albumenHeightMm?: number | null;
  /** Located readings when the three-point protocol was used. */
  readonly albumenHeightReadingsMm?: readonly (number | null)[] | null;
  readonly albumenHeightPoints?: AlbumenHeightPointCount | null;
}

export type AlbumenHeightResolution =
  | {
      readonly status: "ok";
      readonly valueMm: number;
      readonly protocol: "single-point" | "three-point-mean";
      readonly warnings: readonly FormulaWarning[];
    }
  | { readonly status: "missing"; readonly missingInputs: readonly FormulaInputId[] }
  | { readonly status: "domain-error"; readonly code: DomainErrorCode; readonly message: string };

function isNumber(value: number | null | undefined): value is number {
  return typeof value === "number" && Number.isFinite(value);
}

/**
 * Resolves the albumen height the protocol says was measured.
 * A blank field stays missing; a contradictory protocol is a domain error.
 */
export function resolveAlbumenHeight(input: AlbumenHeightInput): AlbumenHeightResolution {
  const points = input.albumenHeightPoints ?? "unspecified";
  const readings = (input.albumenHeightReadingsMm ?? []).filter(isNumber);
  const single = isNumber(input.albumenHeightMm) ? input.albumenHeightMm : null;
  const warnings: FormulaWarning[] = [];

  if (readings.length === 1) {
    const onlyReading = readings[0];
    if (points === 3) {
      return {
        status: "domain-error",
        code: "protocol-reading-count",
        message: "The protocol declares three albumen-height points and averages them, but only one reading was recorded.",
      };
    }
    if (points === "unspecified") {
      warnings.push({
        code: "protocol-unspecified",
        message:
          "The albumen-height point count was recorded as unspecified; the single reading is used and the series is not comparable across protocols.",
      });
    }
    return { status: "ok", valueMm: onlyReading, protocol: "single-point", warnings };
  }

  if (readings.length > 1) {
    if (points === 1) {
      return {
        status: "domain-error",
        code: "protocol-reading-count",
        message: `The protocol declares a single albumen-height point but ${readings.length} located readings were recorded.`,
      };
    }
    if (points === 3 && readings.length !== 3) {
      return {
        status: "domain-error",
        code: "protocol-reading-count",
        message: `The protocol declares three albumen-height points and averages them; ${readings.length} readings were recorded.`,
      };
    }
    if (single !== null) {
      warnings.push({
        code: "duplicate-height-input",
        message:
          "Both a single albumen height and several located readings are present; the mean of the located readings is used and the single value was ignored.",
      });
    }
    if (points === "unspecified") {
      warnings.push({
        code: "protocol-unspecified",
        message:
          "The albumen-height point count was recorded as unspecified; the mean of the supplied readings is used and the series is not comparable across protocols.",
      });
    }
    const mean = readings.reduce((total, value) => total + value, 0) / readings.length;
    return { status: "ok", valueMm: mean, protocol: "three-point-mean", warnings };
  }

  if (single === null) return { status: "missing", missingInputs: ["albumenHeight"] };
  if (points === 3) {
    return {
      status: "domain-error",
      code: "protocol-reading-count",
      message: "The protocol declares three albumen-height points and averages them, but only one height was recorded.",
    };
  }
  if (points === "unspecified") {
    warnings.push({
      code: "protocol-unspecified",
      message:
        "The albumen-height point count was recorded as unspecified; the single value is used and the series is not comparable across protocols.",
    });
  }
  return { status: "ok", valueMm: single, protocol: "single-point", warnings };
}

export interface HaughUnitInput extends AlbumenHeightInput {
  readonly eggWeightG: number | null;
}

/** EQ-F-010 — HU = 100 × log10(H + 7.57 − 1.7 × W^0.37) [HU]. */
export function haughUnit(input: HaughUnitInput, context: FormulaContext): FormulaResult {
  const gate = gateFormula("EQ-F-010", context);
  if ("blocked" in gate) return gate.blocked;
  const warnings: FormulaWarning[] = [...gate.warnings];

  const height = resolveAlbumenHeight(input);
  if (height.status === "missing") return formulaMissing("EQ-F-010", height.missingInputs, warnings);
  if (height.status === "domain-error") return formulaDomainError("EQ-F-010", height.code, height.message, warnings);
  warnings.push(...height.warnings);

  const inputs = resolveInputs([{ id: "eggWeight", value: input.eggWeightG }]);
  if (inputs.status === "missing") return formulaMissing("EQ-F-010", inputs.missing, warnings);
  if (inputs.status === "invalid") {
    return formulaDomainError("EQ-F-010", "invalid-measurement", `${inputs.id} must be a finite number.`, warnings);
  }
  const weight = inputs.value("eggWeight");
  const positivity = requirePositiveInputs("EQ-F-010", [["eggWeight", weight]], warnings);
  if (positivity) return positivity;
  if (height.valueMm <= 0) {
    return formulaDomainError(
      "EQ-F-010",
      "log-domain",
      `Albumen height must be greater than zero for the log10 argument; ${height.valueMm} mm is outside the log domain.`,
      warnings,
    );
  }

  const argument =
    height.valueMm + HAUGH_ADDITIVE_MM - HAUGH_WEIGHT_COEFFICIENT * Math.pow(weight, HAUGH_WEIGHT_EXPONENT);
  if (!(argument > 0)) {
    return formulaDomainError(
      "EQ-F-010",
      "log-domain",
      `The log10 argument H + 7.57 − 1.7 × W^0.37 evaluates to ${argument} for H = ${height.valueMm} mm and W = ${weight} g; the Haugh unit is undefined for this record and is never NaN or clamped.`,
      warnings,
    );
  }

  return formulaValue("EQ-F-010", {
    value: PERCENT_SCALE * Math.log10(argument),
    unit: "HU",
    warnings,
    notes: [
      "Verified 7.57 / 1.7 / 0.37 parameterization only; the 1937 variant (EQ-F-011) is deferred and not implemented.",
      "Base-10 logarithm (registry §4).",
    ],
    components: {
      albumenHeightMm: height.valueMm,
      eggWeightG: weight,
      logArgument: argument,
      heightProtocol: height.protocol === "three-point-mean" ? 3 : 1,
    },
  });
}

export interface AlbumenIndexInput extends AlbumenHeightInput {
  readonly albumenLengthMm: number | null;
  readonly albumenWidthMm: number | null;
}

/** EQ-F-012 — AI = H_alb / ((L_alb + W_alb)/2) × 100 [%]. */
export function albumenIndex(input: AlbumenIndexInput, context: FormulaContext): FormulaResult {
  const gate = gateFormula("EQ-F-012", context);
  if ("blocked" in gate) return gate.blocked;
  const warnings: FormulaWarning[] = [...gate.warnings];

  const height = resolveAlbumenHeight(input);
  if (height.status === "missing") return formulaMissing("EQ-F-012", height.missingInputs, warnings);
  if (height.status === "domain-error") return formulaDomainError("EQ-F-012", height.code, height.message, warnings);
  warnings.push(...height.warnings);

  const inputs = resolveInputs([
    { id: "albumenLength", value: input.albumenLengthMm },
    { id: "albumenWidth", value: input.albumenWidthMm },
  ]);
  if (inputs.status === "missing") return formulaMissing("EQ-F-012", inputs.missing, warnings);
  if (inputs.status === "invalid") {
    return formulaDomainError("EQ-F-012", "invalid-measurement", `${inputs.id} must be a finite number.`, warnings);
  }
  const length = inputs.value("albumenLength");
  const width = inputs.value("albumenWidth");
  const positivity = requirePositiveInputs(
    "EQ-F-012",
    [
      ["albumenLength", length],
      ["albumenWidth", width],
    ],
    warnings,
  );
  if (positivity) return positivity;
  if (height.valueMm <= 0) {
    return formulaDomainError(
      "EQ-F-012",
      "non-positive-input",
      `Albumen height must be greater than zero; ${height.valueMm} mm is outside the formula's domain.`,
      warnings,
    );
  }

  const meanDimension = (length + width) / 2;
  return formulaValue("EQ-F-012", {
    value: (height.valueMm / meanDimension) * PERCENT_SCALE,
    unit: "%",
    warnings,
    notes: ["The albumen height is resolved by the same 1-point / 3-point protocol rule as EQ-F-010."],
    components: {
      albumenHeightMm: height.valueMm,
      albumenLengthMm: length,
      albumenWidthMm: width,
      meanAlbumenDimensionMm: meanDimension,
    },
  });
}

/** EQ-F-013 — YI = H_yolk / D_yolk [ratio]; percent form is a stamped display variant. */
export function yolkIndex(
  input: { readonly yolkHeightMm: number | null; readonly yolkDiameterMm: number | null },
  context: FormulaContext,
): FormulaResult {
  const gate = gateFormula("EQ-F-013", context);
  if ("blocked" in gate) return gate.blocked;
  const warnings: FormulaWarning[] = [...gate.warnings];

  const inputs = resolveInputs([
    { id: "yolkHeight", value: input.yolkHeightMm },
    { id: "yolkDiameter", value: input.yolkDiameterMm },
  ]);
  if (inputs.status === "missing") return formulaMissing("EQ-F-013", inputs.missing, warnings);
  if (inputs.status === "invalid") {
    return formulaDomainError("EQ-F-013", "invalid-measurement", `${inputs.id} must be a finite number.`, warnings);
  }
  const height = inputs.value("yolkHeight");
  const diameter = inputs.value("yolkDiameter");
  const positivity = requirePositiveInputs(
    "EQ-F-013",
    [
      ["yolkHeight", height],
      ["yolkDiameter", diameter],
    ],
    warnings,
  );
  if (positivity) return positivity;
  if (height > diameter) {
    return formulaDomainError(
      "EQ-F-013",
      "impossible-relation",
      `Yolk height (${height} mm) exceeds yolk diameter (${diameter} mm); a yolk cannot be taller than it is wide, so the record is inconsistent.`,
      warnings,
    );
  }

  const ratio = height / diameter;
  return formulaValue("EQ-F-013", {
    value: ratio,
    unit: "ratio",
    warnings,
    alternateDisplay: {
      unit: "%",
      value: ratio * PERCENT_SCALE,
      stamped: "percent convention (× 100) per samli-2026; the dimensionless ratio is the primary output",
    },
    notes: ["Both conventions exist in the literature; the convention used is stamped on the value and never silently converted."],
    components: { yolkHeightMm: height, yolkDiameterMm: diameter },
  });
}

/** EQ-F-014 — albumen % = (albumen weight / egg weight) × 100 [%]. */
export function albumenPercentage(
  input: { readonly albumenWeightG: number | null; readonly eggWeightG: number | null },
  context: FormulaContext,
): FormulaResult {
  const gate = gateFormula("EQ-F-014", context);
  if ("blocked" in gate) return gate.blocked;
  const warnings: FormulaWarning[] = [...gate.warnings];

  const inputs = resolveInputs([
    { id: "albumenWeight", value: input.albumenWeightG },
    { id: "eggWeight", value: input.eggWeightG },
  ]);
  if (inputs.status === "missing") return formulaMissing("EQ-F-014", inputs.missing, warnings);
  if (inputs.status === "invalid") {
    return formulaDomainError("EQ-F-014", "invalid-measurement", `${inputs.id} must be a finite number.`, warnings);
  }
  const albumen = inputs.value("albumenWeight");
  const egg = inputs.value("eggWeight");
  const positivity = requirePositiveInputs(
    "EQ-F-014",
    [
      ["albumenWeight", albumen],
      ["eggWeight", egg],
    ],
    warnings,
  );
  if (positivity) return positivity;

  return formulaValue("EQ-F-014", {
    value: (albumen / egg) * PERCENT_SCALE,
    unit: "%",
    warnings,
    notes: ["An albumen weight obtained by difference (EQ-F-017) is labelled by difference and never pooled with directly weighed values."],
    components: { albumenWeightG: albumen, eggWeightG: egg },
  });
}

/** EQ-F-015 — yolk % = (yolk weight / egg weight) × 100 [%]. */
export function yolkPercentage(
  input: { readonly yolkWeightG: number | null; readonly eggWeightG: number | null },
  context: FormulaContext,
): FormulaResult {
  const gate = gateFormula("EQ-F-015", context);
  if ("blocked" in gate) return gate.blocked;
  const warnings: FormulaWarning[] = [...gate.warnings];

  const inputs = resolveInputs([
    { id: "yolkWeight", value: input.yolkWeightG },
    { id: "eggWeight", value: input.eggWeightG },
  ]);
  if (inputs.status === "missing") return formulaMissing("EQ-F-015", inputs.missing, warnings);
  if (inputs.status === "invalid") {
    return formulaDomainError("EQ-F-015", "invalid-measurement", `${inputs.id} must be a finite number.`, warnings);
  }
  const yolk = inputs.value("yolkWeight");
  const egg = inputs.value("eggWeight");
  const positivity = requirePositiveInputs(
    "EQ-F-015",
    [
      ["yolkWeight", yolk],
      ["eggWeight", egg],
    ],
    warnings,
  );
  if (positivity) return positivity;

  return formulaValue("EQ-F-015", {
    value: (yolk / egg) * PERCENT_SCALE,
    unit: "%",
    warnings,
    components: { yolkWeightG: yolk, eggWeightG: egg },
  });
}

/** EQ-F-016 — Y:A = yolk weight / albumen weight [ratio]; percent form is stamped. */
export function yolkToAlbumenRatio(
  input: { readonly yolkWeightG: number | null; readonly albumenWeightG: number | null },
  context: FormulaContext,
): FormulaResult {
  const gate = gateFormula("EQ-F-016", context);
  if ("blocked" in gate) return gate.blocked;
  const warnings: FormulaWarning[] = [...gate.warnings];

  const inputs = resolveInputs([
    { id: "yolkWeight", value: input.yolkWeightG },
    { id: "albumenWeight", value: input.albumenWeightG },
  ]);
  if (inputs.status === "missing") return formulaMissing("EQ-F-016", inputs.missing, warnings);
  if (inputs.status === "invalid") {
    return formulaDomainError("EQ-F-016", "invalid-measurement", `${inputs.id} must be a finite number.`, warnings);
  }
  const yolk = inputs.value("yolkWeight");
  const albumen = inputs.value("albumenWeight");
  const positivity = requirePositiveInputs(
    "EQ-F-016",
    [
      ["yolkWeight", yolk],
      ["albumenWeight", albumen],
    ],
    warnings,
  );
  if (positivity) return positivity;

  const ratio = yolk / albumen;
  return formulaValue("EQ-F-016", {
    value: ratio,
    unit: "ratio",
    warnings,
    alternateDisplay: {
      unit: "%",
      value: ratio * PERCENT_SCALE,
      stamped: "percent convention (× 100) per samli-2026; the dimensionless ratio is the primary output",
    },
    components: { yolkWeightG: yolk, albumenWeightG: albumen },
  });
}

/** EQ-F-017 — albumen = egg − yolk − shell [g], always labelled "by difference". */
export function albumenWeightByDifference(
  input: { readonly eggWeightG: number | null; readonly yolkWeightG: number | null; readonly shellWeightG: number | null },
  context: FormulaContext,
): FormulaResult {
  const gate = gateFormula("EQ-F-017", context);
  if ("blocked" in gate) return gate.blocked;
  const warnings: FormulaWarning[] = [...gate.warnings];

  const inputs = resolveInputs([
    { id: "eggWeight", value: input.eggWeightG },
    { id: "yolkWeight", value: input.yolkWeightG },
    { id: "shellWeight", value: input.shellWeightG },
  ]);
  if (inputs.status === "missing") return formulaMissing("EQ-F-017", inputs.missing, warnings);
  if (inputs.status === "invalid") {
    return formulaDomainError("EQ-F-017", "invalid-measurement", `${inputs.id} must be a finite number.`, warnings);
  }
  const egg = inputs.value("eggWeight");
  const yolk = inputs.value("yolkWeight");
  const shell = inputs.value("shellWeight");
  const positivity = requirePositiveInputs(
    "EQ-F-017",
    [
      ["eggWeight", egg],
      ["yolkWeight", yolk],
      ["shellWeight", shell],
    ],
    warnings,
  );
  if (positivity) return positivity;

  const components = yolk + shell;
  const albumen = egg - components;
  if (exceedsByRepresentation(components, egg) || albumen <= 0) {
    return formulaDomainError(
      "EQ-F-017",
      "impossible-relation",
      `Yolk (${yolk} g) plus shell (${shell} g) is not less than the whole egg (${egg} g); the albumen remainder would be ${albumen} g, which is impossible and is never clamped to zero.`,
      warnings,
    );
  }

  warnings.push({
    code: "by-difference",
    message:
      "Albumen weight obtained by difference (egg − yolk − shell): it accumulates the error of three weighings and is never pooled with directly weighed albumen.",
  });

  return formulaValue("EQ-F-017", {
    value: albumen,
    unit: "g",
    warnings,
    notes: ["Always labelled by difference in UI, export and report."],
    components: { eggWeightG: egg, yolkWeightG: yolk, shellWeightG: shell, remainderG: albumen },
  });
}
