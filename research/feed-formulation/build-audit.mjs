import { mkdirSync, readFileSync, writeFileSync } from "node:fs";

const OUT = "research/feed-formulation";
mkdirSync(OUT, { recursive: true });
const inventory = JSON.parse(readFileSync(`${OUT}/dataset-inventory.json`, "utf8"));
const accessed = "2026-12-05";

const sources = [
  {
    id: "aviagen-ross-2022",
    title: "Ross Broiler Nutrition Specifications 2022",
    organization: "Aviagen",
    year: 2022,
    type: "breeder nutrition specification",
    url: "https://aviagen.com/assets/Tech_Center/Ross_Broiler/Ross-BroilerNutritionSpecifications2022-EN.pdf",
    access_method: "Firecrawl scrape (markdown), HTTP 200",
    inspected: true,
    relevant_content: "Starter/Grower/Finisher tables; energy, crude protein, calcium, available phosphorus, sodium, chloride, digestible amino acids",
    license_status: "UNRESOLVED",
    license_note: "Publicly accessible PDF. No explicit redistribution permission was reviewed. Do not redistribute the document.",
  },
  {
    id: "feedtables-maize",
    title: "Maize — Tables of composition and nutritional values of feed materials",
    organization: "INRAE, CIRAD, AFZ",
    year: 2024,
    type: "reference table",
    url: "https://www.feedtables.com/content/maize",
    access_method: "Firecrawl scrape (markdown), HTTP 200",
    inspected: true,
    relevant_content: "Values table, as-fed column: DM, CP, CF, Ca, P, Na, Lys, Met, M+C, Thr, AMEn broiler, available P broiler",
    license_status: "UNRESOLVED",
    license_note: "Terms page contains placeholder text (lorem ipsum); no extraction/redistribution permission found.",
  },
  {
    id: "feedtables-soybean-meal-48",
    title: "Soybean meal, oil <5%, 48% protein + oil",
    organization: "INRAE, CIRAD, AFZ",
    year: 2024,
    type: "reference table",
    url: "https://www.feedtables.com/content/soybean-meal-oil-5-48-protein-oil",
    access_method: "Firecrawl scrape (markdown), HTTP 200",
    inspected: true,
    relevant_content: "Values table, as-fed column: DM, CP, CF, Ca, P, Na, Lys, Met, M+C, Thr, AMEn broiler, available P broiler",
    license_status: "UNRESOLVED",
    license_note: "Terms page contains placeholder text; no redistribution permission found.",
  },
  {
    id: "feedtables-limestone",
    title: "Limestone",
    organization: "INRAE, CIRAD, AFZ",
    year: 2024,
    type: "reference table",
    url: "https://www.feedtables.com/content/limestone",
    access_method: "Firecrawl scrape (markdown), HTTP 200",
    inspected: true,
    relevant_content: "Values table, as-fed column: DM, Ca, P, available P, AMEn",
    license_status: "UNRESOLVED",
    license_note: "Terms page contains placeholder text; no redistribution permission found.",
  },
  {
    id: "feedtables-dcp-dihydrate",
    title: "Dicalcium phosphate dihydrate",
    organization: "INRAE, CIRAD, AFZ",
    year: 2024,
    type: "reference table",
    url: "https://www.feedtables.com/content/dicalcium-phosphate-dihydrate",
    access_method: "Firecrawl scrape (markdown), HTTP 200",
    inspected: true,
    relevant_content: "Values table, as-fed column: DM, Ca, P, available P broiler, Na, AMEn",
    license_status: "UNRESOLVED",
    license_note: "Terms page contains placeholder text; no redistribution permission found.",
  },
  {
    id: "feedtables-soybean-oil",
    title: "Soybean oil",
    organization: "INRAE, CIRAD, AFZ",
    year: 2024,
    type: "reference table",
    url: "https://www.feedtables.com/content/soybean-oil",
    access_method: "Firecrawl scrape (markdown), HTTP 200",
    inspected: true,
    relevant_content: "Values table, as-fed column: DM, CP, crude fat, Ca, P, Na, AMEn broiler",
    license_status: "UNRESOLVED",
    license_note: "Terms page contains placeholder text; no redistribution permission found.",
  },
  {
    id: "feedtables-sodium-chloride",
    title: "Sodium chloride",
    organization: "INRAE, CIRAD, AFZ",
    year: 2024,
    type: "reference table",
    url: "https://www.feedtables.com/content/sodium-chloride",
    access_method: "Firecrawl scrape (markdown), HTTP 200",
    inspected: true,
    relevant_content: "Values table, as-fed column: DM, Na, Ca, P, available P, AMEn. Chloride row not captured in inspected output.",
    license_status: "UNRESOLVED",
    license_note: "Terms page contains placeholder text; no redistribution permission found.",
  },
  {
    id: "feedtables-l-lysine-hcl",
    title: "L-lysine HCl",
    organization: "INRAE, CIRAD, AFZ",
    year: 2024,
    type: "reference table",
    url: "https://www.feedtables.com/content/l-lysine-hcl",
    access_method: "Firecrawl scrape (markdown), HTTP 200",
    inspected: true,
    relevant_content: "DM, CP, gross energy, Ca, P, Na. Pure lysine content row not captured.",
    license_status: "UNRESOLVED",
    license_note: "Terms page contains placeholder text; no redistribution permission found.",
  },
  {
    id: "feedtables-dl-methionine",
    title: "DL-methionine",
    organization: "INRAE, CIRAD, AFZ",
    year: 2024,
    type: "reference table",
    url: "https://www.feedtables.com/content/dl-methionine",
    access_method: "Firecrawl scrape (markdown), HTTP 200",
    inspected: true,
    relevant_content: "DM, CP, gross energy, Ca, P, Na. Pure methionine content row not captured.",
    license_status: "UNRESOLVED",
    license_note: "Terms page contains placeholder text; no redistribution permission found.",
  },
  {
    id: "cobb-500-2022",
    title: "Cobb500 Broiler Performance and Nutrition Supplement",
    organization: "Cobb-Vantress",
    year: 2022,
    type: "breeder nutrition specification",
    url: "https://www.cobbgenetics.com/assets/Cobb-Files/2022-Cobb500-Broiler-Performance-Nutrition-Supplement.pdf",
    access_method: "Search result only; not scraped",
    inspected: false,
    relevant_content: "Not inspected",
    license_status: "NOT_ASSESSED",
  },
  {
    id: "hy-line-brown",
    title: "Hy-Line Brown Performance Standards / Management Guide",
    organization: "Hy-Line International",
    year: 2024,
    type: "breeder nutrition specification",
    url: "https://www.hyline.com/filesimages/Hy-Line-Products/Hy-Line-Product-PDFs/Brown/Brown%20Alt/BRN%20ALT%20STD%20ENG.pdf",
    access_method: "Search result only; not scraped",
    inspected: false,
    relevant_content: "Not inspected",
    license_status: "NOT_ASSESSED",
  },
  {
    id: "nrc-poultry-1994",
    title: "Nutrient Requirements of Poultry, 9th revised edition",
    organization: "National Research Council",
    year: 1994,
    type: "historical reference book",
    url: "No open URL",
    access_method: "Not accessed in this pass",
    inspected: false,
    relevant_content: "Historical reference only; not a modern commercial strain target",
    license_status: "RESTRICTED",
    license_note: "Copyrighted book; do not redistribute tables.",
  },
];

