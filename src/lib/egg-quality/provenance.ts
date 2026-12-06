import {
  REGISTRY_FORMULAS,
  REGISTRY_VERSION,
  type RegistryDerivationClass,
  type RegistryFormulaSpec,
  type RegistryInputSpec,
  type RegistrySpeciesApplicability,
} from "./registry";
import type { DerivedUnit, SpeciesId } from "./schema";

/**
 * Renderable provenance for every implemented formula (A2).
 *
 * A UI or a report must be able to state, from this module alone and without
 * importing an engine: which registry entry produced a number, at which
 * version, from which inputs and canonical units, under which derivation class
 * and status, with which full bibliographic attribution and which limitations.
 *
 * The citations are transcribed from the registry §3 table exactly as printed
 * there; this module adds no reference and no DOI (C3, no-invention rule).
 */

export interface ReferenceCitation {
  readonly id: string;
  readonly citation: string;
  readonly doiOrUrl: string;
  readonly readLevel: string;
  readonly licence: string;
}

export const REFERENCES: Readonly<Record<string, ReferenceCitation>> = {
  "usda-ams-56": {
    id: "usda-ams-56",
    citation: "USDA AMS, United States Standards, Grades, and Weight Classes for Shell Eggs, AMS 56, effective July 20, 2000.",
    doiOrUrl: "https://www.ams.usda.gov/sites/default/files/media/Shell_Egg_Standard%5B1%5D.pdf",
    readLevel: "Full PDF text read",
    licence: "US Government work; public domain (17 U.S.C. §105)",
  },
  "usda-ah75": {
    id: "usda-ah75",
    citation: "USDA AMS, Egg-Grading Manual, Agricultural Handbook No. 75.",
    doiOrUrl: "https://www.ams.usda.gov/sites/default/files/media/Egg%20Grading%20Manual.pdf",
    readLevel: "Full PDF text read",
    licence: "US Government work; public domain",
  },
  "butcher-miles-2012": {
    id: "butcher-miles-2012",
    citation: "Butcher, G.D. & Miles, R.D., Concepts of Eggshell Quality, UF/IFAS (VM69/VM013).",
    doiOrUrl: "https://edis.ifas.ufl.edu/publication/VM013",
    readLevel: "Full page read",
    licence: "Extension publication; cited, not redistributed",
  },
  "samli-2026": {
    id: "samli-2026",
    citation: "Şamlı, M.Ş. & Kırıkçı, K. (2026), Animals 16(18):2819.",
    doiOrUrl: "https://doi.org/10.3390/ani16182819",
    readLevel: "Full text read (EPMC)",
    licence: "CC BY 4.0",
  },
  "wang-2021": {
    id: "wang-2021",
    citation: "Wang, L.C. et al. (2021), Poultry Science 100(3):100965.",
    doiOrUrl: "https://doi.org/10.1016/j.psj.2020.12.062",
    readLevel: "Full text read (EPMC)",
    licence: "CC BY-NC-ND 4.0",
  },
  "boenkum-2026": {
    id: "boenkum-2026",
    citation: "Boonkum, W., Authaida, S., Chankitisakul, V. et al. (2026), Animals 16(20):3201.",
    doiOrUrl: "https://doi.org/10.3390/ani16203201",
    readLevel: "Full text read (EPMC)",
    licence: "CC BY 4.0",
  },
  "konca-2026": {
    id: "konca-2026",
    citation: "Konca, Y. et al. (2026), Poultry Science, 108013.",
    doiOrUrl: "https://doi.org/10.1016/j.psj.2026.108013",
    readLevel: "Full text read (EPMC)",
    licence: "CC BY-NC-ND 4.0",
  },
  "zhang-2026": {
    id: "zhang-2026",
    citation: "Zhang, Y. et al. (2026), Poultry Science 105(12):107688.",
    doiOrUrl: "https://doi.org/10.1016/j.psj.2026.107688",
    readLevel: "Full text read (EPMC)",
    licence: "CC BY-NC-ND 4.0",
  },
  "pashaei-2026": {
    id: "pashaei-2026",
    citation: "Pashaei Jalal, M. et al. (2026), Veterinary Medicine and Science.",
    doiOrUrl: "https://doi.org/10.1002/vms3.71143",
    readLevel: "Full text read (EPMC)",
    licence: "CC BY-NC-ND 4.0",
  },
  "calil-2026": {
    id: "calil-2026",
    citation: "Calil Thomas, A.C. et al. (2026), Poultry Science 105(10):107356.",
    doiOrUrl: "https://doi.org/10.1016/j.psj.2026.107356",
    readLevel: "Full text read (EPMC)",
    licence: "CC BY 4.0",
  },
  "bermudez-2026": {
    id: "bermudez-2026",
    citation: "Bermudez-Aguirre, D., Carter, J. & Juneja, V.K. (2026), Foods 15(16):2850.",
    doiOrUrl: "https://doi.org/10.3390/foods15162850",
    readLevel: "Full text read (EPMC)",
    licence: "CC BY 4.0",
  },
  "wangy-2026": {
    id: "wangy-2026",
    citation: "Wang, Y., Zhang, Z. & Shi, X. (2026), Poultry Science 105:107314.",
    doiOrUrl: "https://doi.org/10.1016/j.psj.2026.107314",
    readLevel: "Full text read (EPMC)",
    licence: "CC BY 4.0",
  },
  "hacisalihoglu-2026": {
    id: "hacisalihoglu-2026",
    citation: "Hacısalioğlu, S. et al. (2026), ACS Omega.",
    doiOrUrl: "https://doi.org/10.1021/acsomega.6c10822",
    readLevel: "Full text read (EPMC)",
    licence: "CC BY 4.0",
  },
  "smartegg-2026": {
    id: "smartegg-2026",
    citation: "Smart Egg Processing in the Digital Food Era, Part I (2026), Foods 15(21):3956.",
    doiOrUrl: "https://doi.org/10.3390/foods15213956",
    readLevel: "Full text read (EPMC)",
    licence: "CC BY 4.0",
  },
  "eisen-1962": {
    id: "eisen-1962",
    citation: "Eisen, E.J., Bohren, B.B. & McKean, H.E. (1962), Poultry Science 41(5):1461–1468.",
    doiOrUrl: "https://doi.org/10.3382/ps.0411461",
    readLevel: "Bibliographic verification only (Crossref; paywalled). Content not read",
    licence: "Cited only; no text redistributed",
  },
  "carter-1975": {
    id: "carter-1975",
    citation: "Carter, T.C. (1975), British Poultry Science 16(5):541–543.",
    doiOrUrl: "https://doi.org/10.1080/00071667508416224",
    readLevel: "Bibliographic verification only (Crossref; paywalled). Content not read",
    licence: "Cited only; no text redistributed",
  },
  "hughes-1984": {
    id: "hughes-1984",
    citation: "Hughes, R.J. (1984), Poultry Science 63(12):2471–2474.",
    doiOrUrl: "https://doi.org/10.3382/ps.0632471",
    readLevel: "Bibliographic verification only (Crossref; paywalled)",
    licence: "Cited only; no text redistributed",
  },
  "thompson-hamilton-1982": {
    id: "thompson-hamilton-1982",
    citation: "Thompson, B.K. & Hamilton, R.M.G. (1982), Poultry Science 61:1599–1605.",
    doiOrUrl: "https://doi.org/10.3382/ps.0611599",
    readLevel: "Bibliographic verification only (Crossref; paywalled)",
    licence: "Cited only; no text redistributed",
  },
  "altuntas-2008": {
    id: "altuntas-2008",
    citation: "Altuntaş, E. & Şekeroğlu, A. (2008), Journal of Food Engineering 85(4):606–612.",
    doiOrUrl: "https://doi.org/10.1016/j.jfoodeng.2007.08.022",
    readLevel: "Bibliographic verification only (Crossref; paywalled)",
    licence: "Cited only; no text redistributed",
  },
  "narushin-2005": {
    id: "narushin-2005",
    citation: "Narushin, V.G. (2005), Poultry Science 84(3):482–484.",
    doiOrUrl: "https://doi.org/10.1093/ps/84.3.482",
    readLevel: "Bibliographic verification only (Crossref; paywalled). Equations NOT read",
    licence: "Cited only; not approved from it",
  },
  "narushin-1997": {
    id: "narushin-1997",
    citation: "Narushin, V.G. (1997), World's Poultry Science Journal 53(2):141–153.",
    doiOrUrl: "https://doi.org/10.1079/wps19970014",
    readLevel: "Bibliographic verification only (Crossref; paywalled)",
    licence: "Cited only; no text redistributed",
  },
  "haugh-1937": {
    id: "haugh-1937",
    citation:
      'Haugh, R.R. (1937), "The Haugh Unit for Measuring Egg Quality", U.S. Egg & Poultry Magazine 43:552–573.',
    doiOrUrl: "No DOI; trade magazine. Bibliographic record as printed in `pashaei-2026`.",
    readLevel: "Bibliographic verification only (1937 trade magazine; not directly readable)",
    licence: "Cited only; no text redistributed",
  },
};

