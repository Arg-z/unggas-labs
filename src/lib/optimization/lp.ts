import type { BuiltModel } from "./model";

function num(value: number): string {
  if (!Number.isFinite(value)) throw new Error("Non-finite coefficient in LP model.");
  if (Math.abs(value) < 1e-12) return "0";
  return value.toFixed(10).replace(/\.?0+$/, "");
}

function terms(coefficients: number[]): string {
  const parts: string[] = [];
  coefficients.forEach((coefficient, index) => {
    if (Math.abs(coefficient) < 1e-12) return;
    const sign = coefficient < 0 ? "-" : parts.length === 0 ? "" : "+";
    parts.push(`${sign} ${num(Math.abs(coefficient))} x${index}`);
  });
  return parts.join(" ");
}

/** Serializes a built model to CPLEX LP text understood by HiGHS. */
export function toLp(model: BuiltModel): string {
  const lines: string[] = ["Minimize"];
  lines.push(` obj: ${terms(model.variables.map((variable) => variable.costPerKg))}`);
  lines.push("Subject To");

  for (const row of model.rows) {
    const body = terms(row.coefficients);
    if (row.lower !== null && row.upper !== null && Math.abs(row.lower - row.upper) < 1e-12) {
      lines.push(` ${row.id}: ${body} = ${num(row.lower)}`);
      continue;
    }
    if (row.lower !== null) lines.push(` ${row.id}_min: ${body} >= ${num(row.lower)}`);
    if (row.upper !== null) lines.push(` ${row.id}_max: ${body} <= ${num(row.upper)}`);
  }

  lines.push("Bounds");
  for (const variable of model.variables) {
    lines.push(` ${num(variable.lowerFraction)} <= x${variable.index} <= ${num(variable.upperFraction)}`);
  }
  lines.push("End");
  return lines.join("\n");
}