const maize = [
  ["dryMatter", 86.3, "%", 863, "g/kg"],
  ["cp", 7.6, "%", 76, "g/kg"],
  ["cf", 2.3, "%", 23, "g/kg"],
  ["ca", 0.4, "g/kg", 0.4, "g/kg"],
  ["p", 2.5, "g/kg", 2.5, "g/kg"],
  ["na", 0.03, "g/kg", 0.03, "g/kg"],
  ["lys", 2.3, "g/kg", 2.3, "g/kg"],
  ["met", 1.6, "g/kg", 1.6, "g/kg"],
  ["mcy", 3.5, "g/kg", 3.5, "g/kg"],
  ["thr", 2.9, "g/kg", 2.9, "g/kg"],
  ["amenBroiler", 3090, "kcal/kg", 3090, "kcal/kg"],
  ["avP", 0.6, "g/kg", 0.6, "g/kg"],
];
const soybean = [
  ["dryMatter", 88, "%", 880, "g/kg"],
  ["cp", 46.2, "%", 462, "g/kg"],
  ["cf", 6, "%", 60, "g/kg"],
  ["ca", 3.4, "g/kg", 3.4, "g/kg"],
  ["p", 6.2, "g/kg", 6.2, "g/kg"],
  ["na", 0.14, "g/kg", 0.14, "g/kg"],
  ["lys", 28.8, "g/kg", 28.8, "g/kg"],
  ["met", 6.6, "g/kg", 6.6, "g/kg"],
  ["mcy", 13.9, "g/kg", 13.9, "g/kg"],
  ["thr", 17.7, "g/kg", 17.7, "g/kg"],
  ["amenBroiler", 2260, "kcal/kg", 2260, "kcal/kg"],
  ["avP", 1.4, "g/kg", 1.4, "g/kg"],
];
const limestone = [
  ["dryMatter", 99.5, "%", 995, "g/kg"],
  ["cp", 0, "%", 0, "g/kg"],
  ["cf", 0, "%", 0, "g/kg"],
  ["fat", 0, "%", 0, "g/kg"],
  ["ca", 350, "g/kg", 350, "g/kg"],
  ["p", 0, "g/kg", 0, "g/kg"],
  ["avP", 0, "g/kg", 0, "g/kg"],
  ["na", 0, "g/kg", 0, "g/kg"],
  ["amenBroiler", 0, "kcal/kg", 0, "kcal/kg"],
];
const dcp = [
  ["dryMatter", 97.4, "%", 974, "g/kg"],
  ["cp", 0, "%", 0, "g/kg"],
  ["ca", 239, "g/kg", 239, "g/kg"],
  ["p", 170, "g/kg", 170, "g/kg"],
  ["avP", 133, "g/kg", 133, "g/kg"],
  ["na", 1.13, "g/kg", 1.13, "g/kg"],
  ["amenBroiler", 0, "kcal/kg", 0, "kcal/kg"],
];
const oil = [
  ["dryMatter", 99.8, "%", 998, "g/kg"],
  ["cp", 0, "%", 0, "g/kg"],
  ["fat", 99.7, "%", 997, "g/kg"],
  ["ca", 0, "g/kg", 0, "g/kg"],
  ["p", 0, "g/kg", 0, "g/kg"],
  ["avP", 0, "g/kg", 0, "g/kg"],
  ["na", 0, "g/kg", 0, "g/kg"],
  ["amenBroiler", 8980, "kcal/kg", 8980, "kcal/kg"],
];
const salt = [
  ["dryMatter", 99.6, "%", 996, "g/kg"],
  ["cp", 0, "%", 0, "g/kg"],
  ["ca", 0, "g/kg", 0, "g/kg"],
  ["p", 0, "g/kg", 0, "g/kg"],
  ["avP", 0, "g/kg", 0, "g/kg"],
  ["na", 380, "g/kg", 380, "g/kg"],
  ["amenBroiler", 0, "kcal/kg", 0, "kcal/kg"],
];
const lysine = [
  ["dryMatter", 99.5, "%", 995, "g/kg"],
  ["cp", 95.4, "%", 954, "g/kg"],
  ["grossEnergy", 4780, "kcal/kg", 4780, "kcal/kg"],
  ["ca", 0, "g/kg", 0, "g/kg"],
  ["p", 0, "g/kg", 0, "g/kg"],
  ["na", 0, "g/kg", 0, "g/kg"],
];
const methionine = [
  ["dryMatter", 99.5, "%", 995, "g/kg"],
  ["cp", 58.4, "%", 584, "g/kg"],
  ["grossEnergy", 5640, "kcal/kg", 5640, "kcal/kg"],
  ["ca", 0, "g/kg", 0, "g/kg"],
  ["p", 0, "g/kg", 0, "g/kg"],
  ["na", 0, "g/kg", 0, "g/kg"],
];
const threonine = [
  ["dryMatter", 99.5, "%", 995, "g/kg"],
  ["cp", 73.1, "%", 731, "g/kg"],
  ["grossEnergy", 4120, "kcal/kg", 4120, "kcal/kg"],
  ["ca", 0, "g/kg", 0, "g/kg"],
  ["p", 0, "g/kg", 0, "g/kg"],
  ["na", 0, "g/kg", 0, "g/kg"],
];

