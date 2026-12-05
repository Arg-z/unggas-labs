export type Dimension =
  | "mass"
  | "count"
  | "population"
  | "eggs"
  | "time"
  | "length"
  | "area"
  | "volume"
  | "energy"
  | "ratio"
  | "percent"
  | "currency";

export interface UnitDef {
  id: string;
  dimension: Dimension;
  label: string;
  /** Multiplier to the base unit of its dimension. */
  factor: number;
}

export interface CalculatorResultField {
  id: string;
  label: { en: string; id: string };
  unit: string;
  /** Decimal places used for presentation only. */
  precision: number;
}

export interface CalculatorInput {
  id: string;
  label: { en: string; id: string };
  help?: { en: string; id: string };
  units: string[];
  defaultUnit: string;
  min?: number;
  max?: number;
  integer?: boolean;
  /** Optional grouping on the form. */
  group?: "primary" | "secondary";
}

export type SpeciesId = "broiler" | "layer" | "native" | "quail" | "duck";

export type ValidationStatus = "verified" | "experimental" | "unverified";

export type FormulaClass =
  | "definitional"
  | "empirical"
  | "technical-estimate"
  | "strain-standard";

export interface CalculationError {
  code:
    | "missing"
    | "not-a-number"
    | "non-finite"
    | "out-of-range"
    | "division-by-zero"
    | "negative"
    | "inconsistent-units"
    | "biologically-impossible";
  inputId?: string;
  message: string;
}

export type CalculationFailure = { ok: false; errors: CalculationError[] };
export type CalculationSuccess = { ok: true; values: Record<string, number> };
export type CalculationOutcome = CalculationSuccess | CalculationFailure;

/** Inputs arrive already converted to the dimension's base unit. */
export type ComputeFn = (input: Record<string, number>) => CalculationOutcome;

export interface WorkedExample {
  inputs: Record<string, number>;
  note?: { en: string; id: string };
}

export interface CalculatorDefinition {
  id: string;
  slug: string;
  category: CategoryId;
  title: { en: string; id: string };
  summary: { en: string; id: string };
  /** Scientific prose is recorded in English; UI chrome is bilingual. */
  description: string;
  purpose: string;
  inputs: CalculatorInput[];
  outputs: CalculatorResultField[];
  formulaLatex: string;
  formulaExplanation: string;
  interpretation: string;
  methodVersion: string;
  validationStatus: ValidationStatus;
  formulaClass: FormulaClass;
  species: SpeciesId[];
  assumptions: string[];
  limitations: string[];
  referenceIds: string[];
  example: WorkedExample;
  related?: string[];
  compute: ComputeFn;
}

export type CategoryId =
  | "growth-performance"
  | "egg-production"
  | "feed-nutrition"
  | "hatchery-reproduction"
  | "mortality-population"
  | "housing-environment"
  | "water-management"
  | "economics";
