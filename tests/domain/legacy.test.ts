import { describe, expect, it } from "vitest";
import legacyReal from "../fixtures/legacy-real-portfolio.json";
import legacyDemo from "../fixtures/legacy-long-term-portfolio.json";
import { isLegacyPortfolio, migrateLegacyPortfolio } from "@/src/data/legacy";
import { computeFundMetrics, computePortfolioMetrics } from "@/src/domain";
import { realPortfolio } from "@/src/data";

describe("legacy localStorage migration", () => {
  it("detects the old flat portfolio shape", () => {
    expect(isLegacyPortfolio(legacyReal)).toBe(true);
    expect(isLegacyPortfolio(realPortfolio)).toBe(false);
  });

  it("keeps the real ledger and its XIRR truth", () => {
    const migrated = migrateLegacyPortfolio(legacyReal as never, "imported");
    expect(migrated.funds).toHaveLength(2);
    expect(migrated.funds.reduce((sum, book) => sum + book.transactions.length, 0)).toBe(79);
    expect(migrated.funds.reduce((sum, book) => sum + book.valuations.length, 0)).toBe(10);
    expect(migrated.valuationCutoff).toBe("2026-11-04");

    const fund019 = computeFundMetrics(migrated.funds.find((book) => book.code === "019172")!);
    const fund022 = computeFundMetrics(migrated.funds.find((book) => book.code === "022436")!);
    expect(fund019.xirr!).toBeCloseTo(-0.100589990491052, 9);
    expect(fund022.xirr!).toBeCloseTo(-0.375284845597028, 9);
    expect(computePortfolioMetrics(migrated).xirr!).toBeCloseTo(-0.102616, 4);
  });

  it("assigns every transaction and valuation to its fund book", () => {
    const migrated = migrateLegacyPortfolio(legacyDemo as never, "imported");
    for (const book of migrated.funds) {
      expect(book.transactions.every((tx) => tx.fundCode === book.code)).toBe(true);
      expect(book.valuations.every((valuation) => valuation.fundCode === book.code)).toBe(true);
      expect(book.transactions.every((tx) => Array.isArray(tx.edits))).toBe(true);
    }
  });

  it("keeps editing history and batch ids when they already exist", () => {
    const migrated = migrateLegacyPortfolio(legacyReal as never, "imported");
    const first = migrated.funds[0].transactions[0];
    expect(first.createdAt).toBe(first.tradeDate);
    expect(first.edits).toEqual([]);
  });
});
