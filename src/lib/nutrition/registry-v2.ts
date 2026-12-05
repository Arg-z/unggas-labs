import type { SpeciesId } from "@/types/calculator";

export type NutrientIdV2 = string;
export type NutrientCategoryV2 =
  | "energy"
  | "proximate"
  | "amino_acid"
  | "phosphorus"
  | "mineral"
  | "fatty_acid"
  | "vitamin"
  | "trace_mineral";
export type NutrientDimensionV2 = "energy" | "mass_fraction" | "mass_concentration";
export type NutrientBasisV2 = "as_fed" | "dry_matter";
export type UnitV2 = "%" | "g/kg" | "mg/kg" | "ug/kg" | "ppm" | "kcal/kg" | "MJ/kg";
export type NutrientSystemV2 =
  | "gross"
  | "digestible"
  | "metabolizable"
  | "ame"
  | "amen"
  | "tme"
  | "tmen"
  | "net"
  | "unspecified"
  | "total"
  | "aid"
  | "sid"
  | "tid"
  | "digestible_unspecified"
  | "available"
  | "nonphytate"
  | "phytate"
  | "sid_p";

export type CompatibilityGroupV2 =
  | "energy"
  | "amino_acid"
  | "phosphorus"
  | "proximate"
  | "mineral"
  | "fatty_acid"
  | "vitamin"
  | "trace_mineral";

export interface NutrientDefinitionV2 {
  id: NutrientIdV2;
  scientificName: string;
  displayName: string;
  category: NutrientCategoryV2;
  dimension: NutrientDimensionV2;
  canonicalUnit: UnitV2;
  basis: NutrientBasisV2;
  definition: string;
  analyticalMethod?: string;
  species: "all" | SpeciesId[];
  compatibilityGroup: CompatibilityGroupV2;
  system: NutrientSystemV2;
  schemaVersion: "2.0.0";
}

const base = (definition: Omit<NutrientDefinitionV2, "schemaVersion">): NutrientDefinitionV2 => ({
  ...definition,
  schemaVersion: "2.0.0",
});

export const ENERGY_NUTRIENTS: NutrientDefinitionV2[] = [
  base({ id: "energy_gross", scientificName: "Gross energy", displayName: "Gross energy", category: "energy", dimension: "energy", canonicalUnit: "kcal/kg", basis: "as_fed", definition: "Total heat of combustion measured by bomb calorimetry.", analyticalMethod: "Bomb calorimetry", species: "all", compatibilityGroup: "energy", system: "gross" }),
  base({ id: "energy_digestible", scientificName: "Digestible energy", displayName: "Digestible energy", category: "energy", dimension: "energy", canonicalUnit: "kcal/kg", basis: "as_fed", definition: "Gross energy minus energy in faeces.", species: "all", compatibilityGroup: "energy", system: "digestible" }),
  base({ id: "energy_metabolizable", scientificName: "Metabolizable energy", displayName: "Metabolizable energy", category: "energy", dimension: "energy", canonicalUnit: "kcal/kg", basis: "as_fed", definition: "Gross energy minus energy in faeces, urine and combustible gases; nitrogen correction must be stated separately.", species: "all", compatibilityGroup: "energy", system: "metabolizable" }),
  base({ id: "energy_me_unspecified", scientificName: "Metabolizable energy, nitrogen correction not specified", displayName: "ME (correction unspecified)", category: "energy", dimension: "energy", canonicalUnit: "kcal/kg", basis: "as_fed", definition: "Metabolizable energy value whose nitrogen-correction basis was not stated by the source. Must not be treated as AMEn.", species: "all", compatibilityGroup: "energy", system: "unspecified" }),
  base({ id: "energy_ame", scientificName: "Apparent metabolizable energy", displayName: "AME", category: "energy", dimension: "energy", canonicalUnit: "kcal/kg", basis: "as_fed", definition: "Apparent metabolizable energy without nitrogen correction.", species: "all", compatibilityGroup: "energy", system: "ame" }),
  base({ id: "energy_amen", scientificName: "Nitrogen-corrected apparent metabolizable energy", displayName: "AMEn", category: "energy", dimension: "energy", canonicalUnit: "kcal/kg", basis: "as_fed", definition: "Apparent metabolizable energy corrected to zero nitrogen retention.", species: "all", compatibilityGroup: "energy", system: "amen" }),
  base({ id: "energy_tme", scientificName: "True metabolizable energy", displayName: "TME", category: "energy", dimension: "energy", canonicalUnit: "kcal/kg", basis: "as_fed", definition: "Metabolizable energy corrected for endogenous energy losses.", species: "all", compatibilityGroup: "energy", system: "tme" }),
  base({ id: "energy_tmen", scientificName: "Nitrogen-corrected true metabolizable energy", displayName: "TMEn", category: "energy", dimension: "energy", canonicalUnit: "kcal/kg", basis: "as_fed", definition: "True metabolizable energy corrected to zero nitrogen retention.", species: "all", compatibilityGroup: "energy", system: "tmen" }),
  base({ id: "energy_net", scientificName: "Net energy", displayName: "Net energy", category: "energy", dimension: "energy", canonicalUnit: "kcal/kg", basis: "as_fed", definition: "Energy retained as protein and lipid after heat increment; not interchangeable with ME.", species: "all", compatibilityGroup: "energy", system: "net" }),
];

