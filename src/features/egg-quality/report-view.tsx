"use client";

import { useCallback, useEffect, useMemo, useState, type ReactNode } from "react";
import { Button } from "@/components/ui";
import { computeDerived } from "@/lib/egg-quality/engine";
import { analysisJsonText, type StatisticSubject } from "@/lib/egg-quality/export";
import { EGG_QUALITY_DB_NAME, EGG_QUALITY_DB_VERSION, EGG_QUALITY_SCHEMA_VERSION } from "@/lib/egg-quality/schema";
import {
  MEASUREMENT_FIELDS,
  MEASUREMENT_FIELD_KEYS,
  type EggSample,
  type MeasurementFieldKey,
  type ObservationType,
  type SpeciesId,
} from "@/lib/egg-quality/schema";
import { REGISTRY_VERSION } from "@/lib/egg-quality/registry";
import {
  QUANTILE_CONVENTION,
  OUTLIER_RULE_ID,
  summarisePerEgg,
  type NumericSummary,
} from "@/lib/egg-quality/stats";
import { formulaProvenance, type FormulaProvenance } from "@/lib/egg-quality/provenance";
import type { Locale } from "@/lib/i18n";
import {
  currentDatasetVersionNumber,
  loadDerivedValues,
  loadProjectBundle,
  sampleIndex,
  type ProjectBundle,
} from "./data";
import { JSON_MIME, exportFileStem } from "./export-actions";
import { ExportActions, ExportHistory, type ExportAction } from "./export-controls";
import {
  densityMethodLabel,
  derivationLabel,
  fieldLabel,
  formatNumber,
  formatTimestamp,
  formatUnit,
  nowIso,
  observationTypeLabel,
  speciesLabel,
  strengthOrientationLabel,
  translate,
} from "./format";
import { toPanelSummary, type PanelExclusion, type PanelSummary } from "./stats-adapter";
import { EmptyState, ErrorState, LoadingState, ObjectBadge, ScrollArea, Stamp, Td, Th } from "./ui";

/**
 * Report view (A14).
 *
 * Every required section is present in one printable page: project identity,
 * dataset version, observation type, species, methods and protocol, selected
 * formulas with their versions, units, raw measurements, derived values,
 * statistics with n and their definitions, excluded and invalid observations,
 * the standing limitations, the generation timestamp, the product version and
 * the scientific-status statement.
 *
 * Regeneration is deterministic because the engine clock is the observation's
 * own `createdAt`, not the render time. Only the reported generation timestamp
 * differs between two regenerations of unchanged data, and the page says so.
 *
 * The report stays text and tables. A chart in a report would need its numbers
 * beside it anyway, and print-CSS treats a table better than a scaled drawing.
 */

const MAX_OBSERVATIONS = 500;

interface DerivedRow {
  readonly provenance: FormulaProvenance;
  readonly value: number | null;
  readonly unit: string;
  readonly status: string;
}

interface FormulaInReport {
  readonly provenance: FormulaProvenance;
  readonly unit: string;
}

interface MeasurementCoverage {
  readonly field: MeasurementFieldKey;
  readonly recorded: number;
  readonly unusual: number;
  readonly missing: number;
  readonly total: number;
}

interface ReportData {
  readonly bundle: ProjectBundle;
  readonly derivedByObservation: ReadonlyMap<string, readonly DerivedRow[]>;
  readonly speciesWarnings: readonly string[];
  readonly statistics: readonly {
    readonly label: string;
    /** The unconverted summary, so the analysis export carries the typed statistics. */
    readonly raw: NumericSummary;
    readonly summary: PanelSummary;
    readonly excluded: readonly PanelExclusion[];
  }[];
  readonly formulas: readonly FormulaInReport[];
  readonly exclusions: readonly (PanelExclusion & { readonly parameterLabel: string })[];
  readonly measurements: readonly MeasurementCoverage[];
  readonly observationTypes: readonly { readonly type: ObservationType; readonly count: number }[];
  readonly datasetVersionsInUse: readonly number[];
  readonly speciesInUse: readonly SpeciesId[];
}

