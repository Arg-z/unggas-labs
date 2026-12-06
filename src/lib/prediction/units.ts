import type { TargetId } from "./targets";

export interface UnitDefinition {
  unit: string;
  canonicalUnit: string;
  factor: number;
}

const UNIT_DEFINITIONS: Record<string, UnitDefinition> = {
  g: { unit: "g", canonicalUnit: "g", factor: 1 },
  kg: { unit: "kg", canonicalUnit: "g", factor: 1000 },
  "g/day": { unit: "g/day", canonicalUnit: "g/day", factor: 1 },
  "kg/day": { unit: "kg/day", canonicalUnit: "g/day", factor: 1000 },
  "g/g": { unit: "g/g", canonicalUnit: "g/g", factor: 1 },
  "kg/kg": { unit: "kg/kg", canonicalUnit: "g/g", factor: 1 },
  "%": { unit: "%", canonicalUnit: "eggs/hen/day", factor: 0.01 },
  "eggs/hen/day": { unit: "eggs/hen/day", canonicalUnit: "eggs/hen/day", factor: 1 },
  "eggs/day": { unit: "eggs/day", canonicalUnit: "eggs/day", factor: 1 },
  "eggs/period": { unit: "eggs/period", canonicalUnit: "eggs/day", factor: 1 },
  "g/hen/day": { unit: "g/hen/day", canonicalUnit: "g/hen/day", factor: 1 },
  "kg/hen/day": { unit: "kg/hen/day", canonicalUnit: "g/hen/day", factor: 1000 },
};

export function unitDefinition(unit: string): UnitDefinition | undefined {
  return UNIT_DEFINITIONS[unit.trim().toLowerCase()];
}

export function canonicalUnitFor(targetId: TargetId, fallback: string): string {
  const definition = unitDefinition(fallback);
  if (!definition) return fallback;
  return definition.canonicalUnit;
}

export function normalizeValueForUnit(value: number, unit: string): number {
  const definition = unitDefinition(unit);
  if (!definition) throw new Error(`Unsupported unit: ${unit}.`);
  return value * definition.factor;
}

export function isSupportedUnit(targetUnits: string[], unit: string): boolean {
  const definition = unitDefinition(unit);
  return Boolean(definition && targetUnits.includes(definition.unit));
}

export function normalizeAgeDays(value: number, unit: "day" | "week"): number {
  if (!Number.isFinite(value) || value < 0) throw new Error("Age must be a non-negative finite number.");
  return unit === "week" ? value * 7 : value;
}

export function parseFiniteNumber(value: unknown, label: string): number {
  if (typeof value === "number") {
    if (!Number.isFinite(value)) throw new Error(`${label} must be finite.`);
    return value;
  }
  if (typeof value !== "string" || value.trim() === "") throw new Error(`${label} is required.`);
  const parsed = Number(value);
  if (!Number.isFinite(parsed)) throw new Error(`${label} must be a finite number.`);
  return parsed;
}

export function parseOptionalFiniteNumber(value: unknown, label: string): number | null {
  if (value === null || value === undefined || value === "") return null;
  return parseFiniteNumber(value, label);
}

export function parseInteger(value: unknown, label: string): number {
  const numeric = parseFiniteNumber(value, label);
  if (!Number.isInteger(numeric)) throw new Error(`${label} must be an integer.`);
  return numeric;
}
