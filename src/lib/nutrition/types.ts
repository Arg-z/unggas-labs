export type NutrientId =
  | "me"
  | "cp"
  | "fat"
  | "cf"
  | "ca"
  | "p"
  | "avP"
  | "na"
  | "cl"
  | "lys"
  | "met"
  | "cys"
  | "mcy"
  | "thr"
  | "trp"
  | "arg"
  | "val"
  | "ile"
  | "leu"
  | "his"
  | "phe";

export type NutrientGroup = "energy" | "proximate" | "aminoAcid" | "mineral";
export type CanonicalUnit = "kcal/kg" | "g/kg";
export type DisplayUnit = "kcal/kg" | "%" | "g/kg";

export interface NutrientDefinition {
  id: NutrientId;
  label: { en: string; id: string };
  short: string;
  group: NutrientGroup;
  canonicalUnit: CanonicalUnit;
  displayUnit: DisplayUnit;
  precision: number;
}

export type IngredientCategory =
  | "energy"
  | "plant-protein"
  | "animal-protein"
  | "mineral"
  | "additive";

export type DataQuality =
  | "laboratory"
  | "published"
  | "manufacturer"
  | "reference"
  | "user"
  | "estimated";

export type VerificationStatus = "verified" | "secondary" | "unverified";

/**
 * Optional V2 metadata. Legacy records omit it and are therefore treated as
 * scientifically ambiguous (ME unspecified, total amino acids, license unresolved).
 */
export interface ScientificMetadata {
  licenseStatus?:
    | "OPEN_COMMERCIAL"
    | "OPEN_NONCOMMERCIAL"
    | "ATTRIBUTION_REQUIRED"
    | "PERMISSION_REQUIRED"
    | "REDISTRIBUTION_RESTRICTED"
    | "PUBLIC_DOMAIN_CONFIRMED"
    | "LICENSE_UNRESOLVED";
  sourceId?: string;
  sourceUrl?: string;
  analyticalMethod?: string;
  dryMatterGPerKg?: number | null;
  /** Explicit V2 definition per legacy nutrient id. Absent means the documented legacy mapping. */
  nutrientDefinitionsV2?: Partial<Record<NutrientId, string>>;
  /** Explicit V2 unit per legacy nutrient id. Absent means the legacy canonical unit. */
  nutrientUnitsV2?: Partial<Record<NutrientId, "kcal/kg" | "MJ/kg" | "g/kg" | "mg/kg" | "ug/kg" | "%" | "ppm">>;
  /** Explicit V2 basis per legacy nutrient id. Absent means as-fed. */
  nutrientBasesV2?: Partial<Record<NutrientId, "as_fed" | "dry_matter">>;
}

export interface Ingredient {
  id: string;
  name: { en: string; id: string };
  aliases?: string[];
  category: IngredientCategory;
  scientificName?: string;
  processing?: string;
  nutrients: Partial<Record<NutrientId, number | null>>;
  scientific?: ScientificMetadata;
  /** Editable planning price, as-fed. Not a market quote. */
  pricePerKg: number;
  currency: "IDR";
  priceAsOf: string | null;
  minInclusionPct: number;
  maxInclusionPct: number;
  sourceRef: string;
  sourceDetail?: string;
  dataQuality: DataQuality;
  verificationStatus: VerificationStatus;
  lastVerified: string | null;
  datasetVersion: string;
  notes?: { en: string; id: string };
  official: boolean;
}

export interface NutrientConstraint {
  min?: number;
  max?: number;
  target?: number;
}

export interface RequirementProfile {
  id: string;
  species: "broiler" | "layer" | "native" | "quail" | "duck";
  phase: string;
  label: { en: string; id: string };
  ageRange: { en: string; id: string };
  /** Canonical units: ME kcal/kg, all other nutrients g/kg as-fed. */
  constraints: Partial<Record<NutrientId, NutrientConstraint>>;
  scientific?: ScientificMetadata;
  sourceRef: string;
  sourceDetail: string;
  version: string;
  verificationStatus: VerificationStatus;
  notes: { en: string; id: string };
}

export interface FeedReference {
  id: string;
  authors: string;
  year: number;
  title: string;
  source: string;
  type: "organisation" | "journal" | "book" | "standard" | "extension" | "database";
  url?: string;
  doi?: string;
  note?: string;
}

