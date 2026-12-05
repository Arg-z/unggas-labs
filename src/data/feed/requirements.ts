import type { NutrientConstraint, NutrientId, RequirementProfile } from "@/lib/nutrition/types";
import { E2E_PROFILES } from "@/data/feed/e2e-fixtures";

const c = (min?: number, max?: number): NutrientConstraint => ({
  ...(min === undefined ? {} : { min }),
  ...(max === undefined ? {} : { max }),
});

const n = (values: Partial<Record<NutrientId, NutrientConstraint>>) => values;

/**
 * Canonical units: ME kcal/kg; all other values g/kg as-fed.
 * NRC 1994 values are older reference requirements. They are not modern
 * commercial strain recommendations. Native chicken has no single verified
 * profile and is intentionally absent.
 */
export const REQUIREMENT_PROFILES: RequirementProfile[] = [
  {
    id: "broiler-pre-starter",
    species: "broiler",
    phase: "pre-starter",
    label: { en: "Broiler pre-starter (0–10 days)", id: "Broiler pre-starter (0–10 hari)" },
    ageRange: { en: "0–10 days", id: "0–10 hari" },
    constraints: n({ me: c(3000), cp: c(230), ca: c(10), avP: c(4.8), lys: c(13), met: c(5.0), mcy: c(9.5), thr: c(8.6), trp: c(2.2), na: c(2.0), cl: c(2.0) }),
    sourceRef: "nrc-poultry-1994",
    sourceDetail: "NRC 1994 broiler starter requirement, converted to g/kg. Commercial strain targets may be higher or lower.",
    version: "1.0.0-nrc1994",
    verificationStatus: "secondary",
    notes: { en: "NRC 1994 reference profile, not a Ross/Cobb target.", id: "Profil referensi NRC 1994, bukan target Ross/Cobb." },
  },
  {
    id: "broiler-starter",
    species: "broiler",
    phase: "starter",
    label: { en: "Broiler starter (11–21 days)", id: "Broiler starter (11–21 hari)" },
    ageRange: { en: "11–21 days", id: "11–21 hari" },
    constraints: n({ me: c(3050), cp: c(215), ca: c(9.5), avP: c(4.5), lys: c(12), met: c(4.8), mcy: c(9.0), thr: c(8.0), trp: c(2.0), na: c(2.0), cl: c(2.0) }),
    sourceRef: "nrc-poultry-1994",
    sourceDetail: "NRC 1994 broiler grower requirement applied to the starter phase, converted to g/kg.",
    version: "1.0.0-nrc1994",
    verificationStatus: "secondary",
    notes: { en: "Phase boundaries differ between strain guides.", id: "Batas fase berbeda antar panduan strain." },
  },
  {
    id: "broiler-grower",
    species: "broiler",
    phase: "grower",
    label: { en: "Broiler grower (22–35 days)", id: "Broiler grower (22–35 hari)" },
    ageRange: { en: "22–35 days", id: "22–35 hari" },
    constraints: n({ me: c(3100), cp: c(195), ca: c(9.0), avP: c(4.0), lys: c(10.5), met: c(4.2), mcy: c(8.0), thr: c(7.2), trp: c(1.8), na: c(2.0), cl: c(2.0) }),
    sourceRef: "nrc-poultry-1994",
    sourceDetail: "NRC 1994 broiler grower requirement, converted to g/kg.",
    version: "1.0.0-nrc1994",
    verificationStatus: "secondary",
    notes: { en: "Reference values only.", id: "Nilai referensi saja." },
  },
  {
    id: "broiler-finisher",
    species: "broiler",
    phase: "finisher",
    label: { en: "Broiler finisher (36–42 days)", id: "Broiler finisher (36–42 hari)" },
    ageRange: { en: "36–42 days", id: "36–42 hari" },
    constraints: n({ me: c(3150), cp: c(180), ca: c(8.0), avP: c(3.5), lys: c(9.5), met: c(3.8), mcy: c(7.2), thr: c(6.5), trp: c(1.6), na: c(2.0), cl: c(2.0) }),
    sourceRef: "nrc-poultry-1994",
    sourceDetail: "NRC 1994 broiler finisher requirement, converted to g/kg.",
    version: "1.0.0-nrc1994",
    verificationStatus: "secondary",
    notes: { en: "Reference values only.", id: "Nilai referensi saja." },
  },
  {
    id: "layer-chick",
    species: "layer",
    phase: "chick",
    label: { en: "Layer chick (0–6 weeks)", id: "Layer chick (0–6 minggu)" },
    ageRange: { en: "0–6 weeks", id: "0–6 minggu" },
    constraints: n({ me: c(2900), cp: c(180), ca: c(8.0), avP: c(4.0), lys: c(8.5), met: c(3.0), mcy: c(6.0), thr: c(6.8), trp: c(1.7), na: c(1.5), cl: c(1.5) }),
    sourceRef: "nrc-poultry-1994",
    sourceDetail: "NRC 1994 replacement pullet starter requirement, converted to g/kg.",
    version: "1.0.0-nrc1994",
    verificationStatus: "secondary",
    notes: { en: "Reference values only.", id: "Nilai referensi saja." },
  },
  {
    id: "layer-grower",
    species: "layer",
    phase: "grower",
    label: { en: "Layer grower (7–12 weeks)", id: "Layer grower (7–12 minggu)" },
    ageRange: { en: "7–12 weeks", id: "7–12 minggu" },
    constraints: n({ me: c(2850), cp: c(160), ca: c(7.0), avP: c(3.5), lys: c(6.0), met: c(2.5), mcy: c(5.0), thr: c(5.6), trp: c(1.4), na: c(1.5), cl: c(1.5) }),
    sourceRef: "nrc-poultry-1994",
    sourceDetail: "NRC 1994 replacement pullet grower requirement, converted to g/kg.",
    version: "1.0.0-nrc1994",
    verificationStatus: "secondary",
    notes: { en: "Reference values only.", id: "Nilai referensi saja." },
  },
  {
    id: "layer-production",
    species: "layer",
    phase: "production",
    label: { en: "Layer production", id: "Layer produksi" },
    ageRange: { en: "19 weeks onward", id: "19 minggu ke atas" },
    constraints: n({ me: c(2850), cp: c(165), ca: c(38), avP: c(3.5), lys: c(7.5), met: c(3.5), mcy: c(6.5), thr: c(5.8), trp: c(1.6), na: c(1.6), cl: c(1.6) }),
    sourceRef: "nrc-poultry-1994",
    sourceDetail: "NRC 1994 laying hen requirement, converted to g/kg. Calcium is expressed as 3.8%.",
    version: "1.0.0-nrc1994",
    verificationStatus: "secondary",
    notes: { en: "Modern brown-egg strains often use different Ca and amino-acid targets. Check the strain guide.", id: "Strain brown egg modern sering memakai target Ca dan asam amino berbeda. Periksa panduan strain." },
  },
  {
    id: "quail-starter",
    species: "quail",
    phase: "starter",
    label: { en: "Japanese quail starter (0–4 weeks)", id: "Puyuh Jepang starter (0–4 minggu)" },
    ageRange: { en: "0–4 weeks", id: "0–4 minggu" },
    constraints: n({ me: c(2900), cp: c(240), ca: c(8.0), avP: c(3.0), lys: c(13), met: c(5.0), mcy: c(9.0), thr: c(8.0), trp: c(2.2), na: c(1.5), cl: c(1.5) }),
    sourceRef: "nrc-poultry-1994",
    sourceDetail: "NRC 1994 Japanese quail starter requirement, converted to g/kg.",
    version: "1.0.0-nrc1994",
    verificationStatus: "secondary",
    notes: { en: "Quail data are sparse; verify against local research.", id: "Data puyuh terbatas; verifikasi dengan riset lokal." },
  },
  {
    id: "quail-layer",
    species: "quail",
    phase: "layer",
    label: { en: "Japanese quail layer", id: "Puyuh Jepang layer" },
    ageRange: { en: "5 weeks onward", id: "5 minggu ke atas" },
    constraints: n({ me: c(2900), cp: c(200), ca: c(25), avP: c(3.5), lys: c(10), met: c(4.5), mcy: c(8.0), thr: c(6.5), trp: c(1.8), na: c(1.5), cl: c(1.5) }),
    sourceRef: "nrc-poultry-1994",
    sourceDetail: "NRC 1994 Japanese quail breeder/layer requirement, converted to g/kg.",
    version: "1.0.0-nrc1994",
    verificationStatus: "secondary",
    notes: { en: "Reference values only.", id: "Nilai referensi saja." },
  },
  {
    id: "duck-starter",
    species: "duck",
    phase: "starter",
    label: { en: "Duck starter (0–2 weeks)", id: "Itik starter (0–2 minggu)" },
    ageRange: { en: "0–2 weeks", id: "0–2 minggu" },
    constraints: n({ me: c(2900), cp: c(220), ca: c(6.5), avP: c(4.0), lys: c(11), met: c(4.0), mcy: c(7.0), thr: c(7.0), trp: c(2.0), na: c(1.5), cl: c(1.5) }),
    sourceRef: "nrc-poultry-1994",
    sourceDetail: "NRC 1994 duck starter requirement, converted to g/kg.",
    version: "1.0.0-nrc1994",
    verificationStatus: "secondary",
    notes: { en: "Breed differences are large; verify with the relevant guide.", id: "Perbedaan breed besar; verifikasi dengan panduan terkait." },
  },
  {
    id: "duck-grower",
    species: "duck",
    phase: "grower",
    label: { en: "Duck grower (3–6 weeks)", id: "Itik grower (3–6 minggu)" },
    ageRange: { en: "3–6 weeks", id: "3–6 minggu" },
    constraints: n({ me: c(2900), cp: c(180), ca: c(6.0), avP: c(3.5), lys: c(9.0), met: c(3.0), mcy: c(6.0), thr: c(6.0), trp: c(1.7), na: c(1.5), cl: c(1.5) }),
    sourceRef: "nrc-poultry-1994",
    sourceDetail: "NRC 1994 duck grower requirement, converted to g/kg.",
    version: "1.0.0-nrc1994",
    verificationStatus: "secondary",
    notes: { en: "Reference values only.", id: "Nilai referensi saja." },
  },
  {
    id: "duck-layer",
    species: "duck",
    phase: "layer",
    label: { en: "Duck layer", id: "Itik layer" },
    ageRange: { en: "20 weeks onward", id: "20 minggu ke atas" },
    constraints: n({ me: c(2900), cp: c(170), ca: c(27.5), avP: c(3.5), lys: c(9.0), met: c(3.5), mcy: c(6.5), thr: c(5.8), trp: c(1.6), na: c(1.5), cl: c(1.5) }),
    sourceRef: "nrc-poultry-1994",
    sourceDetail: "NRC 1994 duck breeder/layer requirement, converted to g/kg.",
    version: "1.0.0-nrc1994",
    verificationStatus: "secondary",
    notes: { en: "Reference values only.", id: "Nilai referensi saja." },
  },
  ...(process.env.NEXT_PUBLIC_E2E_FIXTURES === "1" ? E2E_PROFILES : []),
];

export const PROFILE_BY_ID = Object.fromEntries(
  REQUIREMENT_PROFILES.map((profile) => [profile.id, profile]),
) as Record<string, RequirementProfile>;

export const SPECIES_OPTIONS = [
  { id: "broiler", label: { en: "Broiler chicken", id: "Ayam broiler" } },
  { id: "layer", label: { en: "Layer chicken", id: "Ayam petelur" } },
  { id: "native", label: { en: "Native chicken", id: "Ayam kampung" } },
  { id: "quail", label: { en: "Japanese quail", id: "Puyuh Jepang" } },
  { id: "duck", label: { en: "Duck", id: "Itik" } },
] as const;

export function profilesForSpecies(species: string): RequirementProfile[] {
  return REQUIREMENT_PROFILES.filter((profile) => profile.species === species);
}
