export const SPECIES = ["broiler", "layer", "japanese_quail", "indigenous_chicken", "duck"] as const;
export type Species = (typeof SPECIES)[number];

export const SEXES = ["male", "female", "mixed", "unknown"] as const;
export type Sex = (typeof SEXES)[number];

export const PRODUCTION_PURPOSES = ["meat", "eggs", "dual_purpose", "unknown"] as const;
export type ProductionPurpose = (typeof PRODUCTION_PURPOSES)[number];

export const PRODUCTION_PHASES = ["starter", "grower", "finisher", "layer", "breeder", "unknown"] as const;
export type ProductionPhase = (typeof PRODUCTION_PHASES)[number];

export const AGE_UNITS = ["day", "week"] as const;
export type AgeUnit = (typeof AGE_UNITS)[number];

export const OBSERVATION_TYPES = [
  "individual",
  "flock_mean",
  "treatment_mean",
  "published_summary",
  "repeated_measure",
  "synthetic_fixture",
] as const;
export type ObservationType = (typeof OBSERVATION_TYPES)[number];

export const VERIFICATION_STATUSES = ["verified", "secondary", "unverified", "synthetic"] as const;
export type VerificationStatus = (typeof VERIFICATION_STATUSES)[number];

export const LICENSE_STATUSES = [
  "OPEN_COMMERCIAL",
  "OPEN_NONCOMMERCIAL",
  "ATTRIBUTION_REQUIRED",
  "PERMISSION_REQUIRED",
  "REDISTRIBUTION_RESTRICTED",
  "PUBLIC_DOMAIN_CONFIRMED",
  "LICENSE_UNRESOLVED",
] as const;
export type LicenseStatus = (typeof LICENSE_STATUSES)[number];

export const VALUE_STATUSES = ["present", "missing", "not_applicable"] as const;
export type ValueStatus = (typeof VALUE_STATUSES)[number];

export const TARGET_IDS = ["BW", "ADG", "DFI", "CFI", "FCR", "EPR", "EGG_COUNT", "EGG_MASS"] as const;
export type TargetId = (typeof TARGET_IDS)[number];

export const MODEL_FAMILIES = [
  "mean_baseline",
  "simple_linear_regression",
  "multiple_linear_regression",
  "ridge_regression",
  "polynomial_regression",
  "gompertz",
  "logistic",
  "richards",
  "decision_tree",
  "random_forest",
  "derived",
] as const;
export type ModelFamily = (typeof MODEL_FAMILIES)[number];

export const SCIENTIFIC_STATUSES = [
  "synthetic_demo",
  "user_configured",
  "user_fitted",
  "internally_validated",
  "externally_validated",
  "production_eligible",
] as const;
export type ScientificStatus = (typeof SCIENTIFIC_STATUSES)[number];

export interface PredictionTarget {
  id: TargetId;
  name: { en: string; id: string };
  definition: string;
  canonicalUnit: string;
  allowedUnits: string[];
  species: Species[];
  requiredContext: string[];
  domain: string[];
  derivedFrom: TargetId[];
  compatibleModels: ModelFamily[];
  limitations: string[];
  metrics: string[];
}

