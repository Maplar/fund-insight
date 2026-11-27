import { describe, expect, it } from "vitest";
import { isPortfolioSource, isWritableSource, normalizePortfolioSource } from "@/src/domain/sources";

describe("portfolio source helpers", () => {
  it("accepts user/real/demo/blank/imported and rejects unknown values", () => {
    for (const source of ["user", "real", "demo", "blank", "imported"] as const) {
      expect(isPortfolioSource(source)).toBe(true);
    }
    expect(isPortfolioSource("memory")).toBe(false);
    expect(isPortfolioSource(null)).toBe(false);
    expect(isPortfolioSource(undefined)).toBe(false);
  });

  it("normalizes unknown preferences to real", () => {
    expect(normalizePortfolioSource("blank")).toBe("blank");
    expect(normalizePortfolioSource("user")).toBe("user");
    expect(normalizePortfolioSource("unknown")).toBe("real");
    expect(normalizePortfolioSource(undefined)).toBe("real");
  });

  it("allows writes on user, blank and imported", () => {
    expect(isWritableSource("user")).toBe(true);
    expect(isWritableSource("blank")).toBe(true);
    expect(isWritableSource("imported")).toBe(true);
    expect(isWritableSource("real")).toBe(false);
    expect(isWritableSource("demo")).toBe(false);
  });
});
