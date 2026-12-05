import type { BuiltModel } from "./model";
import type { VerificationReport } from "@/lib/nutrition/types";
import { formatScientificError } from "@/lib/nutrition/validation-v2";

const TOLERANCE = 1e-6;

export function verifySolution(model: BuiltModel, fractions: number[], batchKg: number): VerificationReport {
  const nutrientViolations: string[] = [];
  const softDeviations: string[] = [];
  const inclusionViolations: string[] = [];
  let costPerKg = 0;
  let mass = 0;

  for (const error of model.scientific.errors) {
    nutrientViolations.push(`Scientific validation: ${formatScientificError(error)}`);
  }

  for (const variable of model.ingredientVariables) {
    const value = fractions[variable.index];
    if (!Number.isFinite(value)) {
      inclusionViolations.push(`${variable.name}: non-finite solution value.`);
      continue;
    }
    mass += value;
    costPerKg += value * variable.pricePerKg;
    if (value < variable.lowerFraction - TOLERANCE) {
      inclusionViolations.push(`${variable.name}: below minimum inclusion.`);
    }
    if (value > variable.upperFraction + TOLERANCE) {
      inclusionViolations.push(`${variable.name}: above maximum inclusion.`);
    }
  }

  if (Math.abs(mass - 1) > TOLERANCE) {
    nutrientViolations.push(`Mass balance is ${(mass * 100).toFixed(4)}%, not 100%.`);
  }

  for (const row of model.rows) {
    if (row.kind === "mass") continue;
    const value = row.coefficients.reduce((total, coefficient, index) => total + coefficient * fractions[index], 0);
    if (row.kind === "soft") {
      if (row.upper !== null && value > row.upper + TOLERANCE) {
        softDeviations.push(`${row.label}: ${(value - row.upper).toFixed(4)} above the target bound.`);
      }
      continue;
    }
    if (row.lower !== null && value < row.lower - TOLERANCE) {
      nutrientViolations.push(`${row.label}: ${value.toFixed(4)} below minimum ${row.lower.toFixed(4)}.`);
    }
    if (row.upper !== null && value > row.upper + TOLERANCE) {
      nutrientViolations.push(`${row.label}: ${value.toFixed(4)} above maximum ${row.upper.toFixed(4)}.`);
    }
  }

  const report: VerificationReport = {
    massBalancePct: mass * 100,
    costPerKg,
    costTotal: costPerKg * batchKg,
    nutrientViolations,
    softDeviations,
    inclusionViolations,
    passed: nutrientViolations.length === 0 && inclusionViolations.length === 0,
    scientific: model.scientific,
  };
  return report;
}
