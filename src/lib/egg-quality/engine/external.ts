import {
  ARCHIMEDES_REFERENCE_TEMPERATURE_C,
  ESA_WEIGHT_COEFFICIENT,
  ESA_WEIGHT_EXPONENT,
  GEOMETRIC_VOLUME_DIVISOR,
  PERCENT_SCALE,
  WATER_DENSITY_20C_G_PER_CM3,
} from "../constants";
import { conversionRecord, convert } from "../units";
import {
  canonicalizeEngineValue,
  formulaDomainError,
  formulaMissing,
  formulaValue,
  gateFormula,
  requirePositiveInputs,
  resolveInputs,
  type FormulaContext,
  type FormulaResult,
  type FormulaWarning,
} from "./outcome";

/**
 * Checkpoint C — external egg geometry and density (registry EQ-F-001…EQ-F-008).
 *
 * One pure function per registry entry. Inputs are canonical measured values
 * (mm, g, cm³) as stored by the data layer; outputs are stated in the
 * registry's output unit, converted through the unit layer and recorded.
 * Every literal comes from `constants.ts`; every function applies the species
 * gate first (B2) and propagates missing inputs (A4).
 */

export interface LengthWidthInput {
  readonly eggLengthMm: number | null;
  readonly eggWidthMm: number | null;
}

/** EQ-F-001 — SI = (W / L) × 100 [%]. */
export function shapeIndex(input: LengthWidthInput, context: FormulaContext): FormulaResult {
  const gate = gateFormula("EQ-F-001", context);
  if ("blocked" in gate) return gate.blocked;
  const warnings = [...gate.warnings];

  const inputs = resolveInputs([
    { id: "eggLength", value: input.eggLengthMm },
    { id: "eggWidth", value: input.eggWidthMm },
  ]);
  if (inputs.status === "missing") return formulaMissing("EQ-F-001", inputs.missing, warnings);
  if (inputs.status === "invalid") {
    return formulaDomainError("EQ-F-001", "invalid-measurement", `${inputs.id} must be a finite number.`, warnings);
  }
  const length = inputs.value("eggLength");
  const width = inputs.value("eggWidth");
  const positivity = requirePositiveInputs("EQ-F-001", [["eggLength", length], ["eggWidth", width]], warnings);
  if (positivity) return positivity;
  if (width > length) {
    return formulaDomainError(
      "EQ-F-001",
      "impossible-relation",
      `Egg width (${width} mm) exceeds egg length (${length} mm); width is measured across the longest axis, so this cannot be one egg.`,
      warnings,
    );
  }

  return formulaValue("EQ-F-001", {
    value: (width / length) * PERCENT_SCALE,
    unit: "%",
    warnings,
    components: { eggLengthMm: length, eggWidthMm: width },
  });
}

/** EQ-F-002 — Dg = (L × W²)^(1/3) [mm]. */
export function geometricMeanDiameter(input: LengthWidthInput, context: FormulaContext): FormulaResult {
  const gate = gateFormula("EQ-F-002", context);
  if ("blocked" in gate) return gate.blocked;
  const warnings = [...gate.warnings];

  const inputs = resolveInputs([
    { id: "eggLength", value: input.eggLengthMm },
    { id: "eggWidth", value: input.eggWidthMm },
  ]);
  if (inputs.status === "missing") return formulaMissing("EQ-F-002", inputs.missing, warnings);
  if (inputs.status === "invalid") {
    return formulaDomainError("EQ-F-002", "invalid-measurement", `${inputs.id} must be a finite number.`, warnings);
  }
  const length = inputs.value("eggLength");
  const width = inputs.value("eggWidth");
  const positivity = requirePositiveInputs("EQ-F-002", [["eggLength", length], ["eggWidth", width]], warnings);
  if (positivity) return positivity;

  return formulaValue("EQ-F-002", {
    value: Math.cbrt(length * width * width),
    unit: "mm",
    warnings,
    notes: ["Cube root computed with Math.cbrt (registry: overflow-safe, use logs or cbrt)."],
    components: { eggLengthMm: length, eggWidthMm: width },
  });
}

