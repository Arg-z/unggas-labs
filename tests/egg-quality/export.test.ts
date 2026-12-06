import { describe, expect, it } from "vitest";
import {
  ANALYSIS_EXPORT_KIND,
  ANALYSIS_EXPORT_VERSION,
  ANALYSIS_SCIENTIFIC_STATUS,
  analysisJsonText,
  buildAnalysisJson,
  derivedValuesCsv,
  descriptiveStatisticsCsv,
  measurementsCsv,
  treatmentSummariesCsv,
  type AnalysisJsonInput,
} from "@/lib/egg-quality/export";
import { MEASUREMENT_FIELDS, type MeasurementFieldKey } from "@/lib/egg-quality/schema";
import { summariseByTreatment, summariseNumeric } from "@/lib/egg-quality/stats";
import type { SampleIdentity } from "@/lib/egg-quality/observation-contract";
import {
  FIXED_NOW,
  datasetVersion,
  derivedValue,
  entry,
  observation,
  project,
  sample,
  thicknessEntry,
  treatment,
} from "./fixtures";

/**
 * Export tests (A7, A14).
 *
 * The CSV assertions check three things at once: the cell survives an RFC 4180
 * read unchanged, a formula-leading user string is neutralized, and a number
 * stays a number. The JSON assertions check the report contract: schema and
 * product versions, provenance, statistics definitions, and `null` (never zero,
 * never `undefined`) for a missing value.
 */

/** Minimal RFC 4180 reader, independent of the feature-layer parser. */
function parseCsv(text: string): string[][] {
  const rows: string[][] = [];
  let row: string[] = [];
  let cell = "";
  let quoted = false;
  const input = text.replace(/^\uFEFF/, "");
  for (let index = 0; index < input.length; index += 1) {
    const character = input[index];
    if (quoted) {
      if (character === '"') {
        if (input[index + 1] === '"') {
          cell += '"';
          index += 1;
        } else {
          quoted = false;
        }
      } else {
        cell += character;
      }
      continue;
    }
    if (character === '"') {
      quoted = true;
      continue;
    }
    if (character === ",") {
      row.push(cell);
      cell = "";
      continue;
    }
    if (character === "\n") {
      row.push(cell);
      rows.push(row);
      row = [];
      cell = "";
      continue;
    }
    cell += character;
  }
  if (cell.length > 0 || row.length > 0) {
    row.push(cell);
    rows.push(row);
  }
  return rows.filter((line) => line.some((value) => value.length > 0));
}

function measurements(overrides: Partial<Record<MeasurementFieldKey, ReturnType<typeof entry>>>) {
  return { eggWeight: entry(60, "g"), eggLength: entry(57, "mm"), ...overrides };
}

const SAMPLES = [
  sample({ id: "s1", sampleLabel: "E-001" }),
  sample({ id: "s2", sampleLabel: "E-002", replicate: 2 }),
];

