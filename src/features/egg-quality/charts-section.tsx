"use client";

import { useCallback, useMemo, useState } from "react";
import { Select } from "@/components/ui";
import {
  compatibilityKeyFor,
  correlate,
  type CorrelationMethod,
  type CorrelationRow,
  type CorrelationResult,
  type ParameterIdentity,
} from "@/lib/egg-quality/stats";
import { canonicalValues, validateObservationDomain } from "@/lib/egg-quality/validation";
import type { EggSample, MeasurementFieldKey, Observation } from "@/lib/egg-quality/schema";
import type { Locale } from "@/lib/i18n";
import { translate } from "./format";
import type { ParameterOption } from "./parameters";
import {
  BoxPlotChart,
  CorrelationMatrixChart,
  DataQualityTable,
  HistogramChart,
  MissingDataChart,
  ScatterChart,
  type MatrixCell,
  type MatrixParameter,
  type MissingRow,
  type QualityRow,
  type ScatterPoint,
} from "./charts";
import { EmptyState, Note } from "./ui";

/**
 * Chart section of the workspace statistics view (checkpoint H).
 *
 * It reads the series the statistics panel already built, so a chart and the
 * table beside it can never describe different numbers. Every figure is
 * descriptive: a distribution, a box (Q1–Q3 with Tukey whiskers), a scatter with
 * a named coefficient and its pair count, a matrix of the same coefficient, the
 * missing-data profile and a data-quality audit.
 *
 * Association is computed by `stats.ts` and nothing here recomputes it: rows
 * carry a compatibility key built from species, protocol and dataset version, so
 * pairing across protocols or dataset versions is refused by the module rather
 * than averaged by the view.
 */

const MATRIX_LIMIT = 5;

/** Protocol identity of a sample: everything that moves a measured value. */
function protocolKeyFor(sample: EggSample | undefined): string {
  if (!sample) return "unspecified";
  return [
    `${String(sample.protocol.albumenHeightPoints)}pt`,
    sample.protocol.strengthOrientation,
    sample.protocol.densityMethod,
    sample.protocol.shellMembraneIncluded === true
      ? "membrane-included"
      : sample.protocol.shellMembraneIncluded === false
        ? "membrane-excluded"
        : "membrane-unspecified",
  ].join("|");
}

function identityOf(option: ParameterOption): ParameterIdentity {
  return {
    parameterKey: option.key,
    label: option.kind === "measured" ? option.label : `${option.formulaId ?? ""} · ${option.label}`,
    unit: option.unit,
    protocolKey: "mixed-protocol",
  };
}

function optionLabel(option: ParameterOption): string {
  return option.kind === "measured" ? option.label : `${option.formulaId ?? ""} · ${option.label}`;
}