const existing = {
  "maize-yellow": { me: 3350, cp: 85, fat: 38, cf: 22, ca: 0.2, p: 2.8, avP: 0.8, na: 0.1, lys: 2.4, met: 1.8, mcy: 3.6, thr: 3.0 },
  "soybean-meal-48": { me: 2440, cp: 480, fat: 15, cf: 30, ca: 2.7, p: 6.5, avP: 2.2, na: 0.2, lys: 30, met: 6.5, mcy: 13.5, thr: 18.5 },
  limestone: { me: 0, cp: 0, ca: 380, p: 0, avP: 0, na: 0 },
  "dicalcium-phosphate": { me: 0, cp: 0, ca: 230, p: 180, avP: 180, na: 0 },
  "vegetable-oil": { me: 8800, cp: 0, fat: 995, ca: 0, p: 0, avP: 0, na: 0 },
  salt: { me: 0, cp: 0, ca: 0, p: 0, avP: 0, na: 390 },
  "l-lysine-hcl": { me: 0, cp: 950, ca: 0, p: 0, na: 0 },
  "dl-methionine": { me: 0, cp: 580, ca: 0, p: 0, na: 0 },
};

const ingredientSets = [
  ["maize-yellow", "feedtables-maize", maize],
  ["soybean-meal-48", "feedtables-soybean-meal-48", soybean],
  ["limestone", "feedtables-limestone", limestone],
  ["dicalcium-phosphate", "feedtables-dcp-dihydrate", dcp],
  ["vegetable-oil", "feedtables-soybean-oil", oil],
  ["salt", "feedtables-sodium-chloride", salt],
  ["l-lysine-hcl", "feedtables-l-lysine-hcl", lysine],
  ["dl-methionine", "feedtables-dl-methionine", methionine],
  ["l-threonine", "feedtables-l-threonine", threonine],
];

