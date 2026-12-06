"use client";

import type { ReactNode } from "react";
import { quantileType7, type CorrelationMethod, type CorrelationResult } from "@/lib/egg-quality/stats";
import type { Locale } from "@/lib/i18n";
import { formatNumber, formatUnit, translate } from "./format";
import { ScrollArea, Td, Th } from "./ui";

/**
 * Chart primitives for the Egg Quality Laboratory (checkpoint H).
 *
 * Hand-rolled SVG, no charting dependency, in the house style of
 * `src/features/prediction/charts.tsx`: a fixed viewBox scaled by CSS, semantic
 * stroke and fill classes so both themes are covered by the design tokens,
 * `role="img"` plus an aria-label, and a visually hidden table carrying the same
 * numbers so the drawing is never the only copy of the data (D5).
 *
 * Two viewBoxes are rendered per chart: a wide one from `sm` up and a narrow one
 * for phones. Scaling a 640-unit drawing into 288 px would take a 12 px label
 * down to about 5 px, so the compact drawing keeps its own type size and tick
 * density instead of shrinking. Only one of the two is in the accessibility tree
 * at a time, because the other is `display: none`.
 *
 * Nothing here infers: no fit line, no p-value, no significance label, no
 * threshold. A coefficient or a box is drawn as the descriptive number it is.
 */

interface ChartFrame {
  readonly width: number;
  readonly height: number;
  readonly top: number;
  readonly right: number;
  readonly bottom: number;
  readonly left: number;
  readonly fontSize: number;
  readonly tickCount: number;
}

const DESKTOP: ChartFrame = {
  width: 640,
  height: 300,
  top: 22,
  right: 20,
  bottom: 62,
  left: 64,
  fontSize: 12,
  tickCount: 6,
};

const COMPACT: ChartFrame = {
  width: 340,
  height: 274,
  top: 18,
  right: 14,
  bottom: 58,
  left: 56,
  fontSize: 14,
  tickCount: 4,
};

interface PlotArea {
  readonly left: number;
  readonly right: number;
  readonly top: number;
  readonly bottom: number;
}

function plotArea(frame: ChartFrame): PlotArea {
  return {
    left: frame.left,
    right: frame.width - frame.right,
    top: frame.top,
    bottom: frame.height - frame.bottom,
  };
}

/** Frame with the numeric gutter trimmed, for a chart whose only axis is horizontal. */
function valueOnlyFrame(frame: ChartFrame): ChartFrame {
  return { ...frame, left: frame.fontSize + 8 };
}

function niceStep(span: number, count: number): number {
  const raw = span / Math.max(1, count);
  if (!Number.isFinite(raw) || raw <= 0) return 1;
  const magnitude = 10 ** Math.floor(Math.log10(raw));
  const residual = raw / magnitude;
  const factor = residual > 5 ? 10 : residual > 2 ? 5 : residual > 1 ? 2 : 1;
  return factor * magnitude;
}

function decimalsForStep(step: number): number {
  if (!Number.isFinite(step) || step <= 0) return 0;
  const exponent = Math.floor(Math.log10(step));
  return exponent >= 0 ? 0 : Math.min(3, -exponent);
}

/** Axis tick text: fixed decimals from the step, never a rounded zero shown as "-0". */
function formatTick(value: number, step: number): string {
  const magnitude = Math.abs(value);
  if (magnitude > 0 && (magnitude >= 100000 || magnitude < 0.001)) return value.toExponential(0);
  const text = value.toFixed(decimalsForStep(step));
  return Number(text) === 0 ? (0).toFixed(decimalsForStep(step)) : text;
}

interface Axis {
  readonly domain: readonly [number, number];
  readonly ticks: readonly number[];
  readonly step: number;
  readonly title: string;
}

function numericAxis(domain: readonly [number, number], tickCount: number, title: string): Axis {
  const span = domain[1] - domain[0];
  const step = niceStep(span > 0 ? span : 1, tickCount);
  const start = Math.ceil(domain[0] / step) * step;
  const ticks: number[] = [];
  for (let index = 0; index < 40; index += 1) {
    const value = start + index * step;
    if (value > domain[1] + step * 1e-6) break;
    ticks.push(Number((Math.round(value / step) * step).toFixed(10)));
  }
  if (ticks.length < 2) return { domain, ticks: [domain[0], domain[1]], step: span > 0 ? span : 1, title };
  return { domain, ticks, step, title };
}

function countAxis(maxCount: number, tickCount: number, title: string): Axis {
  const top = Math.max(1, Math.ceil(maxCount));
  const step = Math.max(1, Math.ceil(top / Math.max(1, tickCount)));
  const ceiling = step * Math.ceil(top / step);
  const ticks: number[] = [];
  for (let value = 0; value <= ceiling; value += step) ticks.push(value);
  return { domain: [0, ceiling], ticks, step, title };
}

function xPosition(value: number, domain: readonly [number, number], frame: ChartFrame): number {
  const area = plotArea(frame);
  const span = domain[1] - domain[0];
  if (!Number.isFinite(value) || span <= 0) return area.left;
  return area.left + ((value - domain[0]) / span) * (area.right - area.left);
}

