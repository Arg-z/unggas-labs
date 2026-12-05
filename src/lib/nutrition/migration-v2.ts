import type { Ingredient, NutrientId, RequirementProfile } from "./types";
import type { NutrientIdV2, UnitV2 } from "./registry-v2";
import { getNutrientV2 } from "./registry-v2";

export const CURRENT_SCHEMA_VERSION = "2.0.0" as const;

/** Idempotent workflow migration stamp. Values, provenance and results are never rewritten. */
export function stampLegacyWorkflow<T extends { schemaVersion?: string }>(
  record: T,
): { record: T; migrated: boolean } {
  if (record.schemaVersion === CURRENT_SCHEMA_VERSION) return { record, migrated: false };
  return { record: { ...record, schemaVersion: CURRENT_SCHEMA_VERSION }, migrated: true };
}

export type LegacyMigrationStatus = "MAPPED" | "AMBIGUOUS" | "UNMAPPED";

export interface LegacyNutrientMigration {
  recordId: string;
  ownerType: "ingredient" | "profile";
  ownerId: string;
  ownerName: string;
  legacyNutrientId: NutrientId;
  legacyValue: number | null;
  legacyMin?: number | null;
  legacyMax?: number | null;
  legacyTarget?: number | null;
  legacyUnit: UnitV2;
  legacyBasis: "as_fed";
  legacySourceRef: string;
  nutrientIdV2: NutrientIdV2 | null;
  normalizedUnit: UnitV2 | null;
  scientificDefinition: string | null;
  migrationStatus: LegacyMigrationStatus;
  productionEligible: false;
  reason: string;
  schemaVersion: "2.0.0";
}

export interface NutrientSchemaMigration {
  generatedAt: string;
  schemaVersion: "2.0.0";
  summary: {
    totalRecords: number;
    ingredientRecords: number;
    profileRecords: number;
    mapped: number;
    ambiguous: number;
    unmapped: number;
    requiresSourceReview: number;
    requiresConversionData: number;
    productionEligible: number;
  };
  records: LegacyNutrientMigration[];
}

export const LEGACY_NUTRIENT_MAP: Record<NutrientId, { id: NutrientIdV2; status: "MAPPED" | "AMBIGUOUS"; reason: string }> = {
  me: { id: "energy_me_unspecified", status: "AMBIGUOUS", reason: "Legacy ME field does not state nitrogen correction; not AMEn." },
  cp: { id: "crude_protein", status: "MAPPED", reason: "Legacy crude protein maps to Kjeldahl crude protein." },
  fat: { id: "crude_fat", status: "MAPPED", reason: "Legacy crude fat; analytical method not recorded." },
  cf: { id: "crude_fiber", status: "MAPPED", reason: "Legacy crude fibre maps to Weende crude fibre." },
  ca: { id: "calcium_total", status: "MAPPED", reason: "Legacy calcium is total calcium." },
  p: { id: "phosphorus_total", status: "MAPPED", reason: "Legacy P maps to total phosphorus, not available P." },
  avP: { id: "phosphorus_available", status: "MAPPED", reason: "Legacy avP maps to available phosphorus; methodology not recorded." },
  na: { id: "sodium", status: "MAPPED", reason: "Legacy sodium maps to total sodium." },
  cl: { id: "chloride", status: "MAPPED", reason: "Legacy chloride maps to total chloride." },
  lys: { id: "lysine_total", status: "MAPPED", reason: "Legacy lysine is total amino acid; not AID or SID." },
  met: { id: "methionine_total", status: "MAPPED", reason: "Legacy methionine is total amino acid." },
  cys: { id: "cystine_total", status: "MAPPED", reason: "Legacy cystine is total amino acid." },
  mcy: { id: "methionine_cystine_total", status: "MAPPED", reason: "Legacy M+C is total methionine plus cystine." },
  thr: { id: "threonine_total", status: "MAPPED", reason: "Legacy threonine is total amino acid." },
  trp: { id: "tryptophan_total", status: "MAPPED", reason: "Legacy tryptophan is total amino acid." },
  arg: { id: "arginine_total", status: "MAPPED", reason: "Legacy arginine is total amino acid." },
  val: { id: "valine_total", status: "MAPPED", reason: "Legacy valine is total amino acid." },
  ile: { id: "isoleucine_total", status: "MAPPED", reason: "Legacy isoleucine is total amino acid." },
  leu: { id: "leucine_total", status: "MAPPED", reason: "Legacy leucine is total amino acid." },
  his: { id: "histidine_total", status: "MAPPED", reason: "Legacy histidine is total amino acid." },
  phe: { id: "phenylalanine_total", status: "MAPPED", reason: "Legacy phenylalanine is total amino acid." },
};