export interface FormulaProvenance {
  readonly registryVersion: string;
  readonly formulaId: string;
  readonly version: string;
  readonly title: string;
  readonly equation: string;
  readonly derivationClass: RegistryDerivationClass;
  readonly status: string;
  readonly outputKind: "numeric" | "class-label";
  readonly outputLabel: string;
  readonly outputUnit: DerivedUnit | null;
  readonly estimateLabelled: boolean;
  readonly inputs: readonly RegistryInputSpec[];
  readonly speciesScope: Readonly<Record<SpeciesId, RegistrySpeciesApplicability>>;
  readonly speciesScopeNotes: Readonly<Partial<Record<SpeciesId, string>>>;
  readonly referenceIds: readonly string[];
  readonly references: readonly ReferenceCitation[];
  readonly prerequisites: readonly string[];
  readonly limitations: readonly string[];
  readonly restriction: string | null;
}

function statusLabel(formula: RegistryFormulaSpec): string {
  if (formula.status === "restricted") return "RESTRICTED";
  return formula.estimateLabelled ? "APPROVED FOR IMPLEMENTATION (estimate-labelled)" : "APPROVED FOR IMPLEMENTATION";
}

function citationFor(referenceId: string): ReferenceCitation {
  const reference = REFERENCES[referenceId];
  if (!reference) {
    // A missing citation is a programming error: the registry must not cite an
    // entry that provenance cannot render. Fail loudly rather than render a gap.
    throw new Error(`No citation is registered for reference id "${referenceId}".`);
  }
  return reference;
}