const AA_BASES = [
  ["lysine", "Lysine"],
  ["methionine", "Methionine"],
  ["cystine", "Cystine"],
  ["methionine_cystine", "Methionine + cystine"],
  ["threonine", "Threonine"],
  ["tryptophan", "Tryptophan"],
  ["arginine", "Arginine"],
  ["valine", "Valine"],
  ["isoleucine", "Isoleucine"],
  ["leucine", "Leucine"],
  ["histidine", "Histidine"],
  ["phenylalanine", "Phenylalanine"],
  ["glycine", "Glycine"],
  ["serine", "Serine"],
  ["glycine_equivalent", "Glycine equivalent"],
] as const;
const AA_SYSTEMS = [
  ["total", "total amino acid", "Total amino acid after acid hydrolysis; not digestible."],
  ["aid", "apparent ileal digestible", "Apparent ileal digestible amino acid."],
  ["sid", "standardized ileal digestible", "Standardized ileal digestible amino acid; requires the source's SID method."],
  ["tid", "true ileal digestible", "True ileal digestible amino acid."],
  ["digestible_unspecified", "digestible, methodology unspecified", "Digestible amino acid whose assay method was not stated; must not be treated as AID or SID."],
] as const;

export const AMINO_ACID_NUTRIENTS: NutrientDefinitionV2[] = AA_BASES.flatMap(([id, label]) =>
  AA_SYSTEMS.map(([system, systemLabel, definition]) =>
    base({
      id: `${id}_${system}`,
      scientificName: `${label}, ${systemLabel}`,
      displayName: `${label} (${system.toUpperCase().replace("_", " ")})`,
      category: "amino_acid",
      dimension: "mass_fraction",
      canonicalUnit: "g/kg",
      basis: "as_fed",
      definition,
      analyticalMethod: system === "total" ? "Acid hydrolysis / chromatography" : "Ileal digestibility assay as stated by source",
      species: ["broiler", "layer", "native", "quail", "duck"],
      compatibilityGroup: "amino_acid",
      system,
    }),
  ),
);