/** EQ-F-003 — S = π × Dg² [cm²], estimate-labelled. */
export function geometricSurfaceArea(input: { readonly dgMm: number | null }, context: FormulaContext): FormulaResult {
  const gate = gateFormula("EQ-F-003", context);
  if ("blocked" in gate) return gate.blocked;
  const warnings = [...gate.warnings];

  const inputs = resolveInputs([{ id: "geometricMeanDiameterMm", value: input.dgMm }]);
  if (inputs.status === "missing") return formulaMissing("EQ-F-003", inputs.missing, warnings);
  if (inputs.status === "invalid") {
    return formulaDomainError("EQ-F-003", "invalid-measurement", `${inputs.id} must be a finite number.`, warnings);
  }
  const dg = inputs.value("geometricMeanDiameterMm");
  const positivity = requirePositiveInputs("EQ-F-003", [["geometricMeanDiameterMm", dg]], warnings);
  if (positivity) return positivity;

  const areaMm2 = Math.PI * dg * dg;
  const converted = canonicalizeEngineValue("EQ-F-003", areaMm2, "mm2");
  if (!("value" in converted)) return converted;

  return formulaValue("EQ-F-003", {
    value: converted.value,
    unit: "cm2",
    warnings,
    conversions: converted.conversion ? [converted.conversion] : [],
    notes: ["S treats the egg as a sphere of diameter Dg; the mm² product is converted to cm² through the unit layer."],
    components: { geometricMeanDiameterMm: dg, rawAreaMm2: areaMm2 },
  });
}

/** EQ-F-004 — V = (π/6) × L × W² [cm³], estimate-labelled. */
export function geometricVolume(input: LengthWidthInput, context: FormulaContext): FormulaResult {
  const gate = gateFormula("EQ-F-004", context);
  if ("blocked" in gate) return gate.blocked;
  const warnings = [...gate.warnings];

  const inputs = resolveInputs([
    { id: "eggLength", value: input.eggLengthMm },
    { id: "eggWidth", value: input.eggWidthMm },
  ]);
  if (inputs.status === "missing") return formulaMissing("EQ-F-004", inputs.missing, warnings);
  if (inputs.status === "invalid") {
    return formulaDomainError("EQ-F-004", "invalid-measurement", `${inputs.id} must be a finite number.`, warnings);
  }
  const length = inputs.value("eggLength");
  const width = inputs.value("eggWidth");
  const positivity = requirePositiveInputs("EQ-F-004", [["eggLength", length], ["eggWidth", width]], warnings);
  if (positivity) return positivity;

  const volumeMm3 = (Math.PI / GEOMETRIC_VOLUME_DIVISOR) * length * width * width;
  const converted = canonicalizeEngineValue("EQ-F-004", volumeMm3, "mm3");
  if (!("value" in converted)) return converted;

  return formulaValue("EQ-F-004", {
    value: converted.value,
    unit: "cm3",
    warnings,
    conversions: converted.conversion ? [converted.conversion] : [],
    notes: ["The mm³ product is converted to cm³ explicitly (÷ 1000) through the unit layer."],
    components: { eggLengthMm: length, eggWidthMm: width, rawVolumeMm3: volumeMm3 },
  });
}