function legacyUnit(id: NutrientId): UnitV2 {
  return id === "me" ? "kcal/kg" : "g/kg";
}

export function migrateNutrientRecord(
  ownerType: "ingredient" | "profile",
  ownerId: string,
  ownerName: string,
  sourceRef: string,
  nutrientId: NutrientId,
  value: number | null,
  extra: { min?: number | null; max?: number | null; target?: number | null } = {},
): LegacyNutrientMigration {
  const mapping = LEGACY_NUTRIENT_MAP[nutrientId];
  const definition = mapping ? getNutrientV2(mapping.id) : null;
  return {
    recordId: `${ownerType}:${ownerId}:${nutrientId}`,
    ownerType,
    ownerId,
    ownerName,
    legacyNutrientId: nutrientId,
    legacyValue: value,
    legacyMin: extra.min,
    legacyMax: extra.max,
    legacyTarget: extra.target,
    legacyUnit: legacyUnit(nutrientId),
    legacyBasis: "as_fed",
    legacySourceRef: sourceRef,
    nutrientIdV2: mapping?.id ?? null,
    normalizedUnit: definition?.canonicalUnit ?? null,
    scientificDefinition: definition?.definition ?? null,
    migrationStatus: mapping?.status ?? "UNMAPPED",
    productionEligible: false,
    reason:
      mapping?.reason ??
      "No V2 mapping. Preserve the original value and request source review; do not guess a definition.",
    schemaVersion: "2.0.0",
  };
}

export function migrateLegacyDataset(
  ingredients: Ingredient[],
  profiles: RequirementProfile[],
): NutrientSchemaMigration {
  const records: LegacyNutrientMigration[] = [];
  for (const ingredient of ingredients) {
    for (const [nutrientId, value] of Object.entries(ingredient.nutrients) as [NutrientId, number | null][]) {
      records.push(
        migrateNutrientRecord(
          "ingredient",
          ingredient.id,
          ingredient.name.en,
          ingredient.sourceRef,
          nutrientId,
          value,
        ),
      );
    }
  }
  for (const profile of profiles) {
    for (const [nutrientId, constraint] of Object.entries(profile.constraints) as [
      NutrientId,
      { min?: number; max?: number; target?: number },
    ][]) {
      records.push(
        migrateNutrientRecord(
          "profile",
          profile.id,
          profile.label.en,
          profile.sourceRef,
          nutrientId,
          constraint.target ?? constraint.min ?? constraint.max ?? null,
          { min: constraint.min ?? null, max: constraint.max ?? null, target: constraint.target ?? null },
        ),
      );
    }
  }
  const mapped = records.filter((record) => record.migrationStatus === "MAPPED").length;
  const ambiguous = records.filter((record) => record.migrationStatus === "AMBIGUOUS").length;
  const unmapped = records.filter((record) => record.migrationStatus === "UNMAPPED").length;
  return {
    generatedAt: new Date().toISOString(),
    schemaVersion: "2.0.0",
    summary: {
      totalRecords: records.length,
      ingredientRecords: records.filter((record) => record.ownerType === "ingredient").length,
      profileRecords: records.filter((record) => record.ownerType === "profile").length,
      mapped,
      ambiguous,
      unmapped,
      requiresSourceReview: records.length,
      requiresConversionData: 0,
      productionEligible: 0,
    },
    records,
  };
}
