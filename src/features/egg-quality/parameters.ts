import type { MeasurementFieldKey } from "@/lib/egg-quality/schema";

/**
 * Parameter identity shared by the statistics panel and the chart section.
 *
 * The key names where the number came from: a canonically converted measurement
 * of the observation, or a derived value stamped with its formula id. Both views
 * read the same series, so a chart can never disagree with the table beside it.
 */

export const MEASURED_PREFIX = "measurement:";
export const DERIVED_PREFIX = "derived:";

export interface ParameterOption {
  readonly key: string;
  readonly label: string;
  readonly unit: string;
  readonly kind: "measured" | "derived";
  readonly field: MeasurementFieldKey | null;
  readonly formulaId: string | null;
}