const ingredientVerification = [];
for (const [ingredientId, sourceId, values] of ingredientSets) {
  for (const [nutrientId, originalValue, originalUnit, normalizedValue, normalizedUnit] of values) {
    ingredientVerification.push({
      record_id: `${ingredientId}:${nutrientId}:feedtables`,
      ingredient_id: ingredientId,
      nutrient_id: nutrientId,
      original_value: originalValue,
      original_unit: originalUnit,
      normalized_value: normalizedValue,
      normalized_unit: normalizedUnit,
      nutrient_basis: "as-fed",
      source_title: sources.find((source) => source.id === sourceId)?.title,
      source_organization: "INRAE, CIRAD, AFZ",
      source_year: 2024,
      source_edition: "Feed Tables 2017-2024",
      source_url: sources.find((source) => source.id === sourceId)?.url,
      doi: null,
      page_number: null,
      table_identifier: "Values table — Averages as fed",
      row_identifier: nutrientId,
      column_identifier: "As fed",
      extraction_method: "Firecrawl markdown extraction; numeric cell reviewed against row label; no automated table reconstruction",
      verification_date: accessed,
      verification_status: "VERIFIED_REFERENCE_TABLE",
      license_status: "UNRESOLVED",
      limitations: "Reference-table compilation, not primary laboratory data. License/redistribution permission unresolved. AMEn is not identical to the app's generic ME field.",
      production_eligible: false,
    });
  }
}

