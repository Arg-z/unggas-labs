import type { FormulationInput, NutrientConstraint, NutrientId, RequirementProfile } from "./types";
import { NUTRIENT_BY_ID } from "./nutrients";
import { getNutrientV2, NUTRIENT_REGISTRY_V2, type NutrientIdV2 } from "./registry-v2";
import { LEGACY_NUTRIENT_MAP } from "./migration-v2";

export const PROFILE_SCHEMA_VERSION = "1.0.0" as const;
export const PROFILE_REGISTRY_VERSION = "2.0.0" as const;
export const PROFILE_SPECIES = ["broiler", "layer", "native", "quail", "duck"] as const;

export interface CustomProfileConstraint {
  id: string;
  nutrientId: NutrientId;
  nutrientIdV2: NutrientIdV2;
  unit: string;
  basis: "as_fed";
  min: number | null;
  max: number | null;
  target: number | null;
  hard: boolean;
  weight: number;
  sourceRef: string;
  notes: string;
}

export interface CustomProfileSource {
  name: string;
  author: string;
  year: string;
  url: string;
  doi: string;
  table: string;
  limitations: string;
}

export interface CustomProfile {
  schemaVersion: typeof PROFILE_SCHEMA_VERSION;
  registryVersion: typeof PROFILE_REGISTRY_VERSION;
  id: string;
  name: string;
  description: string;
  species: (typeof PROFILE_SPECIES)[number];
  strain: string;
  purpose: string;
  phase: string;
  ageMin: number | null;
  ageMax: number | null;
  ageUnit: "day" | "week";
  basis: "as_fed";
  version: number;
  createdAt: string;
  updatedAt: string;
  notes: string;
  source: CustomProfileSource;
  verificationStatus: "USER_PROVIDED";
  licenseStatus: "LICENSE_UNRESOLVED";
  productionEligible: false;
  constraints: CustomProfileConstraint[];
}

export interface ProfileValidation {
  errors: string[];
  warnings: string[];
  valid: boolean;
}

const BASE_TO_LEGACY: Record<string, NutrientId> = {
  lysine: "lys",
  methionine: "met",
  cystine: "cys",
  methionine_cystine: "mcy",
  threonine: "thr",
  tryptophan: "trp",
  arginine: "arg",
  valine: "val",
  isoleucine: "ile",
  leucine: "leu",
  histidine: "his",
  phenylalanine: "phe",
};

/** Map a Registry V2 definition to the legacy model slot used by the solver. */
export function legacyForV2(id: string): NutrientId | null {
  if (id.startsWith("energy_")) return "me";
  if (id === "phosphorus_total") return "p";
  if (id.startsWith("phosphorus_")) return "avP";
  if (id === "crude_protein") return "cp";
  if (id === "crude_fat") return "fat";
  if (id === "crude_fiber") return "cf";
  if (id === "calcium_total") return "ca";
  if (id === "sodium") return "na";
  if (id === "chloride") return "cl";
  const base = id.replace(/_(total|aid|sid|tid|digestible_unspecified)$/, "");
  return BASE_TO_LEGACY[base] ?? null;
}

export function selectableDefinitionIds(): NutrientIdV2[] {
  return NUTRIENT_REGISTRY_V2.filter((definition) => legacyForV2(definition.id) !== null).map((definition) => definition.id);
}

export function emptyProfile(id = `profile-${Date.now().toString(36)}`): CustomProfile {
  const now = new Date().toISOString();
  return {
    schemaVersion: PROFILE_SCHEMA_VERSION,
    registryVersion: PROFILE_REGISTRY_VERSION,
    id,
    name: "",
    description: "",
    species: "broiler",
    strain: "",
    purpose: "meat",
    phase: "",
    ageMin: null,
    ageMax: null,
    ageUnit: "day",
    basis: "as_fed",
    version: 1,
    createdAt: now,
    updatedAt: now,
    notes: "",
    source: { name: "", author: "", year: "", url: "", doi: "", table: "", limitations: "" },
    verificationStatus: "USER_PROVIDED",
    licenseStatus: "LICENSE_UNRESOLVED",
    productionEligible: false,
    constraints: [],
  };
}

