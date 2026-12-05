import type { Ingredient, RequirementProfile } from "@/lib/nutrition/types";

/**
 * Build-time-only engineering fixtures. They are injected only when
 * NEXT_PUBLIC_E2E_FIXTURES === "1"; production builds do not enable this flag.
 * These records are synthetic and must never be published as feed composition data.
 */
const meta = {
  licenseStatus: "OPEN_COMMERCIAL" as const,
  sourceId: "e2e-synthetic",
  sourceUrl: "https://example.invalid/e2e-synthetic",
  analyticalMethod: "synthetic engineering fixture",
};

const nutrients = {
  me: 3000,
  cp: 200,
  fat: 30,
  cf: 20,
  ca: 5,
  p: 3,
  avP: 4,
  na: 1,
  cl: 1,
  lys: 12,
  met: 5,
  cys: 4,
  mcy: 9,
  thr: 8,
  trp: 2,
  arg: 11,
  val: 9,
  ile: 7,
  leu: 13,
  his: 4,
  phe: 8,
};

function ingredient(id: string, extra: Partial<Ingredient> = {}): Ingredient {
  return {
    id,
    name: { en: id, id: `${id} (sintetis)` },
    category: "additive",
    nutrients: { ...nutrients },
    pricePerKg: 1,
    currency: "IDR",
    priceAsOf: null,
    minInclusionPct: 0,
    maxInclusionPct: 100,
    sourceRef: "local-user",
    sourceDetail: "Synthetic E2E fixture. Not feed composition data.",
    dataQuality: "published",
    verificationStatus: "verified",
    lastVerified: "2026-12-05",
    datasetVersion: "e2e-synthetic",
    official: false,
    scientific: { ...meta },
    ...extra,
  };
}

export const E2E_INGREDIENTS: Ingredient[] = [
  ingredient("e2e-total-lys"),
  ingredient("e2e-aid-lys", { scientific: { ...meta, nutrientDefinitionsV2: { lys: "lysine_aid" } } }),
  ingredient("e2e-unspecified-lys", { scientific: { ...meta, nutrientDefinitionsV2: { lys: "lysine_digestible_unspecified" } } }),
  ingredient("e2e-sid-lys", { scientific: { ...meta, nutrientDefinitionsV2: { lys: "lysine_sid" } } }),
  ingredient("e2e-generic-me"),
  ingredient("e2e-amen", { scientific: { ...meta, nutrientDefinitionsV2: { me: "energy_amen" } } }),
  ingredient("e2e-total-p", { scientific: { ...meta, nutrientDefinitionsV2: { avP: "phosphorus_total" } } }),
  ingredient("e2e-missing-lys", { nutrients: { ...nutrients, lys: null } }),
  ingredient("e2e-dry-no-dm", {
    nutrients: { ...nutrients, me: 3400 },
    scientific: { ...meta, nutrientDefinitionsV2: { me: "energy_amen" }, nutrientBasesV2: { me: "dry_matter" } },
  }),
];

function profile(id: string, label: string, definitions: Record<string, string>, constraint: RequirementProfile["constraints"]): RequirementProfile {
  return {
    id,
    species: "broiler",
    phase: "e2e",
    label: { en: label, id: label },
    ageRange: { en: "synthetic", id: "sintetis" },
    constraints: constraint,
    sourceRef: "e2e-synthetic",
    sourceDetail: "Synthetic engineering fixture. Not a commercial recommendation.",
    version: "e2e-synthetic",
    verificationStatus: "verified",
    notes: { en: "Synthetic E2E fixture.", id: "Fixture E2E sintetis." },
    scientific: { ...meta, nutrientDefinitionsV2: definitions },
  };
}

export const E2E_PROFILES: RequirementProfile[] = [
  profile("e2e-sid-requirement", "E2E SID lysine requirement", { lys: "lysine_sid" }, { lys: { min: 10 } }),
  profile("e2e-amen-requirement", "E2E AMEn requirement", { me: "energy_amen" }, { me: { min: 2800 } }),
];