/** EQ-F-005 — Φ = (Dg / L) × 100 [%]. */
export function sphericity(
  input: { readonly dgMm: number | null; readonly eggLengthMm: number | null },
  context: FormulaContext,
): FormulaResult {
  const gate = gateFormula("EQ-F-005", context);
  if ("blocked" in gate) return gate.blocked;
  const warnings = [...gate.warnings];

  const inputs = resolveInputs([
    { id: "geometricMeanDiameterMm", value: input.dgMm },
    { id: "eggLength", value: input.eggLengthMm },
  ]);
  if (inputs.status === "missing") return formulaMissing("EQ-F-005", inputs.missing, warnings);
  if (inputs.status === "invalid") {
    return formulaDomainError("EQ-F-005", "invalid-measurement", `${inputs.id} must be a finite number.`, warnings);
  }
  const dg = inputs.value("geometricMeanDiameterMm");
  const length = inputs.value("eggLength");
  const positivity = requirePositiveInputs(
    "EQ-F-005",
    [
      ["geometricMeanDiameterMm", dg],
      ["eggLength", length],
    ],
    warnings,
  );
  if (positivity) return positivity;
  if (dg > length) {
    return formulaDomainError(
      "EQ-F-005",
      "impossible-relation",
      `Dg (${dg} mm) exceeds the egg length (${length} mm), which implies a width greater than the length; the record is inconsistent.`,
      warnings,
    );
  }

  return formulaValue("EQ-F-005", {
    value: (dg / length) * PERCENT_SCALE,
    unit: "%",
    warnings,
    components: { geometricMeanDiameterMm: dg, eggLengthMm: length },
  });
}

/** EQ-F-006 — ρ = m / V [g/cm³] from the measured displacement volume. */
export function densityFromMeasuredVolume(
  input: { readonly eggWeightG: number | null; readonly measuredVolumeCm3: number | null },
  context: FormulaContext,
): FormulaResult {
  const gate = gateFormula("EQ-F-006", context);
  if ("blocked" in gate) return gate.blocked;
  const warnings = [...gate.warnings];

  const inputs = resolveInputs([
    { id: "eggWeight", value: input.eggWeightG },
    { id: "eggVolume", value: input.measuredVolumeCm3 },
  ]);
  if (inputs.status === "missing") return formulaMissing("EQ-F-006", inputs.missing, warnings);
  if (inputs.status === "invalid") {
    return formulaDomainError("EQ-F-006", "invalid-measurement", `${inputs.id} must be a finite number.`, warnings);
  }
  const weight = inputs.value("eggWeight");
  const volume = inputs.value("eggVolume");
  const positivity = requirePositiveInputs("EQ-F-006", [["eggWeight", weight], ["eggVolume", volume]], warnings);
  if (positivity) return positivity;

  return formulaValue("EQ-F-006", {
    value: weight / volume,
    unit: "g/cm3",
    warnings,
    notes: [
      "Fresh chicken whole-egg density is near 1.07–1.10 g/cm³ (registry). No automatic plausibility band is applied: unusual-value bounds are supplied by the caller.",
    ],
    components: { eggWeightG: weight, measuredVolumeCm3: volume },
  });
}

export interface ArchimedesInput {
  readonly eggWeightInAirG: number | null;
  readonly submergedWeightG: number | null;
  readonly waterTemperatureC: number | null;
  /** Recorded ρ_water(T) in g/cm³; when absent, only the documented 20 °C value may be used. */
  readonly waterDensityGPerCm3?: number | null;
}

