import type { NutrientDefinition, NutrientId } from "./types";

export const NUTRIENTS: NutrientDefinition[] = [
  { id: "me", label: { en: "Metabolizable energy", id: "Energi metabolis" }, short: "ME", group: "energy", canonicalUnit: "kcal/kg", displayUnit: "kcal/kg", precision: 0 },
  { id: "cp", label: { en: "Crude protein", id: "Protein kasar" }, short: "CP", group: "proximate", canonicalUnit: "g/kg", displayUnit: "%", precision: 2 },
  { id: "fat", label: { en: "Crude fat", id: "Lemak kasar" }, short: "Fat", group: "proximate", canonicalUnit: "g/kg", displayUnit: "%", precision: 2 },
  { id: "cf", label: { en: "Crude fibre", id: "Serat kasar" }, short: "CF", group: "proximate", canonicalUnit: "g/kg", displayUnit: "%", precision: 2 },
  { id: "ca", label: { en: "Calcium", id: "Kalsium" }, short: "Ca", group: "mineral", canonicalUnit: "g/kg", displayUnit: "%", precision: 3 },
  { id: "p", label: { en: "Total phosphorus", id: "Fosfor total" }, short: "P", group: "mineral", canonicalUnit: "g/kg", displayUnit: "%", precision: 3 },
  { id: "avP", label: { en: "Available phosphorus", id: "Fosfor tersedia" }, short: "avP", group: "mineral", canonicalUnit: "g/kg", displayUnit: "%", precision: 3 },
  { id: "na", label: { en: "Sodium", id: "Natrium" }, short: "Na", group: "mineral", canonicalUnit: "g/kg", displayUnit: "%", precision: 3 },
  { id: "cl", label: { en: "Chloride", id: "Klorida" }, short: "Cl", group: "mineral", canonicalUnit: "g/kg", displayUnit: "%", precision: 3 },
  { id: "lys", label: { en: "Lysine", id: "Lisin" }, short: "Lys", group: "aminoAcid", canonicalUnit: "g/kg", displayUnit: "%", precision: 3 },
  { id: "met", label: { en: "Methionine", id: "Metionin" }, short: "Met", group: "aminoAcid", canonicalUnit: "g/kg", displayUnit: "%", precision: 3 },
  { id: "cys", label: { en: "Cystine", id: "Sistin" }, short: "Cys", group: "aminoAcid", canonicalUnit: "g/kg", displayUnit: "%", precision: 3 },
  { id: "mcy", label: { en: "Methionine + cystine", id: "Metionin + sistin" }, short: "M+C", group: "aminoAcid", canonicalUnit: "g/kg", displayUnit: "%", precision: 3 },
  { id: "thr", label: { en: "Threonine", id: "Treonin" }, short: "Thr", group: "aminoAcid", canonicalUnit: "g/kg", displayUnit: "%", precision: 3 },
  { id: "trp", label: { en: "Tryptophan", id: "Triptofan" }, short: "Trp", group: "aminoAcid", canonicalUnit: "g/kg", displayUnit: "%", precision: 3 },
  { id: "arg", label: { en: "Arginine", id: "Arginin" }, short: "Arg", group: "aminoAcid", canonicalUnit: "g/kg", displayUnit: "%", precision: 3 },
  { id: "val", label: { en: "Valine", id: "Valin" }, short: "Val", group: "aminoAcid", canonicalUnit: "g/kg", displayUnit: "%", precision: 3 },
  { id: "ile", label: { en: "Isoleucine", id: "Isoleusin" }, short: "Ile", group: "aminoAcid", canonicalUnit: "g/kg", displayUnit: "%", precision: 3 },
  { id: "leu", label: { en: "Leucine", id: "Leusin" }, short: "Leu", group: "aminoAcid", canonicalUnit: "g/kg", displayUnit: "%", precision: 3 },
  { id: "his", label: { en: "Histidine", id: "Histidin" }, short: "His", group: "aminoAcid", canonicalUnit: "g/kg", displayUnit: "%", precision: 3 },
  { id: "phe", label: { en: "Phenylalanine", id: "Fenilalanin" }, short: "Phe", group: "aminoAcid", canonicalUnit: "g/kg", displayUnit: "%", precision: 3 },
];

export const NUTRIENT_BY_ID = Object.fromEntries(
  NUTRIENTS.map((nutrient) => [nutrient.id, nutrient]),
) as Record<NutrientId, NutrientDefinition>;

export const CORE_CONSTRAINT_NUTRIENTS: NutrientId[] = [
  "me",
  "cp",
  "ca",
  "avP",
  "lys",
  "met",
  "mcy",
  "thr",
  "trp",
  "na",
  "cl",
];

export function nutrientLabel(id: NutrientId, locale: "en" | "id"): string {
  return NUTRIENT_BY_ID[id].label[locale];
}

export function nutrientUnitLabel(id: NutrientId): string {
  return NUTRIENT_BY_ID[id].displayUnit;
}
