import { describe, expect, it } from "vitest";
import {
  DEFERRED_FORMULAS,
  REGISTRY_FORMULAS,
  REGISTRY_VERSION,
  citedReferenceIds,
  deferredFormulaIds,
  implementedFormulaIds,
  registryFormula,
} from "@/lib/egg-quality/registry";
import { allFormulaProvenance, formulaProvenance, validatedSpeciesFor } from "@/lib/egg-quality/provenance";
import { registryConstant, registryConstants } from "@/lib/egg-quality/constants";
import { evaluateSpeciesGate, isChickenReference, requireChickenReference } from "@/lib/egg-quality/species-gate";
import { computeDerived } from "@/lib/egg-quality/engine";
import { SPECIES_IDS, type MeasurementRecord } from "@/lib/egg-quality/schema";
import { FIXED_NOW, entry, thicknessEntry } from "./fixtures";

/**
 * Registry–implementation parity (B3) and provenance completeness (A2).
 *
 * These are engineering checks: they prove that the code, the constants and the
 * transcribed registry text agree with each other. They are not numerical
 * verification (B1) and not scientific validation.
 */

const IMPLEMENTED_IDS = [
  "EQ-F-001",
  "EQ-F-002",
  "EQ-F-003",
  "EQ-F-004",
  "EQ-F-005",
  "EQ-F-006",
  "EQ-F-007",
  "EQ-F-008",
  "EQ-F-010",
  "EQ-F-012",
  "EQ-F-013",
  "EQ-F-014",
  "EQ-F-015",
  "EQ-F-016",
  "EQ-F-017",
  "EQ-F-020",
  "EQ-F-021",
  "EQ-F-022",
  "EQ-X-001",
  "EQ-X-002",
];

function formulaText(formulaId: string): string {
  const formula = registryFormula(formulaId);
  if (!formula) throw new Error(`Unknown formula ${formulaId}`);
  return [
    formula.equation,
    formula.notes,
    formula.restriction ?? "",
    ...formula.prerequisites,
    ...formula.limitations,
    ...Object.values(formula.speciesScopeNotes),
  ].join("\n");
}

describe("registry subset", () => {
  it("declares exactly the implemented entries at registry version 1.0.0", () => {
    expect(REGISTRY_VERSION).toBe("1.0.0");
    expect(implementedFormulaIds()).toEqual(IMPLEMENTED_IDS);
    expect(new Set(implementedFormulaIds()).size).toBe(IMPLEMENTED_IDS.length);
    for (const formula of REGISTRY_FORMULAS) expect(formula.version).toBe("1.0.0");
  });

  it("lists the three deferred entries with their reasons and no implementation", () => {
    expect(deferredFormulaIds()).toEqual(["EQ-F-009", "EQ-F-011", "EQ-F-023"]);
    for (const deferred of DEFERRED_FORMULAS) {
      expect(deferred.reason.length).toBeGreaterThan(40);
      expect(deferred.referenceIds.length).toBeGreaterThan(0);
      expect(implementedFormulaIds()).not.toContain(deferred.formulaId);
      expect(registryFormula(deferred.formulaId)).toBeNull();
      expect(formulaProvenance(deferred.formulaId)).toBeNull();
    }
  });

  it("keeps the restricted entries marked as restricted", () => {
    const restricted = REGISTRY_FORMULAS.filter((formula) => formula.status === "restricted").map(
      (formula) => formula.formulaId,
    );
    expect(restricted).toEqual(["EQ-F-008", "EQ-F-022", "EQ-X-001", "EQ-X-002"]);
    for (const formula of REGISTRY_FORMULAS) {
      if (formula.status === "restricted") expect(formula.restriction).not.toBeNull();
      else expect(formula.restriction).toBeNull();
    }
  });

  it("declares a full species scope and documents every blocked species", () => {
    for (const formula of REGISTRY_FORMULAS) {
      for (const species of SPECIES_IDS) {
        expect(formula.speciesScope[species]).toBeDefined();
      }
      const blocked = SPECIES_IDS.filter((species) => formula.speciesScope[species] === "blocked");
      if (blocked.length === 0) continue;
      for (const species of blocked) {
        const documented = formula.speciesScopeNotes[species] !== undefined || formula.restriction !== null;
        expect(documented).toBe(true);
      }
    }
  });
});