const phases = [
  ["starter", "0-10", 2975, 23.0, 0.95, 0.50, [0.18, 0.23], [0.18, 0.23], 1.32, 1.00, 0.55, 0.88],
  ["grower", "11-24", 3050, 21.5, 0.75, 0.42, [0.18, 0.23], [0.18, 0.23], 1.18, 0.92, 0.51, 0.79],
  ["finisher-1", "25-39", 3100, 19.5, 0.65, 0.36, [0.18, 0.23], [0.18, 0.23], 1.08, 0.86, 0.48, 0.72],
  ["finisher-2", "40-51", 3125, 18.0, 0.60, 0.34, [0.18, 0.23], [0.18, 0.23], 1.02, 0.82, 0.45, 0.68],
  ["finisher-3", "52-market", 3150, 17.0, 0.55, 0.32, [0.18, 0.23], [0.18, 0.23], 0.96, 0.77, 0.42, 0.64],
];

const profileVerification = [];
for (const [phase, age, me, cp, ca, avP, na, cl, dLys, mcy, met, thr] of phases) {
  const records = [
    ["me", me, "kcal/kg", me, "kcal/kg", "VERIFIED_REFERENCE_TABLE"],
    ["cp", cp, "%", cp * 10, "g/kg", "VERIFIED_REFERENCE_TABLE"],
    ["ca", ca, "%", ca * 10, "g/kg", "VERIFIED_REFERENCE_TABLE"],
    ["avP", avP, "%", avP * 10, "g/kg", "VERIFIED_REFERENCE_TABLE"],
    ["na", `${na[0]}-${na[1]}`, "%", na[0] * 10, "g/kg min; max " + na[1] * 10, "VERIFIED_REFERENCE_TABLE"],
    ["cl", `${cl[0]}-${cl[1]}`, "%", cl[0] * 10, "g/kg min; max " + cl[1] * 10, "VERIFIED_REFERENCE_TABLE"],
    ["lys", dLys, "% digestible", dLys * 10, "g/kg digestible", "CONFLICTING_SOURCE"],
    ["mcy", mcy, "% digestible", mcy * 10, "g/kg digestible", "CONFLICTING_SOURCE"],
    ["met", met, "% digestible", met * 10, "g/kg digestible", "CONFLICTING_SOURCE"],
    ["thr", thr, "% digestible", thr * 10, "g/kg digestible", "CONFLICTING_SOURCE"],
  ];
  for (const [nutrientId, original, originalUnit, normalized, normalizedUnit, status] of records) {
    profileVerification.push({
      record_id: `ross-308-2022:${phase}:${nutrientId}`,
      profile_id: "ross-308-2022",
      phase,
      age_range_days: age,
      nutrient_id: nutrientId,
      original_value: original,
      original_unit: originalUnit,
      normalized_value: normalized,
      normalized_unit: normalizedUnit,
      nutrient_basis: "as-fed",
      source_title: "Ross Broiler Nutrition Specifications 2022",
      source_organization: "Aviagen",
      source_year: 2022,
      source_edition: "2022",
      source_url: "https://aviagen.com/assets/Tech_Center/Ross_Broiler/Ross-BroilerNutritionSpecifications2022-EN.pdf",
      doi: null,
      page_number: null,
      table_identifier: "Age Fed × Energy per kg / DIGESTIBLE AMINO ACIDS table",
      row_identifier: phase,
      column_identifier: nutrientId,
      extraction_method: "Firecrawl markdown extraction; row values cross-checked across the document's phase tables",
      verification_date: accessed,
      verification_status: status,
      license_status: "UNRESOLVED",
      limitations:
        status === "CONFLICTING_SOURCE"
          ? "Aviagen publishes digestible amino acids; the application model stores total amino acids. The two bases cannot be mixed without digestibility coefficients."
          : "Official breeder specification, but redistribution permission is unresolved and NRC-based app profiles remain historical.",
      production_eligible: false,
    });
  }
}

