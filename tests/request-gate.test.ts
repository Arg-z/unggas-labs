import { describe, expect, it } from "vitest";
import { RequestGate } from "@/lib/optimization/request-gate";

describe("optimizer request gate", () => {
  it("accepts only the newest request id", () => {
    const gate = new RequestGate();
    gate.start("solve-1");
    expect(gate.isCurrent("solve-1")).toBe(true);
    gate.start("solve-2");
    expect(gate.isCurrent("solve-1")).toBe(false);
    expect(gate.isCurrent("solve-2")).toBe(true);
  });

  it("rejects late responses after cancellation", () => {
    const gate = new RequestGate();
    gate.start("solve-1");
    gate.cancel();
    expect(gate.isCurrent("solve-1")).toBe(false);
    expect(gate.current).toBeNull();
  });
});
