"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import { Button } from "@/components/ui";
import { computeDerived } from "@/lib/egg-quality/engine";
import { EGG_QUALITY_DB_NAME, EGG_QUALITY_DB_VERSION, EGG_QUALITY_SCHEMA_VERSION } from "@/lib/egg-quality/schema";
import { MEASUREMENT_FIELD_KEYS, type EggSample, type MeasurementFieldKey } from "@/lib/egg-quality/schema";
import { REGISTRY_VERSION } from "@/lib/egg-quality/registry";
import { summarisePerEgg } from "@/lib/egg-quality/stats";
import type { FormulaProvenance } from "@/lib/egg-quality/provenance";
import type { Locale } from "@/lib/i18n";
import { loadProjectBundle, sampleIndex, type ProjectBundle } from "./data";
import {
  densityMethodLabel,
  fieldLabel,
  formatNumber,
  formatUnit,
  nowIso,
  speciesLabel,
  strengthOrientationLabel,
  translate,
} from "./format";
import { toPanelSummary, type PanelSummary } from "./stats-adapter";
import { EmptyState, ErrorState, LoadingState, ObjectBadge, ScrollArea, Stamp, Td, Th } from "./ui";

/**
 * Report view (A14). Every required section is present in one printable page:
 * observation ids, raw measurements with units and protocol fields, derived
 * values with formula id and version, species-scope warnings, storage context,
 * statistics with n, the generation timestamp, the product version and the
 * standing scientific-status statement.
 *
 * Regeneration is deterministic because the engine clock is the observation's
 * own `createdAt`, not the render time. Only the reported generation timestamp
 * differs between two regenerations of unchanged data, and the page says so.
 */

const MAX_OBSERVATIONS = 500;

interface DerivedRow {
  readonly provenance: FormulaProvenance;
  readonly value: number | null;
  readonly unit: string;
  readonly status: string;
}

interface ReportData {
  readonly bundle: ProjectBundle;
  readonly derivedByObservation: ReadonlyMap<string, readonly DerivedRow[]>;
  readonly speciesWarnings: readonly string[];
  readonly statistics: readonly { readonly label: string; readonly summary: PanelSummary }[];
}

