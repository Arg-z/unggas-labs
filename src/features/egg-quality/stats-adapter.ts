import type { MessageKey } from "@/lib/i18n";
import {
  statisticDefinition,
  type NumericSummary,
  type PerEggSummaryResult,
  type StatisticId,
  type StatisticValue,
  type TreatmentSummaryResult,
} from "@/lib/egg-quality/stats";

/**
 * Adapter between `src/lib/egg-quality/stats.ts` and the statistics panel.
 *
 * The panel renders `PanelSummary` only. `stats.ts` is finalised separately, so
 * every shape decision its author can still make is absorbed here: a renamed
 * field or an added statistic breaks this one file with a type error instead of
 * three components. The adapter never computes a statistic and never rounds
 * one; it reads the module's typed results and names their definitions.
 */

export type PanelVarianceBasis = "sample" | "population";
export type PanelOutlierRule = "tukey-1.5-iqr" | "none";
export type PanelPolicy = "independent-units-only" | "include-with-warning";

export interface PanelStatistic {
  readonly id: StatisticId;
  readonly labelKey: MessageKey;
  /** The definition as `stats.ts` states it, shown beside the value. */
  readonly definition: string;
  readonly convention: string | null;
  readonly minimumN: number;
  readonly undefinedWhen: string;
  readonly value: number | null;
  readonly basis: PanelVarianceBasis | null;
  /** Set when the statistic is undefined; the module's own reason, not a rewrite. */
  readonly undefinedMessage: string | null;
}

export interface PanelSummary {
  readonly parameterKey: string;
  readonly parameterLabel: string;
  readonly parameterUnit: string;
  readonly protocolKey: string;
  readonly varianceBasis: PanelVarianceBasis;
  readonly outlierRule: PanelOutlierRule;
  readonly n: number;
  readonly missing: number;
  readonly invalid: number;
  readonly statistics: readonly PanelStatistic[];
  readonly outliers: readonly { readonly index: number; readonly value: number; readonly direction: "low" | "high" }[];
  readonly notes: readonly string[];
}

/** Statistics a `NumericSummary` carries as a typed value, as opposed to the raw counts. */
type SummaryStatisticId =
  | "mean"
  | "median"
  | "variance"
  | "standardDeviation"
  | "standardError"
  | "min"
  | "max"
  | "range"
  | "q1"
  | "q3"
  | "iqr"
  | "cvPercent";

/** Statistics the panel renders, in reading order: counts, centre, spread, position. */
const PANEL_STATISTIC_ORDER: readonly ("n" | "missing" | "invalid" | SummaryStatisticId)[] = [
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
];

const STATISTIC_LABEL_KEYS = {
  n: "eqStatN",
  missing: "eqStatMissing",
  invalid: "eqStatInvalid",
  mean: "eqStatMean",
  median: "eqStatMedian",
  variance: "eqStatVariance",
  standardDeviation: "eqStatStandardDeviation",
  standardError: "eqStatStandardError",
  min: "eqStatMin",
  max: "eqStatMax",
  range: "eqStatRange",
  q1: "eqStatQ1",
  q3: "eqStatQ3",
  iqr: "eqStatIqr",
  cvPercent: "eqStatCv",
} as const satisfies Partial<Record<StatisticId, MessageKey>>;

function labelKeyFor(id: StatisticId): MessageKey {
  return (STATISTIC_LABEL_KEYS as Partial<Record<StatisticId, MessageKey>>)[id] ?? "eqStatistic";
}

function fromStatisticValue(id: StatisticId, statistic: StatisticValue | undefined): PanelStatistic {
  const definition = statisticDefinition(id);
  const value = statistic && statistic.status === "defined" ? statistic.value : null;
  const basis = statistic && statistic.status === "defined" ? statistic.basis : null;
  return {
    id,
    labelKey: labelKeyFor(id),
    definition: definition?.definition ?? "",
    convention: definition?.convention ?? null,
    minimumN: definition?.minimumN ?? 0,
    undefinedWhen: definition?.undefinedWhen ?? "",
    value,
    basis,
    undefinedMessage: statistic && statistic.status === "undefined" ? statistic.message : null,
  };
}

