import { describe, expect, it } from "vitest";
import { demoPortfolio, realPortfolio } from "@/src/data";
import {
  buildDateBasisComparison,
  buildFundCashFlowRows,
  buildMonthlyInvestments,
  buildRollingXirr,
  cashFlowsForFund,
  flowDateInfo,
  computeFundMetrics,
  computePortfolioMetrics,
  explainFundXirr,
  latestValuationTotal,
  portfolioCutoff,
  validateFundBook,
} from "@/src/domain";
import type { FundBook, Portfolio } from "@/src/domain/types";
import { xirr } from "@/src/domain/xirr";

const real = realPortfolio as Portfolio;
const demo = demoPortfolio as Portfolio;

function bookOf(portfolio: Portfolio, code: string): FundBook {
  const book = portfolio.funds.find((item) => item.code === code);
  if (!book) throw new Error(`missing fund ${code}`);
  return book;
}

describe("XIRR against the real Excel ledger", () => {
  it("matches 019172 to Excel's cached value", () => {
    const book = bookOf(real, "019172");
    const value = xirr(cashFlowsForFund(book, "trade"));
    expect(value).not.toBeNull();
    expect(value!).toBeCloseTo(-0.100589990491052, 9);
  });

  it("matches 022436 to Excel's cached value", () => {
    const book = bookOf(real, "022436");
    const value = xirr(cashFlowsForFund(book, "trade"));
    expect(value).not.toBeNull();
    expect(value!).toBeCloseTo(-0.375284845597028, 9);
  });

  it("matches the portfolio XIRR on the common cutoff", () => {
    const metrics = computePortfolioMetrics(real);
    expect(metrics.asOfDate).toBe("2026-11-04");
    expect(metrics.xirr).not.toBeNull();
    expect(metrics.xirr!).toBeCloseTo(-0.102616, 4);
  });
});

describe("fund metrics", () => {
  const fund019 = computeFundMetrics(bookOf(real, "019172"));
  const fund022 = computeFundMetrics(bookOf(real, "022436"));

  it("reproduces the ledger totals", () => {
    expect(fund019.netInvested).toBeCloseTo(1236.65, 2);
    expect(fund019.marketValue).toBeCloseTo(1183.82, 2);
    expect(fund019.shares).toBeCloseTo(711.56, 2);
    expect(fund022.netInvested).toBeCloseTo(64, 2);
    expect(fund022.marketValue).toBeCloseTo(62.57, 2);
  });

  it("keeps in-flight and post-valuation money out of XIRR", () => {
    expect(fund019.pendingCount).toBe(2);
    expect(fund019.pendingAmount).toBeCloseTo(20, 2);
    expect(fund019.postValuationCount).toBe(0);
    expect(fund019.postValuationAmount).toBeCloseTo(0, 2);
  });

  it("explains the cash flow table and terminal value", () => {
    const explanation = explainFundXirr(bookOf(real, "019172"));
    expect(explanation.terminalValue).toBeCloseTo(1183.82, 2);
    expect(explanation.terminalDate).toBe("2026-11-04");
    expect(explanation.rows.at(-1)?.type).toBe("terminal");
    expect(explanation.result).not.toBeNull();
    expect(explanation.reason).toBeNull();
    expect(explanation.holdingDays).toBeGreaterThan(0);
  });

  it("builds a rolling XIRR series ending at the Excel truth", () => {
    const rolling = buildRollingXirr(bookOf(real, "019172"));
    expect(rolling).toHaveLength(5);
    expect(rolling.at(-1)?.date).toBe("2026-11-04");
    expect(rolling.at(-1)?.xirr!).toBeCloseTo(-0.100589990491052, 9);
  });

  it("returns null with a reason when there is no valuation", () => {
    const bare: FundBook = {
      ...bookOf(real, "022436"),
      valuations: [],
    };
    const metrics = computeFundMetrics(bare);
    expect(metrics.xirr).toBeNull();
    expect(metrics.xirrReason).toContain("缺少期末市值");
    expect(metrics.hasValuation).toBe(false);
    expect(validateFundBook(bare).issues.some((issue) => issue.id === "no-valuation-022436")).toBe(true);
  });

  it("does not count failed, pending or skipped rows as cash flow", () => {
    const ids = new Set(
      buildFundCashFlowRows(bookOf(real, "019172"), "trade").map((row) => row.key),
    );
    expect(ids.has("real-019172-035")).toBe(false);
    expect(ids.has("real-019172-pending-001")).toBe(false);
    expect(ids.has("real-019172-031")).toBe(false);
  });
});