export function emptyConstraint(nutrientIdV2: NutrientIdV2, index: number): CustomProfileConstraint {
  const legacy = legacyForV2(nutrientIdV2);
  if (!legacy) throw new Error(`Nutrient ${nutrientIdV2} has no formulation slot.`);
  const definition = getNutrientV2(nutrientIdV2);
  return {
    id: `constraint-${Date.now().toString(36)}-${index}`,
    nutrientId: legacy,
    nutrientIdV2,
    unit: definition.canonicalUnit,
    basis: "as_fed",
    min: null,
    max: null,
    target: null,
    hard: true,
    weight: 1,
    sourceRef: "",
    notes: "",
  };
}

export function validateCustomProfile(profile: CustomProfile): ProfileValidation {
  const errors: string[] = [];
  const warnings: string[] = [];
  if (!profile.id.trim()) errors.push("Profile ID is required.");
  if (!profile.name.trim()) errors.push("Profile name is required.");
  if (!profile.phase.trim()) warnings.push("Production phase is not specified.");
  if (!PROFILE_SPECIES.includes(profile.species)) errors.push("Unsupported poultry species.");
  if (profile.ageMin !== null && (!Number.isFinite(profile.ageMin) || profile.ageMin < 0)) errors.push("Minimum age must be a finite, non-negative number.");
  if (profile.ageMax !== null && (!Number.isFinite(profile.ageMax) || profile.ageMax < 0)) errors.push("Maximum age must be a finite, non-negative number.");
  if (profile.ageMin !== null && profile.ageMax !== null && profile.ageMin > profile.ageMax) errors.push("Minimum age exceeds maximum age.");
  if (profile.constraints.length === 0) errors.push("Add at least one nutrient constraint.");
  if (profile.constraints.length > 200) errors.push("A profile cannot contain more than 200 constraints.");

  const seen = new Set<string>();
  for (const constraint of profile.constraints) {
    const definition = NUTRIENT_REGISTRY_V2.find((item) => item.id === constraint.nutrientIdV2);
    const label = definition?.scientificName ?? constraint.nutrientIdV2;
    if (!definition) {
      errors.push(`${constraint.nutrientIdV2}: unsupported nutrient identifier.`);
      continue;
    }
    if (legacyForV2(constraint.nutrientIdV2) !== constraint.nutrientId) {
      errors.push(`${label}: definition does not match its formulation slot.`);
    }
    if (seen.has(constraint.nutrientIdV2)) errors.push(`${label}: duplicate constraint.`);
    seen.add(constraint.nutrientIdV2);
    if (constraint.unit !== definition.canonicalUnit) errors.push(`${label}: unit must be ${definition.canonicalUnit}.`);
    if (constraint.basis !== "as_fed") errors.push(`${label}: only as-fed basis is supported by the current solver.`);
    for (const [field, value] of [["minimum", constraint.min], ["maximum", constraint.max], ["target", constraint.target]] as const) {
      if (value !== null && (!Number.isFinite(value) || value < 0)) errors.push(`${label}: ${field} must be finite and non-negative.`);
    }
    if (constraint.min !== null && constraint.max !== null && constraint.min > constraint.max) errors.push(`${label}: minimum exceeds maximum.`);
    if (constraint.target !== null) {
      if (constraint.min !== null && constraint.target < constraint.min) warnings.push(`${label}: target is below the hard minimum.`);
      if (constraint.max !== null && constraint.target > constraint.max) warnings.push(`${label}: target is above the hard maximum.`);
      if (!Number.isFinite(constraint.weight) || constraint.weight <= 0) errors.push(`${label}: objective weight must be positive.`);
    }
    if (constraint.min === null && constraint.max === null && constraint.target === null) errors.push(`${label}: at least one of minimum, maximum or target is required.`);
    if (constraint.sourceRef.trim() === "") warnings.push(`${label}: no source reference recorded.`);
  }
  if (!profile.source.name.trim()) warnings.push("Profile source name is not recorded.");
  return { errors, warnings, valid: errors.length === 0 };
}