export function ChartsSection({
  locale,
  options,
  series,
  observations,
  samples,
  statisticsParameterKey,
}: {
  locale: Locale;
  options: readonly ParameterOption[];
  series: ReadonlyMap<string, ReadonlyMap<string, number>>;
  observations: readonly Observation[];
  samples: ReadonlyMap<string, EggSample>;
  statisticsParameterKey: string;
}) {
  const tr = translate(locale);
  const [chartKey, setChartKey] = useState("");
  const [secondKey, setSecondKey] = useState("");
  const [method, setMethod] = useState<CorrelationMethod>("pearson");
  const [matrixKeys, setMatrixKeys] = useState<readonly string[]>([]);

  const activeKey = options.some((option) => option.key === chartKey)
    ? chartKey
    : options.some((option) => option.key === statisticsParameterKey)
      ? statisticsParameterKey
      : (options[0]?.key ?? "");
  const activeOption = options.find((option) => option.key === activeKey) ?? null;
  const resolvedSecondKey = options.some((option) => option.key === secondKey && option.key !== activeKey)
    ? secondKey
    : (options.find((option) => option.key !== activeKey)?.key ?? "");
  const secondOption = options.find((option) => option.key === resolvedSecondKey) ?? null;

  const observationsById = useMemo(
    () => new Map(observations.map((observation) => [observation.id, observation] as const)),
    [observations],
  );

  const values = useMemo(
    () => Array.from(series.get(activeKey)?.values() ?? []),
    [series, activeKey],
  );

  const pairRowsFor = useCallback(
    (leftKey: string, rightKey: string): CorrelationRow[] => {
      const left = series.get(leftKey);
      const right = series.get(rightKey);
      if (!left || !right) return [];
      const rows: CorrelationRow[] = [];
      for (const [observationId, x] of left) {
        const y = right.get(observationId);
        if (y === undefined) continue;
        const observation = observationsById.get(observationId);
        if (!observation) continue;
        const sample = samples.get(observation.sampleId);
        rows.push({
          rowId: observationId,
          x,
          y,
          compatibilityKey: compatibilityKeyFor({
            species: sample?.species ?? "chicken",
            protocolKey: protocolKeyFor(sample),
            datasetVersion: observation.datasetVersion,
          }),
        });
      }
      return rows.sort((a, b) => a.rowId.localeCompare(b.rowId));
    },
    [series, observationsById, samples],
  );

  const points = useMemo<ScatterPoint[]>(() => {
    if (!secondOption) return [];
    return pairRowsFor(activeKey, resolvedSecondKey)
      .flatMap((row) =>
        typeof row.x === "number" && typeof row.y === "number" && Number.isFinite(row.x) && Number.isFinite(row.y)
          ? [{ id: row.rowId, x: row.x, y: row.y }]
          : [],
      );
  }, [pairRowsFor, activeKey, resolvedSecondKey, secondOption]);

  const correlation = useMemo<CorrelationResult | null>(() => {
    if (!activeOption || !secondOption) return null;
    const rows = pairRowsFor(activeKey, resolvedSecondKey);
    if (rows.length === 0) return null;
    return correlate({ rows, method, xParameter: identityOf(activeOption), yParameter: identityOf(secondOption) });
  }, [pairRowsFor, activeKey, resolvedSecondKey, activeOption, secondOption, method]);

  const matrixSelection = useMemo(() => {
    const valid = matrixKeys.filter((key) => options.some((option) => option.key === key)).slice(0, MATRIX_LIMIT);
    if (valid.length >= 2) return valid;
    return options.slice(0, Math.min(4, options.length)).map((option) => option.key);
  }, [matrixKeys, options]);

  const matrixParameters = useMemo<MatrixParameter[]>(
    () =>
      matrixSelection.map((key, index) => {
        const option = options.find((candidate) => candidate.key === key);
        return {
          code: `P${index + 1}`,
          label: option ? optionLabel(option) : key,
          unit: option?.unit ?? "",
        };
      }),
    [matrixSelection, options],
  );

  const matrixCells = useMemo<MatrixCell[][]>(() => {
    const size = matrixSelection.length;
    const blank = (): MatrixCell => ({ coefficient: null, pairs: 0, defined: false, message: null });
    const grid: MatrixCell[][] = Array.from({ length: size }, () => Array.from({ length: size }, blank));
    for (let row = 0; row < size; row += 1) {
      for (let column = row + 1; column < size; column += 1) {
        const leftOption = options.find((option) => option.key === matrixSelection[row]);
        const rightOption = options.find((option) => option.key === matrixSelection[column]);
        if (!leftOption || !rightOption) continue;
        const result = correlate({
          rows: pairRowsFor(matrixSelection[row], matrixSelection[column]),
          method,
          xParameter: identityOf(leftOption),
          yParameter: identityOf(rightOption),
        });
        const cell: MatrixCell =
          result.status === "defined"
            ? { coefficient: result.coefficient, pairs: result.pairsUsed, defined: true, message: null }
            : {
                coefficient: null,
                pairs: result.status === "refused" ? 0 : result.pairsUsed,
                defined: false,
                message: result.message,
              };
        grid[row][column] = cell;
        grid[column][row] = cell;
      }
    }
    return grid;
  }, [matrixSelection, options, method, pairRowsFor]);

  const missingRows = useMemo<MissingRow[]>(
    () =>
      options
        .map((option) => {
          const recorded = series.get(option.key)?.size ?? 0;
          const field: MeasurementFieldKey | null = option.field;
          let unusual = 0;
          if (field) {
            for (const observation of observations) {
              if (observation.measurements[field]?.quality === "unusual") unusual += 1;
            }
          }
          return {
            id: option.key,
            label: optionLabel(option),
            recorded,
            unusual,
            missing: Math.max(0, observations.length - recorded),
          };
        })
        .sort((left, right) => right.missing - left.missing || left.label.localeCompare(right.label)),
    [options, series, observations],
  );

  const qualityRows = useMemo<QualityRow[]>(
    () =>
      options
        .flatMap((option) => {
          const field: MeasurementFieldKey | null = option.field;
          if (option.kind !== "measured" || !field) return [];
          let recorded = 0;
          let unusual = 0;
          const codes = new Set<string>();
          for (const observation of observations) {
            const entry = observation.measurements[field];
            if (!entry) continue;
            recorded += 1;
            if (entry.quality === "unusual") {
              unusual += 1;
              for (const issue of entry.issues) codes.add(issue);
            }
          }
          return [
            {
              id: option.key,
              label: option.label,
              unit: option.unit,
              recorded,
              unusual,
              unusualCodes: Array.from(codes).sort(),
              missing: Math.max(0, observations.length - recorded),
              total: observations.length,
            },
          ];
        })
        .sort((left, right) => right.missing - left.missing || left.label.localeCompare(right.label)),
    [options, observations],
  );

  const audit = useMemo(
    () =>
      observations.flatMap((observation) =>
        validateObservationDomain(canonicalValues(observation.measurements)).errors.map((error) => ({
          id: `${observation.id}:${error.code}:${error.field}:${error.message}`,
          message: `${observation.id} · ${error.code} · ${error.message}`,
        })),
      ),
    [observations],
  );

  if (options.length === 0) {
    return (
      <div className="mt-6 border-t border-line pt-5">
        <h3 className="text-sm font-semibold text-foreground">{tr("eqChartVisualisations")}</h3>
        <div className="mt-3">
          <EmptyState>{tr("eqChartNoData")}</EmptyState>
        </div>
      </div>
    );
  }

  const associationProblem = correlation !== null && correlation.status !== "defined" ? correlation : null;

  return (
    <div className="mt-6 border-t border-line pt-5">
      <h3 className="text-sm font-semibold text-foreground">{tr("eqChartVisualisations")}</h3>
      <p className="mt-1 max-w-2xl text-xs leading-relaxed text-muted">{tr("eqChartLead")}</p>

      <div className="mt-3 grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
        <div className="min-w-0">
          <label htmlFor="eq-chart-parameter" className="block text-sm font-medium text-foreground">
            {tr("eqChartParameter")}
          </label>
          <Select
            id="eq-chart-parameter"
            className="mt-1.5"
            value={activeKey}
            onChange={(event) => setChartKey(event.target.value)}
          >
            {options.map((option) => (
              <option key={option.key} value={option.key}>
                {optionLabel(option)}
              </option>
            ))}
          </Select>
        </div>
        <div className="min-w-0">
          <label htmlFor="eq-chart-second" className="block text-sm font-medium text-foreground">
            {tr("eqChartSecondParameter")}
          </label>
          <Select
            id="eq-chart-second"
            className="mt-1.5"
            value={resolvedSecondKey}
            onChange={(event) => setSecondKey(event.target.value)}
          >
            {options
              .filter((option) => option.key !== activeKey)
              .map((option) => (
                <option key={option.key} value={option.key}>
                  {optionLabel(option)}
                </option>
              ))}
          </Select>
        </div>
        <div className="min-w-0">
          <label htmlFor="eq-chart-method" className="block text-sm font-medium text-foreground">
            {tr("eqChartMethod")}
          </label>
          <Select
            id="eq-chart-method"
            className="mt-1.5"
            value={method}
            onChange={(event) => setMethod(event.target.value === "spearman" ? "spearman" : "pearson")}
          >
            <option value="pearson">{tr("eqChartPearson")}</option>
            <option value="spearman">{tr("eqChartSpearman")}</option>
          </Select>
        </div>
      </div>

      <fieldset className="mt-4 rounded-md border border-line p-3">
        <legend className="px-1 text-xs font-semibold uppercase tracking-wide text-muted">
          {tr("eqChartSelectParameters")}
        </legend>
        <div className="mt-1 grid gap-1 sm:grid-cols-2">
          {options.map((option) => {
            const checked = matrixSelection.includes(option.key);
            const disabled = !checked && matrixSelection.length >= MATRIX_LIMIT;
            return (
              <label key={option.key} className="flex min-h-11 items-center gap-2 text-sm text-foreground">
                <input
                  type="checkbox"
                  className="h-4 w-4 accent-[var(--accent)]"
                  checked={checked}
                  disabled={disabled}
                  onChange={(event) =>
                    setMatrixKeys((current) =>
                      event.target.checked
                        ? [...current.filter((key) => options.some((candidate) => candidate.key === key)), option.key].slice(0, MATRIX_LIMIT)
                        : current.filter((key) => key !== option.key),
                    )
                  }
                />
                <span className="min-w-0 break-words">{optionLabel(option)}</span>
              </label>
            );
          })}
        </div>
      </fieldset>

      <div className="mt-5 space-y-6">
        <section aria-labelledby="eq-chart-histogram" className="min-w-0">
          <h4 id="eq-chart-histogram" className="text-xs font-semibold uppercase tracking-wide text-muted">
            {tr("eqChartHistogram")}
          </h4>
          <div className="mt-2">
            <HistogramChart
              locale={locale}
              label={activeOption ? optionLabel(activeOption) : activeKey}
              unit={activeOption?.unit ?? ""}
              values={values}
            />
          </div>
        </section>

        <section aria-labelledby="eq-chart-box" className="min-w-0">
          <h4 id="eq-chart-box" className="text-xs font-semibold uppercase tracking-wide text-muted">
            {tr("eqChartBoxPlot")}
          </h4>
          <div className="mt-2">
            <BoxPlotChart
              locale={locale}
              label={activeOption ? optionLabel(activeOption) : activeKey}
              unit={activeOption?.unit ?? ""}
              values={values}
            />
          </div>
        </section>

        <section aria-labelledby="eq-chart-scatter" className="min-w-0">
          <h4 id="eq-chart-scatter" className="text-xs font-semibold uppercase tracking-wide text-muted">
            {tr("eqChartScatter")}
          </h4>
          <div className="mt-2 space-y-2">
            {associationProblem !== null ? (
              <Note tone="warn" title={tr("eqChartAssociationWarning")}>
                {associationProblem.message}
              </Note>
            ) : null}
            <ScatterChart
              locale={locale}
              xLabel={activeOption ? optionLabel(activeOption) : activeKey}
              xUnit={activeOption?.unit ?? ""}
              yLabel={secondOption ? optionLabel(secondOption) : resolvedSecondKey}
              yUnit={secondOption?.unit ?? ""}
              points={points}
              correlation={correlation}
            />
          </div>
        </section>

        <section aria-labelledby="eq-chart-matrix" className="min-w-0">
          <h4 id="eq-chart-matrix" className="text-xs font-semibold uppercase tracking-wide text-muted">
            {tr("eqChartMatrix")}
          </h4>
          <div className="mt-2">
            <CorrelationMatrixChart
              locale={locale}
              parameters={matrixParameters}
              cells={matrixCells}
              method={method}
            />
          </div>
        </section>

        <section aria-labelledby="eq-chart-missing" className="min-w-0">
          <h4 id="eq-chart-missing" className="text-xs font-semibold uppercase tracking-wide text-muted">
            {tr("eqChartMissing")}
          </h4>
          <div className="mt-2">
            <MissingDataChart locale={locale} rows={missingRows} total={observations.length} />
          </div>
        </section>

        <section aria-labelledby="eq-chart-quality" className="min-w-0">
          <h4 id="eq-chart-quality" className="text-xs font-semibold uppercase tracking-wide text-muted">
            {tr("eqChartQuality")}
          </h4>
          <div className="mt-2">
            <DataQualityTable locale={locale} rows={qualityRows} audit={audit} />
          </div>
        </section>
      </div>
    </div>
  );
}
