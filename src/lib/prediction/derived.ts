export interface Interval {
  startDay: number;
  endDay: number;
}

export interface FcrInput {
  feedG: number;
  gainG: number;
  feedInterval: Interval;
  gainInterval: Interval;
  feedBasis: "as_fed" | "dry_matter";
}

function assertFiniteNonNegative(value: number, label: string): void {
  if (!Number.isFinite(value) || value < 0) throw new Error(`${label} must be a finite non-negative value.`);
}

function assertInterval(interval: Interval): void {
  if (!Number.isFinite(interval.startDay) || !Number.isFinite(interval.endDay) || interval.startDay < 0 || interval.endDay <= interval.startDay) {
    throw new Error("Interval must have a finite non-negative start and an end after the start.");
  }
}

export function averageDailyGain(startWeightG: number, endWeightG: number, interval: Interval): number {
  assertFiniteNonNegative(startWeightG, "Start weight");
  assertFiniteNonNegative(endWeightG, "End weight");
  assertInterval(interval);
  return (endWeightG - startWeightG) / (interval.endDay - interval.startDay);
}

export function feedConversionRatio(input: FcrInput): number {
  assertFiniteNonNegative(input.feedG, "Feed intake");
  if (!Number.isFinite(input.gainG) || input.gainG <= 0) throw new Error("FCR requires positive weight gain.");
  assertInterval(input.feedInterval);
  assertInterval(input.gainInterval);
  if (input.feedInterval.startDay !== input.gainInterval.startDay || input.feedInterval.endDay !== input.gainInterval.endDay) {
    throw new Error("FCR feed and weight-gain intervals must match exactly.");
  }
  if (input.feedBasis !== "as_fed" && input.feedBasis !== "dry_matter") throw new Error("FCR requires a declared feed basis.");
  return input.feedG / input.gainG;
}

export function cumulativeFeedIntake(entries: { interval: Interval; intakeG: number }[]): number {
  if (entries.length === 0) return 0;
  const sorted = [...entries].sort((a, b) => a.interval.startDay - b.interval.startDay);
  let previousEnd = -Infinity;
  let total = 0;
  for (const entry of sorted) {
    assertInterval(entry.interval);
    assertFiniteNonNegative(entry.intakeG, "Feed intake");
    if (entry.interval.startDay < previousEnd) throw new Error("Feed-intake intervals overlap; they cannot be summed as independent periods.");
    total += entry.intakeG;
    previousEnd = entry.interval.endDay;
  }
  return total;
}

export function henDayRate(eggs: number, hensAliveInProduction: number): number {
  assertFiniteNonNegative(eggs, "Egg count");
  if (!Number.isFinite(hensAliveInProduction) || hensAliveInProduction <= 0) throw new Error("Hen-day rate requires a positive number of hens in production.");
  return eggs / hensAliveInProduction;
}

export function henHousedRate(eggs: number, initialHens: number): number {
  assertFiniteNonNegative(eggs, "Egg count");
  if (!Number.isFinite(initialHens) || initialHens <= 0) throw new Error("Hen-housed rate requires a positive initial hen count.");
  return eggs / initialHens;
}

export function eggCount(rate: number, hens: number): number {
  assertFiniteNonNegative(rate, "Egg production rate");
  assertFiniteNonNegative(hens, "Hen count");
  return rate * hens;
}

export function eggMass(rate: number, meanEggWeightG: number): number {
  assertFiniteNonNegative(rate, "Egg production rate");
  assertFiniteNonNegative(meanEggWeightG, "Mean egg weight");
  return rate * meanEggWeightG;
}