function buildReport(bundle: ProjectBundle): ReportData {
  const samples = sampleIndex(bundle.samples);
  const derivedByObservation = new Map<string, readonly DerivedRow[]>();
  const series = new Map<string, { readonly label: string; readonly unit: string; readonly values: Map<string, number> }>();
  const speciesWarnings = new Set<string>();
  const observations = bundle.observations.slice(0, MAX_OBSERVATIONS);

  for (const observation of observations) {
    const sample = samples.get(observation.sampleId);
    const computed = computeDerived({
      projectId: observation.projectId,
      observationId: observation.id,
      datasetVersion: observation.datasetVersion,
      species: sample?.species ?? "chicken",
      observationType: observation.observationType,
      measurements: observation.measurements,
      computedAt: observation.createdAt,
      albumenHeightPoints: sample?.protocol.albumenHeightPoints ?? null,
      includeInterpretations: true,
    });

    derivedByObservation.set(
      observation.id,
      computed.derivedValues.flatMap((value) => {
        const evaluation = computed.evaluations.find((entry) => entry.formulaId === value.formulaId);
        if (!evaluation) return [];
        return [{ provenance: evaluation.provenance, value: value.value, unit: value.unit, status: value.status }];
      }),
    );

    for (const evaluation of computed.evaluations) {
      for (const warning of evaluation.warnings) {
        speciesWarnings.add(`${evaluation.formulaId}: ${warning.message}`);
      }
    }
    for (const blocked of computed.blocked) {
      speciesWarnings.add(`${blocked.formulaId}: ${blocked.message}`);
    }
    for (const outcome of computed.interpretations) {
      if (outcome.status === "species-gated") speciesWarnings.add(`${outcome.formulaId}: ${outcome.message}`);
    }

    for (const value of computed.derivedValues) {
      if (value.value === null) continue;
      const existing = series.get(value.formulaId);
      const evaluation = computed.evaluations.find((entry) => entry.formulaId === value.formulaId);
      const label = evaluation?.provenance.outputLabel ?? value.formulaId;
      const bucket = existing ?? { label, unit: value.unit, values: new Map<string, number>() };
      bucket.values.set(observation.id, value.value);
      series.set(value.formulaId, bucket);
    }
  }

  const statistics = Array.from(series.entries())
    .sort(([left], [right]) => left.localeCompare(right))
    .slice(0, 12)
    .map(([formulaId, bucket]) => {
      const rows = observations.flatMap((observation) => {
        const sample = samples.get(observation.sampleId);
        if (!sample) return [];
        return [
          {
            observationId: observation.id,
            observationType: observation.observationType,
            sample: {
              id: sample.id,
              projectId: sample.projectId,
              flockId: sample.flockId,
              treatmentId: sample.treatmentId,
              replicate: sample.replicate,
            },
            value: bucket.values.get(observation.id) ?? null,
          },
        ];
      });
      const result = summarisePerEgg({
        projectId: bundle.project.id,
        parameter: {
          parameterKey: `derived:${formulaId}`,
          label: `${formulaId} · ${bucket.label}`,
          unit: bucket.unit,
          protocolKey: "mixed-protocol",
        },
        observations: rows,
        treatments: bundle.treatments,
        varianceBasis: "sample",
      });
      return {
        label: `${formulaId} · ${bucket.label}`,
        raw: result.summary,
        summary: toPanelSummary(result.summary),
        excluded: result.excluded.map((exclusion) => ({
          observationId: exclusion.observationId,
          reason: exclusion.reason,
          message: exclusion.message,
        })),
      };
    });

  const formulas = Array.from(new Set(Array.from(series.keys())).values())
    .sort((left, right) => left.localeCompare(right))
    .flatMap((formulaId) => {
      const provenance = formulaProvenance(formulaId);
      const bucket = series.get(formulaId);
      if (!provenance || !bucket) return [];
      return [{ provenance, unit: bucket.unit }];
    });

  const measurements = MEASUREMENT_FIELD_KEYS.map((field) => {
    let recorded = 0;
    let unusual = 0;
    for (const observation of observations) {
      const entry = observation.measurements[field];
      if (!entry) continue;
      recorded += 1;
      if (entry.quality === "unusual") unusual += 1;
    }
    return { field, recorded, unusual, missing: observations.length - recorded, total: observations.length };
  }).filter((entry) => entry.recorded > 0);

  const typeCounts = new Map<ObservationType, number>();
  for (const observation of observations) {
    typeCounts.set(observation.observationType, (typeCounts.get(observation.observationType) ?? 0) + 1);
  }

  return {
    bundle,
    derivedByObservation,
    speciesWarnings: Array.from(speciesWarnings).sort((left, right) => left.localeCompare(right)),
    statistics,
    formulas,
    exclusions: statistics.flatMap((entry) =>
      entry.excluded.map((exclusion) => ({ ...exclusion, parameterLabel: entry.label })),
    ),
    measurements,
    observationTypes: (["individual", "aggregate", "synthetic"] as const).flatMap((type) => {
      const count = typeCounts.get(type) ?? 0;
      return count > 0 ? [{ type, count }] : [];
    }),
    datasetVersionsInUse: Array.from(new Set(observations.map((observation) => observation.datasetVersion))).sort(
      (left, right) => left - right,
    ),
    speciesInUse: Array.from(new Set(bundle.samples.map((sample) => sample.species))).sort((left, right) =>
      left.localeCompare(right),
    ),
  };
}