describe("CSV exports", () => {
  it("writes one row per reading and keeps canonical numbers untouched", () => {
    const csv = measurementsCsv({
      projectId: "p1",
      samples: SAMPLES,
      observations: [
        observation({
          id: "o1",
          sampleId: "s1",
          measurements: measurements({
            shellThickness: thicknessEntry([
              { location: "blunt", value: 0.34 },
              { location: "equator", value: 0.35 },
            ]),
          }),
        }),
      ],
    });
    const rows = parseCsv(csv);
    expect(rows[0]?.[0]).toBe("recordType");
    expect(rows[0]).toContain("field");
    // eggLength, eggWeight, two thickness readings -> 4 data rows.
    expect(rows).toHaveLength(5);
    const values = rows.slice(1).map((row) => [row[7], row[9], row[10], row[11]]);
    expect(values).toContainEqual(["eggWeight", "", "60", "g"]);
    expect(values).toContainEqual(["shellThickness", "blunt", "0.34", "mm"]);
    expect(values).toContainEqual(["shellThickness", "equator", "0.35", "mm"]);
    // The numeric cell is bare in the file, not a quoted string.
    expect(csv).not.toContain('"60"');
  });

  it("keeps a missing derived value an empty cell with its status", () => {
    const csv = derivedValuesCsv({
      projectId: "p1",
      derivedValues: [
        derivedValue({ id: "d1", status: "missing-input", value: null, missingInputs: ["eggWeight"] }),
        derivedValue({ id: "d2", status: "ok", value: 1.25, formulaId: "EQ-F-001", unit: "%" }),
      ],
    });
    const rows = parseCsv(csv);
    const missing = rows.find((row) => row[1] === "o1" && row[5] === "missing-input");
    expect(missing?.[6]).toBe("");
    expect(missing?.[8]).toBe("eggWeight");
    const present = rows.find((row) => row[5] === "ok");
    expect(present?.[6]).toBe("1.25");
  });

  it("neutralizes every formula-leading user string and leaves real numbers alone", () => {
    const hostile = "=cmd|' /C calc'!A0";
    const csv = measurementsCsv({
      projectId: "p1",
      samples: [sample({ id: "s1", sampleLabel: hostile })],
      observations: [
        observation({
          id: "o1",
          sampleId: "s1",
          notes: "@SUM(1+1)",
          measurements: { eggWeight: entry(-12, "g"), eggLength: entry(57, "mm") },
        }),
      ],
    });
    const rows = parseCsv(csv);
    const label = rows[1]?.[4] ?? "";
    const notes = rows[1]?.[16] ?? "";
    expect(label.startsWith("'")).toBe(true);
    expect(label).toBe(`'${hostile}`);
    expect(notes.startsWith("'")).toBe(true);
    // A negative measured number is data, not a formula: it stays numeric.
    const weight = rows.find((row) => row[7] === "eggWeight");
    expect(weight?.[10]).toBe("-12");
  });

  it("neutralizes tab, carriage-return and plus prefixes in a label", () => {
    for (const label of ["\t=1", "+1+2", "-1+2", "@x", "\r=1"]) {
      const csv = measurementsCsv({
        projectId: "p1",
        samples: [sample({ id: "s1", sampleLabel: label })],
        observations: [observation({ id: "o1", sampleId: "s1", measurements: measurements({}) })],
      });
      const cells = parseCsv(csv)
        .slice(1)
        .map((row) => row[4]);
      expect(cells.every((cell) => (cell ?? "").startsWith("'"))).toBe(true);
    }
  });

  it("writes statistics with their definition and an empty value for an undefined one", () => {
    const zeroMean = summariseNumeric({
      parameter: {
        parameterKey: "measurement:eggWeight",
        label: "Egg weight",
        unit: "g",
        protocolKey: "whole-egg",
      },
      values: [-2, -1, 1, 2],
    });
    const csv = descriptiveStatisticsCsv({
      projectId: "p1",
      subjects: [{ id: "all", label: "All eggs", summary: zeroMean }],
    });
    const rows = parseCsv(csv);
    const cv = rows.find((row) => row[12] === "cvPercent");
    expect(cv?.[15]).toBe("");
    expect(cv?.[16]).toBe("undefined");
    expect(cv?.[17]).toBe("mean-zero");
    expect(cv?.[13]).toContain("CV %");
    const mean = rows.find((row) => row[12] === "mean");
    expect(mean?.[15]).toBe("0");
    expect(mean?.[16]).toBe("defined");
  });

  it("writes treatment summaries with the pseudoreplication warning attached", () => {
    const control = treatment({ id: "t1", experimentalUnit: "egg" });
    const flockLevel = treatment({ id: "t2", experimentalUnit: "flock" });
    const identity = (id: string, treatmentId: string): SampleIdentity => ({
      id,
      projectId: "p1",
      flockId: "f1",
      treatmentId,
      replicate: 1,
    });
    const result = summariseByTreatment({
      projectId: "p1",
      parameter: {
        parameterKey: "measurement:eggWeight",
        label: "Egg weight",
        unit: "g",
        protocolKey: "whole-egg",
      },
      treatments: [control, flockLevel],
      observations: [
        { observationId: "o1", observationType: "individual", sample: identity("s1", "t1"), value: 60 },
        { observationId: "o2", observationType: "individual", sample: identity("s2", "t2"), value: 55 },
        { observationId: "o3", observationType: "individual", sample: identity("s3", "t2"), value: 57 },
      ],
    });
    const rows = parseCsv(treatmentSummariesCsv({ projectId: "p1", result }));
    const methods = rows.filter((row) => row[1] === "t2" && row[13] === "mean");
    expect(methods).toHaveLength(1);
    expect(methods[0]?.[14]).toBe("");
    expect(methods[0]?.[16]).toBe("no-observations");
    expect(methods[0]?.[17]).toContain("not independent experimental units");
    const controlRows = rows.filter((row) => row[1] === "t1" && row[13] === "mean");
    expect(controlRows[0]?.[14]).toBe("60");
  });
});