export const PHOSPHORUS_NUTRIENTS: NutrientDefinitionV2[] = [
  base({ id: "phosphorus_total", scientificName: "Total phosphorus", displayName: "Total P", category: "phosphorus", dimension: "mass_fraction", canonicalUnit: "g/kg", basis: "as_fed", definition: "Total phosphorus after digestion; includes phytate and non-phytate fractions.", analyticalMethod: "Colorimetry after digestion", species: "all", compatibilityGroup: "phosphorus", system: "total" }),
  base({ id: "phosphorus_available", scientificName: "Available phosphorus", displayName: "Available P", category: "phosphorus", dimension: "mass_fraction", canonicalUnit: "g/kg", basis: "as_fed", definition: "Phosphorus available under the classical availability system; not interchangeable with total or non-phytate P.", species: "all", compatibilityGroup: "phosphorus", system: "available" }),
  base({ id: "phosphorus_nonphytate", scientificName: "Non-phytate phosphorus", displayName: "Non-phytate P", category: "phosphorus", dimension: "mass_fraction", canonicalUnit: "g/kg", basis: "as_fed", definition: "Total phosphorus minus phytate phosphorus.", species: "all", compatibilityGroup: "phosphorus", system: "nonphytate" }),
  base({ id: "phosphorus_phytate", scientificName: "Phytate phosphorus", displayName: "Phytate P", category: "phosphorus", dimension: "mass_fraction", canonicalUnit: "g/kg", basis: "as_fed", definition: "Phosphorus bound as phytate.", species: "all", compatibilityGroup: "phosphorus", system: "phytate" }),
  base({ id: "phosphorus_digestible", scientificName: "Digestible phosphorus", displayName: "Digestible P", category: "phosphorus", dimension: "mass_fraction", canonicalUnit: "g/kg", basis: "as_fed", definition: "Digestible phosphorus; methodology must be stated.", species: "all", compatibilityGroup: "phosphorus", system: "digestible" }),
  base({ id: "phosphorus_sid", scientificName: "Standardized ileal digestible phosphorus", displayName: "SID P", category: "phosphorus", dimension: "mass_fraction", canonicalUnit: "g/kg", basis: "as_fed", definition: "Standardized ileal digestible phosphorus.", species: "all", compatibilityGroup: "phosphorus", system: "sid_p" }),
];