function protocolSummary(sample: EggSample | undefined, locale: Locale): string {
  const tr = translate(locale);
  if (!sample) return tr("eqUnspecified");
  const parts = [
    `${tr("eqProtocolAlbumenPoints")}: ${String(sample.protocol.albumenHeightPoints)}`,
    `${tr("eqProtocolThicknessSites")}: ${sample.protocol.thicknessLocations.join(", ") || tr("eqUnspecified")}`,
    `${tr("eqProtocolMembrane")}: ${
      sample.protocol.shellMembraneIncluded === true
        ? tr("eqProtocolMembraneIncluded")
        : sample.protocol.shellMembraneIncluded === false
          ? tr("eqProtocolMembraneExcluded")
          : tr("eqUnspecified")
    }`,
    `${tr("eqProtocolDensityMethod")}: ${densityMethodLabel(locale, sample.protocol.densityMethod)}`,
    `${tr("eqProtocolOrientation")}: ${strengthOrientationLabel(locale, sample.protocol.strengthOrientation)}`,
  ];
  return parts.join(" · ");
}

function Section({
  id,
  title,
  children,
}: {
  id: string;
  title: string;
  children: ReactNode;
}) {
  return (
    <section className="eq-report-section rounded-md border border-line p-4 break-inside-avoid" aria-labelledby={id}>
      <h3 id={id} className="text-base font-semibold text-foreground">
        {title}
      </h3>
      <div className="mt-2">{children}</div>
    </section>
  );
}

