import { mkdirSync, readFileSync, writeFileSync } from "node:fs";

const OUT = "research/feed-formulation";
mkdirSync(OUT, { recursive: true });
const inventory = JSON.parse(readFileSync(`${OUT}/dataset-inventory.json`, "utf8"));
const profileVerification = JSON.parse(readFileSync(`${OUT}/profile-verification.json`, "utf8"));
const date = "2026-12-05";

const sources = [
  {
    id: "aviagen-ross-2022",
    title: "Ross Broiler Nutrition Specifications 2022",
    organization: "Aviagen",
    publisher: "Aviagen Group",
    year: 2022,
    type: "breeder nutrition specification",
    url: "https://aviagen.com/assets/Tech_Center/Ross_Broiler/Ross-BroilerNutritionSpecifications2022-EN.pdf",
    access_method: "Firecrawl scrape (markdown), HTTP 200",
    inspected: true,
    energy_definition: "Metabolizable Energy (ME), WPSA assays; nitrogen correction not stated",
    amino_acid_definition: "Standardized Ileal Digestible (SID)",
    phosphorus_definition: "Available phosphorus, classical availability system (reference inorganic source 100%, plant sources 33%)",
    table_identifier: "Age Fed × Energy per kg / DIGESTIBLE AMINO ACIDS / MINERALS tables",
    license_status: "LICENSE_UNRESOLVED",
    license_note: "Public PDF. Copyright © 2022 Aviagen. No explicit redistribution or commercial integration permission reviewed.",
  },
  {
    id: "feedtables-maize",
    title: "Maize — Feed Tables",
    organization: "INRAE, CIRAD, AFZ",
    publisher: "INRAE / CIRAD / AFZ",
    year: 2024,
    type: "reference table",
    url: "https://www.feedtables.com/content/maize",
    access_method: "Firecrawl scrape (markdown), HTTP 200",
    inspected: true,
    energy_definition: "AMEn broiler (kcal/kg); gross energy also present",
    amino_acid_definition: "Total amino acids and ileal standardized poultry rows; selected total values used",
    phosphorus_definition: "Total P and available P broiler",
    table_identifier: "Values table — Averages as fed",
    license_status: "LICENSE_UNRESOLVED",
    license_note: "Terms page contains placeholder lorem ipsum; extraction/redistribution/commercial permission unresolved.",
  },
  {
    id: "feedtables-soybean-meal-48",
    title: "Soybean meal, oil <5%, 48% protein + oil — Feed Tables",
    organization: "INRAE, CIRAD, AFZ",
    publisher: "INRAE / CIRAD / AFZ",
    year: 2024,
    type: "reference table",
    url: "https://www.feedtables.com/content/soybean-meal-oil-5-48-protein-oil",
    access_method: "Firecrawl scrape (markdown), HTTP 200",
    inspected: true,
    energy_definition: "AMEn broiler (kcal/kg); gross energy also present",
    amino_acid_definition: "Total amino acids and ileal standardized poultry rows; selected total values used",
    phosphorus_definition: "Total P and available P broiler",
    table_identifier: "Values table — Averages as fed",
    license_status: "LICENSE_UNRESOLVED",
    license_note: "Terms page contains placeholder lorem ipsum; permission unresolved.",
  },
  ...["limestone", "dicalcium-phosphate-dihydrate", "soybean-oil", "sodium-chloride", "l-lysine-hcl", "dl-methionine"].map((slug) => ({
    id: `feedtables-${slug}`,
    title: `${slug.replaceAll("-", " ")} — Feed Tables`,
    organization: "INRAE, CIRAD, AFZ",
    publisher: "INRAE / CIRAD / AFZ",
    year: 2024,
    type: "reference table",
    url: `https://www.feedtables.com/content/${slug}`,
    access_method: "Firecrawl scrape (markdown), HTTP 200",
    inspected: true,
    energy_definition: slug === "soybean-oil" ? "AMEn broiler" : "No energy value asserted except zero where applicable",
    amino_acid_definition: "Not used as an active amino acid constraint source",
    phosphorus_definition: slug.includes("phosphate") ? "Total P and available P broiler" : "Total P/available P as reported",
    table_identifier: "Values table — Averages as fed",
    license_status: "LICENSE_UNRESOLVED",
    license_note: "Terms page contains placeholder lorem ipsum; permission unresolved.",
  })),
  {
    id: "cobb-500-2022",
    title: "Cobb500 Broiler Performance and Nutrition Supplement 2022",
    organization: "Cobb-Vantress",
    publisher: "Cobb-Vantress",
    year: 2022,
    type: "breeder nutrition specification",
    url: "https://www.cobbgenetics.com/assets/Cobb-Files/2022-Cobb500-Broiler-Performance-Nutrition-Supplement.pdf",
    access_method: "Search result only; not scraped",
    inspected: false,
    energy_definition: "Not inspected",
    amino_acid_definition: "Not inspected",
    phosphorus_definition: "Not inspected",
    table_identifier: null,
    license_status: "LICENSE_UNRESOLVED",
    license_note: "Not assessed; no evidence gathered.",
  },
  {
    id: "hy-line-brown",
    title: "Hy-Line Brown Performance Standards / Management Guide",
    organization: "Hy-Line International",
    publisher: "Hy-Line International",
    year: 2024,
    type: "breeder nutrition specification",
    url: "https://www.hyline.com/filesimages/Hy-Line-Products/Hy-Line-Product-PDFs/Brown/Brown%20Alt/BRN%20ALT%20STD%20ENG.pdf",
    access_method: "Search result only; not scraped",
    inspected: false,
    energy_definition: "Not inspected",
    amino_acid_definition: "Not inspected",
    phosphorus_definition: "Not inspected",
    table_identifier: null,
    license_status: "LICENSE_UNRESOLVED",
    license_note: "Not assessed; no evidence gathered.",
  },
  {
    id: "nrc-poultry-1994",
    title: "Nutrient Requirements of Poultry, 9th revised edition",
    organization: "National Research Council",
    publisher: "National Academy Press",
    year: 1994,
    type: "historical reference book",
    url: null,
    access_method: "Not accessed in this pass",
    inspected: false,
    energy_definition: "Historical ME reference",
    amino_acid_definition: "Historical total amino acid reference",
    phosphorus_definition: "Historical available phosphorus reference",
    table_identifier: null,
    license_status: "REDISTRIBUTION_RESTRICTED",
    license_note: "Copyrighted book; do not redistribute tables.",
  },
];

