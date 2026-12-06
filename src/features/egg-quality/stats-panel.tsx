"use client";

import { useMemo, useRef, useState } from "react";
import { Button, Select } from "@/components/ui";
import { formulaProvenance } from "@/lib/egg-quality/provenance";
import { descriptiveStatisticsCsv, treatmentSummariesCsv } from "@/lib/egg-quality/export";
import {
  summariseByTreatment,
  summarisePerEgg,
  type NumericSummary,
  type TreatmentSummaryResult,
} from "@/lib/egg-quality/stats";
import { canonicalValues } from "@/lib/egg-quality/validation";
import { MEASUREMENT_FIELDS, MEASUREMENT_FIELD_KEYS, type MeasurementFieldKey } from "@/lib/egg-quality/schema";
import type { Locale } from "@/lib/i18n";
import { startSeriesCompute, type SeriesComputeHandle } from "./batch-compute";
import { ChartsSection } from "./charts-section";
import { currentDatasetVersionNumber, sampleIndex, type ProjectBundle } from "./data";
import { CSV_MIME, countCsvRecords, exportFileStem } from "./export-actions";
import { ExportActions, type ExportAction } from "./export-controls";
import { experimentalUnitLabel, fieldLabel, formatNumber, formatUnit, translate } from "./format";
import { DERIVED_PREFIX, MEASURED_PREFIX, type ParameterOption } from "./parameters";
import {
  toPanelPerEgg,
  toPanelTreatment,
  type PanelPerEggSummary,
  type PanelPolicy,
  type PanelSummary,
  type PanelTreatmentSummary,
} from "./stats-adapter";
import { EmptyState, Note, ScrollArea, SectionCard, Td, Th } from "./ui";

/**
 * Statistics panel.
 *
 * It consumes `stats.ts` through `stats-adapter.ts` only. The batch pass runs
 * the same engine call the results view uses, then hands the per-observation
 * numbers to the statistics module, which decides what is eligible: an
 * aggregate never reaches a per-egg summary, a synthetic fixture never reaches
 * an evidence view, and a non-independent replicate is excluded or flagged
 * according to the policy chosen here. The panel never averages, rounds or
 * filters a value itself.
 */

const MAX_OBSERVATIONS = 500;

function StatisticTable({ summary, locale }: { summary: PanelSummary; locale: Locale }) {
  const tr = translate(locale);
  const unitless = new Set(["n", "missing", "invalid", "cvPercent"]);
  return (
    <ScrollArea label={tr("eqStatsTitle")}>
      <table className="w-full min-w-[34rem] border-collapse">
        <thead className="border-b border-line">
          <tr>
            <Th>{tr("eqStatistic")}</Th>
            <Th className="text-right">{tr("eqValue")}</Th>
            <Th>{tr("eqUnit")}</Th>
          </tr>
        </thead>
        <tbody>
          {summary.statistics.map((statistic) => (
            <tr key={statistic.id} className="border-b border-line/60 last:border-0">
              <Td>
                <span className="block font-medium">{tr(statistic.labelKey)}</span>
                <span className="mt-0.5 block max-w-xl text-[11px] leading-snug text-muted">{statistic.definition}</span>
                {statistic.convention ? (
                  <span className="mt-0.5 block font-mono text-[11px] text-muted">{statistic.convention}</span>
                ) : null}
                {statistic.value === null ? (
                  <span className="mt-0.5 block text-xs leading-relaxed text-amber-800 dark:text-amber-200">
                    {statistic.undefinedMessage ?? statistic.undefinedWhen}
                  </span>
                ) : null}
              </Td>
              <Td className="whitespace-nowrap text-right font-mono">
                {statistic.value === null ? tr("eqUndefined") : formatNumber(statistic.value, true)}
              </Td>
              <Td className="whitespace-nowrap text-xs text-muted">
                {unitless.has(statistic.id) ? "" : formatUnit(summary.parameterUnit)}
              </Td>
            </tr>
          ))}
        </tbody>
      </table>
    </ScrollArea>
  );
}

function ExclusionList({ exclusions, locale }: { exclusions: PanelPerEggSummary["excluded"]; locale: Locale }) {
  const tr = translate(locale);
  if (exclusions.length === 0) return null;
  return (
    <div className="mt-2 rounded-md border border-line p-3">
      <p className="text-xs font-semibold uppercase tracking-wide text-muted">{tr("eqExcluded")}</p>
      <ul className="mt-1 space-y-1 text-xs leading-relaxed text-muted">
        {exclusions.slice(0, 20).map((exclusion) => (
          <li key={`${exclusion.observationId}-${exclusion.reason}`} className="font-mono">
            {`${exclusion.observationId} · ${exclusion.reason} · ${exclusion.message}`}
          </li>
        ))}
      </ul>
    </div>
  );
}