describe("estimate labelling (B4)", () => {
  it("labels every empirical estimate and nothing else", () => {
    for (const formula of REGISTRY_FORMULAS) {
      if (formula.derivationClass === "empirical-estimate") {
        expect(formula.estimateLabelled).toBe(true);
        expect(formula.outputKind).toBe("numeric");
        expect(formula.outputUnit).not.toBeNull();
      } else {
        expect(formula.estimateLabelled).toBe(false);
      }
    }
  });
});

describe("provenance renderable alone (A2)", () => {
  it("exposes complete metadata for every implemented formula", () => {
    const all = allFormulaProvenance();
    expect(all).toHaveLength(REGISTRY_FORMULAS.length);
    for (const provenance of all) {
      expect(provenance.registryVersion).toBe("1.0.0");
      expect(provenance.title.length).toBeGreaterThan(3);
      expect(provenance.equation.length).toBeGreaterThan(3);
      expect(provenance.inputs.length).toBeGreaterThan(0);
      expect(provenance.prerequisites.length).toBeGreaterThan(0);
      expect(provenance.limitations.length).toBeGreaterThan(0);
      expect(provenance.references.length).toBe(provenance.referenceIds.length);
      expect(provenance.references.map((reference) => reference.id)).toEqual([...provenance.referenceIds]);
      for (const reference of provenance.references) {
        expect(reference.citation.length).toBeGreaterThan(10);
        expect(reference.doiOrUrl.length).toBeGreaterThan(5);
        expect(reference.readLevel.length).toBeGreaterThan(5);
      }
      expect(provenance.status).toMatch(/APPROVED FOR IMPLEMENTATION|RESTRICTED/);
    }
  });

  it("renders a numeric output unit only where one exists", () => {
    for (const provenance of allFormulaProvenance()) {
      if (provenance.outputKind === "numeric") expect(provenance.outputUnit).not.toBeNull();
      else expect(provenance.outputUnit).toBeNull();
    }
  });

  it("resolves every cited reference id to a citation", () => {
    for (const referenceId of citedReferenceIds()) {
      const provenance = allFormulaProvenance().find((entry) => entry.referenceIds.includes(referenceId));
      expect(provenance).toBeDefined();
      const reference = provenance?.references.find((candidate) => candidate.id === referenceId);
      expect(reference?.id).toBe(referenceId);
    }
  });

  it("names the species a formula is explicitly validated for", () => {
    expect(validatedSpeciesFor("EQ-F-008")).toEqual(["chicken"]);
    expect(validatedSpeciesFor("EQ-F-001")).toEqual([...SPECIES_IDS]);
    expect(validatedSpeciesFor("EQ-X-001")).toEqual([]);
    expect(validatedSpeciesFor("EQ-UNKNOWN")).toEqual([]);
  });
});

describe("constants ↔ registry parity (B3)", () => {
  it("has unique, resolvable constant keys", () => {
    const keys = registryConstants().map((constant) => constant.key);
    expect(new Set(keys).size).toBe(keys.length);
    for (const key of keys) expect(registryConstant(key)?.key).toBe(key);
    expect(registryConstant("NOT_A_CONSTANT")).toBeNull();
  });

  it("tags every constant with a registered formula that declares it", () => {
    for (const constant of registryConstants()) {
      expect(constant.formulaIds.length).toBeGreaterThan(0);
      for (const formulaId of constant.formulaIds) {
        const formula = registryFormula(formulaId);
        expect(formula, `constant ${constant.key} cites unknown formula ${formulaId}`).not.toBeNull();
        expect(formula?.constantKeys).toContain(constant.key);
      }
      expect(constant.referenceIds.length).toBeGreaterThan(0);
    }
  });

  it("declares only constants that exist, in both directions", () => {
    for (const formula of REGISTRY_FORMULAS) {
      for (const key of formula.constantKeys) {
        const constant = registryConstant(key);
        expect(constant, `${formula.formulaId} declares unknown constant ${key}`).not.toBeNull();
        expect(constant?.formulaIds).toContain(formula.formulaId);
      }
    }
  });

  it("finds every numeric constant literal in its formula's transcribed text", () => {
    for (const constant of registryConstants()) {
      for (const formulaId of constant.formulaIds) {
        const text = formulaText(formulaId);
        const values =
          typeof constant.value === "number"
            ? [constant.value]
            : Object.values(constant.value).filter((value): value is number => value !== null);
        for (const value of values) {
          expect(text, `${constant.key}=${value} not found in ${formulaId}`).toContain(String(value));
        }
      }
    }
  });

  it("cites only reference ids that provenance can render", () => {
    for (const constant of registryConstants()) {
      for (const referenceId of constant.referenceIds) {
        const provenance = allFormulaProvenance();
        const known = provenance.some((entry) => entry.references.some((reference) => reference.id === referenceId));
        expect(known, `unknown reference id ${referenceId}`).toBe(true);
      }
    }
  });
});