const sourceManifest = {
  generated_at: new Date().toISOString(),
  source_count: sources.length,
  inspected_source_count: sources.filter((source) => source.inspected).length,
  sources,
  api_status: {
    tavily: "failed 401",
    firecrawl_primary: "failed 402",
    firecrawl_backup_2: "failed 402",
    firecrawl_backup_3: "success 200",
    firecrawl_rate_limits: 2,
  },
  open_data_candidates: [
    {
      id: "zenodo-3674002",
      title: "Proximate Analysis of Selected Commercial Broiler Feeds in Makurdi metropolis",
      url: "https://zenodo.org/records/3674002",
      license: "CC-BY-4.0",
      relevance: "Single-region commercial feed proximate study; no ME, amino acid, mineral matrix or ingredient coefficients",
      decision: "REJECTED_NOT_SUFFICIENT",
    },
    {
      id: "zenodo-8051391",
      title: "Yam peels as potential feed ingredients in poultry diets",
      url: "https://zenodo.org/records/8051391",
      license: "CC-BY-4.0",
      relevance: "Single ingredient study; no complete feed composition matrix",
      decision: "REJECTED_NOT_SUFFICIENT",
    },
    {
      id: "dataverse-search",
      title: "Harvard Dataverse poultry feed composition search",
      url: "https://dataverse.harvard.edu/api/search?q=poultry%20feed%20composition&type=dataset",
      license: null,
      relevance: "No relevant poultry feed composition dataset in the returned results",
      decision: "REJECTED_NOT_RELEVANT",
    },
    {
      id: "figshare-search",
      title: "Figshare poultry feed composition search",
      url: "https://api.figshare.com/v2/articles?search_for=poultry%20feed%20composition",
      license: null,
      relevance: "Returned unrelated records; no usable poultry nutrient matrix",
      decision: "REJECTED_NOT_RELEVANT",
    },
  ],
};