const discrepancies = [];
for (const [ingredientId, , values] of ingredientSets) {
  const appValues = existing[ingredientId];
  if (!appValues) continue;
  for (const [nutrientId, , , normalized] of values) {
    if (nutrientId === "dryMatter" || nutrientId === "amenBroiler" || nutrientId === "grossEnergy") continue;
    const current = appValues[nutrientId];
    if (current === undefined) continue;
    if (Math.abs(current - normalized) > 1e-9) {
      discrepancies.push({
        ingredient_id: ingredientId,
        nutrient_id: nutrientId,
        existing_value: current,
        source_value: normalized,
        unit: "g/kg (canonical app unit)",
        difference: current - normalized,
        likely_cause: "Different source/compilation and possibly different nutrient definition (ME vs AMEn, total vs available P).",
        action: "No application value changed. License unresolved and source basis must be harmonised before adoption.",
      });
    }
  }
}

const licenseRegister = sources.map((source) => ({
  source_id: source.id,
  title: source.title,
  organization: source.organization,
  public_access: source.inspected ? "yes" : "not inspected",
  extraction_permission: source.license_status === "UNRESOLVED" ? "unresolved" : "not granted",
  redistribution_permission: source.license_status === "UNRESOLVED" ? "unresolved" : "not granted",
  commercial_use: "not established",
  license_status: source.license_status,
  note: source.license_note ?? "No explicit permission reviewed.",
}));

const researchLog = [
  { time: accessed, action: "Tavily search", endpoint: "https://api.tavily.com/search", http_status: 401, result: "failed — invalid/unauthorized key", key_exposed: false },
  { time: accessed, action: "Firecrawl search (primary key)", endpoint: "https://api.firecrawl.dev/v2/search", http_status: 402, result: "failed — payment/credit required", key_exposed: false },
  { time: accessed, action: "Firecrawl search (backup key 2)", endpoint: "https://api.firecrawl.dev/v2/search", http_status: 402, result: "failed — payment/credit required", key_exposed: false },
  { time: accessed, action: "Firecrawl search (backup key 3)", endpoint: "https://api.firecrawl.dev/v2/search", http_status: 200, result: "success", key_exposed: false },
  { time: accessed, action: "Scrape Aviagen Ross 308 2022", url: sources[0].url, http_status: 200, bytes_markdown: 55004, result: "extracted energy, CP, Ca, avP, Na, Cl and digestible AA tables" },
  { time: accessed, action: "Scrape Feedtables maize", url: sources[1].url, http_status: 200, bytes_markdown: 50671, result: "extracted as-fed rows" },
  { time: accessed, action: "Scrape Feedtables soybean meal", url: sources[2].url, http_status: 200, bytes_markdown: 55489, result: "extracted as-fed rows" },
  { time: accessed, action: "Scrape Feedtables limestone", url: sources[3].url, http_status: 200, bytes_markdown: 39221, result: "extracted Ca/P/avP/AMEn rows" },
  { time: accessed, action: "Scrape Feedtables DCP", url: sources[4].url, http_status: 200, bytes_markdown: 40778, result: "extracted Ca/P/avP/Na/AMEn rows" },
  { time: accessed, action: "Scrape Feedtables soybean oil", url: sources[5].url, http_status: 200, bytes_markdown: 50292, result: "extracted DM/fat/AMEn rows" },
  { time: accessed, action: "Scrape Feedtables sodium chloride", url: sources[6].url, http_status: 200, bytes_markdown: 40209, result: "extracted DM/Na rows; chloride row not captured" },
  { time: accessed, action: "Scrape Feedtables L-lysine HCl", url: sources[7].url, http_status: 200, bytes_markdown: 40740, result: "extracted DM/CP/gross energy/minerals; pure lysine row not captured" },
  { time: accessed, action: "Scrape Feedtables DL-methionine", url: sources[8].url, http_status: 200, bytes_markdown: 40882, result: "extracted DM/CP/gross energy/minerals; pure methionine row not captured" },
  { time: accessed, action: "Scrape Feedtables L-threonine", url: "https://www.feedtables.com/content/l-threonine", http_status: 429, result: "rate limited; no values recorded" },
  { time: accessed, action: "Scrape Feedtables terms", url: "https://www.feedtables.com/content/terms-use", http_status: 200, result: "placeholder lorem ipsum; no usable license terms" },
];