export type FormulationMode =
  | "least-cost"
  | "manual"
  | "target"
  | "lexicographic"
  | "multi-objective";

export interface IngredientSelection {
  ingredientId: string;
  enabled: boolean;
  pricePerKg: number;
  minPct: number;
  maxPct: number;
  /** Fixed inclusion percentage. When set, min and max are forced to this value. */
  fixedPct?: number | null;
  stockKg?: number | null;
  /** Provenance of an applied historical planning price. */
  priceSource?: string;
  priceEffectiveDate?: string;
  priceCurrency?: "IDR";
  priceUnit?: "kg";
}

export interface ConstraintSetting {
  nutrientId: NutrientId;
  enabled: boolean;
  min?: number | null;
  max?: number | null;
  target?: number | null;
  hard: boolean;
  /** Relative weight for soft-target deviation. Defaults to 1. */
  weight?: number | null;
}

export interface ObjectiveWeights {
  costWeight: number;
  deviationWeight: number;
}

export interface FormulationInput {
  name: string;
  species: RequirementProfile["species"] | "custom";
  profileId: string | null;
  batchKg: number;
  mode: FormulationMode;
  selections: IngredientSelection[];
  constraints: ConstraintSetting[];
  manualPct: Record<string, number>;
  objective?: ObjectiveWeights;
  /** Draft allows secondary data; production refuses any non-verified ingredient. */
  dataPolicy?: "draft" | "production";
  notes?: string;
}

export type SolverStatus =
  | "optimal"
  | "feasible"
  | "infeasible"
  | "unbounded"
  | "numerical-error"
  | "invalid-model"
  | "time-limit"
  | "solver-unavailable";

export interface CompositionRow {
  ingredientId: string;
  name: { en: string; id: string };
  pct: number;
  kg: number;
  pricePerKg: number;
  cost: number;
  sourceRef?: string;
  verificationStatus?: string;
  licenseStatus?: string;
  scientificDefinitions?: Record<string, string>;
}

export interface NutrientResultRow {
  nutrientId: NutrientId;
  value: number;
  unit: DisplayUnit;
  min?: number;
  max?: number;
  target?: number;
  deviation?: number;
  status: "within" | "below-min" | "above-max" | "not-evaluated";
  sourceContribution: { ingredientId: string; value: number }[];
}

export interface VerificationReport {
  massBalancePct: number;
  costPerKg: number;
  costTotal: number;
  nutrientViolations: string[];
  softDeviations: string[];
  inclusionViolations: string[];
  passed: boolean;
  scientific?: ScientificValidationResult;
}

export interface ScientificValidationError {
  code: string;
  nutrientId: NutrientId;
  nutrientIdV2: string | null;
  ingredientId?: string;
  expectedDefinition: string;
  actualDefinition: string;
  expectedUnit: string;
  actualUnit: string;
  expectedBasis: string;
  actualBasis: string;
  explanation: string;
  correctiveAction: string;
  productionOnly: boolean;
}

export interface ScientificCheck {
  ingredientId: string;
  nutrientId: NutrientId;
  nutrientIdV2: string | null;
  status: string;
  compatible: boolean;
  coefficientValue: number | null;
  requirementValue: number | null;
  productionEligible: boolean;
  message: string;
}

export interface ScientificValidationResult {
  ok: boolean;
  mode: "draft" | "production";
  registryVersion: "2.0.0";
  errors: ScientificValidationError[];
  warnings: string[];
  checks: ScientificCheck[];
  /** Normalized coefficient values keyed by `ingredientId:nutrientId`. */
  normalized: Record<string, number>;
  eligibleCoefficients: number;
  totalCoefficients: number;
}

export interface DualInfo {
  row: string;
  value: number;
}

export interface SolveResult {
  status: SolverStatus;
  message: string;
  objectivePerKg: number | null;
  composition: CompositionRow[];
  nutrients: NutrientResultRow[];
  verification: VerificationReport | null;
  diagnostics: string[];
  duals: DualInfo[] | null;
  solver: { name: string; version: string; wasm: boolean };
  stages?: { name: string; status: SolverStatus; objective: number | null }[];
  timingMs: number;
  model: {
    variables: number;
    constraints: number;
    nonZeros: number;
  };
  batchKg: number;
  input: FormulationInput;
  scientific?: ScientificValidationResult | null;
}