export function toRequirementProfile(profile: CustomProfile): RequirementProfile {
  const constraints: Partial<Record<NutrientId, NutrientConstraint>> = {};
  const definitions: Partial<Record<NutrientId, string>> = {};
  for (const constraint of profile.constraints) {
    constraints[constraint.nutrientId] = {
      ...(constraint.min === null ? {} : { min: constraint.min }),
      ...(constraint.max === null ? {} : { max: constraint.max }),
      ...(constraint.target === null ? {} : { target: constraint.target }),
    };
    definitions[constraint.nutrientId] = constraint.nutrientIdV2;
  }
  return {
    id: profile.id,
    species: profile.species,
    phase: profile.phase || "custom",
    label: { en: profile.name, id: profile.name },
    ageRange: {
      en: `${profile.ageMin ?? "?"}–${profile.ageMax ?? "?"} ${profile.ageUnit}s`,
      id: `${profile.ageMin ?? "?"}–${profile.ageMax ?? "?"} ${profile.ageUnit === "day" ? "hari" : "minggu"}`,
    },
    constraints,
    sourceRef: profile.source.name || "user-provided",
    sourceDetail: profile.source.limitations || "User-provided profile. Not an independently verified recommendation.",
    version: `${profile.version}.0.0-user`,
    verificationStatus: "unverified",
    notes: { en: profile.notes, id: profile.notes },
    scientific: {
      licenseStatus: "LICENSE_UNRESOLVED",
      sourceUrl: profile.source.url || undefined,
      analyticalMethod: "user-provided profile",
      nutrientDefinitionsV2: definitions,
    },
  };
}

export function profileFromRequirement(source: RequirementProfile, nameSuffix = "copy"): CustomProfile {
  const draft = emptyProfile(`profile-${Date.now().toString(36)}`);
  draft.name = `${source.label.en} (${nameSuffix})`;
  draft.description = source.sourceDetail;
  draft.species = source.species;
  draft.phase = source.phase;
  draft.ageMin = null;
  draft.ageMax = null;
  draft.source = {
    ...draft.source,
    name: source.sourceRef,
    limitations: source.notes.en,
  };
  draft.constraints = (Object.entries(source.constraints) as [NutrientId, NutrientConstraint][]).map(([nutrientId, value], index) => {
    const definitionId = source.scientific?.nutrientDefinitionsV2?.[nutrientId] ?? defaultDefinitionForLegacy(nutrientId);
    const base = emptyConstraint(definitionId, index);
    return {
      ...base,
      id: `constraint-${Date.now().toString(36)}-${index}`,
      nutrientId,
      nutrientIdV2: definitionId,
      min: value.min ?? null,
      max: value.max ?? null,
      target: value.target ?? null,
      sourceRef: source.sourceRef,
    };
  }).filter((constraint) => selectableDefinitionIds().includes(constraint.nutrientIdV2));
  return draft;
}

export function defaultDefinitionForLegacy(nutrientId: NutrientId): NutrientIdV2 {
  return LEGACY_NUTRIENT_MAP[nutrientId].id;
}

export function serializeProfile(profile: CustomProfile): string {
  return JSON.stringify(profile, null, 2);
}

const FORBIDDEN_KEYS = new Set(["__proto__", "prototype", "constructor"]);
const MAX_JSON_BYTES = 1_000_000;

