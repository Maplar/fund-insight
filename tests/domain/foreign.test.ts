import { describe, expect, it } from "vitest";
import { cashFlowsForPortfolio, computePortfolioMetrics } from "@/src/domain";
import type { FundBook, Portfolio, Transaction } from "@/src/domain/types";

function book(code: string, currency: "CNY" | "USD", amount: number): FundBook {
  const tx: Transaction = {
    id: `${code}-buy`,
    fundCode: code,
    platform: "手动",
    channel: "申购",
    type: "buy",
    status: "confirmed",
    currency,
    amount,
    fee: 0,
    shares: 10,
    nav: 1,
    tradeDate: "2026-01-02",
    sourceLevel: "manual",
    dateBasis: "trade",
  };
  return {
    code,
    fund: {
      code,
      name: code,
      shortName: code,
      aliases: [],
      currency,
      color: "#3F5B8A",
      status: "active",
      platforms: ["手动"],
      createdAt: "2026-01-01",
    },
    transactions: [tx],
    valuations: [
      { id: `${code}-v`, fundCode: code, date: "2026-02-01", marketValue: amount * 1.1, shares: 10, source: "manual" },
    ],
    cleaningCases: [],
    sources: [],
    batches: [],
  };
}

const portfolio: Portfolio = {
  meta: {
    id: "test",
    name: "test",
    subtitle: "",
    sourceLabel: "",
    masked: true,
    asOfDate: "2026-02-01",
    description: "",
    disclaimer: "",
  },
  source: "real",
  funds: [book("CNY1", "CNY", 100), book("USD1", "USD", 50)],
  conversionLinks: [],
  cleaningCases: [],
  asOfDate: "2026-02-01",
  valuationCutoff: "2026-02-01",
};

describe("multi-currency P0", () => {
  it("keeps foreign funds out of portfolio totals and XIRR", () => {
    const metrics = computePortfolioMetrics(portfolio);
    expect(metrics.totalMarketValue).toBeCloseTo(110, 2);
    expect(metrics.totalNetInvested).toBeCloseTo(100, 2);
    expect(metrics.foreignFundCodes).toEqual(["USD1"]);
    const flows = cashFlowsForPortfolio(portfolio, "trade", 0, "2026-02-01");
    expect(flows.some((flow) => flow.amount === -50)).toBe(false);
    expect(flows.some((flow) => flow.amount === 55)).toBe(false);
  });
});