export const PROXIMATE_NUTRIENTS: NutrientDefinitionV2[] = [
  base({ id: "dry_matter", scientificName: "Dry matter", displayName: "Dry matter", category: "proximate", dimension: "mass_fraction", canonicalUnit: "g/kg", basis: "as_fed", definition: "Residue after oven drying under the stated method.", analyticalMethod: "Oven drying", species: "all", compatibilityGroup: "proximate", system: "total" }),
  base({ id: "moisture", scientificName: "Moisture", displayName: "Moisture", category: "proximate", dimension: "mass_fraction", canonicalUnit: "g/kg", basis: "as_fed", definition: "Water content by the stated drying method.", analyticalMethod: "Oven drying", species: "all", compatibilityGroup: "proximate", system: "total" }),
  base({ id: "crude_protein", scientificName: "Crude protein", displayName: "Crude protein", category: "proximate", dimension: "mass_fraction", canonicalUnit: "g/kg", basis: "as_fed", definition: "Nitrogen × 6.25; not the sum of individual amino acids.", analyticalMethod: "Kjeldahl nitrogen", species: "all", compatibilityGroup: "proximate", system: "total" }),
  base({ id: "crude_fat", scientificName: "Crude fat", displayName: "Crude fat", category: "proximate", dimension: "mass_fraction", canonicalUnit: "g/kg", basis: "as_fed", definition: "Ether-extractable material by the stated method.", analyticalMethod: "Ether extraction", species: "all", compatibilityGroup: "proximate", system: "total" }),
  base({ id: "ether_extract", scientificName: "Ether extract", displayName: "Ether extract", category: "proximate", dimension: "mass_fraction", canonicalUnit: "g/kg", basis: "as_fed", definition: "Material extracted by diethyl ether; distinct from a broader crude-fat method.", analyticalMethod: "Ether extraction", species: "all", compatibilityGroup: "proximate", system: "total" }),
  base({ id: "crude_fiber", scientificName: "Crude fibre", displayName: "Crude fibre", category: "proximate", dimension: "mass_fraction", canonicalUnit: "g/kg", basis: "as_fed", definition: "Organic residue after acid and alkali digestion.", analyticalMethod: "Weende method", species: "all", compatibilityGroup: "proximate", system: "total" }),
  base({ id: "ash", scientificName: "Ash", displayName: "Ash", category: "proximate", dimension: "mass_fraction", canonicalUnit: "g/kg", basis: "as_fed", definition: "Inorganic residue after incineration.", analyticalMethod: "Muffle furnace", species: "all", compatibilityGroup: "proximate", system: "total" }),
  base({ id: "ndf", scientificName: "Neutral detergent fibre", displayName: "NDF", category: "proximate", dimension: "mass_fraction", canonicalUnit: "g/kg", basis: "as_fed", definition: "Neutral detergent fibre.", analyticalMethod: "Van Soest NDF", species: "all", compatibilityGroup: "proximate", system: "total" }),
  base({ id: "adf", scientificName: "Acid detergent fibre", displayName: "ADF", category: "proximate", dimension: "mass_fraction", canonicalUnit: "g/kg", basis: "as_fed", definition: "Acid detergent fibre.", analyticalMethod: "Van Soest ADF", species: "all", compatibilityGroup: "proximate", system: "total" }),
  base({ id: "starch", scientificName: "Starch", displayName: "Starch", category: "proximate", dimension: "mass_fraction", canonicalUnit: "g/kg", basis: "as_fed", definition: "Starch by the stated method.", analyticalMethod: "Enzymatic or polarimetric", species: "all", compatibilityGroup: "proximate", system: "total" }),
  base({ id: "sugars", scientificName: "Total sugars", displayName: "Sugars", category: "proximate", dimension: "mass_fraction", canonicalUnit: "g/kg", basis: "as_fed", definition: "Total sugars by the stated method.", species: "all", compatibilityGroup: "proximate", system: "total" }),
];

export const MINERAL_NUTRIENTS: NutrientDefinitionV2[] = [
  base({ id: "calcium_total", scientificName: "Total calcium", displayName: "Calcium", category: "mineral", dimension: "mass_fraction", canonicalUnit: "g/kg", basis: "as_fed", definition: "Total calcium; distinct from available or digestible calcium.", species: "all", compatibilityGroup: "mineral", system: "total" }),
  base({ id: "sodium", scientificName: "Sodium", displayName: "Sodium", category: "mineral", dimension: "mass_fraction", canonicalUnit: "g/kg", basis: "as_fed", definition: "Total sodium.", species: "all", compatibilityGroup: "mineral", system: "total" }),
  base({ id: "potassium", scientificName: "Potassium", displayName: "Potassium", category: "mineral", dimension: "mass_fraction", canonicalUnit: "g/kg", basis: "as_fed", definition: "Total potassium.", species: "all", compatibilityGroup: "mineral", system: "total" }),
  base({ id: "chloride", scientificName: "Chloride", displayName: "Chloride", category: "mineral", dimension: "mass_fraction", canonicalUnit: "g/kg", basis: "as_fed", definition: "Total chloride.", species: "all", compatibilityGroup: "mineral", system: "total" }),
  base({ id: "magnesium", scientificName: "Magnesium", displayName: "Magnesium", category: "mineral", dimension: "mass_fraction", canonicalUnit: "g/kg", basis: "as_fed", definition: "Total magnesium.", species: "all", compatibilityGroup: "mineral", system: "total" }),
  base({ id: "linoleic_acid", scientificName: "Linoleic acid", displayName: "Linoleic acid", category: "fatty_acid", dimension: "mass_fraction", canonicalUnit: "g/kg", basis: "as_fed", definition: "C18:2 n-6 fatty acid.", species: "all", compatibilityGroup: "fatty_acid", system: "total" }),
  base({ id: "iron", scientificName: "Iron", displayName: "Iron", category: "trace_mineral", dimension: "mass_concentration", canonicalUnit: "mg/kg", basis: "as_fed", definition: "Total iron.", species: "all", compatibilityGroup: "trace_mineral", system: "total" }),
  base({ id: "zinc", scientificName: "Zinc", displayName: "Zinc", category: "trace_mineral", dimension: "mass_concentration", canonicalUnit: "mg/kg", basis: "as_fed", definition: "Total zinc.", species: "all", compatibilityGroup: "trace_mineral", system: "total" }),
  base({ id: "manganese", scientificName: "Manganese", displayName: "Manganese", category: "trace_mineral", dimension: "mass_concentration", canonicalUnit: "mg/kg", basis: "as_fed", definition: "Total manganese.", species: "all", compatibilityGroup: "trace_mineral", system: "total" }),
  base({ id: "copper", scientificName: "Copper", displayName: "Copper", category: "trace_mineral", dimension: "mass_concentration", canonicalUnit: "mg/kg", basis: "as_fed", definition: "Total copper.", species: "all", compatibilityGroup: "trace_mineral", system: "total" }),
  base({ id: "selenium", scientificName: "Selenium", displayName: "Selenium", category: "trace_mineral", dimension: "mass_concentration", canonicalUnit: "mg/kg", basis: "as_fed", definition: "Total selenium.", species: "all", compatibilityGroup: "trace_mineral", system: "total" }),
];