export function parseProfileJson(text: string): CustomProfile {
  if (new TextEncoder().encode(text).length > MAX_JSON_BYTES) throw new Error("Profile JSON is larger than 1 MB.");
  if (/<\s*script|javascript:/i.test(text)) throw new Error("Profile JSON contains script content.");
  let raw: unknown;
  try {
    raw = JSON.parse(text, (key, value) => {
      if (FORBIDDEN_KEYS.has(key)) throw new Error("Profile JSON contains a forbidden object key.");
      return value;
    });
  } catch (error) {
    throw new Error(error instanceof Error ? error.message : "Invalid JSON.");
  }
  if (!raw || typeof raw !== "object" || Array.isArray(raw)) throw new Error("Profile JSON must be an object.");
  const record = raw as Record<string, unknown>;
  if (record.schemaVersion !== PROFILE_SCHEMA_VERSION) throw new Error(`Unsupported profile schema version: ${String(record.schemaVersion)}.`);
  if (!Array.isArray(record.constraints)) throw new Error("Profile constraints must be an array.");
  const draft = emptyProfile(typeof record.id === "string" ? record.id : undefined);
  const parsed: CustomProfile = {
    ...draft,
    name: String(record.name ?? ""),
    description: String(record.description ?? ""),
    species: PROFILE_SPECIES.includes(record.species as CustomProfile["species"]) ? (record.species as CustomProfile["species"]) : draft.species,
    strain: String(record.strain ?? ""),
    purpose: String(record.purpose ?? ""),
    phase: String(record.phase ?? ""),
    ageMin: typeof record.ageMin === "number" ? record.ageMin : null,
    ageMax: typeof record.ageMax === "number" ? record.ageMax : null,
    ageUnit: record.ageUnit === "week" ? "week" : "day",
    notes: String(record.notes ?? ""),
    version: 1,
    createdAt: typeof record.createdAt === "string" ? record.createdAt : draft.createdAt,
    updatedAt: new Date().toISOString(),
    verificationStatus: "USER_PROVIDED",
    licenseStatus: "LICENSE_UNRESOLVED",
    productionEligible: false,
    constraints: record.constraints.slice(0, 200).map((item, index) => {
      const constraint = (item ?? {}) as Record<string, unknown>;
      const nutrientIdV2 = typeof constraint.nutrientIdV2 === "string" ? constraint.nutrientIdV2 : "";
      const legacy = legacyForV2(nutrientIdV2);
      if (!legacy) throw new Error(`Unsupported nutrient identifier: ${nutrientIdV2 || "(missing)"}.`);
      return {
        id: `constraint-import-${index}`,
        nutrientId: legacy,
        nutrientIdV2,
        unit: String(constraint.unit ?? getNutrientV2(nutrientIdV2).canonicalUnit),
        basis: "as_fed" as const,
        min: typeof constraint.min === "number" ? constraint.min : null,
        max: typeof constraint.max === "number" ? constraint.max : null,
        target: typeof constraint.target === "number" ? constraint.target : null,
        hard: constraint.hard !== false,
        weight: typeof constraint.weight === "number" ? constraint.weight : 1,
        sourceRef: String(constraint.sourceRef ?? ""),
        notes: String(constraint.notes ?? ""),
      };
    }),
  };
  if (record.source && typeof record.source === "object") {
    const source = record.source as Record<string, unknown>;
    parsed.source = {
      name: String(source.name ?? ""),
      author: String(source.author ?? ""),
      year: String(source.year ?? ""),
      url: String(source.url ?? ""),
      doi: String(source.doi ?? ""),
      table: String(source.table ?? ""),
      limitations: String(source.limitations ?? ""),
    };
  }
  const validation = validateCustomProfile(parsed);
  if (!validation.valid) throw new Error(validation.errors.join(" "));
  return parsed;
}

export function profileToFormulationInput(profile: CustomProfile, current: FormulationInput): FormulationInput {
  return {
    ...current,
    species: profile.species,
    profileId: profile.id,
    name: current.name.startsWith("New ") ? `New ${profile.name}` : current.name,
    constraints: (Object.keys(NUTRIENT_BY_ID) as NutrientId[]).map((nutrientId) => {
      const constraint = profile.constraints.find((item) => item.nutrientId === nutrientId);
      return {
        nutrientId,
        enabled: Boolean(constraint),
        min: constraint?.min ?? null,
        max: constraint?.max ?? null,
        target: constraint?.target ?? null,
        hard: constraint?.hard ?? true,
        weight: constraint?.weight ?? 1,
      };
    }),
  };
}