export function ReportView({
  locale,
  projectId,
  appVersion,
}: {
  locale: Locale;
  projectId: string;
  appVersion: string;
}) {
  const tr = useMemo(() => translate(locale), [locale]);
  const [state, setState] = useState<
    | { readonly status: "loading" }
    | { readonly status: "error"; readonly message: string }
    | { readonly status: "ready"; readonly report: ReportData }
  >({ status: "loading" });
  const [generatedAt, setGeneratedAt] = useState("");
  const [expanded, setExpanded] = useState<string | null>(null);
  /** Bumped after a recorded export so the history below reloads from the store. */
  const [exportToken, setExportToken] = useState(0);

  const load = useCallback(async () => {
    try {
      const bundle = await loadProjectBundle(projectId);
      if (!bundle) {
        setState({ status: "error", message: tr("eqLoadError") });
        return;
      }
      setState({ status: "ready", report: buildReport(bundle) });
      setGeneratedAt(nowIso());
    } catch (error) {
      setState({ status: "error", message: error instanceof Error ? error.message : tr("eqLoadError") });
    }
  }, [projectId, tr]);

  /**
   * Initial load, once per loader identity. The call sits inside an async wrapper
   * so the effect body only starts the loader, which is the shape
   * react-hooks/set-state-in-effect accepts (same as the Product 003 workspaces);
   * the loader still owns its state writes.
   */
  useEffect(() => {
    void (async () => {
      await load();
    })();
  }, [load]);

  const samples = useMemo<ReadonlyMap<string, EggSample>>(
    () => (state.status === "ready" ? sampleIndex(state.report.bundle.samples) : new Map<string, EggSample>()),
    [state],
  );

  if (state.status === "loading") return <LoadingState label={tr("eqLoading")} />;
  if (state.status === "error") {
    return <ErrorState message={state.message} onRetry={() => void load()} retryLabel={tr("eqRetry")} />;
  }

  const {
    bundle,
    derivedByObservation,
    speciesWarnings,
    statistics,
    formulas,
    exclusions,
    measurements,
    observationTypes,
    datasetVersionsInUse,
    speciesInUse,
  } = state.report;
  const observations = bundle.observations.slice(0, MAX_OBSERVATIONS);

  /**
   * The analysis document of this report.
   *
   * It is built at click time from the store, so the derived values are the ones
   * actually stored rather than the ones recomputed for display. Statistics travel
   * with their definitions and n; treatment-level summaries are exported from the
   * statistics section, where the grouping policy is chosen, and the note under the
   * button says so.
   */
  const statisticSubjects: readonly StatisticSubject[] = statistics.map((entry) => ({
    id: entry.raw.parameter.parameterKey,
    label: entry.label,
    summary: entry.raw,
  }));
  const analysisActions: readonly ExportAction[] = [
    {
      id: "analysis",
      label: tr("eqExportAnalysis"),
      disabledReason: observations.length === 0 ? tr("eqExportDisabledNoObservations") : null,
      run: async () => {
        const derivedValues = await loadDerivedValues(bundle.project.id);
        const text = analysisJsonText({
          project: bundle.project,
          samples: bundle.samples,
          observations: bundle.observations,
          derivedValues,
          datasetVersions: bundle.datasetVersions,
          statistics: statisticSubjects,
          exportedAt: nowIso(),
          appVersion,
        });
        return {
          fileName: `${exportFileStem("analysis")}.json`,
          text,
          rowCount: observations.length,
          format: "json" as const,
          mime: JSON_MIME,
        };
      },
    },
  ];

  if (observations.length === 0) {
    return <EmptyState>{tr("eqReportEmpty")}</EmptyState>;
  }

  return (
    <div className="eq-report min-w-0">
      <div className="flex flex-wrap items-center justify-end gap-2 print:hidden">
        <Button variant="outline" onClick={() => window.print()}>
          {tr("eqPrint")}
        </Button>
      </div>

      {/**
       * Exports and their history. The analysis document is one project's
       * scientific record and is not the whole-database backup on the backup
       * page: the two files are labelled apart in both places.
       *
       * The block is `print:hidden` because it is machine state, not part of the
       * report; the report itself stays text and tables.
       */}
      <div id="eq-exports" className="mt-4 scroll-mt-24 rounded-md border border-line p-4 print:hidden">
        <h2 className="text-base font-semibold text-foreground">{tr("eqExportTitle")}</h2>
        <p className="mt-1 max-w-2xl text-sm leading-relaxed text-muted">{tr("eqExportAnalysisLead")}</p>
        <div className="mt-3">
          <ExportActions
            locale={locale}
            projectId={projectId}
            datasetVersion={currentDatasetVersionNumber(bundle.datasetVersions)}
            actions={analysisActions}
            onRecorded={() => setExportToken((current) => current + 1)}
          />
        </div>
        <p className="mt-2 max-w-2xl text-xs leading-relaxed text-muted">{tr("eqExportAnalysisNote")}</p>

        <div className="mt-4 border-t border-line pt-3">
          <h3 className="text-sm font-semibold text-foreground">{tr("eqExportHistory")}</h3>
          <p className="mt-1 max-w-2xl text-xs leading-relaxed text-muted">{tr("eqExportHistoryLead")}</p>
          <ExportHistory locale={locale} projectId={projectId} reloadToken={exportToken} />
        </div>
        <p className="mt-2 text-xs text-muted">{tr("eqExportNotPrinted")}</p>
      </div>

      <div className="mt-4 space-y-4">
        <Section id="eq-report-header" title={tr("eqReportHeader")}>
          <dl className="grid gap-x-6 gap-y-2 text-sm sm:grid-cols-2">
            <div>
              <dt className="text-xs uppercase tracking-wide text-muted">{tr("eqProject")}</dt>
              <dd className="break-words text-foreground">{bundle.project.name}</dd>
            </div>
            <div>
              <dt className="text-xs uppercase tracking-wide text-muted">{tr("eqProjectName")}</dt>
              <dd className="break-all font-mono text-xs text-foreground">{bundle.project.id}</dd>
            </div>
            <div>
              <dt className="text-xs uppercase tracking-wide text-muted">{tr("eqResearcher")}</dt>
              <dd className="break-words text-foreground">{bundle.project.research.researcher || tr("eqUnspecified")}</dd>
            </div>
            <div>
              <dt className="text-xs uppercase tracking-wide text-muted">{tr("eqInstitution")}</dt>
              <dd className="break-words text-foreground">{bundle.project.research.institution || tr("eqUnspecified")}</dd>
            </div>
            <div>
              <dt className="text-xs uppercase tracking-wide text-muted">{tr("eqSpeciesScope")}</dt>
              <dd className="break-words text-foreground">
                {speciesInUse.length === 0 ? tr("eqUnspecified") : speciesInUse.map((species) => speciesLabel(locale, species)).join(", ")}
              </dd>
            </div>
            <div>
              <dt className="text-xs uppercase tracking-wide text-muted">{tr("eqObservationType")}</dt>
              <dd className="break-words text-foreground">
                {observationTypes.map((entry) => `${observationTypeLabel(locale, entry.type)}: ${entry.count}`).join(" · ")}
              </dd>
            </div>
            <div>
              <dt className="text-xs uppercase tracking-wide text-muted">{tr("eqReportDatasetVersion")}</dt>
              <dd className="break-words font-mono text-xs text-foreground">
                {datasetVersionsInUse.map((version) => `v${version}`).join(", ")}
                {bundle.datasetVersions.length > 0
                  ? ` · ${tr("eqSnapshotCurrent")} v${Math.max(...bundle.datasetVersions.map((record) => record.version))}`
                  : ""}
              </dd>
            </div>
            <div>
              <dt className="text-xs uppercase tracking-wide text-muted">{tr("eqReportGenerated")}</dt>
              <dd className="font-mono text-xs text-foreground">{generatedAt}</dd>
            </div>
            <div>
              <dt className="text-xs uppercase tracking-wide text-muted">{tr("eqReportProductVersion")}</dt>
              <dd className="font-mono text-xs text-foreground">
                {`${appVersion} · schema ${EGG_QUALITY_SCHEMA_VERSION} · registry ${REGISTRY_VERSION}`}
              </dd>
            </div>
            <div>
              <dt className="text-xs uppercase tracking-wide text-muted">{tr("eqReportStorage")}</dt>
              <dd className="font-mono text-xs text-foreground">{`${EGG_QUALITY_DB_NAME} v${EGG_QUALITY_DB_VERSION}`}</dd>
            </div>
          </dl>
          <p className="mt-3 text-xs leading-relaxed text-muted">{tr("eqReportDeterministic")}</p>
        </Section>

        <Section id="eq-report-methods" title={tr("eqReportMethods")}>
          <p className="text-xs leading-relaxed text-muted">{tr("eqReportMethodsLead")}</p>
          <ScrollArea label={tr("eqReportMethods")}>
            <table className="w-full min-w-[40rem] border-collapse">
              <thead className="border-b border-line">
                <tr>
                  <Th>{tr("eqSampleLabel")}</Th>
                  <Th>{tr("species")}</Th>
                  <Th>{tr("eqProtocol")}</Th>
                </tr>
              </thead>
              <tbody>
                {bundle.samples.map((sample) => (
                  <tr key={sample.id} className="border-b border-line/60 last:border-0">
                    <Td className="whitespace-nowrap text-xs">{sample.sampleLabel}</Td>
                    <Td className="whitespace-nowrap text-xs">{speciesLabel(locale, sample.species)}</Td>
                    <Td className="text-xs leading-relaxed text-muted">{protocolSummary(sample, locale)}</Td>
                  </tr>
                ))}
              </tbody>
            </table>
          </ScrollArea>

          <h4 className="mt-4 text-sm font-semibold text-foreground">{tr("eqReportUnits")}</h4>
          <p className="mt-1 text-xs leading-relaxed text-muted">{tr("eqReportUnitsLead")}</p>
          <ScrollArea label={tr("eqReportUnits")}>
            <table className="w-full min-w-[32rem] border-collapse">
              <thead className="border-b border-line">
                <tr>
                  <Th>{tr("eqParameter")}</Th>
                  <Th>{tr("eqUnit")}</Th>
                  <Th className="text-right">{tr("eqChartRecorded")}</Th>
                  <Th className="text-right">{tr("eqChartUnusualCount")}</Th>
                  <Th className="text-right">{tr("eqChartMissingCount")}</Th>
                </tr>
              </thead>
              <tbody>
                {measurements.map((entry) => (
                  <tr key={entry.field} className="border-b border-line/60 last:border-0">
                    <Td className="text-xs">{fieldLabel(locale, entry.field)}</Td>
                    <Td className="whitespace-nowrap font-mono text-xs">{formatUnit(MEASUREMENT_FIELDS[entry.field].canonicalUnit)}</Td>
                    <Td className="text-right font-mono text-xs">{entry.recorded}</Td>
                    <Td className="text-right font-mono text-xs">{entry.unusual}</Td>
                    <Td className="text-right font-mono text-xs">{entry.missing}</Td>
                  </tr>
                ))}
              </tbody>
            </table>
          </ScrollArea>
        </Section>

        <Section id="eq-report-observations" title={tr("eqReportObservationIds")}>
          <ScrollArea label={tr("eqReportObservationIds")}>
            <table className="w-full min-w-[42rem] border-collapse">
              <thead className="border-b border-line">
                <tr>
                  <Th>id</Th>
                  <Th>{tr("eqSampleLabel")}</Th>
                  <Th>{tr("eqObservationType")}</Th>
                  <Th>{tr("species")}</Th>
                  <Th>{tr("eqCreatedAt")}</Th>
                  <Th className="text-right">{tr("eqReportDatasetVersion")}</Th>
                </tr>
              </thead>
              <tbody>
                {observations.map((observation) => {
                  const sample = samples.get(observation.sampleId);
                  return (
                    <tr key={observation.id} className="border-b border-line/60 last:border-0">
                      <Td className="font-mono text-xs">{observation.id}</Td>
                      <Td className="text-xs">{sample?.sampleLabel ?? observation.sampleId}</Td>
                      <Td>
                        <ObjectBadge type={observation.observationType} locale={locale} />
                      </Td>
                      <Td className="whitespace-nowrap text-xs">
                        {sample ? speciesLabel(locale, sample.species) : tr("eqUnspecified")}
                      </Td>
                      <Td className="whitespace-nowrap font-mono text-xs text-muted">
                        {observation.createdAt.slice(0, 16).replace("T", " ")}
                      </Td>
                      <Td className="text-right font-mono text-xs text-muted">{observation.datasetVersion}</Td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </ScrollArea>
        </Section>

        <Section id="eq-report-raw" title={tr("eqReportRaw")}>
          <p className="text-xs leading-relaxed text-muted">{tr("eqProtocolFields")}</p>
          <div className="mt-3 space-y-3">
            {observations.map((observation) => (
              <div key={observation.id} className="rounded-md border border-line p-3 break-inside-avoid">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <Stamp>{observation.id}</Stamp>
                  <span className="text-xs text-muted">{protocolSummary(samples.get(observation.sampleId), locale)}</span>
                </div>
                <ul className="mt-2 grid gap-x-6 gap-y-1 text-xs sm:grid-cols-2">
                  {MEASUREMENT_FIELD_KEYS.filter((field) => observation.measurements[field]).map((field: MeasurementFieldKey) => {
                    const entry = observation.measurements[field];
                    if (!entry) return null;
                    return (
                      <li key={field} className="flex flex-wrap items-baseline justify-between gap-2">
                        <span className="text-muted">{fieldLabel(locale, field)}</span>
                        <span className="font-mono text-foreground">
                          {entry.readings.map((reading) => formatNumber(reading.value, true)).join(" / ")}{" "}
                          {formatUnit(entry.unit)}
                          {entry.quality === "unusual" ? ` · ${tr("eqUnusual")}` : ""}
                        </span>
                      </li>
                    );
                  })}
                </ul>
              </div>
            ))}
          </div>
        </Section>

        <Section id="eq-report-derived" title={tr("eqReportDerived")}>
          <ScrollArea label={tr("eqReportDerived")}>
            <table className="w-full min-w-[44rem] border-collapse">
              <thead className="border-b border-line">
                <tr>
                  <Th>{tr("eqFormulaId")}</Th>
                  <Th>{tr("eqFormulaVersion")}</Th>
                  <Th>{tr("eqReportObservationIds")}</Th>
                  <Th className="text-right">{tr("eqValue")}</Th>
                </tr>
              </thead>
              <tbody>
                {observations.flatMap((observation) => {
                  const rows = derivedByObservation.get(observation.id) ?? [];
                  return rows.map((row) => {
                    const formulaId = row.provenance.formulaId;
                    const expandedRow = expanded === `${observation.id}:${formulaId}`;
                    return (
                      <tr key={`${observation.id}:${formulaId}`} className="border-b border-line/60 align-top last:border-0">
                        <Td>
                          <button
                            type="button"
                            className="text-left font-mono text-xs underline-offset-2 hover:underline"
                            aria-expanded={expandedRow}
                            onClick={() => setExpanded(expandedRow ? null : `${observation.id}:${formulaId}`)}
                          >
                            {formulaId}
                          </button>
                          {expandedRow ? (
                            <span className="mt-1 block max-w-md break-words text-[11px] leading-relaxed text-muted">
                              {`${row.provenance.equation} · ${row.provenance.references.map((reference) => reference.citation).join(" ")}`}
                            </span>
                          ) : null}
                        </Td>
                        <Td className="font-mono text-xs">{row.provenance.version}</Td>
                        <Td className="font-mono text-[11px] text-muted">{observation.id}</Td>
                        <Td className="whitespace-nowrap text-right font-mono text-xs">
                          {row.value === null ? tr("eqMissingInput") : `${formatNumber(row.value, true)} ${formatUnit(row.unit)}`}
                          {row.status === "estimate" ? <span className="ml-1 text-accent">{tr("eqEstimate")}</span> : null}
                        </Td>
                      </tr>
                    );
                  });
                })}
              </tbody>
            </table>
          </ScrollArea>
        </Section>

        <Section id="eq-report-formulas" title={tr("eqReportFormulas")}>
          <p className="text-xs leading-relaxed text-muted">{tr("eqReportFormulasLead")}</p>
          {formulas.length === 0 ? (
            <div className="mt-3">
              <EmptyState>{tr("eqNoDerived")}</EmptyState>
            </div>
          ) : (
            <ul className="mt-3 space-y-3">
              {formulas.map((entry) => (
                <li key={entry.provenance.formulaId} className="break-inside-avoid">
                  <div className="flex flex-wrap items-baseline gap-2">
                    <span className="font-mono text-xs text-foreground">{entry.provenance.formulaId}</span>
                    <Stamp>{`v${entry.provenance.version}`}</Stamp>
                    <span className="text-sm text-foreground">{entry.provenance.outputLabel}</span>
                    <span className="font-mono text-xs text-muted">{formatUnit(entry.unit)}</span>
                  </div>
                  <p className="mt-1 text-xs leading-relaxed text-muted">
                    {`${derivationLabel(locale, entry.provenance.derivationClass)} · ${entry.provenance.equation}`}
                  </p>
                  <p className="mt-1 text-[11px] leading-relaxed text-muted">
                    {entry.provenance.references
                      .map((reference) => `${reference.citation}${reference.doiOrUrl ? ` ${reference.doiOrUrl}` : ""}`)
                      .join(" · ")}
                  </p>
                </li>
              ))}
            </ul>
          )}
        </Section>

        <Section id="eq-report-species" title={tr("eqReportSpeciesWarnings")}>
          {speciesWarnings.length === 0 ? (
            <p className="text-sm text-muted">{tr("eqCrossFieldClean")}</p>
          ) : (
            <ul className="space-y-1.5 text-xs leading-relaxed text-amber-800 dark:text-amber-200">
              {speciesWarnings.map((warning) => (
                <li key={warning}>{warning}</li>
              ))}
            </ul>
          )}
        </Section>

        <Section id="eq-report-stats" title={tr("eqReportStats")}>
          <p className="text-xs leading-relaxed text-muted">{tr("eqReportStatsMethods")}</p>
          {statistics.length === 0 ? (
            <div className="mt-3">
              <EmptyState>{tr("eqStatsEmpty")}</EmptyState>
            </div>
          ) : (
            <div className="mt-3">
              <ScrollArea label={tr("eqReportStats")}>
                <table className="w-full min-w-[44rem] border-collapse">
                  <thead className="border-b border-line">
                    <tr>
                      <Th>{tr("eqParameter")}</Th>
                      <Th className="text-right">{tr("eqStatN")}</Th>
                      <Th className="text-right">{tr("eqStatMissing")}</Th>
                      <Th className="text-right">{tr("eqStatInvalid")}</Th>
                      <Th className="text-right">{tr("eqStatMean")}</Th>
                      <Th className="text-right">{tr("eqStatStandardDeviation")}</Th>
                      <Th className="text-right">{tr("eqStatMedian")}</Th>
                    </tr>
                  </thead>
                  <tbody>
                    {statistics.map((entry) => {
                      const pick = (id: string) => entry.summary.statistics.find((statistic) => statistic.id === id)?.value ?? null;
                      return (
                        <tr key={entry.label} className="border-b border-line/60 last:border-0">
                          <Td className="text-xs">{entry.label}</Td>
                          <Td className="text-right font-mono text-xs">{entry.summary.n}</Td>
                          <Td className="text-right font-mono text-xs">{entry.summary.missing}</Td>
                          <Td className="text-right font-mono text-xs">{entry.summary.invalid}</Td>
                          <Td className="text-right font-mono text-xs">{formatNumber(pick("mean"), true) || tr("eqUndefined")}</Td>
                          <Td className="text-right font-mono text-xs">
                            {formatNumber(pick("standardDeviation"), true) || tr("eqUndefined")}
                          </Td>
                          <Td className="text-right font-mono text-xs">{formatNumber(pick("median"), true) || tr("eqUndefined")}</Td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </ScrollArea>
            </div>
          )}
          <p className="mt-2 text-xs leading-relaxed text-muted">{`${QUANTILE_CONVENTION} · ${OUTLIER_RULE_ID}`}</p>
          <p className="mt-1 text-xs leading-relaxed text-muted">{tr("eqProtocolPooling")}</p>

          <h4 className="mt-4 text-sm font-semibold text-foreground">{tr("eqReportExcluded")}</h4>
          {exclusions.length === 0 ? (
            <p className="mt-1 text-xs leading-relaxed text-muted">{tr("eqSkippedNone")}</p>
          ) : (
            <ul className="mt-1 space-y-1 text-xs leading-relaxed text-muted">
              {exclusions.slice(0, 50).map((exclusion) => (
                <li key={`${exclusion.parameterLabel}:${exclusion.observationId}:${exclusion.reason}`} className="font-mono">
                  {`${exclusion.observationId} · ${exclusion.parameterLabel} · ${exclusion.reason} · ${exclusion.message}`}
                </li>
              ))}
            </ul>
          )}
        </Section>

        <Section id="eq-report-limitations" title={tr("eqLimitationsTitle")}>
          <ul className="space-y-2 text-xs leading-relaxed text-muted">
            <li>{tr("eqLimitationsScope")}</li>
            <li>{tr("eqSpeciesHardGate")}</li>
            <li>{tr("eqNoThreshold")}</li>
            <li>{tr("eqMissingNotZero")}</li>
            <li>{tr("eqSyntheticExcluded")}</li>
          </ul>
          <p className="mt-3 text-xs leading-relaxed text-muted">{tr("eqNoInference")}</p>
        </Section>

        <Section id="eq-report-status" title={tr("eqReportStatus")}>
          <p className="text-sm leading-relaxed text-muted">{tr("eqScientificStatement")}</p>
          <p className="mt-2 text-sm leading-relaxed text-muted">{tr("eqStatusLine")}</p>
          <dl className="mt-3 grid gap-x-6 gap-y-2 text-xs sm:grid-cols-3">
            <div>
              <dt className="text-muted">{tr("eqSamplesCount")}</dt>
              <dd className="font-mono text-foreground">{bundle.samples.length}</dd>
            </div>
            <div>
              <dt className="text-muted">{tr("eqObservationsCount")}</dt>
              <dd className="font-mono text-foreground">{bundle.observations.length}</dd>
            </div>
            <div>
              <dt className="text-muted">{tr("eqContentsVersions")}</dt>
              <dd className="font-mono text-foreground">{bundle.datasetVersions.length}</dd>
            </div>
          </dl>
          <p className="mt-3 font-mono text-[11px] text-muted">{`${tr("eqReportGenerated")}: ${formatTimestamp(generatedAt)}`}</p>
        </Section>
      </div>
    </div>
  );
}