export const VITAMIN_NUTRIENTS: NutrientDefinitionV2[] = [
  base({ id: "vitamin_a", scientificName: "Vitamin A", displayName: "Vitamin A", category: "vitamin", dimension: "mass_concentration", canonicalUnit: "mg/kg", basis: "as_fed", definition: "Total vitamin A activity expressed on the stated basis.", species: "all", compatibilityGroup: "vitamin", system: "total" }),
  base({ id: "vitamin_d3", scientificName: "Vitamin D3", displayName: "Vitamin D3", category: "vitamin", dimension: "mass_concentration", canonicalUnit: "mg/kg", basis: "as_fed", definition: "Vitamin D3 activity.", species: "all", compatibilityGroup: "vitamin", system: "total" }),
  base({ id: "vitamin_e", scientificName: "Vitamin E", displayName: "Vitamin E", category: "vitamin", dimension: "mass_concentration", canonicalUnit: "mg/kg", basis: "as_fed", definition: "Total vitamin E activity.", species: "all", compatibilityGroup: "vitamin", system: "total" }),
  base({ id: "choline", scientificName: "Choline", displayName: "Choline", category: "vitamin", dimension: "mass_fraction", canonicalUnit: "g/kg", basis: "as_fed", definition: "Total choline.", species: "all", compatibilityGroup: "vitamin", system: "total" }),
];

export const NUTRIENT_REGISTRY_V2: NutrientDefinitionV2[] = [
  ...ENERGY_NUTRIENTS,
  ...AMINO_ACID_NUTRIENTS,
  ...PHOSPHORUS_NUTRIENTS,
  ...PROXIMATE_NUTRIENTS,
  ...MINERAL_NUTRIENTS,
  ...VITAMIN_NUTRIENTS,
];

export const NUTRIENT_BY_ID_V2: Record<string, NutrientDefinitionV2> = Object.fromEntries(
  NUTRIENT_REGISTRY_V2.map((nutrient) => [nutrient.id, nutrient]),
);

export function getNutrientV2(id: string): NutrientDefinitionV2 {
  const nutrient = NUTRIENT_BY_ID_V2[id];
  if (!nutrient) throw new Error(`Unknown Nutrient Registry V2 id: ${id}`);
  return nutrient;
}

export function nutrientSystem(id: string): NutrientSystemV2 {
  return getNutrientV2(id).system;
}