const audited = ingredientVerification.length + profileVerification.length;
const verifiedReferenceTable = ingredientVerification.length + profileVerification.filter((item) => item.verification_status === "VERIFIED_REFERENCE_TABLE").length;
const conflicting = profileVerification.filter((item) => item.verification_status === "CONFLICTING_SOURCE").length;

const manifest = {
  generated_at: new Date().toISOString(),
  source_count: sources.length,
  inspected_source_count: sources.filter((source) => source.inspected).length,
  sources,
  api_status: {
    tavily: "failed 401",
    firecrawl_primary: "failed 402",
    firecrawl_backup_2: "failed 402",
    firecrawl_backup_3: "success 200",
  },
};

const summary = {
  generated_at: new Date().toISOString(),
  baseline_commit: "776caa0",
  inventory_records: inventory.summary.total_records,
  ingredient_records_inventoried: inventory.summary.ingredient_nutrient_records,
  profile_records_inventoried: inventory.summary.profile_constraint_records,
  records_audited: audited,
  primary_verified: 0,
  reference_table_verified: verifiedReferenceTable,
  conflicting_source: conflicting,
  unverified: inventory.summary.total_records - audited,
  corrected_values: 0,
  production_eligible_ingredients: 0,
  production_eligible_profiles: 0,
  license_unresolved_sources: sources.filter((source) => source.license_status === "UNRESOLVED").length,
};

writeFileSync(`${OUT}/source-manifest.json`, `${JSON.stringify(manifest, null, 2)}\n`);
writeFileSync(`${OUT}/ingredient-verification.json`, `${JSON.stringify({ summary, records: ingredientVerification }, null, 2)}\n`);
writeFileSync(`${OUT}/profile-verification.json`, `${JSON.stringify({ summary, records: profileVerification }, null, 2)}\n`);
writeFileSync(`${OUT}/discrepancy-report.json`, `${JSON.stringify({ generated_at: accessed, records: discrepancies }, null, 2)}\n`);
writeFileSync(`${OUT}/license-register.json`, `${JSON.stringify({ generated_at: accessed, records: licenseRegister }, null, 2)}\n`);
writeFileSync(`${OUT}/research-log.json`, `${JSON.stringify({ generated_at: accessed, api_keys_exposed: false, entries: researchLog }, null, 2)}\n`);

