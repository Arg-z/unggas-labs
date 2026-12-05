/**
 * Generates the Registry V2 capability matrix from the actual registry source.
 * Run: node --experimental-strip-types scripts/generate-nutrient-capability.mjs
 *
 * Only canonical definitions that the legacy solver can represent are marked
 * SUPPORTED. Distinct definitions (AMEn, SID lysine, phytate P, ...) are
 * REGISTRY_ONLY: they stay documented but are rejected by profile validation
 * and interchange instead of being silently collapsed into a legacy slot.
 */
import { writeFile } from "node:fs/promises";
import { NUTRIENT_REGISTRY_V2 } from "../src/lib/nutrition/registry-v2.ts";

const DEFAULT_SLOTS = {
  energy_me_unspecified: "me",
  crude_protein: "cp",
  crude_fat: "fat",
  crude_fiber: "cf",
  calcium_total: "ca",
  phosphorus_total: "p",
  phosphorus_available: "avP",
  sodium: "na",
  chloride: "cl",
  lysine_total: "lys",
  methionine_total: "met",
  cystine_total: "cys",
  methionine_cystine_total: "mcy",
  threonine_total: "thr",
  tryptophan_total: "trp",
  arginine_total: "arg",
  valine_total: "val",
  isoleucine_total: "ile",
  leucine_total: "leu",
  histidine_total: "his",
  phenylalanine_total: "phe",
};

const rows = NUTRIENT_REGISTRY_V2.map((definition) => {
  const slot = DEFAULT_SLOTS[definition.id] ?? null;
  const supported = slot !== null;
  return {
    id: definition.id,
    scientificName: definition.scientificName,
    displayName: definition.displayName,
    category: definition.category,
    unit: definition.canonicalUnit,
    basis: definition.basis,
    solverSlot: slot,
    ingredientCoefficient: supported ? "NATIVE" : "ABSENT",
    profileConstraint: supported ? "NATIVE" : "ABSENT",
    solver: supported ? "LEGACY_SLOT" : "ABSENT",
    verification: supported ? "LEGACY_SLOT" : "ABSENT",
    persistence: supported ? "NATIVE" : "ABSENT",
    interchange: supported ? "NATIVE" : "ABSENT",
    reporting: supported ? "NATIVE" : "ABSENT",
    status: supported ? "SUPPORTED" : "REGISTRY_ONLY",
    defaultForSlot: supported,
    reason: supported
      ? `Canonical definition for the ${slot} legacy slot.`
      : "No canonical legacy slot. Rejected by profile validation and interchange; not an optimization variable.",
  };
});

const byStatus = rows.reduce((counts, row) => {
  counts[row.status] = (counts[row.status] ?? 0) + 1;
  return counts;
}, {});

const matrix = {
  registryVersion: "2.0.0",
  schemaVersion: "1.0.0",
  generatedFrom: "src/lib/nutrition/registry-v2.ts",
  rowCount: rows.length,
  counts: byStatus,
  limitations: [
    "The solver has 21 legacy nutrient slots. The 116 registry definitions are not 116 optimization variables.",
    "Non-canonical scientific definitions are REGISTRY_ONLY and must not be selected as active constraints.",
    "No nutrient may be silently treated as zero or converted to another definition.",
  ],
  rows,
};

await writeFile("research/feed-formulation/NUTRIENT_SOLVER_CAPABILITY_MATRIX.json", JSON.stringify(matrix, null, 2) + "\n");

const supported = rows.filter((row) => row.status === "SUPPORTED");
const registryOnly = rows.filter((row) => row.status === "REGISTRY_ONLY");
const group = (items) => {
  const grouped = new Map();
  for (const item of items) grouped.set(item.category, [...(grouped.get(item.category) ?? []), item.id]);
  return [...grouped.entries()].map(([category, ids]) => `- **${category}** (${ids.length}): ${ids.join(", ")}`).join("\n");
};

const md = `# Nutrient Solver Capability Matrix — Registry V2

Generated from \`src/lib/nutrition/registry-v2.ts\` by \`scripts/generate-nutrient-capability.mjs\`.
Registry version 2.0.0. **${rows.length} definitions total.**

| Capability | Count |
|---|---|
| Total registry definitions | ${rows.length} |
| SUPPORTED optimization nutrients | ${byStatus.SUPPORTED ?? 0} |
| REGISTRY_ONLY (documented, not selectable) | ${byStatus.REGISTRY_ONLY ?? 0} |

> The solver supports **${byStatus.SUPPORTED ?? 0} canonical nutrient slots**, not all ${rows.length} registry definitions. Distinct definitions such as AMEn, SID/AID amino acids, phytate phosphorus, vitamins and trace minerals remain registry-only. They are rejected explicitly by profile validation and interchange; they are never collapsed into a legacy slot or treated as zero.

## Supported definitions (${supported.length})

| Definition | Slot | Unit | Basis |
|---|---|---|---|
${supported.map((row) => `| ${row.id} | ${row.solverSlot} | ${row.unit} | ${row.basis} |`).join("\n")}

## Registry-only definitions (${registryOnly.length})

${group(registryOnly)}

## Enforcement

- \`legacyForV2()\` accepts only the ${supported.length} canonical definitions; every other identifier returns \`null\`.
- \`emptyConstraint()\`, \`parseProfileJson()\` and custom-profile validation reject unsupported or duplicate slot definitions with an explicit error.
- Ingredient coefficients and result reporting use the same normalized coefficient map used by the LP model, so displayed values match the solved model.
- Soft-target rows are verified and reported as deviations; hard rows and cost-cap rows are verified against their bounds.
- Machine-readable data: \`NUTRIENT_SOLVER_CAPABILITY_MATRIX.json\`.
`;

await writeFile("research/feed-formulation/NUTRIENT_SOLVER_CAPABILITY_MATRIX.md", md);
console.log(`rows=${rows.length} supported=${byStatus.SUPPORTED} registry_only=${byStatus.REGISTRY_ONLY}`);
