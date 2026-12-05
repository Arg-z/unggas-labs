import { describe, expect, it } from "vitest";
import { parseIngredientXlsx } from "@/lib/optimization/export";

describe("XLSX import scope", () => {
  it("fails closed for every XLSX import attempt", async () => {
    await expect(parseIngredientXlsx({} as File)).rejects.toThrow(/XLSX import is disabled/i);
  });
});
