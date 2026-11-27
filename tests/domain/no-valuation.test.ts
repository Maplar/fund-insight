import { describe, expect, it } from "vitest";
import { cashFlowsForPortfolio, computePortfolioMetrics } from "@/src/domain";
import type { FundBook, Portfolio } from "@/src/domain/types";

function valued(): FundBook {
  return {
    code: "V1",
    fund: {
      code: "V1",
      name: "有估值",
      shortName: "有估值",
      aliases: [],
      currency: "CNY",
      color: "#3F5B8A",
      status: "active",
      platforms: ["手动"],
      createdAt: "2026-01-01",
    },
    transactions: [
      {
        id: "v-buy",
        fundCode: "V1",
        platform: "手动",
        channel: "申购",
        type: "buy",
        status: "confirmed",
        currency: "CNY",
        amount: 100,
        fee: 0,
        tradeDate: "2026-01-02",
        sourceLevel: "manual",
        dateBasis: "trade",
      },
    ],
    valuations: [{ id: "v1", fundCode: "V1", date: "2026-02-01", marketValue: 110, source: "manual" }],
    cleaningCases: [],
    sources: [],
    batches: [],
  };
}

function unvalued(): FundBook {
  const book = valued();
  return {
    ...book,
    code: "U1",
    fund: { ...book.fund, code: "U1", name: "待估值", shortName: "待估值" },
    transactions: book.transactions.map((tx) => ({ ...tx, id: "u-buy", fundCode: "U1" })),
    valuations: [],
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
  funds: [valued(), unvalued()],
  conversionLinks: [],
  cleaningCases: [],
  asOfDate: "2026-02-01",
  valuationCutoff: "2026-02-01",
};

describe("funds without valuation", () => {
  it("are excluded from portfolio XIRR and totals, and flagged", () => {
    const metrics = computePortfolioMetrics(portfolio);
    expect(metrics.missingValuationFundCodes).toEqual(["U1"]);
    expect(metrics.totalNetInvested).toBeCloseTo(100, 2);
    expect(metrics.totalMarketValue).toBeCloseTo(110, 2);
    const flows = cashFlowsForPortfolio(portfolio, "trade", "2026-02-01");
    expect(flows).toEqual([
      { date: "2026-01-02", amount: -100 },
      { date: "2026-02-01", amount: 110 },
    ]);
  });
});