function yPosition(value: number, domain: readonly [number, number], frame: ChartFrame): number {
  const area = plotArea(frame);
  const span = domain[1] - domain[0];
  if (!Number.isFinite(value) || span <= 0) return area.bottom;
  return area.bottom - ((value - domain[0]) / span) * (area.bottom - area.top);
}

/** Axis title with its unit spelled out, truncated only when the frame cannot hold it. */
function axisTitle(label: string, unit: string, maxChars = 72): string {
  const text = unit.length > 0 ? `${label} (${formatUnit(unit)})` : label;
  return text.length > maxChars ? `${text.slice(0, Math.max(4, maxChars - 1))}…` : text;
}

/** Characters a horizontal axis title can hold in this frame. */
function titleBudget(frame: ChartFrame): number {
  return Math.max(8, Math.floor((frame.width - frame.fontSize * 3) / (frame.fontSize * 0.56)));
}

/** Characters a rotated axis title can hold before it runs past the plot height. */
function verticalTitleBudget(frame: ChartFrame): number {
  const area = plotArea(frame);
  return Math.max(8, Math.floor((area.bottom - area.top) / (frame.fontSize * 0.56)));
}

/** Dashed gridlines only; drawn behind the marks so a bar never hides them. */
function GridLines({ frame, y }: { frame: ChartFrame; y: Axis }) {
  const area = plotArea(frame);
  return (
    <g>
      {y.ticks.map((tick) => {
        const offset = yPosition(tick, y.domain, frame);
        return (
          <g key={`grid-${tick}`}>
            <line
              x1={area.left}
              y1={offset}
              x2={area.right}
              y2={offset}
              className="stroke-line"
              strokeWidth={0.7}
              strokeDasharray="3 5"
            />
            <text
              x={area.left - 6}
              y={offset + frame.fontSize * 0.34}
              textAnchor="end"
              fontSize={frame.fontSize}
              className="fill-muted"
            >
              {formatTick(tick, y.step)}
            </text>
          </g>
        );
      })}
    </g>
  );
}

/**
 * Axis lines, tick marks and the two titles, with the unit spelled out in each
 * title. Drawn after the marks so the baseline stays visible under a bar.
 */
function AxisRails({ frame, x, y }: { frame: ChartFrame; x: Axis; y: Axis }) {
  const area = plotArea(frame);
  return (
    <g>
      {x.ticks.map((tick) => {
        const offset = xPosition(tick, x.domain, frame);
        return (
          <g key={`tick-${tick}`}>
            <line x1={offset} y1={area.bottom} x2={offset} y2={area.bottom + 4} className="stroke-line" strokeWidth={1} />
            <text
              x={offset}
              y={area.bottom + frame.fontSize + 6}
              textAnchor="middle"
              fontSize={frame.fontSize}
              className="fill-muted"
            >
              {formatTick(tick, x.step)}
            </text>
          </g>
        );
      })}
      <line x1={area.left} y1={area.bottom} x2={area.right} y2={area.bottom} className="stroke-muted" strokeWidth={1} />
      <line x1={area.left} y1={area.top} x2={area.left} y2={area.bottom} className="stroke-muted" strokeWidth={1} />
      <text
        x={(area.left + area.right) / 2}
        y={frame.height - 8}
        textAnchor="middle"
        fontSize={frame.fontSize}
        className="fill-foreground"
      >
        {x.title}
      </text>
      <text
        x={frame.fontSize}
        y={(area.top + area.bottom) / 2}
        textAnchor="middle"
        fontSize={frame.fontSize}
        transform={`rotate(-90 ${frame.fontSize} ${(area.top + area.bottom) / 2})`}
        className="fill-foreground"
      >
        {y.title}
      </text>
    </g>
  );
}

/** Both layers at once: the default for a chart whose marks never touch the rails. */
function Axes({ frame, x, y }: { frame: ChartFrame; x: Axis; y: Axis }) {
  return (
    <g>
      <GridLines frame={frame} y={y} />
      <AxisRails frame={frame} x={x} y={y} />
    </g>
  );
}

/** Horizontal value axis only; used where the vertical direction carries no number. */
function ValueAxis({ frame, x }: { frame: ChartFrame; x: Axis }) {
  const area = plotArea(frame);
  return (
    <g>
      {x.ticks.map((tick) => {
        const offset = xPosition(tick, x.domain, frame);
        return (
          <g key={`x-${tick}`}>
            <line x1={offset} y1={area.bottom} x2={offset} y2={area.bottom + 4} className="stroke-line" strokeWidth={1} />
            <text
              x={offset}
              y={area.bottom + frame.fontSize + 6}
              textAnchor="middle"
              fontSize={frame.fontSize}
              className="fill-muted"
            >
              {formatTick(tick, x.step)}
            </text>
          </g>
        );
      })}
      <line x1={area.left} y1={area.bottom} x2={area.right} y2={area.bottom} className="stroke-muted" strokeWidth={1} />
      <text
        x={(area.left + area.right) / 2}
        y={frame.height - 8}
        textAnchor="middle"
        fontSize={frame.fontSize}
        className="fill-foreground"
      >
        {x.title}
      </text>
    </g>
  );
}