function buildReport(bundle: ProjectBundle): ReportData {
  const samples = sampleIndex(bundle.samples);
  const derivedByObservation = new Map<string, readonly DerivedRow[]>();
  const series = new Map<string, { readonly label: string; readonly unit: string; readonly values: Map<string, number> }>();
  const speciesWarnings = new Set<string>();

  for (const observation of bundle.observations.slice(0, MAX_OBSERVATIONS)) {
    const sample = samples.get(observation.sampleId);
    const computed = computeDerived({
      projectId: observation.projectId,
      observationId: observation.id,
      datasetVersion: observation.datasetVersion,
      species: sample?.species ?? "chicken",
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
      const rows = bundle.observations
        .slice(0, MAX_OBSERVATIONS)
        .flatMap((observation) => {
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
      return { label: `${formulaId} · ${bucket.label}`, summary: toPanelSummary(result.summary) };
    });

  return {
    bundle,
    derivedByObservation,
    speciesWarnings: Array.from(speciesWarnings).sort((left, right) => left.localeCompare(right)),
    statistics,
  };
}

function protocolSummary(sample: ProjectBundle["samples"][number] | undefined, locale: Locale): string {
  const tr = translate(locale);
  if (!sample) return tr("eqUnspecified");
  const parts = [
    `${tr("eqProtocolAlbumenPoints")}: ${String(sample.protocol.albumenHeightPoints)}`,
    `${tr("eqProtocolThicknessSites")}: ${sample.protocol.thicknessLocations.join(", ") || tr("eqUnspecified")}`,
    `${tr("eqProtocolDensityMethod")}: ${densityMethodLabel(locale, sample.protocol.densityMethod)}`,
    `${tr("eqProtocolOrientation")}: ${strengthOrientationLabel(locale, sample.protocol.strengthOrientation)}`,
  ];
  return parts.join(" · ");
}

export function ReportView({ locale, projectId }: { locale: Locale; projectId: string }) {
  const tr = useMemo(() => translate(locale), [locale]);
  const [state, setState] = useState<
    { readonly status: "loading" } | { readonly status: "error"; readonly message: string } | { readonly status: "ready"; readonly report: ReportData }
  >({ status: "loading" });
  const [generatedAt, setGeneratedAt] = useState("");
  const [expanded, setExpanded] = useState<string | null>(null);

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

  useEffect(() => {
    void load();
  }, [load]);

  const samples = useMemo<ReadonlyMap<string, EggSample>>(
    () => (state.status === "ready" ? sampleIndex(state.report.bundle.samples) : new Map<string, EggSample>()),
    [state],
  );

  if (state.status === "loading") return <LoadingState label={tr("eqLoading")} />;
  if (state.status === "error") {
    return <ErrorState message={state.message} onRetry={() => void load()} retryLabel={tr("eqRetry")} />;
  }

  const { bundle, derivedByObservation, speciesWarnings, statistics } = state.report;
  const observations = bundle.observations.slice(0, MAX_OBSERVATIONS);

  if (observations.length === 0) {
    return <EmptyState>{tr("eqReportEmpty")}</EmptyState>;
  }

  return (
    <div className="min-w-0">
      <div className="flex flex-wrap items-center justify-end gap-2 print:hidden">
        <Button variant="outline" onClick={() => window.print()}>
          {tr("eqPrint")}
        </Button>
      </div>

      <div className="mt-4 space-y-4">
        <section className="rounded-md border border-line p-4 break-inside-avoid" aria-labelledby="eq-report-header">
          <h3 id="eq-report-header" className="text-base font-semibold text-foreground">
            {tr("eqReportHeader")}
          </h3>
          <dl className="mt-3 grid gap-x-6 gap-y-2 text-sm sm:grid-cols-2">
            <div>
              <dt className="text-xs uppercase tracking-wide text-muted">{tr("eqProject")}</dt>
              <dd className="break-words text-foreground">{bundle.project.name}</dd>
            </div>
            <div>
              <dt className="text-xs uppercase tracking-wide text-muted">{tr("eqReportGenerated")}</dt>
              <dd className="font-mono text-xs text-foreground">{generatedAt}</dd>
            </div>
            <div>
              <dt className="text-xs uppercase tracking-wide text-muted">{tr("eqReportProductVersion")}</dt>
              <dd className="font-mono text-xs text-foreground">
                {`schema ${EGG_QUALITY_SCHEMA_VERSION} · registry ${REGISTRY_VERSION}`}
              </dd>
            </div>
            <div>
              <dt className="text-xs uppercase tracking-wide text-muted">{tr("eqReportStorage")}</dt>
              <dd className="font-mono text-xs text-foreground">{`${EGG_QUALITY_DB_NAME} v${EGG_QUALITY_DB_VERSION}`}</dd>
            </div>
          </dl>
          <p className="mt-3 text-xs leading-relaxed text-muted">{tr("eqReportDeterministic")}</p>
        </section>

        <section className="rounded-md border border-line p-4 break-inside-avoid" aria-labelledby="eq-report-observations">
          <h3 id="eq-report-observations" className="text-base font-semibold text-foreground">
            {tr("eqReportObservationIds")}
          </h3>
          <ScrollArea label={tr("eqReportObservationIds")}>
            <table className="w-full min-w-[38rem] border-collapse">
              <thead className="border-b border-line">
                <tr>
                  <Th>id</Th>
                  <Th>{tr("eqSampleLabel")}</Th>
                  <Th>{tr("eqObservationType")}</Th>
                  <Th>{tr("species")}</Th>
                  <Th>{tr("eqCreatedAt")}</Th>
                </tr>
              </thead>
              <tbody>
                {observations.map((observation) => {
                  const sample = samples.get(observation.sampleId);
                  return (
                    <tr key={observation.id} className="border-b border-line/60 last:border-0">
                      <Td className="font-mono text-xs">{observation.id}</Td>
                      <Td>{sample?.sampleLabel ?? observation.sampleId}</Td>
                      <Td>
                        <ObjectBadge type={observation.observationType} locale={locale} />
                      </Td>
                      <Td>{sample ? speciesLabel(locale, sample.species) : tr("eqUnspecified")}</Td>
                      <Td className="whitespace-nowrap font-mono text-xs text-muted">{observation.createdAt.slice(0, 16).replace("T", " ")}</Td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </ScrollArea>
        </section>

        <section className="rounded-md border border-line p-4 break-inside-avoid" aria-labelledby="eq-report-raw">
          <h3 id="eq-report-raw" className="text-base font-semibold text-foreground">
            {tr("eqReportRaw")}
          </h3>
          <p className="mt-1 text-xs leading-relaxed text-muted">{tr("eqProtocolFields")}</p>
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
        </section>

        <section className="rounded-md border border-line p-4 break-inside-avoid" aria-labelledby="eq-report-derived">
          <h3 id="eq-report-derived" className="text-base font-semibold text-foreground">
            {tr("eqReportDerived")}
          </h3>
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
        </section>

        <section className="rounded-md border border-line p-4 break-inside-avoid" aria-labelledby="eq-report-species">
          <h3 id="eq-report-species" className="text-base font-semibold text-foreground">
            {tr("eqReportSpeciesWarnings")}
          </h3>
          {speciesWarnings.length === 0 ? (
            <p className="mt-2 text-sm text-muted">{tr("eqCrossFieldClean")}</p>
          ) : (
            <ul className="mt-2 space-y-1.5 text-xs leading-relaxed text-amber-800 dark:text-amber-200">
              {speciesWarnings.map((warning) => (
                <li key={warning}>{warning}</li>
              ))}
            </ul>
          )}
        </section>

        <section className="rounded-md border border-line p-4 break-inside-avoid" aria-labelledby="eq-report-stats">
          <h3 id="eq-report-stats" className="text-base font-semibold text-foreground">
            {tr("eqReportStats")}
          </h3>
          {statistics.length === 0 ? (
            <EmptyState>{tr("eqStatsEmpty")}</EmptyState>
          ) : (
            <ScrollArea label={tr("eqReportStats")}>
              <table className="w-full min-w-[40rem] border-collapse">
                <thead className="border-b border-line">
                  <tr>
                    <Th>{tr("eqParameter")}</Th>
                    <Th className="text-right">{tr("eqStatN")}</Th>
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
          )}
          <p className="mt-2 text-xs leading-relaxed text-muted">{tr("eqProtocolPooling")}</p>
        </section>

        <section className="rounded-md border border-line p-4 break-inside-avoid" aria-labelledby="eq-report-status">
          <h3 id="eq-report-status" className="text-base font-semibold text-foreground">
            {tr("eqReportStatus")}
          </h3>
          <p className="mt-2 text-sm leading-relaxed text-muted">{tr("eqScientificStatement")}</p>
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
        </section>
      </div>
    </div>
  );
}