describe("species gate", () => {
  it("only the two USDA interpretations are chicken references", () => {
    expect(isChickenReference("EQ-X-001")).toBe(true);
    expect(isChickenReference("EQ-X-002")).toBe(true);
    expect(isChickenReference("EQ-F-010")).toBe(false);
    expect(isChickenReference("EQ-UNKNOWN")).toBe(false);
  });

  it("refuses a chicken reference for every other species and never offers an override", () => {
    for (const species of ["quail", "duck", "goose", "other"] as const) {
      const gated = evaluateSpeciesGate("EQ-X-001", species);
      expect(gated.status).toBe("blocked");
      const elected = evaluateSpeciesGate("EQ-X-001", species, { electOutsideScope: true });
      expect(elected.status).toBe("blocked");
      expect(requireChickenReference("EQ-X-002", species).allowed).toBe(false);
    }
    expect(requireChickenReference("EQ-X-001", "chicken").allowed).toBe(true);
  });

  it("allows approved species silently and warns outside the validated scope", () => {
    expect(evaluateSpeciesGate("EQ-F-001", "goose").status).toBe("allowed");
    const quailGeometry = evaluateSpeciesGate("EQ-F-002", "quail");
    expect(quailGeometry.status).toBe("allowed-with-warning");
    expect(quailGeometry.status === "allowed-with-warning" && quailGeometry.warnings[0].code).toBe(
      "species-outside-validated-scope",
    );
  });

  it("blocks without an election and allows with one, keeping the warning", () => {
    expect(evaluateSpeciesGate("EQ-F-010", "goose").status).toBe("blocked");
    const elected = evaluateSpeciesGate("EQ-F-010", "goose", { electOutsideScope: true });
    expect(elected.status).toBe("allowed-with-warning");
    expect(elected.status === "allowed-with-warning" && elected.warnings[0].code).toBe(
      "species-elected-outside-scope",
    );
  });

  it("permits SWUSA for duck only through the geometric surface area", () => {
    expect(evaluateSpeciesGate("EQ-F-022", "duck").status).toBe("blocked");
    expect(evaluateSpeciesGate("EQ-F-022", "duck", { surfaceAreaFormulaId: "EQ-F-008" }).status).toBe("blocked");
    const geometric = evaluateSpeciesGate("EQ-F-022", "duck", { surfaceAreaFormulaId: "EQ-F-003" });
    expect(geometric.status).toBe("allowed-with-warning");
  });

  it("blocks an unknown formula instead of guessing a scope", () => {
    const unknown = evaluateSpeciesGate("EQ-F-999", "chicken");
    expect(unknown.status).toBe("blocked");
    expect(unknown.status === "blocked" && unknown.message).toContain("not in the implemented registry");
  });
});

describe("engine ↔ registry wiring", () => {
  it("emits only registered formula ids from the batch API", () => {
    const measurements: MeasurementRecord = {
      eggWeight: entry(60, "g"),
      eggLength: entry(57, "mm"),
      eggWidth: entry(45, "mm"),
      albumenHeight: entry(8, "mm"),
      shellWeight: entry(6, "g"),
      shellThickness: thicknessEntry([
        { location: "blunt", value: 0.32 },
        { location: "equator", value: 0.36 },
      ]),
    };
    const result = computeDerived({
      projectId: "p1",
      observationId: "o1",
      datasetVersion: 1,
      species: "chicken",
      observationType: "individual",
      measurements,
      computedAt: FIXED_NOW,
      albumenHeightPoints: 1,
      includeInterpretations: true,
    });
    for (const evaluation of result.evaluations) expect(implementedFormulaIds()).toContain(evaluation.formulaId);
    for (const row of result.derivedValues) expect(implementedFormulaIds()).toContain(row.formulaId);
    for (const blocked of result.blocked) expect(implementedFormulaIds()).toContain(blocked.formulaId);
    for (const interpretation of result.interpretations) {
      expect(implementedFormulaIds()).toContain(interpretation.formulaId);
    }
  });

  it("never implements a deferred formula", () => {
    const implemented = implementedFormulaIds();
    for (const deferredId of deferredFormulaIds()) {
      expect(implemented).not.toContain(deferredId);
    }
  });
});
