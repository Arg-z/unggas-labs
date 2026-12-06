import { describe, expect, it } from "vitest";
import { averageDailyGain, cumulativeFeedIntake, eggCount, eggMass, feedConversionRatio, henDayRate, henHousedRate } from "@/lib/prediction/derived";

describe("derived poultry targets", () => {
  it("computes ADG on matching interval endpoints", () => {
    expect(averageDailyGain(500, 1500, { startDay: 7, endDay: 21 })).toBeCloseTo(71.428571, 5);
    expect(() => averageDailyGain(500, 1500, { startDay: 21, endDay: 21 })).toThrow(/interval/i);
  });

  it("requires matching intervals and positive gain for FCR", () => {
    const input = { feedG: 3000, gainG: 2000, feedInterval: { startDay: 7, endDay: 28 }, gainInterval: { startDay: 7, endDay: 28 }, feedBasis: "as_fed" as const };
    expect(feedConversionRatio(input)).toBe(1.5);
    expect(() => feedConversionRatio({ ...input, gainInterval: { startDay: 0, endDay: 21 } })).toThrow(/match/i);
    expect(() => feedConversionRatio({ ...input, gainG: 0 })).toThrow(/positive/i);
  });

  it("sums only non-overlapping intake intervals", () => {
    const entries = [{ interval: { startDay: 0, endDay: 7 }, intakeG: 100 }, { interval: { startDay: 7, endDay: 14 }, intakeG: 150 }];
    expect(cumulativeFeedIntake(entries)).toBe(250);
    expect(() => cumulativeFeedIntake([...entries, { interval: { startDay: 10, endDay: 17 }, intakeG: 50 }])).toThrow(/overlap/i);
  });

  it("keeps hen-day and hen-housed denominators separate", () => {
    expect(henDayRate(850, 1000)).toBeCloseTo(0.85, 10);
    expect(henHousedRate(850, 1100)).toBeCloseTo(0.772727, 5);
    expect(() => henDayRate(1, 0)).toThrow(/positive/i);
  });

  it("derives egg count and egg mass without inventing egg weight", () => {
    expect(eggCount(0.85, 1000)).toBe(850);
    expect(eggMass(0.85, 60)).toBe(51);
    expect(() => eggMass(0.85, Number.NaN)).toThrow(/finite/i);
  });
});
