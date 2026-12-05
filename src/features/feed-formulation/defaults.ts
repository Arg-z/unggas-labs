import type { FormulationInput, Ingredient, RequirementProfile } from "@/lib/nutrition/types";
import { INGREDIENTS } from "@/data/feed/ingredients";
import { PROFILE_BY_ID } from "@/data/feed/requirements";
import { defaultConstraintsForProfile } from "@/lib/optimization/model";

export const DEFAULT_PROFILE_ID = "broiler-starter";

export function createDefaultInput(profileId = DEFAULT_PROFILE_ID): FormulationInput {
  const profile: RequirementProfile | null = PROFILE_BY_ID[profileId] ?? null;
  return {
    name: profile ? `New ${profile.label.en}` : "New formulation",
    species: profile?.species ?? "custom",
    profileId: profile?.id ?? null,
    batchKg: 1000,
    mode: "least-cost",
    selections: INGREDIENTS.map((ingredient) => ({
      ingredientId: ingredient.id,
      enabled: ingredient.category !== "additive",
      pricePerKg: ingredient.pricePerKg,
      minPct: ingredient.minInclusionPct,
      maxPct: ingredient.maxInclusionPct,
      fixedPct: null,
      stockKg: null,
    })),
    constraints: defaultConstraintsForProfile(profile),
    manualPct: Object.fromEntries(INGREDIENTS.map((ingredient) => [ingredient.id, 0])),
  };
}

export function applyProfile(input: FormulationInput, profileId: string): FormulationInput {
  const profile = PROFILE_BY_ID[profileId];
  if (!profile) return input;
  return {
    ...input,
    species: profile.species,
    profileId: profile.id,
    name: input.name.startsWith("New ") ? `New ${profile.label.en}` : input.name,
    constraints: defaultConstraintsForProfile(profile),
  };
}

export function customIngredientTemplate(): Ingredient {
  return {
    id: `custom-${Date.now().toString(36)}`,
    name: { en: "Custom ingredient", id: "Bahan pakan kustom" },
    category: "energy",
    nutrients: { me: null, cp: null, ca: null, avP: null, lys: null, met: null, mcy: null, thr: null, trp: null, na: null, cl: null },
    pricePerKg: 0,
    currency: "IDR",
    priceAsOf: null,
    minInclusionPct: 0,
    maxInclusionPct: 100,
    sourceRef: "local-user",
    sourceDetail: "User-provided laboratory or supplier data.",
    dataQuality: "user",
    verificationStatus: "unverified",
    lastVerified: null,
    datasetVersion: "local-1",
    official: false,
  };
}