export const TARGETS: Record<TargetId, PredictionTarget> = {
  BW: {
    id: "BW",
    name: { en: "Body weight", id: "Bobot badan" },
    definition: "Live body weight of an individual bird or the mean live weight of a defined flock at a stated age.",
    canonicalUnit: "g",
    allowedUnits: ["g", "kg"],
    species: [...SPECIES],
    requiredContext: ["species", "age", "age unit", "sex", "production phase"],
    domain: ["age >= 0", "positive weight", "species/strain/sex cohort"],
    derivedFrom: [],
    compatibleModels: ["gompertz", "logistic", "richards", "simple_linear_regression", "multiple_linear_regression", "ridge_regression", "polynomial_regression", "decision_tree", "random_forest"],
    limitations: ["Group means are not individual observations", "Extrapolation beyond the fitted age range is untested"],
    metrics: ["MAE", "RMSE", "mean bias", "R2", "interval coverage"],
  },
  ADG: {
    id: "ADG",
    name: { en: "Average daily gain", id: "Pertambahan bobot harian" },
    definition: "Mean live-weight gain per bird per day over a stated interval.",
    canonicalUnit: "g/day",
    allowedUnits: ["g/day", "kg/day"],
    species: [...SPECIES],
    requiredContext: ["body weight at both endpoints", "interval start", "interval end", "same cohort"],
    domain: ["interval length > 0", "same weight basis and cohort"],
    derivedFrom: ["BW"],
    compatibleModels: ["derived"],
    limitations: ["Predicted ADG inherits body-weight uncertainty", "Cannot mix cohorts or weight bases"],
    metrics: ["MAE", "RMSE", "mean bias"],
  },
  DFI: {
    id: "DFI",
    name: { en: "Daily feed intake", id: "Konsumsi pakan harian" },
    definition: "Mean feed consumed per bird per day over a stated interval.",
    canonicalUnit: "g/day",
    allowedUnits: ["g/day", "kg/day"],
    species: [...SPECIES],
    requiredContext: ["age", "body weight", "feed basis", "feeding context"],
    domain: ["as-fed or dry-matter basis declared", "non-negative intake"],
    derivedFrom: [],
    compatibleModels: ["simple_linear_regression", "multiple_linear_regression", "ridge_regression", "polynomial_regression", "decision_tree", "random_forest"],
    limitations: ["Feeder loss and spillage can dominate", "No universal intake curve"],
    metrics: ["MAE", "RMSE", "mean bias", "R2", "interval coverage"],
  },
  CFI: {
    id: "CFI",
    name: { en: "Cumulative feed intake", id: "Konsumsi pakan kumulatif" },
    definition: "Total feed consumed per bird from a defined start age to the end age.",
    canonicalUnit: "g",
    allowedUnits: ["g", "kg"],
    species: [...SPECIES],
    requiredContext: ["compatible feed-intake series", "interval"],
    domain: ["same feed basis across interval"],
    derivedFrom: ["DFI"],
    compatibleModels: ["derived"],
    limitations: ["Integration error accumulates", "Feed basis must not change mid-interval"],
    metrics: ["MAE", "RMSE", "mean bias"],
  },
  FCR: {
    id: "FCR",
    name: { en: "Feed conversion ratio", id: "Rasio konversi pakan" },
    definition: "Feed consumed per unit of live-weight gain over the same interval.",
    canonicalUnit: "g/g",
    allowedUnits: ["g/g", "kg/kg"],
    species: [...SPECIES],
    requiredContext: ["feed intake", "body-weight gain", "matching interval", "feed basis"],
    domain: ["weight gain > 0", "same interval and basis"],
    derivedFrom: ["CFI", "BW"],
    compatibleModels: ["derived"],
    limitations: ["Invalid when gain <= 0", "Mortality/culling affects flock-level interpretation"],
    metrics: ["MAE", "RMSE", "mean bias"],
  },
  EPR: {
    id: "EPR",
    name: { en: "Egg production rate", id: "Laju produksi telur" },
    definition: "Eggs produced per hen per day using a declared hen-day or hen-housed denominator.",
    canonicalUnit: "eggs/hen/day",
    allowedUnits: ["eggs/hen/day", "%"],
    species: ["layer", "japanese_quail", "indigenous_chicken", "duck"],
    requiredContext: ["flock", "age", "hens alive/in production", "period", "denominator"],
    domain: ["laying phase", "hen-day and hen-housed are not interchangeable"],
    derivedFrom: [],
    compatibleModels: ["simple_linear_regression", "multiple_linear_regression", "ridge_regression", "polynomial_regression", "decision_tree", "random_forest"],
    limitations: ["Molting and lighting context matter", "Short series can fit noise"],
    metrics: ["MAE", "RMSE", "mean bias", "R2", "interval coverage"],
  },
  EGG_COUNT: {
    id: "EGG_COUNT",
    name: { en: "Egg count", id: "Jumlah telur" },
    definition: "Number of eggs produced by a defined flock over a stated period.",
    canonicalUnit: "eggs/day",
    allowedUnits: ["eggs/day", "eggs/period"],
    species: ["layer", "japanese_quail", "indigenous_chicken", "duck"],
    requiredContext: ["egg production rate", "flock denominator", "period"],
    domain: ["same denominator as EPR"],
    derivedFrom: ["EPR"],
    compatibleModels: ["derived"],
    limitations: ["Must not mix denominators"],
    metrics: ["MAE", "RMSE", "mean bias"],
  },
  EGG_MASS: {
    id: "EGG_MASS",
    name: { en: "Egg mass", id: "Massa telur" },
    definition: "Total egg mass produced per hen per day or per flock per day.",
    canonicalUnit: "g/hen/day",
    allowedUnits: ["g/hen/day", "kg/hen/day"],
    species: ["layer", "japanese_quail", "indigenous_chicken", "duck"],
    requiredContext: ["egg production rate", "mean egg weight", "same period and flock"],
    domain: ["representative egg-weight sample", "same denominator"],
    derivedFrom: ["EPR"],
    compatibleModels: ["derived"],
    limitations: ["Mean egg weight must come from a representative sample"],
    metrics: ["MAE", "RMSE", "mean bias"],
  },
};

export function isTargetId(value: string): value is TargetId {
  return (TARGET_IDS as readonly string[]).includes(value);
}

export function targetsForSpecies(species: Species): PredictionTarget[] {
  return TARGET_IDS.map((id) => TARGETS[id]).filter((target) => target.species.includes(species));
}

export function isDerivedTarget(targetId: TargetId): boolean {
  return TARGETS[targetId].derivedFrom.length > 0;
}