const licenseRegister = {
  generated_at: new Date().toISOString(),
  assessment_date: date,
  sources: sources.map((source) => ({
    source_id: source.id,
    dataset_title: source.title,
    copyright_holder: source.organization,
    publisher: source.publisher,
    source_url: source.url,
    dataset_version: source.year ? String(source.year) : null,
    license_name: source.license_status === "REDISTRIBUTION_RESTRICTED" ? "Proprietary book" : "Unknown / not established",
    license_url: null,
    commercial_use: source.license_status === "LICENSE_UNRESOLVED" ? "UNRESOLVED" : "NOT_GRANTED",
    redistribution: source.license_status === "LICENSE_UNRESOLVED" ? "UNRESOLVED" : "NOT_GRANTED",
    database_extraction_restrictions: "Not established",
    attribution_requirements: "Not established",
    modification_permissions: "Not established",
    license_evidence: source.license_note,
    classification:
      source.license_status === "LICENSE_UNRESOLVED"
        ? "LICENSE_UNRESOLVED"
        : source.license_status === "REDISTRIBUTION_RESTRICTED"
          ? "REDISTRIBUTION_RESTRICTED"
          : "PERMISSION_REQUIRED",
    unresolved_questions: [
      "May the numerical values be extracted into a commercial application?",
      "May the values be redistributed in exported reports?",
      "Is attribution required?",
    ],
  })),
  open_candidates: sourceManifest.open_data_candidates.map((candidate) => ({
    candidate_id: candidate.id,
    title: candidate.title,
    license: candidate.license,
    commercial_use: candidate.license === "CC-BY-4.0" ? "POSSIBLE_WITH_ATTRIBUTION" : "UNRESOLVED",
    redistribution: candidate.license === "CC-BY-4.0" ? "POSSIBLE_WITH_ATTRIBUTION" : "UNRESOLVED",
    decision: candidate.decision,
    reason: candidate.relevance,
  })),
};

const rossMap = {
  me: "energy_me_unspecified",
  cp: "crude_protein",
  ca: "calcium_total",
  avP: "phosphorus_available",
  na: "sodium",
  cl: "chloride",
  lys: "lysine_sid",
  mcy: "methionine_cystine_sid",
  met: "methionine_sid",
  thr: "threonine_sid",
};

const rossRecords = profileVerification.records.map((record) => ({
  record_id: record.record_id,
  profile_id: "ross-308-2022",
  phase: record.phase,
  age_range_days: record.age_range_days,
  nutrient_id_v2: rossMap[record.nutrient_id],
  original_value: record.original_value,
  original_unit: record.original_unit,
  normalized_value: record.normalized_value,
  normalized_unit: record.normalized_unit,
  nutrient_basis: "as_fed",
  scientific_definition:
    record.nutrient_id === "me"
      ? "Metabolizable energy, WPSA assays; nitrogen correction not stated"
      : ["lys", "mcy", "met", "thr"].includes(record.nutrient_id)
        ? "Standardized ileal digestible amino acid (SID)"
        : record.nutrient_id === "avP"
          ? "Available phosphorus, classical availability system"
          : "Total nutrient",
  source_id: "aviagen-ross-2022",
  production_eligible: false,
  license_status: "LICENSE_UNRESOLVED",
  compatibility_note:
    ["lys", "mcy", "met", "thr"].includes(record.nutrient_id)
      ? "Do not mix with legacy total amino acid coefficients."
      : "Definition explicit; license still unresolved.",
}));

const rossProfile = {
  generated_at: new Date().toISOString(),
  profile_id: "ross-308-2022",
  strain: "Ross 308",
  document_version: "2022",
  energy_system: "energy_me_unspecified",
  amino_acid_system: "SID",
  phosphorus_system: "phosphorus_available",
  feeding_assumptions: [
    "corn/wheat-soybean based diets",
    "limestone and monocalcium phosphate as supplemental Ca/P sources",
    "SID amino acid formulation",
  ],
  production_eligible: false,
  blockers: ["Aviagen redistribution/commercial integration permission unresolved", "application uses total amino acid schema; profile uses SID", "energy nitrogen correction not stated"],
  records: rossRecords,
};

writeFileSync(`${OUT}/SOURCE_MANIFEST.json`, `${JSON.stringify(sourceManifest, null, 2)}\n`);
writeFileSync(`${OUT}/LICENSE_REGISTER.json`, `${JSON.stringify(licenseRegister, null, 2)}\n`);
writeFileSync(`${OUT}/ROSS_308_2022_V2_PROFILE.json`, `${JSON.stringify(rossProfile, null, 2)}\n`);

console.log(JSON.stringify({
  sources: sourceManifest.source_count,
  inspected: sourceManifest.inspected_source_count,
  license_records: licenseRegister.sources.length,
  open_candidates: sourceManifest.open_data_candidates.length,
  ross_records: rossRecords.length,
  inventory_records: inventory.summary.total_records,
}, null, 2));