describe("portable analysis JSON", () => {
  function input(): AnalysisJsonInput {
    return {
      project: project(),
      samples: SAMPLES,
      observations: [
        observation({ id: "o1", sampleId: "s1", measurements: measurements({}), datasetVersion: 2 }),
        observation({
          id: "o2",
          sampleId: "s2",
          measurements: measurements({ eggWeight: entry(50, "g") }),
          datasetVersion: 2,
        }),
      ],
      derivedValues: [
        derivedValue({
          id: "d1",
          observationId: "o1",
          formulaId: "EQ-F-010",
          formulaVersion: "1.0.0",
          unit: "HU",
          value: 88.5,
        }),
        derivedValue({
          id: "d2",
          observationId: "o2",
          formulaId: "EQ-F-010",
          formulaVersion: "1.0.0",
          unit: "HU",
          status: "missing-input",
          value: null,
          missingInputs: ["albumenHeight"],
        }),
      ],
      datasetVersions: [datasetVersion({ version: 2 })],
      statistics: [
        {
          id: "all",
          label: "All eggs",
          summary: summariseNumeric({
            parameter: {
              parameterKey: "measurement:eggWeight",
              label: "Egg weight",
              unit: "g",
              protocolKey: "whole-egg",
            },
            values: [60, 50],
          }),
        },
      ],
      exportedAt: FIXED_NOW,
      appVersion: "0.1.0",
    };
  }

  it("carries versions, metadata, provenance and the standing status statement", () => {
    const json = buildAnalysisJson(input());
    expect(json.kind).toBe(ANALYSIS_EXPORT_KIND);
    expect(json.exportVersion).toBe(ANALYSIS_EXPORT_VERSION);
    expect(json.schemaVersion).toBe("1.0.0");
    expect(json.registryVersion).toBe("1.0.0");
    expect(json.exportedAt).toBe(FIXED_NOW);
    expect(json.appVersion).toBe("0.1.0");
    expect(json.scientificStatus).toBe(ANALYSIS_SCIENTIFIC_STATUS);
    expect(json.project.id).toBe("p1");
    expect(json.samples).toHaveLength(2);
    expect(json.observations).toHaveLength(2);
    const derived = json.observations[0]?.derived[0];
    expect(derived?.formulaId).toBe("EQ-F-010");
    expect(derived?.provenance?.registryVersion).toBe("1.0.0");
    expect(derived?.provenance?.references.length).toBeGreaterThan(0);
    expect(derived?.provenance?.references[0]?.citation.length).toBeGreaterThan(10);
  });

  it("represents a missing value as null, never as zero and never as undefined", () => {
    const text = analysisJsonText(input());
    // `JSON.stringify` silently drops a key whose value is `undefined`, so the
    // structural check is presence: every numeric slot exists and is a number or
    // an explicit null. (`status: "undefined"` is the documented A13 vocabulary,
    // never a stand-in for a value.)
    expect(text).not.toMatch(/"value":\s*"undefined"/);
    expect(text).not.toMatch(/"value":\s*undefined/);
    expect(text).not.toMatch(/"(readings|unit)":\s*"undefined"/);
    const json = JSON.parse(text) as ReturnType<typeof buildAnalysisJson>;
    const missing = json.observations[1]?.derived[0];
    expect(missing?.value).toBeNull();
    expect(Object.prototype.hasOwnProperty.call(missing, "value")).toBe(true);
    expect(missing?.status).toBe("missing-input");
    expect(missing?.missingInputs).toEqual(["albumenHeight"]);
    for (const subject of json.statistics) {
      for (const value of subject.values) {
        expect(Object.prototype.hasOwnProperty.call(value, "value"), value.statistic).toBe(true);
        expect(["defined", "undefined"]).toContain(value.status);
        if (value.status === "defined") expect(Number.isFinite(value.value)).toBe(true);
        else expect(value.value).toBeNull();
      }
    }
    for (const observationRow of json.observations) {
      for (const measurement of observationRow.measurements) {
        expect(typeof measurement.unit).toBe("string");
        for (const reading of measurement.readings) {
          expect(Number.isFinite(reading.value)).toBe(true);
          expect(Object.prototype.hasOwnProperty.call(reading, "location")).toBe(true);
        }
      }
    }
    const cv = json.statistics[0]?.values.find((value) => value.statistic === "cvPercent");
    expect(cv?.value).not.toBeNull();
  });

  it("names every statistic definition so a report can render without the app", () => {
    const json = buildAnalysisJson(input());
    const values = json.statistics[0]?.values ?? [];
    expect(values.map((value) => value.statistic)).toEqual([
      "n",
      "missing",
      "invalid",
      "mean",
      "median",
      "variance",
      "standardDeviation",
      "standardError",
      "min",
      "max",
      "range",
      "q1",
      "q3",
      "iqr",
      "cvPercent",
    ]);
    for (const value of values) expect(value.definition.length).toBeGreaterThan(10);
    expect(values.find((value) => value.statistic === "variance")?.convention).toContain("n - 1");
    expect(json.statistics[0]?.n).toBe(2);
  });

  it("round-trips through JSON without losing structure", () => {
    const json = buildAnalysisJson(input());
    const parsed = JSON.parse(JSON.stringify(json)) as typeof json;
    expect(parsed).toEqual(json);
    // Measurements are emitted in field order, so look a field up by name instead
    // of by position: each field keeps its own canonical unit and its numbers.
    const eggWeight = parsed.observations[0]?.measurements.find((row) => row.field === "eggWeight");
    const eggLength = parsed.observations[0]?.measurements.find((row) => row.field === "eggLength");
    expect(eggWeight?.unit).toBe(MEASUREMENT_FIELDS.eggWeight.canonicalUnit);
    expect(eggWeight?.unit).toBe("g");
    expect(eggWeight?.readings[0]?.value).toBe(60);
    expect(eggLength?.unit).toBe(MEASUREMENT_FIELDS.eggLength.canonicalUnit);
    expect(eggLength?.unit).toBe("mm");
    expect(eggLength?.readings[0]?.value).toBe(57);
    for (const row of parsed.observations[0]?.measurements ?? []) {
      expect(row.unit, row.field).toBe(MEASUREMENT_FIELDS[row.field].canonicalUnit);
    }
    expect(parsed.samples[0]?.protocol.albumenHeightPoints).toBe(3);
    expect(parsed.samples[0]?.species).toBe("chicken");
  });

  it("keeps a recorded cluster id in the sample metadata", () => {
    const json = buildAnalysisJson({
      ...input(),
      samples: [
        sample({ id: "s1", sampleLabel: "E-001", clusterId: "B-12" }),
        sample({ id: "s2", sampleLabel: "E-002" }),
      ],
    });
    expect(json.samples.find((row) => row.id === "s1")?.clusterId).toBe("B-12");
    expect(json.samples.find((row) => row.id === "s2")?.clusterId).toBeNull();
  });

  it("sorts observations by id so regeneration is stable", () => {
    const first = analysisJsonText(input());
    const second = analysisJsonText(input());
    expect(second).toBe(first);
    const json = buildAnalysisJson(input());
    expect(json.observations.map((observation) => observation.id)).toEqual(["o1", "o2"]);
  });
});
