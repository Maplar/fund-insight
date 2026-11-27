import { describe, expect, it } from "vitest";
import {
  buildMonthlyInvestments,
  buildPortfolioChart,
  computePortfolioMetrics,
  validatePortfolio,
} from "@/src/domain";
import type { FundBook, Portfolio, Transaction, Valuation } from "@/src/domain/types";

function scalePortfolio(fundCount: number, buysPerFund: number): Portfolio {
  const funds: FundBook[] = [];
  for (let fundIndex = 0; fundIndex < fundCount; fundIndex += 1) {
    const code = String(100000 + fundIndex);
    const transactions: Transaction[] = [];
    for (let row = 0; row < buysPerFund; row += 1) {
      const month = String((row % 12) + 1).padStart(2, "0");
      const year = 2023 + Math.floor(row / 12);
      transactions.push({
        id: `${code}-${row}`,
        fundCode: code,
        platform: "招商银行",
        channel: "定投",
        type: "buy",
        status: "confirmed",
        currency: "CNY",
        amount: 100,
        fee: 0,
        shares: 50,
        nav: 2,
        tradeDate: `${year}-${month}-01`,
        sourceLevel: "excel",
        dateBasis: "trade",
      });
    }
    const valuations: Valuation[] = Array.from({ length: 10 }, (_, index) => ({
      id: `${code}-v-${index}`,
      fundCode: code,
      date: `2026-0${Math.min(9, index + 1)}-01`,
      marketValue: 10000 + index * 100,
      shares: buysPerFund * 50,
      source: "excel",
    }));
    funds.push({
      code,
      fund: {
        code,
        name: `基金 ${code}`,
        shortName: `基金${fundIndex}`,
        aliases: [],
        currency: "CNY",
        color: "#3F5B8A",
        status: "active",
        platforms: ["招商银行"],
        createdAt: "2023-01-01",
      },
      transactions,
      valuations,
      cleaningCases: [],
      sources: [],
      batches: [],
    });
  }
  return {
    meta: {
      id: "scale",
      name: "scale",
      subtitle: "",
      sourceLabel: "",
      masked: true,
      asOfDate: "2026-09-30",
      description: "",
      disclaimer: "",
    },
    source: "imported",
    funds,
    conversionLinks: [],
    cleaningCases: [],
    asOfDate: "2026-09-30",
    valuationCutoff: "2026-09-01",
  };
}

describe("20 funds / 5000 rows performance", () => {
  it("computes metrics, charts and validation within the interaction budget", () => {
    const portfolio = scalePortfolio(20, 250);
    expect(portfolio.funds.reduce((sum, book) => sum + book.transactions.length, 0)).toBe(5000);

    const started = performance.now();
    const metrics = computePortfolioMetrics(portfolio);
    const chart = buildPortfolioChart(portfolio);
    const monthly = buildMonthlyInvestments(portfolio);
    const quality = validatePortfolio(portfolio);
    const elapsed = performance.now() - started;

    expect(metrics.fundMetrics).toHaveLength(20);
    expect(chart.length).toBeGreaterThan(0);
    expect(monthly.length).toBeGreaterThan(0);
    expect(quality.errors).toBe(0);
    expect(elapsed).toBeLessThan(1500);
  });
});