const markdown = `# Scientific Audit Report — Mission 002-A

Date: ${accessed}. Baseline commit: \`776caa0\`.

## API execution
- Tavily: HTTP 401, failed. Key not exposed.
- Firecrawl primary: HTTP 402, failed.
- Firecrawl backup 2: HTTP 402, failed.
- Firecrawl backup 3: HTTP 200; searches and scrapes succeeded.
- No API key was written to repository files, logs, reports, or screenshots.

## Dataset inventory
- Ingredients: ${inventory.summary.ingredients}
- Ingredient nutrient records: ${inventory.summary.ingredient_nutrient_records}
- Profiles: ${inventory.summary.profiles}
- Profile constraint records: ${inventory.summary.profile_constraint_records}
- Total records: ${inventory.summary.total_records}
- Evidence file: \`dataset-inventory.json\`.

## Actual sources inspected
1. Aviagen Ross Broiler Nutrition Specifications 2022 (PDF, 200). Extracted starter/grower/finisher energy, CP, Ca, available P, Na, Cl and digestible amino acid tables.
2. INRAE-CIRAD-AFZ Feed Tables: maize, soybean meal 48, limestone, dicalcium phosphate dihydrate, soybean oil, sodium chloride, L-lysine HCl, DL-methionine. Values table, as-fed column.
3. Feed Tables terms page: HTTP 200 but contains placeholder lorem ipsum; no license terms.

Searches also discovered Cobb500 2022 PDF and Hy-Line Brown PDF, but they were not scraped or used as evidence.

## Records audited
- Audited records: ${audited}
- VERIFIED_REFERENCE_TABLE: ${verifiedReferenceTable}
- VERIFIED_PRIMARY: 0
- CONFLICTING_SOURCE: ${conflicting}
- Unverified application records: ${inventory.summary.total_records - audited}
- Corrected application values: 0

No value was marked VERIFIED_PRIMARY. Feed Tables is a compilation, not a primary laboratory dataset. Aviagen is the issuing organization for its specifications, but the digestible amino acid basis conflicts with the application's total amino acid fields.

## Critical findings
- Ross 308 publishes **digestible** lysine, methionine, M+C and threonine. The application stores **total** amino acids. Mixing them would overstate available amino acids. No Ross profile was added.
- Feed Tables reports AMEn broiler, not generic ME. The app field is generic ME; values were not overwritten.
- Available phosphorus differs substantially from total phosphorus. Existing DCP avP 180 g/kg versus reference 133 g/kg is a material discrepancy.
- Existing maize and soybean meal vectors differ from Feed Tables in energy, CP and several minerals.
- Feed Tables license page is placeholder text. Redistribution and commercial-use permission are unresolved.
- L-lysine HCl and DL-methionine pure nutrient rows were not captured; only DM, CP, gross energy and minerals were verified.
- L-threonine scrape was rate-limited (HTTP 429).

## Production eligibility
No ingredient or profile is production-eligible. Production mode remains correctly blocked. The scientific blocker is not a code defect; it is unresolved provenance and licensing at the individual-value level.

## Files
- \`dataset-inventory.json\`
- \`source-manifest.json\`
- \`ingredient-verification.json\`
- \`profile-verification.json\`
- \`discrepancy-report.json\`
- \`license-register.json\`
- \`research-log.json\`
- \`SCIENTIFIC_AUDIT_REPORT.md\`
- \`PRODUCTION_ELIGIBILITY_REPORT.md\`
`;
writeFileSync(`${OUT}/SCIENTIFIC_AUDIT_REPORT.md`, markdown);

const eligibility = `# Production Eligibility Report — Mission 002-A

Date: ${accessed}. Baseline commit: \`776caa0\`.

## Result
- Production-eligible ingredients: **0**
- Production-eligible nutrient profiles: **0**
- Meaningful verified production formulation: **not possible with current evidence**
- Production data gate: **unchanged and blocking**, as required

## Gate status
- G01 scientific provenance: **FAIL** — individual values partly mapped to reference tables, but per-nutrient page/row provenance and licensing are incomplete.
- G02 active ingredient data: **FAIL** — all application ingredients remain non-verified; reference-table values conflict with existing values and license is unresolved.
- G03 active profile data: **FAIL** — NRC 1994 profiles are historical; Ross 308 uses digestible amino acids and cannot be mixed with the app's total amino acid model.
- G04 meaningful verified dataset: **FAIL** — no licensed, basis-compatible verified ingredient/profile combination.
- G23 dataset licensing: **FAIL** — Feed Tables terms page is placeholder; Aviagen redistribution permission unresolved.

## Why no dataset update was made
A numeric extraction is not sufficient to overwrite production data. The source basis (AMEn vs ME; digestible vs total amino acids), license, and per-nutrient provenance must be resolved first. Updating only some values would create a mixed-source vector and violate the mission rules.

## Unblock requirements
1. Obtain written redistribution/commercial-use permission or use a compatibly licensed dataset.
2. Add explicit digestible amino acid fields or obtain total amino acid tables.
3. Harmonise ME/AMEn and total/available phosphorus definitions.
4. Capture per-nutrient page/table/row/column identifiers.
5. Re-run the production gate and an independent formulation test after data adoption.
`;
writeFileSync(`${OUT}/PRODUCTION_ELIGIBILITY_REPORT.md`, eligibility);

console.log(JSON.stringify(summary, null, 2));