/** Everything a view needs to render one formula's provenance, or null for an unknown id. */
export function formulaProvenance(formulaId: string): FormulaProvenance | null {
  const formula = REGISTRY_FORMULAS.find((candidate) => candidate.formulaId === formulaId);
  if (!formula) return null;
  return {
    registryVersion: REGISTRY_VERSION,
    formulaId: formula.formulaId,
    version: formula.version,
    title: formula.title,
    equation: formula.equation,
    derivationClass: formula.derivationClass,
    status: statusLabel(formula),
    outputKind: formula.outputKind,
    outputLabel: formula.outputLabel,
    outputUnit: formula.outputUnit,
    estimateLabelled: formula.estimateLabelled,
    inputs: formula.inputs,
    speciesScope: formula.speciesScope,
    speciesScopeNotes: formula.speciesScopeNotes,
    referenceIds: formula.referenceIds,
    references: formula.referenceIds.map(citationFor),
    prerequisites: formula.prerequisites,
    limitations: formula.limitations,
    restriction: formula.restriction,
  };
}

/** All implemented entries' provenance, in registry order. */
export function allFormulaProvenance(): readonly FormulaProvenance[] {
  return REGISTRY_FORMULAS.map((formula) => {
    const provenance = formulaProvenance(formula.formulaId);
    if (!provenance) throw new Error(`Registry entry ${formula.formulaId} has no provenance.`);
    return provenance;
  });
}

/** Species the formula is explicitly validated for, for warning text and UI chips. */
export function validatedSpeciesFor(formulaId: string): readonly SpeciesId[] {
  const formula = REGISTRY_FORMULAS.find((candidate) => candidate.formulaId === formulaId);
  if (!formula) return [];
  return (Object.keys(formula.speciesScope) as SpeciesId[]).filter(
    (species) => formula.speciesScope[species] === "approved",
  );
}