/** EQ-F-007 — ρ = (m_air / m_sub) × ρ_water(T) [g/L]. */
export function archimedesSpecificDensity(input: ArchimedesInput, context: FormulaContext): FormulaResult {
  const gate = gateFormula("EQ-F-007", context);
  if ("blocked" in gate) return gate.blocked;
  const warnings = [...gate.warnings];

  const inputs = resolveInputs([
    { id: "eggWeight", value: input.eggWeightInAirG },
    { id: "submergedWeight", value: input.submergedWeightG },
    { id: "waterTemperatureC", value: input.waterTemperatureC },
  ]);
  if (inputs.status === "missing") return formulaMissing("EQ-F-007", inputs.missing, warnings);
  if (inputs.status === "invalid") {
    return formulaDomainError("EQ-F-007", "invalid-measurement", `${inputs.id} must be a finite number.`, warnings);
  }
  const airWeight = inputs.value("eggWeight");
  const submergedWeight = inputs.value("submergedWeight");
  const temperature = inputs.value("waterTemperatureC");
  const positivity = requirePositiveInputs("EQ-F-007", [["eggWeight", airWeight]], warnings);
  if (positivity) return positivity;
  if (submergedWeight <= 0) {
    return formulaDomainError(
      "EQ-F-007",
      "impossible-relation",
      "A submerged weight at or below zero means the egg floated; the specific density is undefined and is never reported as zero.",
      warnings,
    );
  }

  const recordedDensity = input.waterDensityGPerCm3 ?? null;
  let waterDensity = recordedDensity;
  if (waterDensity === null) {
    if (temperature === ARCHIMEDES_REFERENCE_TEMPERATURE_C) {
      waterDensity = WATER_DENSITY_20C_G_PER_CM3;
      warnings.push({
        code: "prerequisite-not-recorded",
        message: `ρ_water(T) was not recorded; the registry's documented 0.998 g/cm³ at 20 °C (calil-2026) is used because the recorded water temperature is exactly 20 °C.`,
      });
    } else {
      return formulaDomainError(
        "EQ-F-007",
        "unknown-water-density",
        `No ρ_water(T) was recorded and the recorded temperature (${temperature} °C) is not the documented 20 °C reference. The registry states 0.998 g/cm³ at 20 °C only; no temperature–density table is implemented, so the density cannot be computed without the measured water density.`,
        warnings,
      );
    }
  }
  if (!Number.isFinite(waterDensity) || waterDensity <= 0) {
    return formulaDomainError(
      "EQ-F-007",
      "non-positive-input",
      `The recorded water density (${waterDensity} g/cm³) must be positive.`,
      warnings,
    );
  }

  const densityGPerCm3 = (airWeight / submergedWeight) * waterDensity;
  const asGramsPerLitre = convert(densityGPerCm3, "g/cm3", "g/L");
  if (asGramsPerLitre.status !== "ok") {
    return formulaDomainError(
      "EQ-F-007",
      "invalid-measurement",
      asGramsPerLitre.status === "rejected" ? asGramsPerLitre.message : "Specific density is missing.",
      warnings,
    );
  }

  const densityConversion = conversionRecord(asGramsPerLitre);

  return formulaValue("EQ-F-007", {
    value: asGramsPerLitre.value,
    unit: "g/L",
    warnings,
    conversions: densityConversion ? [densityConversion] : [],
    notes: [
      "Output is g/L as the registry states; g/cm³ = value ÷ 1000.",
      "ρ_water(T) is a recorded parameter, not a hidden constant.",
    ],
    components: {
      eggWeightInAirG: airWeight,
      submergedWeightG: submergedWeight,
      waterTemperatureC: temperature,
      waterDensityGPerCm3: waterDensity,
    },
  });
}

/** EQ-F-008 — ESA = 3.9782 × W^0.7056 [cm²], chicken-only, estimate-labelled. */
export function estimatedShellSurfaceArea(
  input: { readonly eggWeightG: number | null },
  context: FormulaContext,
): FormulaResult {
  const gate = gateFormula("EQ-F-008", context);
  if ("blocked" in gate) return gate.blocked;
  const warnings: FormulaWarning[] = [...gate.warnings];

  const inputs = resolveInputs([{ id: "eggWeight", value: input.eggWeightG }]);
  if (inputs.status === "missing") return formulaMissing("EQ-F-008", inputs.missing, warnings);
  if (inputs.status === "invalid") {
    return formulaDomainError("EQ-F-008", "invalid-measurement", `${inputs.id} must be a finite number.`, warnings);
  }
  const weight = inputs.value("eggWeight");
  const positivity = requirePositiveInputs("EQ-F-008", [["eggWeight", weight]], warnings);
  if (positivity) return positivity;

  return formulaValue("EQ-F-008", {
    value: ESA_WEIGHT_COEFFICIENT * Math.pow(weight, ESA_WEIGHT_EXPONENT),
    unit: "cm2",
    warnings,
    notes: [
      "One-parameter regression fitted on hen eggs: it carries no shape information.",
      "Attribution is ambiguous: konca-2026 credits Carter (1975), boenkum-2026 credits Hughes (1984); both state identical coefficients.",
    ],
    components: { eggWeightG: weight },
  });
}
