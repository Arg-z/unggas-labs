import { describe, expect, it } from "vitest";
import { normalizeSourceUrl, sanitizeSourceUrl } from "@/lib/nutrition/source-url";

describe("source URL validation", () => {
  it("accepts http and https URLs", () => {
    expect(normalizeSourceUrl("https://example.org/paper")).toBe("https://example.org/paper");
    expect(normalizeSourceUrl("http://example.org/paper")).toBe("http://example.org/paper");
  });

  it("rejects unsafe protocols, credentials, control characters and malformed input", () => {
    for (const value of ["javascript:alert(1)", "data:text/html,x", "file:///etc/passwd", "blob:https://x/y", "https://user:pass@example.org/", "https://example.org/\n1", "not a url"]) {
      expect(() => normalizeSourceUrl(value)).toThrow();
      expect(sanitizeSourceUrl(value)).toBeUndefined();
    }
  });

  it("treats empty values as absent", () => {
    expect(normalizeSourceUrl("  ")).toBeUndefined();
    expect(normalizeSourceUrl(null)).toBeUndefined();
  });
});