describe("portfolio aggregation", () => {
  const metrics = computePortfolioMetrics(real);

  it("reproduces the ledger totals", () => {
    expect(metrics.totalNetInvested).toBeCloseTo(1300.65, 2);
    expect(metrics.totalMarketValue).toBeCloseTo(1246.39, 2);
    expect(metrics.totalPnl).toBeCloseTo(-54.26, 2);
    expect(latestValuationTotal(real)).toBeCloseTo(1246.39, 2);
  });

  it("uses the common valuation cutoff", () => {
    expect(portfolioCutoff(real)).toBe("2026-11-04");
    expect(portfolioCutoff(demo)).toBe("2026-10-30");
  });

  it("keeps in-flight money out and reports it", () => {
    expect(metrics.pendingCount).toBe(2);
    expect(metrics.pendingAmount).toBeCloseTo(20, 2);
    expect(metrics.postValuationCount).toBe(1);
    expect(metrics.postValuationAmount).toBeCloseTo(21, 2);
  });

  it("shows the trade-date vs confirmation-date gap", () => {
    const comparison = buildDateBasisComparison(real);
    expect(comparison.rows).toHaveLength(2);
    for (const row of comparison.rows) {
      expect(row.tradeRate).not.toBeNull();
      expect(row.confirmRate).not.toBeNull();
      expect(row.delta).not.toBeNull();
    }
    const row019 = comparison.rows.find((row) => row.key === "019172")!;
    expect(row019.primaryBasis).toBe("trade");
    expect(row019.tradeComposition).toEqual({ real: 61, inferred: 0, total: 61, realPct: 1, inferredPct: 0 });
    expect(row019.confirmComposition).toEqual({ real: 3, inferred: 58, total: 61, realPct: 3 / 61, inferredPct: 58 / 61 });
    expect(row019.calendarPrecision).toBe("exact");
    expect(row019.assumedLag).toBe(false);
    expect(comparison.primaryBasis).toBe("trade");
  });

  it("keeps the inherited settlement-date rule for L1 sells", () => {
    const book = bookOf(real, "019172");
    const sell = book.transactions.find((tx) => tx.id === "real-019172-053")!;
    expect(flowDateInfo(sell, "trade", book.fund)).toMatchObject({ date: "2026-09-02", inferred: false });
    expect(flowDateInfo(sell, "confirm", book.fund)).toMatchObject({ date: "2026-09-02", inferred: false });
  });

  it("builds monthly investments by fund", () => {
    const monthly = buildMonthlyInvestments(real);
    expect(monthly.length).toBeGreaterThan(0);
    expect(monthly.at(-1)?.byFund["019172"]).toBeGreaterThan(0);
  });
});

describe("synthetic long-term demo", () => {
  const metrics = computePortfolioMetrics(demo);

  it("computes a long-term XIRR and keeps the in-flight buy separate", () => {
    expect(metrics.fundMetrics).toHaveLength(3);
    expect(metrics.fundMetrics.map((item) => item.code)).toContain("DEMO-BOND");
    expect(metrics.totalMarketValue).toBeGreaterThan(0);
    expect(metrics.xirr).not.toBeNull();
    expect(metrics.pendingCount).toBe(1);
  });
});