/** A defined count is a number even when it is zero, so the counts are read directly. */
function countStatistic(id: StatisticId, count: number): PanelStatistic {
  const definition = statisticDefinition(id);
  return {
    id,
    labelKey: labelKeyFor(id),
    definition: definition?.definition ?? "",
    convention: definition?.convention ?? null,
    minimumN: definition?.minimumN ?? 0,
    undefinedWhen: definition?.undefinedWhen ?? "",
    value: count,
    basis: null,
    undefinedMessage: null,
  };
}

export function toPanelSummary(summary: NumericSummary): PanelSummary {
  const statistics = PANEL_STATISTIC_ORDER.map((id) => {
    if (id === "n") return countStatistic(id, summary.n);
    if (id === "missing") return countStatistic(id, summary.missing);
    if (id === "invalid") return countStatistic(id, summary.invalid);
    return fromStatisticValue(id, summary[id]);
  });
  return {
    parameterKey: summary.parameter.parameterKey,
    parameterLabel: summary.parameter.label,
    parameterUnit: summary.parameter.unit,
    protocolKey: summary.parameter.protocolKey,
    varianceBasis: summary.varianceBasis,
    outlierRule: summary.outlierRule === "none" ? "none" : "tukey-1.5-iqr",
    n: summary.n,
    missing: summary.missing,
    invalid: summary.invalid,
    statistics,
    outliers: summary.outliers.map((flag) => ({ index: flag.index, value: flag.value, direction: flag.direction })),
    notes: summary.notes,
  };
}

export interface PanelExclusion {
  readonly observationId: string;
  readonly reason: string;
  readonly message: string;
}

export interface PanelGroup {
  readonly treatmentId: string | null;
  readonly label: string;
  readonly observationsInGroup: number;
  readonly summary: PanelSummary;
  readonly experimentalUnit: string;
  readonly independentCount: number;
  readonly nonIndependentCount: number;
  readonly unknownUnitCount: number;
  /** Non-null exactly when the group contains replicates that share a unit. */
  readonly pseudoreplicationWarning: string | null;
  readonly excluded: readonly PanelExclusion[];
}

export interface PanelTreatmentSummary {
  readonly policy: PanelPolicy;
  readonly groups: readonly PanelGroup[];
  readonly excluded: readonly PanelExclusion[];
  readonly notes: readonly string[];
}

export function toPanelTreatment(result: TreatmentSummaryResult): PanelTreatmentSummary {
  return {
    policy: result.policy,
    groups: result.groups.map((group) => ({
      treatmentId: group.treatmentId,
      label: group.treatmentLabel,
      observationsInGroup: group.observationsInGroup,
      summary: toPanelSummary(group.summary),
      experimentalUnit: group.independence.experimentalUnit,
      independentCount: group.independence.independentCount,
      nonIndependentCount: group.independence.nonIndependentCount,
      unknownUnitCount: group.independence.unknownUnitCount,
      pseudoreplicationWarning: group.independence.pseudoreplicationWarning,
      excluded: group.excludedFromGroup.map((exclusion) => ({
        observationId: exclusion.observationId,
        reason: exclusion.reason,
        message: exclusion.message,
      })),
    })),
    excluded: result.excluded.map((exclusion) => ({
      observationId: exclusion.observationId,
      reason: exclusion.reason,
      message: exclusion.message,
    })),
    notes: result.notes,
  };
}

export interface PanelPerEggSummary {
  readonly summary: PanelSummary;
  readonly excluded: readonly PanelExclusion[];
  readonly nonIndependentCount: number;
  readonly pseudoreplicationWarning: string | null;
}

export function toPanelPerEgg(result: PerEggSummaryResult): PanelPerEggSummary {
  return {
    summary: toPanelSummary(result.summary),
    excluded: result.excluded.map((exclusion) => ({
      observationId: exclusion.observationId,
      reason: exclusion.reason,
      message: exclusion.message,
    })),
    nonIndependentCount: result.nonIndependentCount,
    pseudoreplicationWarning: result.pseudoreplicationWarning,
  };
}