function ChartPair({ label, render }: { label: string; render: (frame: ChartFrame) => ReactNode }) {
  return (
    <>
      <svg
        viewBox={`0 0 ${DESKTOP.width} ${DESKTOP.height}`}
        role="img"
        aria-label={label}
        className="hidden w-full sm:block"
      >
        {render(DESKTOP)}
      </svg>
      <svg
        viewBox={`0 0 ${COMPACT.width} ${COMPACT.height}`}
        role="img"
        aria-label={label}
        className="w-full sm:hidden"
      >
        {render(COMPACT)}
      </svg>
    </>
  );
}

interface TableRow {
  readonly id: string;
  readonly cells: readonly string[];
}

/** Visually hidden copy of the plotted numbers; a screen reader reads a table, not a path. */
function DataTableAlternative({
  caption,
  columns,
  rows,
}: {
  caption: string;
  columns: readonly string[];
  rows: readonly TableRow[];
}) {
  return (
    <div className="sr-only">
      <table>
        <caption>{caption}</caption>
        <thead>
          <tr>
            {columns.map((column) => (
              <th key={column} scope="col">
                {column}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {rows.map((row) => (
            <tr key={row.id}>
              {row.cells.map((cell, index) =>
                index === 0 ? (
                  <th key={`${row.id}:${index}`} scope="row">
                    {cell}
                  </th>
                ) : (
                  <td key={`${row.id}:${index}`}>{cell}</td>
                ),
              )}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

function ChartEmpty({ locale }: { locale: Locale }) {
  const tr = translate(locale);
  return <p className="text-xs leading-relaxed text-muted">{tr("eqChartNoData")}</p>;
}

function finiteValues(values: readonly number[]): number[] {
  const out: number[] = [];
  for (const value of values) if (Number.isFinite(value)) out.push(value);
  return out;
}

function extentOf(values: readonly number[]): [number, number] {
  if (values.length === 0) return [0, 1];
  let min = values[0];
  let max = values[0];
  for (const value of values) {
    if (value < min) min = value;
    if (value > max) max = value;
  }
  return [min, max];
}

function paddedDomain(values: readonly number[]): [number, number] {
  const [min, max] = extentOf(values);
  if (min === max) {
    const half = Math.abs(min) * 0.05 || 0.5;
    return [min - half, max + half];
  }
  const pad = (max - min) * 0.04;
  return [min - pad, max + pad];
}

// ---------------------------------------------------------------------------
// Histogram
// ---------------------------------------------------------------------------

interface HistogramBins {
  readonly edges: readonly number[];
  readonly counts: readonly number[];
}

function histogramBins(values: readonly number[]): HistogramBins | null {
  const finite = finiteValues(values);
  if (finite.length === 0) return null;
  const [min, max] = extentOf(finite);
  if (min === max) {
    const half = Math.abs(min) * 0.05 || 0.5;
    return { edges: [min - half, min + half], counts: [finite.length] };
  }
  const count = Math.max(3, Math.min(10, Math.ceil(Math.sqrt(finite.length))));
  const width = (max - min) / count;
  const edges: number[] = [];
  for (let index = 0; index <= count; index += 1) edges.push(index === count ? max : min + index * width);
  const counts = new Array<number>(count).fill(0);
  for (const value of finite) {
    const index = Math.min(count - 1, Math.max(0, Math.floor((value - min) / width)));
    counts[index] += 1;
  }
  return { edges, counts };
}

export function HistogramChart({
  locale,
  label,
  unit,
  values,
}: {
  locale: Locale;
  label: string;
  unit: string;
  values: readonly number[];
}) {
  const tr = translate(locale);
  const bins = histogramBins(values);
  if (!bins) return <ChartEmpty locale={locale} />;
  const used = bins.counts.reduce((total, count) => total + count, 0);
  const domain: readonly [number, number] = [bins.edges[0], bins.edges[bins.edges.length - 1]];
  const binWidth = (domain[1] - domain[0]) / bins.counts.length;
  const maxCount = Math.max(...bins.counts);

  const body = (frame: ChartFrame) => {
    const area = plotArea(frame);
    const x = numericAxis(domain, frame.tickCount, axisTitle(label, unit, titleBudget(frame)));
    const yAxis = countAxis(maxCount, Math.min(5, frame.tickCount + 1), tr("eqChartCount"));
    const slot = (area.right - area.left) / bins.counts.length;
    const plotHeight = area.bottom - area.top;
    return (
      <g>
        <GridLines frame={frame} y={yAxis} />
        {bins.counts.map((count, index) => {
          const height = (plotHeight * count) / (yAxis.domain[1] || 1);
          return (
            <rect
              key={`bin-${index}`}
              x={area.left + index * slot + 0.8}
              y={area.bottom - height}
              width={Math.max(1, slot - 1.6)}
              height={Math.max(0, height)}
              className="fill-accent"
              fillOpacity={0.72}
            />
          );
        })}
        <AxisRails frame={frame} x={x} y={yAxis} />
      </g>
    );
  };

  return (
    <figure className="min-w-0">
      <ChartPair label={`${tr("eqChartHistogram")}: ${axisTitle(label, unit)}`} render={body} />
      <figcaption className="mt-2 space-y-1 text-xs leading-relaxed text-muted">
        <p>
          {`${tr("eqChartHistogram")} · ${tr("eqStatN")} = ${used} · ${tr("eqChartBinWidth")} ${formatNumber(
            binWidth,
            true,
          )} ${formatUnit(unit)}`}
        </p>
        <p>{tr("eqChartHistogramNote")}</p>
      </figcaption>
      <DataTableAlternative
        caption={`${tr("eqChartTableCaption")}: ${tr("eqChartHistogram")} · ${axisTitle(label, unit)}`}
        columns={[tr("eqChartRange"), `${tr("eqChartCount")}`]}
        rows={bins.counts.map((count, index) => ({
          id: `bin-${index}`,
          cells: [
            `${formatNumber(bins.edges[index], true)} – ${formatNumber(bins.edges[index + 1], true)} ${formatUnit(unit)}`,
            String(count),
          ],
        }))}
      />
    </figure>
  );
}

// ---------------------------------------------------------------------------
// Box plot
// ---------------------------------------------------------------------------

interface BoxSummary {
  readonly n: number;
  readonly min: number;
  readonly q1: number;
  readonly median: number;
  readonly q3: number;
  readonly max: number;
  readonly whiskerLow: number;
  readonly whiskerHigh: number;
  readonly lowerFence: number;
  readonly upperFence: number;
  readonly outliers: readonly number[];
}

function boxSummary(values: readonly number[]): BoxSummary | null {
  const finite = finiteValues(values);
  if (finite.length === 0) return null;
  const [min, max] = extentOf(finite);
  const quantile = (probability: number): number => {
    const result = quantileType7(finite, probability);
    return result.status === "defined" ? result.value : min;
  };
  const q1 = quantile(0.25);
  const median = quantile(0.5);
  const q3 = quantile(0.75);
  const iqr = q3 - q1;
  const lowerFence = q1 - 1.5 * iqr;
  const upperFence = q3 + 1.5 * iqr;
  const inside = finite.filter((value) => value >= lowerFence && value <= upperFence);
  return {
    n: finite.length,
    min,
    q1,
    median,
    q3,
    max,
    whiskerLow: inside.length > 0 ? Math.min(...inside) : q1,
    whiskerHigh: inside.length > 0 ? Math.max(...inside) : q3,
    lowerFence,
    upperFence,
    outliers: finite.filter((value) => value < lowerFence || value > upperFence),
  };
}

export function BoxPlotChart({
  locale,
  label,
  unit,
  values,
}: {
  locale: Locale;
  label: string;
  unit: string;
  values: readonly number[];
}) {
  const tr = translate(locale);
  const summary = boxSummary(values);
  if (!summary) return <ChartEmpty locale={locale} />;
  const domain = paddedDomain([summary.whiskerLow, summary.whiskerHigh, ...summary.outliers]);

  const body = (frame: ChartFrame) => {
    const drawn = valueOnlyFrame(frame);
    const area = plotArea(drawn);
    const x = numericAxis(domain, drawn.tickCount, axisTitle(label, unit, titleBudget(drawn)));
    const centre = area.top + (area.bottom - area.top) * 0.5;
    const boxHeight = Math.max(18, (area.bottom - area.top) * 0.42);
    const cap = boxHeight * 0.42;
    const radius = Math.max(2, frame.fontSize * 0.2);
    const q1 = xPosition(summary.q1, domain, drawn);
    const q3 = xPosition(summary.q3, domain, drawn);
    return (
      <g>
        <ValueAxis frame={drawn} x={x} />
        <line
          x1={xPosition(summary.whiskerLow, domain, drawn)}
          y1={centre}
          x2={xPosition(summary.whiskerHigh, domain, drawn)}
          y2={centre}
          className="stroke-muted"
          strokeWidth={1.2}
        />
        <line
          x1={xPosition(summary.whiskerLow, domain, drawn)}
          y1={centre - cap}
          x2={xPosition(summary.whiskerLow, domain, drawn)}
          y2={centre + cap}
          className="stroke-muted"
          strokeWidth={1.2}
        />
        <line
          x1={xPosition(summary.whiskerHigh, domain, drawn)}
          y1={centre - cap}
          x2={xPosition(summary.whiskerHigh, domain, drawn)}
          y2={centre + cap}
          className="stroke-muted"
          strokeWidth={1.2}
        />
        <rect
          x={q1}
          y={centre - boxHeight / 2}
          width={Math.max(1, q3 - q1)}
          height={boxHeight}
          className="fill-accent/10 stroke-accent"
          strokeWidth={1.2}
        />
        <line
          x1={xPosition(summary.median, domain, drawn)}
          y1={centre - boxHeight / 2}
          x2={xPosition(summary.median, domain, drawn)}
          y2={centre + boxHeight / 2}
          className="stroke-accent"
          strokeWidth={2.4}
        />
        {summary.outliers.map((outlier, index) => (
          <circle
            key={`outlier-${index}`}
            cx={xPosition(outlier, domain, drawn)}
            cy={centre}
            r={radius}
            className="fill-amber-500"
          />
        ))}
        <text
          x={xPosition(summary.median, domain, drawn)}
          y={centre - boxHeight / 2 - 6}
          textAnchor="middle"
          fontSize={frame.fontSize - 1}
          className="fill-foreground"
        >
          {formatNumber(summary.median, true)}
        </text>
      </g>
    );
  };

  return (
    <figure className="min-w-0">
      <ChartPair label={`${tr("eqChartBoxPlot")}: ${axisTitle(label, unit)}`} render={body} />
      <figcaption className="mt-2 space-y-1 text-xs leading-relaxed text-muted">
        <p>
          {`${tr("eqChartBoxPlot")} · ${tr("eqStatN")} = ${summary.n} · ${tr("eqStatMedian")} = ${formatNumber(
            summary.median,
            true,
          )} ${formatUnit(unit)} · ${tr("eqOutliers")} = ${summary.outliers.length}`}
        </p>
        <p>{tr("eqChartBoxWhiskers")}</p>
        <p>{tr("eqChartNoErrorBars")}</p>
      </figcaption>
      <DataTableAlternative
        caption={`${tr("eqChartTableCaption")}: ${tr("eqChartBoxPlot")} · ${axisTitle(label, unit)}`}
        columns={[tr("eqStatistic"), tr("eqValue")]}
        rows={[
          { id: "min", cells: [tr("eqStatMin"), `${formatNumber(summary.min, true)} ${formatUnit(unit)}`] },
          { id: "q1", cells: [tr("eqStatQ1"), `${formatNumber(summary.q1, true)} ${formatUnit(unit)}`] },
          { id: "median", cells: [tr("eqStatMedian"), `${formatNumber(summary.median, true)} ${formatUnit(unit)}`] },
          { id: "q3", cells: [tr("eqStatQ3"), `${formatNumber(summary.q3, true)} ${formatUnit(unit)}`] },
          { id: "max", cells: [tr("eqStatMax"), `${formatNumber(summary.max, true)} ${formatUnit(unit)}`] },
          {
            id: "whisker-low",
            cells: [`${tr("eqChartWhiskerLow")}`, `${formatNumber(summary.whiskerLow, true)} ${formatUnit(unit)}`],
          },
          {
            id: "whisker-high",
            cells: [`${tr("eqChartWhiskerHigh")}`, `${formatNumber(summary.whiskerHigh, true)} ${formatUnit(unit)}`],
          },
          {
            id: "fences",
            cells: [
              tr("eqChartFences"),
              `${formatNumber(summary.lowerFence, true)} – ${formatNumber(summary.upperFence, true)} ${formatUnit(unit)}`,
            ],
          },
          {
            id: "outliers",
            cells: [
              tr("eqChartFlagged"),
              summary.outliers.length === 0
                ? "0"
                : `${summary.outliers.length}: ${summary.outliers.map((value) => formatNumber(value, true)).join(", ")}`,
            ],
          },
        ]}
      />
    </figure>
  );
}

// ---------------------------------------------------------------------------
// Scatter with a named association measure
// ---------------------------------------------------------------------------

export interface ScatterPoint {
  readonly id: string;
  readonly x: number;
  readonly y: number;
}

function methodLabel(locale: Locale, method: CorrelationMethod): string {
  const tr = translate(locale);
  return method === "pearson" ? tr("eqChartPearson") : tr("eqChartSpearman");
}

export function ScatterChart({
  locale,
  xLabel,
  xUnit,
  yLabel,
  yUnit,
  points,
  correlation,
}: {
  locale: Locale;
  xLabel: string;
  xUnit: string;
  yLabel: string;
  yUnit: string;
  points: readonly ScatterPoint[];
  correlation: CorrelationResult | null;
}) {
  const tr = translate(locale);
  if (points.length === 0) return <ChartEmpty locale={locale} />;
  const xDomain = paddedDomain(points.map((point) => point.x));
  const yDomain = paddedDomain(points.map((point) => point.y));

  const body = (frame: ChartFrame) => {
    const x = numericAxis(xDomain, frame.tickCount, axisTitle(xLabel, xUnit, titleBudget(frame)));
    const y = numericAxis(
      yDomain,
      Math.min(5, frame.tickCount + 1),
      axisTitle(yLabel, yUnit, verticalTitleBudget(frame)),
    );
    const radius = Math.max(2, frame.fontSize * 0.22);
    return (
      <g>
        <Axes frame={frame} x={x} y={y} />
        {points.map((point) => (
          <circle
            key={point.id}
            cx={xPosition(point.x, xDomain, frame)}
            cy={yPosition(point.y, yDomain, frame)}
            r={radius}
            className="fill-accent"
            fillOpacity={0.85}
          />
        ))}
      </g>
    );
  };

  const coefficientLine =
    correlation === null
      ? tr("eqChartCoefficientUndefined")
      : correlation.status === "defined"
        ? `${methodLabel(locale, correlation.method)} = ${correlation.coefficient.toFixed(3)} · ${tr("eqChartPairs")} = ${
            correlation.pairsUsed
          }`
        : correlation.status === "undefined"
          ? `${methodLabel(locale, correlation.method)} · ${tr("eqUndefined")}: ${correlation.message}`
          : `${methodLabel(locale, correlation.method)} · ${tr("eqChartRefused")}: ${correlation.message}`;

  // The hidden table is capped: a table longer than the drawing stops being a useful alternative.
  const TABLE_LIMIT = 250;
  const shown = points.slice(0, TABLE_LIMIT);

  return (
    <figure className="min-w-0">
      <ChartPair
        label={`${tr("eqChartScatter")}: ${axisTitle(xLabel, xUnit)} × ${axisTitle(yLabel, yUnit)}`}
        render={body}
      />
      <figcaption className="mt-2 space-y-1 text-xs leading-relaxed text-muted">
        <p>{`${tr("eqStatN")} = ${points.length} · ${coefficientLine}`}</p>
        <p>{tr("eqChartAssociationNote")}</p>
      </figcaption>
      <DataTableAlternative
        caption={`${tr("eqChartTableCaption")}: ${tr("eqChartScatter")} · ${axisTitle(xLabel, xUnit)} × ${axisTitle(
          yLabel,
          yUnit,
        )}`}
        columns={["id", axisTitle(xLabel, xUnit), axisTitle(yLabel, yUnit)]}
        rows={[
          ...shown.map((point) => ({
            id: point.id,
            cells: [point.id, formatNumber(point.x, true), formatNumber(point.y, true)],
          })),
          ...(points.length > shown.length
            ? [
                {
                  id: "truncated",
                  cells: [
                    tr("eqChartTableTruncated"),
                    `${shown.length}/${points.length}`,
                    "",
                  ],
                },
              ]
            : []),
        ]}
      />
    </figure>
  );
}

// ---------------------------------------------------------------------------
// Correlation matrix
// ---------------------------------------------------------------------------

export interface MatrixParameter {
  /** Short cell code, e.g. "P1"; the legend maps it to the full label. */
  readonly code: string;
  readonly label: string;
  readonly unit: string;
}

export interface MatrixCell {
  readonly coefficient: number | null;
  readonly pairs: number;
  readonly defined: boolean;
  readonly message: string | null;
}

export function CorrelationMatrixChart({
  locale,
  parameters,
  cells,
  method,
}: {
  locale: Locale;
  parameters: readonly MatrixParameter[];
  cells: readonly (readonly MatrixCell[])[];
  method: CorrelationMethod;
}) {
  const tr = translate(locale);
  if (parameters.length < 2) {
    return <p className="text-xs leading-relaxed text-muted">{tr("eqChartMatrixNeedsTwo")}</p>;
  }

  const body = (frame: ChartFrame) => {
    const area = plotArea(frame);
    const gutter = frame.fontSize * 2.4;
    const gridLeft = area.left + gutter;
    const gridTop = area.top + frame.fontSize;
    const size = Math.min(
      (area.right - gridLeft) / parameters.length,
      (area.bottom - gridTop) / parameters.length,
    );
    // Square cells, centred in the plot: a left-aligned matrix leaves half the
    // frame empty at desktop width.
    const centredLeft = gridLeft + Math.max(0, (area.right - gridLeft - size * parameters.length) / 2);
    const centredTop = gridTop + Math.max(0, (area.bottom - gridTop - size * parameters.length) / 2);
    const textSize = Math.max(9, Math.min(frame.fontSize - 1, size * 0.32));
    return (
      <g>
        {parameters.map((parameter, column) => (
          <text
            key={`col-${parameter.code}`}
            x={centredLeft + column * size + size / 2}
            y={centredTop - 5}
            textAnchor="middle"
            fontSize={textSize}
            className="fill-muted"
          >
            {parameter.code}
          </text>
        ))}
        {parameters.map((parameter, row) => (
          <text
            key={`row-${parameter.code}`}
            x={centredLeft - 5}
            y={centredTop + row * size + size / 2 + textSize * 0.35}
            textAnchor="end"
            fontSize={textSize}
            className="fill-muted"
          >
            {parameter.code}
          </text>
        ))}
        {parameters.map((rowParameter, row) =>
          parameters.map((columnParameter, column) => {
            const x = centredLeft + column * size;
            const y = centredTop + row * size;
            const cell = cells[row]?.[column] ?? { coefficient: null, pairs: 0, defined: false, message: null };
            const diagonal = row === column;
            const magnitude = cell.coefficient === null ? 0 : Math.min(1, Math.abs(cell.coefficient));
            const positive = (cell.coefficient ?? 0) >= 0;
            return (
              <g key={`cell-${rowParameter.code}-${columnParameter.code}`}>
                <rect
                  x={x + 0.5}
                  y={y + 0.5}
                  width={Math.max(1, size - 1)}
                  height={Math.max(1, size - 1)}
                  className={
                    diagonal
                      ? "fill-surface-2 stroke-line"
                      : positive
                        ? "fill-accent stroke-line"
                        : "fill-muted stroke-line"
                  }
                  fillOpacity={diagonal ? 1 : 0.12 + 0.34 * magnitude}
                  strokeWidth={0.8}
                />
                <text
                  x={x + size / 2}
                  y={y + size / 2 + textSize * 0.35}
                  textAnchor="middle"
                  fontSize={textSize}
                  className={cell.defined || diagonal ? "fill-foreground" : "fill-muted"}
                >
                  {diagonal ? "—" : cell.defined && cell.coefficient !== null ? cell.coefficient.toFixed(2) : "·"}
                </text>
              </g>
            );
          }),
        )}
      </g>
    );
  };

  const pairs: TableRow[] = [];
  for (let row = 0; row < parameters.length; row += 1) {
    for (let column = row + 1; column < parameters.length; column += 1) {
      const cell = cells[row]?.[column];
      const left = parameters[row];
      const right = parameters[column];
      pairs.push({
        id: `${left.code}-${right.code}`,
        cells: [
          `${left.code} × ${right.code}`,
          methodLabel(locale, method),
          cell?.defined && cell.coefficient !== null ? cell.coefficient.toFixed(3) : tr("eqUndefined"),
          String(cell?.pairs ?? 0),
          cell?.message ?? "",
        ],
      });
    }
  }

  return (
    <figure className="min-w-0">
      <ChartPair label={`${tr("eqChartMatrix")} · ${methodLabel(locale, method)}`} render={body} />
      <figcaption className="mt-2 space-y-2 text-xs leading-relaxed text-muted">
        <p>{`${tr("eqChartMatrixLegend")} · ${methodLabel(locale, method)}`}</p>
        <ul className="grid gap-x-4 gap-y-1 sm:grid-cols-2">
          {parameters.map((parameter) => (
            <li key={parameter.code} className="font-mono text-[11px]">
              {`${parameter.code} · ${axisTitle(parameter.label, parameter.unit)}`}
            </li>
          ))}
        </ul>
        <p>
          {`${tr("eqChartLegendPositive")} · ${tr("eqChartLegendNegative")} · ${tr("eqChartLegendOpacity")}`}
        </p>
        <p>{tr("eqChartAssociationNote")}</p>
      </figcaption>
      <DataTableAlternative
        caption={`${tr("eqChartTableCaption")}: ${tr("eqChartMatrix")}`}
        columns={[tr("eqChartMatrixPair"), tr("eqChartMethod"), tr("eqChartCoefficient"), tr("eqChartPairs"), tr("eqNotes")]}
        rows={pairs}
      />
    </figure>
  );
}

// ---------------------------------------------------------------------------
// Missing data per parameter
// ---------------------------------------------------------------------------

export interface MissingRow {
  readonly id: string;
  readonly label: string;
  readonly recorded: number;
  readonly unusual: number;
  readonly missing: number;
}

export function MissingDataChart({
  locale,
  rows,
  total,
}: {
  locale: Locale;
  rows: readonly MissingRow[];
  total: number;
}) {
  const tr = translate(locale);
  if (rows.length === 0 || total <= 0) return <ChartEmpty locale={locale} />;
  const LIMIT = 12;
  const shown = rows.slice(0, LIMIT);

  const body = (frame: ChartFrame) => {
    const wide: ChartFrame = {
      ...frame,
      left: frame.width > 400 ? 216 : 112,
      right: frame.width > 400 ? 82 : 54,
      top: frame.top + 6,
      bottom: 18,
    };
    const area = plotArea(wide);
    const labelSize = frame.fontSize - 1;
    const rowHeight = Math.min(24, (area.bottom - area.top) / shown.length);
    const barHeight = Math.max(9, rowHeight * 0.5);
    const budget = Math.max(6, Math.floor((area.left - 12) / (labelSize * 0.56)));
    const span = area.right - area.left;
    return (
      <g>
        {shown.map((row, index) => {
          const centre = area.top + rowHeight * index + rowHeight / 2;
          const recordedOk = Math.max(0, row.recorded - row.unusual);
          const okWidth = (span * recordedOk) / total;
          const unusualWidth = (span * row.unusual) / total;
          const missingWidth = (span * row.missing) / total;
          const label = row.label.length > budget ? `${row.label.slice(0, Math.max(2, budget - 1))}…` : row.label;
          return (
            <g key={row.id}>
              <text
                x={area.left - 8}
                y={centre + labelSize * 0.35}
                textAnchor="end"
                fontSize={labelSize}
                className="fill-foreground"
              >
                {label}
              </text>
              <rect x={area.left} y={centre - barHeight / 2} width={Math.max(1, span)} height={barHeight} className="fill-surface-2" />
              {okWidth > 0 ? (
                <rect x={area.left} y={centre - barHeight / 2} width={okWidth} height={barHeight} className="fill-accent" fillOpacity={0.75} />
              ) : null}
              {unusualWidth > 0 ? (
                <rect x={area.left + okWidth} y={centre - barHeight / 2} width={unusualWidth} height={barHeight} className="fill-amber-500" fillOpacity={0.85} />
              ) : null}
              {missingWidth > 0 ? (
                <rect
                  x={area.left + okWidth + unusualWidth}
                  y={centre - barHeight / 2}
                  width={missingWidth}
                  height={barHeight}
                  className="fill-line stroke-muted"
                  strokeWidth={0.8}
                  strokeDasharray="2 2"
                />
              ) : null}
              <text
                x={area.right + 6}
                y={centre + labelSize * 0.35}
                textAnchor="start"
                fontSize={labelSize}
                className="fill-muted"
              >
                {`${row.recorded}/${total}`}
              </text>
            </g>
          );
        })}
      </g>
    );
  };

  return (
    <figure className="min-w-0">
      <ChartPair label={`${tr("eqChartMissing")} · n = ${total}`} render={body} />
      <figcaption className="mt-2 space-y-1 text-xs leading-relaxed text-muted">
        <p>
          {`${tr("eqChartMissing")} · ${tr("eqStatN")} = ${total} · ${tr("eqChartMissingLegend")}`}
        </p>
        {rows.length > shown.length ? <p>{`${tr("eqChartShown")} ${shown.length}/${rows.length}`}</p> : null}
        <p>{tr("eqMissingNotZero")}</p>
      </figcaption>
      <DataTableAlternative
        caption={`${tr("eqChartTableCaption")}: ${tr("eqChartMissing")}`}
        columns={[
          tr("eqParameter"),
          tr("eqChartRecorded"),
          tr("eqChartUnusualCount"),
          tr("eqChartMissingCount"),
          tr("eqChartTotal"),
        ]}
        rows={rows.map((row) => ({
          id: row.id,
          cells: [row.label, String(row.recorded), String(row.unusual), String(row.missing), String(row.recorded + row.missing)],
        }))}
      />
    </figure>
  );
}

// ---------------------------------------------------------------------------
// Data quality summary
// ---------------------------------------------------------------------------

export interface QualityRow {
  readonly id: string;
  readonly label: string;
  readonly unit: string;
  readonly recorded: number;
  readonly unusual: number;
  readonly unusualCodes: readonly string[];
  readonly missing: number;
  readonly total: number;
}

export function DataQualityTable({
  locale,
  rows,
  audit,
}: {
  locale: Locale;
  rows: readonly QualityRow[];
  audit: readonly { readonly id: string; readonly message: string }[];
}) {
  const tr = translate(locale);
  if (rows.length === 0) return <ChartEmpty locale={locale} />;
  return (
    <div className="space-y-2">
      <ScrollArea label={tr("eqChartQuality")}>
        <table className="w-full min-w-[32rem] border-collapse">
          <thead className="border-b border-line">
            <tr>
              <Th>{tr("eqParameter")}</Th>
              <Th className="text-right">{tr("eqChartRecorded")}</Th>
              <Th className="text-right">{tr("eqChartUnusualCount")}</Th>
              <Th className="text-right">{tr("eqChartMissingCount")}</Th>
              <Th className="text-right">{tr("eqChartTotal")}</Th>
            </tr>
          </thead>
          <tbody>
            {rows.map((row) => (
              <tr key={row.id} className="border-b border-line/60 last:border-0">
                <Td>
                  <span className="block font-medium">{row.label}</span>
                  <span className="mt-0.5 block font-mono text-[11px] text-muted">
                    {[row.unit.length > 0 ? formatUnit(row.unit) : "", row.unusualCodes.join(", ")]
                      .filter((part) => part.length > 0)
                      .join(" · ")}
                  </span>
                </Td>
                <Td className="whitespace-nowrap text-right font-mono">{row.recorded}</Td>
                <Td className="whitespace-nowrap text-right font-mono">
                  {row.unusual === 0 ? <span className="text-muted">0</span> : <span className="text-amber-800 dark:text-amber-200">{row.unusual}</span>}
                </Td>
                <Td className="whitespace-nowrap text-right font-mono">{row.missing}</Td>
                <Td className="whitespace-nowrap text-right font-mono">{row.total}</Td>
              </tr>
            ))}
          </tbody>
        </table>
      </ScrollArea>
      <p className="text-xs leading-relaxed text-muted">{tr("eqChartImpossibleZero")}</p>
      {audit.length === 0 ? (
        <p className="text-xs leading-relaxed text-muted">{tr("eqChartAuditClean")}</p>
      ) : (
        <div className="rounded-md border border-red-500/40 bg-red-500/10 px-3 py-2">
          <p className="text-xs font-medium text-red-700 dark:text-red-300">{tr("eqChartAuditIssues")}</p>
          <ul className="mt-1 space-y-1 text-xs leading-relaxed text-red-700 dark:text-red-300">
            {audit.slice(0, 20).map((entry) => (
              <li key={entry.id} className="font-mono">
                {entry.message}
              </li>
            ))}
          </ul>
        </div>
      )}
    </div>
  );
}