export function StatsPanel({ locale, bundle }: { locale: Locale; bundle: ProjectBundle }) {
  const tr = translate(locale);
  const [series, setSeries] = useState<ReadonlyMap<string, ReadonlyMap<string, number>> | null>(null);
  const [derivedMeta, setDerivedMeta] = useState<ReadonlyMap<string, { readonly label: string; readonly unit: string }>>(new Map());
  const [parameterKey, setParameterKey] = useState("");
  const [policy, setPolicy] = useState<PanelPolicy>("independent-units-only");
  const [basis, setBasis] = useState<"sample" | "population">("sample");
  const [perEgg, setPerEgg] = useState<PanelPerEggSummary | null>(null);
  const [treatment, setTreatment] = useState<PanelTreatmentSummary | null>(null);
  /** The same results before the panel adapter, kept for the CSV serializer. */
  const [perEggSummary, setPerEggSummary] = useState<NumericSummary | null>(null);
  const [treatmentSummary, setTreatmentSummary] = useState<TreatmentSummaryResult | null>(null);
  const [busy, setBusy] = useState(false);
  const [progress, setProgress] = useState(0);
  const [message, setMessage] = useState<{ readonly tone: "ok" | "error"; readonly text: string } | null>(null);
  const buildRef = useRef<SeriesComputeHandle | null>(null);
  const buildJobId = useRef<string | null>(null);

  const samples = useMemo(() => sampleIndex(bundle.samples), [bundle.samples]);
  const observations = useMemo(() => bundle.observations.slice(0, MAX_OBSERVATIONS), [bundle.observations]);

  const measuredOptions = useMemo<readonly ParameterOption[]>(() => {
    const present = new Set<MeasurementFieldKey>();
    for (const observation of observations) {
      for (const field of MEASUREMENT_FIELD_KEYS) {
        if (MEASUREMENT_FIELDS[field].multiReading) continue;
        if (observation.measurements[field]) present.add(field);
      }
    }
    return Array.from(present)
      .sort((left, right) => left.localeCompare(right))
      .map((field) => ({
        key: `${MEASURED_PREFIX}${field}`,
        label: fieldLabel(locale, field),
        unit: MEASUREMENT_FIELDS[field].canonicalUnit,
        kind: "measured" as const,
        field,
        formulaId: null,
      }));
  }, [observations, locale]);

  const derivedOptions = useMemo<readonly ParameterOption[]>(() => {
    if (!series) return [];
    return Array.from(series.keys())
      .filter((key) => key.startsWith(DERIVED_PREFIX))
      .sort((left, right) => left.localeCompare(right))
      .map((key) => {
        const formulaId = key.slice(DERIVED_PREFIX.length);
        const meta = derivedMeta.get(formulaId);
        return {
          key,
          label: meta?.label ?? formulaId,
          unit: meta?.unit ?? "",
          kind: "derived" as const,
          field: null,
          formulaId,
        };
      });
  }, [series, derivedMeta]);

  const options = useMemo(() => [...measuredOptions, ...derivedOptions], [measuredOptions, derivedOptions]);
  const selectedOption = options.find((option) => option.key === parameterKey) ?? null;

  function cancelBuild() {
    buildRef.current?.cancel();
    setBusy(false);
  }

  /**
   * Builds the per-parameter series.
   *
   * Measured values come from the canonical conversion of each record. Derived
   * values are recomputed for the whole series in the Web Worker (A12), with the
   * synchronous engine as the fallback; the job id guards the screen, so a
   * cancelled run cannot replace a newer one.
   */
  async function buildSeries() {
    setBusy(true);
    setMessage(null);
    setProgress(0);
    try {
      const next = new Map<string, Map<string, number>>();
      const meta = new Map<string, { label: string; unit: string }>();
      const bucketFor = (key: string): Map<string, number> => {
        const existing = next.get(key);
        if (existing) return existing;
        const created = new Map<string, number>();
        next.set(key, created);
        return created;
      };

      for (const observation of observations) {
        for (const [field, value] of Object.entries(canonicalValues(observation.measurements))) {
          if (typeof value !== "number") continue;
          bucketFor(`${MEASURED_PREFIX}${field}`).set(observation.id, value);
        }
      }

      const build = startSeriesCompute({
        observations,
        samples,
        onProgress: (progress) => {
          if (buildJobId.current !== progress.jobId) return;
          setProgress(progress.done);
        },
      });
      buildRef.current = build;
      buildJobId.current = build.jobId;
      const outcome = await build.promise;
      if (buildJobId.current !== outcome.jobId) return;
      if (outcome.status === "cancelled") {
        setMessage({ tone: "ok", text: tr("eqBatchCancelled") });
        return;
      }
      if (outcome.status === "error") throw new Error(outcome.message ?? tr("eqLoadError"));
      if (outcome.status === "fallback") {
        setMessage({ tone: "ok", text: `${tr("eqBatchFallback")} ${outcome.message ?? ""}`.trim() });
      } else {
        setMessage({
          tone: "ok",
          text: `${tr("eqBatchOffMainThread")} · ${outcome.rowCount} ${tr("eqBatchRowCount")}`,
        });
      }

      for (const [observationId, values] of outcome.resultsByObservation) {
        for (const value of values) {
          if (value.value === null) continue;
          bucketFor(`${DERIVED_PREFIX}${value.formulaId}`).set(observationId, value.value);
          if (!meta.has(value.formulaId)) {
            const provenance = formulaProvenance(value.formulaId);
            meta.set(value.formulaId, {
              label: provenance?.outputLabel ?? value.formulaId,
              unit: value.unit,
            });
          }
        }
      }

      setSeries(next);
      setDerivedMeta(meta);
      setProgress(observations.length);
      const firstKey =
        Array.from(next.keys()).sort((left, right) => left.localeCompare(right))[0] ?? "";
      setParameterKey((current) => (current.length > 0 && next.has(current) ? current : firstKey));
    } catch (error) {
      setMessage({ tone: "error", text: error instanceof Error ? error.message : tr("eqLoadError") });
    } finally {
      setBusy(false);
    }
  }

  function summarise() {
    if (!series) return;
    const option = options.find((candidate) => candidate.key === parameterKey);
    const bucket = series.get(parameterKey);
    if (!option || !bucket) {
      setMessage({ tone: "error", text: tr("eqStatsEmpty") });
      return;
    }
    setMessage(null);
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
          value: bucket.get(observation.id) ?? null,
        },
      ];
    });
    const parameter = {
      parameterKey: option.key,
      label: option.label,
      unit: option.unit,
      protocolKey: "mixed-protocol",
    };

    const perEggResult = summarisePerEgg({
      projectId: bundle.project.id,
      parameter,
      observations: rows,
      treatments: bundle.treatments,
      varianceBasis: basis,
    });
    const treatmentResult = summariseByTreatment({
      projectId: bundle.project.id,
      parameter,
      treatments: bundle.treatments,
      observations: rows,
      policy,
      varianceBasis: basis,
    });
    setPerEgg(toPanelPerEgg(perEggResult));
    setTreatment(toPanelTreatment(treatmentResult));
    setPerEggSummary(perEggResult.summary);
    setTreatmentSummary(treatmentResult);
  }

  /**
   * Downloads of the two summaries on screen.
   *
   * The CSV serializer takes the unconverted result, so the file carries the
   * typed statistics with their definitions and the reason a value is undefined,
   * not the panel's rendered cells. A button is disabled until the summary it
   * would export has been computed, and the reason says so.
   */
  const projectDatasetVersion = currentDatasetVersionNumber(bundle.datasetVersions);
  const exportActions: readonly ExportAction[] = [
    {
      id: "statistics",
      label: tr("eqExportStatistics"),
      disabledReason: perEggSummary ? null : tr("eqExportDisabledNoStatistics"),
      run: async () => {
        if (!perEggSummary) throw new Error(tr("eqExportDisabledNoStatistics"));
        const text = descriptiveStatisticsCsv({
          projectId: bundle.project.id,
          subjects: [{ id: "project-series", label: tr("eqExportProjectSeries"), summary: perEggSummary }],
        });
        return {
          fileName: `${exportFileStem("statistics")}.csv`,
          text,
          rowCount: countCsvRecords(text),
          format: "csv" as const,
          mime: CSV_MIME,
        };
      },
    },
    {
      id: "treatment-summaries",
      label: tr("eqExportTreatments"),
      disabledReason: treatmentSummary ? null : tr("eqExportDisabledNoTreatments"),
      run: async () => {
        if (!treatmentSummary) throw new Error(tr("eqExportDisabledNoTreatments"));
        const text = treatmentSummariesCsv({ projectId: bundle.project.id, result: treatmentSummary });
        return {
          fileName: `${exportFileStem("treatment-summaries")}.csv`,
          text,
          rowCount: countCsvRecords(text),
          format: "csv" as const,
          mime: CSV_MIME,
        };
      },
    },
  ];

  return (
    <SectionCard id="eq-stats" title={tr("eqStatsTitle")} lead={tr("eqStatsLead")}>
      <div className="grid gap-3 sm:grid-cols-2">
        <div className="min-w-0">
          <label htmlFor="eq-stats-parameter" className="block text-sm font-medium text-foreground">
            {tr("eqParameter")}
          </label>
          <Select
            id="eq-stats-parameter"
            className="mt-1.5"
            value={parameterKey}
            onChange={(event) => setParameterKey(event.target.value)}
            disabled={!series}
          >
            <option value="">{tr("eqUnspecified")}</option>
            {options.map((option) => (
              <option key={option.key} value={option.key}>
                {option.kind === "measured" ? option.label : `${option.formulaId} · ${option.label}`}
              </option>
            ))}
          </Select>
        </div>
        <div className="min-w-0">
          <label htmlFor="eq-stats-basis" className="block text-sm font-medium text-foreground">
            {tr("eqVarianceBasis")}
          </label>
          <Select
            id="eq-stats-basis"
            className="mt-1.5"
            value={basis}
            onChange={(event) => setBasis(event.target.value === "population" ? "population" : "sample")}
          >
            <option value="sample">{tr("eqBasisSample")}</option>
            <option value="population">{tr("eqBasisPopulation")}</option>
          </Select>
        </div>
        <div className="min-w-0">
          <label htmlFor="eq-stats-policy" className="block text-sm font-medium text-foreground">
            {tr("eqPseudoreplicationWarning")}
          </label>
          <Select
            id="eq-stats-policy"
            className="mt-1.5"
            value={policy}
            onChange={(event) =>
              setPolicy(event.target.value === "include-with-warning" ? "include-with-warning" : "independent-units-only")
            }
          >
            <option value="independent-units-only">{tr("eqIndependentOnly")}</option>
            <option value="include-with-warning">{tr("eqIncludeWithWarning")}</option>
          </Select>
        </div>
        <div className="flex flex-wrap items-end gap-2">
          <Button variant="outline" onClick={() => void buildSeries()} disabled={busy}>
            {busy ? `${tr("eqComputing")} ${progress}/${observations.length}` : tr("eqBuildSeries")}
          </Button>
          {busy ? (
            <Button variant="ghost" onClick={cancelBuild}>
              {tr("eqCancel")}
            </Button>
          ) : null}
          <Button onClick={summarise} disabled={!series || parameterKey.length === 0}>
            {tr("eqSummarise")}
          </Button>
        </div>
      </div>

      <p className="mt-3 text-xs leading-relaxed text-muted">{tr("eqNoInference")}</p>
      <p className="mt-1 text-xs leading-relaxed text-amber-800 dark:text-amber-200">{tr("eqProtocolPooling")}</p>
      {observations.length < bundle.observations.length ? (
        <p className="mt-1 text-xs leading-relaxed text-muted">{`${tr("eqRowLimit")} ${MAX_OBSERVATIONS}`}</p>
      ) : null}

      {perEgg ? (
        <div className="mt-5">
          <div className="flex flex-wrap items-baseline justify-between gap-2">
            <h3 className="text-sm font-semibold text-foreground">{tr("eqParameter")}</h3>
            <span className="font-mono text-xs text-muted">
              {`${selectedOption?.label ?? perEgg.summary.parameterLabel} · ${tr("eqStatN")} = ${perEgg.summary.n} · ${formatUnit(
                perEgg.summary.parameterUnit,
              )}`}
            </span>
          </div>
          {perEgg.pseudoreplicationWarning ? (
            <Note tone="warn" title={tr("eqPseudoreplicationWarning")} className="mt-2">
              {perEgg.pseudoreplicationWarning}
            </Note>
          ) : null}
          <div className="mt-3">
            <StatisticTable summary={perEgg.summary} locale={locale} />
          </div>
          <p className="mt-2 text-xs leading-relaxed text-muted">
            {`${tr("eqOutliers")}: ${perEgg.summary.outliers.length} · ${tr("eqOutlierRule")}`}
          </p>
          {perEgg.summary.outliers.length > 0 ? (
            <ul className="mt-1 space-y-0.5 font-mono text-xs text-muted">
              {perEgg.summary.outliers.slice(0, 20).map((outlier) => (
                <li key={`${outlier.index}-${outlier.direction}`}>
                  {`${outlier.index}: ${formatNumber(outlier.value, true)} (${outlier.direction})`}
                </li>
              ))}
            </ul>
          ) : null}
          <ExclusionList exclusions={perEgg.excluded} locale={locale} />
        </div>
      ) : (
        <div className="mt-5">
          <EmptyState>{tr("eqStatsEmpty")}</EmptyState>
        </div>
      )}

      {treatment && treatment.groups.length > 0 ? (
        <div className="mt-6">
          <h3 className="text-sm font-semibold uppercase tracking-wide text-muted">{tr("eqPerTreatment")}</h3>
          <div className="mt-2 space-y-3">
            {treatment.groups.map((group) => {
              const mean = group.summary.statistics.find((statistic) => statistic.id === "mean");
              const sd = group.summary.statistics.find((statistic) => statistic.id === "standardDeviation");
              const cv = group.summary.statistics.find((statistic) => statistic.id === "cvPercent");
              return (
                <div key={group.treatmentId ?? "unassigned"} className="rounded-md border border-line p-3">
                  <div className="flex flex-wrap items-baseline justify-between gap-2">
                    <p className="text-sm font-medium text-foreground">
                      {group.treatmentId ? group.label : tr("eqUnassignedGroup")}
                    </p>
                    <span className="font-mono text-xs text-muted">
                      {`${tr("eqExperimentalUnit")}: ${experimentalUnitLabel(locale, group.experimentalUnit)}`}
                    </span>
                  </div>
                  <dl className="mt-2 grid gap-x-4 gap-y-1 text-xs sm:grid-cols-4">
                    <div>
                      <dt className="text-muted">{tr("eqStatN")}</dt>
                      <dd className="font-mono text-foreground">{group.summary.n}</dd>
                    </div>
                    <div>
                      <dt className="text-muted">{tr("eqStatMean")}</dt>
                      <dd className="font-mono text-foreground">
                        {mean && mean.value !== null ? formatNumber(mean.value, true) : tr("eqUndefined")}
                      </dd>
                    </div>
                    <div>
                      <dt className="text-muted">{tr("eqStatStandardDeviation")}</dt>
                      <dd className="font-mono text-foreground">
                        {sd && sd.value !== null ? formatNumber(sd.value, true) : tr("eqUndefined")}
                      </dd>
                    </div>
                    <div>
                      <dt className="text-muted">{tr("eqStatCv")}</dt>
                      <dd className="font-mono text-foreground">
                        {cv && cv.value !== null ? formatNumber(cv.value, true) : tr("eqUndefined")}
                      </dd>
                    </div>
                  </dl>
                  <p className="mt-2 text-xs leading-relaxed text-muted">
                    {`${tr("eqGroup")}: ${group.observationsInGroup} · ${tr("eqIndependentOnly")}: ${group.independentCount} · ${tr("eqIncludeWithWarning")}: ${group.nonIndependentCount}`}
                  </p>
                  {group.pseudoreplicationWarning ? (
                    <Note tone="warn" title={tr("eqPseudoreplicationWarning")} className="mt-2">
                      {group.pseudoreplicationWarning}
                    </Note>
                  ) : null}
                </div>
              );
            })}
          </div>
        </div>
      ) : null}

      <div id="eq-stats-exports" className="mt-6 scroll-mt-24 rounded-md border border-line p-3">
        <h3 className="text-sm font-semibold text-foreground">{tr("eqExportTitle")}</h3>
        <p className="mt-1 text-xs leading-relaxed text-muted">{tr("eqExportStatsLead")}</p>
        <div className="mt-2">
          <ExportActions
            locale={locale}
            projectId={bundle.project.id}
            datasetVersion={projectDatasetVersion}
            actions={exportActions}
          />
        </div>
      </div>

      {series ? (
        <ChartsSection
          locale={locale}
          options={options}
          series={series}
          observations={observations}
          samples={samples}
          statisticsParameterKey={parameterKey}
        />
      ) : null}

      <div role="status" aria-live="polite" className="mt-3">
        {message ? <Note tone={message.tone === "ok" ? "ok" : "error"}>{message.text}</Note> : null}
      </div>
    </SectionCard>
  );
}
