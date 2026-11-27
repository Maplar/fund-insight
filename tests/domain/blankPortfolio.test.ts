import { describe, expect, it } from "vitest";
import { createBlankPortfolio } from "@/src/domain";

describe("blank portfolio", () => {
  it("creates an empty writable source with stable meta", () => {
    const portfolio = createBlankPortfolio("2026-11-15");
    expect(portfolio.source).toBe("blank");
    expect(portfolio.funds).toEqual([]);
    expect(portfolio.conversionLinks).toEqual([]);
    expect(portfolio.cleaningCases).toEqual([]);
    expect(portfolio.asOfDate).toBe("2026-11-15");
    expect(portfolio.valuationCutoff).toBe("2026-11-15");
    expect(portfolio.meta.id).toBe("blank");
    expect(portfolio.meta.name).toBe("空白体验账本");
    expect(portfolio.meta.masked).toBe(false);
  });
});
