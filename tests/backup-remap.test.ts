import { describe, expect, it } from "vitest";
import type { BackupData } from "@/lib/nutrition/interchange";
import type { SavedFormulation } from "@/features/feed-formulation/db";
import { buildBackupIdMaps, remapBackup } from "@/lib/nutrition/backup-remap";

function formulation(): SavedFormulation {
  return {
    id: "f1",
    name: "Formula",
    createdAt: "2026-01-01T00:00:00.000Z",
    updatedAt: "2026-01-01T00:00:00.000Z",
    input: {
      name: "Formula",
      species: "broiler",
      profileId: "profile-a",
      batchKg: 100,
      mode: "least-cost",
      selections: [{ ingredientId: "corn-a", enabled: true, pricePerKg: 1000, minPct: 0, maxPct: 100 }],
      constraints: [],
      manualPct: {},
    },
    result: {
      status: "optimal",
      input: {
        name: "Formula",
        species: "broiler",
        profileId: "profile-a",
        batchKg: 100,
        mode: "least-cost",
        selections: [{ ingredientId: "corn-a", enabled: true, pricePerKg: 1000, minPct: 0, maxPct: 100 }],
        constraints: [],
        manualPct: {},
      },
      composition: [{ ingredientId: "corn-a" }],
    },
  } as unknown as SavedFormulation;
}

function backup(): BackupData {
  const record = formulation();
  return {
    formulations: [record],
    history: [{ id: "h1", formulationId: "f1", timestamp: "2026-01-01T00:00:00.000Z", snapshot: record }],
    ingredients: [{ id: "corn-a", name: { en: "Corn A", id: "Jagung A" }, category: "energy", nutrients: {}, pricePerKg: 1000, currency: "IDR", priceAsOf: null, minInclusionPct: 0, maxInclusionPct: 100, sourceRef: "local", dataQuality: "user", verificationStatus: "unverified", lastVerified: null, datasetVersion: "local", official: false }],
    profiles: [{ id: "profile-a", name: "Profile A" } as BackupData["profiles"][number]],
    prices: [{ id: "price-a", ingredientId: "corn-a", price: 1000, currency: "IDR", unit: "kg", date: "2026-01-01T00:00:00.000Z", source: "user" }],
  };
}

describe("backup referential remapping", () => {
  it("remaps conflicting ingredient/profile/price IDs and updates every reference", () => {
    const data = backup();
    const maps = buildBackupIdMaps(data, {
      formulations: new Set(),
      ingredients: new Set(["corn-a"]),
      profiles: new Set(["profile-a"]),
      prices: new Set(["price-a"]),
    }, "merge", "test");
    const remapped = remapBackup(data, maps);
    expect(maps.ingredients.get("corn-a")).toBe("corn-a-restored-test");
    expect(maps.profiles.get("profile-a")).toBe("profile-a-restored-test");
    expect(maps.prices.get("price-a")).toBe("price-a-restored-test");
    expect(remapped.formulations[0].input.selections[0].ingredientId).toBe("corn-a-restored-test");
    expect(remapped.formulations[0].input.profileId).toBe("profile-a-restored-test");
    expect(remapped.formulations[0].result.composition?.[0].ingredientId).toBe("corn-a-restored-test");
    expect(remapped.history[0].snapshot.input.selections[0].ingredientId).toBe("corn-a-restored-test");
    expect(remapped.prices[0].ingredientId).toBe("corn-a-restored-test");
    expect(data.formulations[0].input.selections[0].ingredientId).toBe("corn-a");
  });

  it("skips a conflicting formulation and its history instead of attaching it to existing data", () => {
    const data = backup();
    const maps = buildBackupIdMaps(data, {
      formulations: new Set(["f1"]),
      ingredients: new Set(),
      profiles: new Set(),
      prices: new Set(),
    }, "merge", "test");
    const remapped = remapBackup(data, maps);
    expect(remapped.formulations).toHaveLength(0);
    expect(remapped.history).toHaveLength(0);
  });
});
