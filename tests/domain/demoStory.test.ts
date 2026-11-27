import { describe, expect, it } from "vitest";
import demoPortfolioJson from "@/src/data/fixtures/long-term-portfolio.json";
import realPortfolioJson from "@/src/data/fixtures/real-portfolio.json";
import { migratePortfolioDates, transactionAnchor } from "@/src/domain/dateTruth";
import { maturityOf } from "@/src/domain/maturity";
import { portfolioMaturity } from "@/src/domain/portfolio";
import { sourceLabel } from "@/src/domain/labels";
import { demoStoryMonths } from "@/src/data";
import { analyzeRhythm } from "@/src/domain/rhythm";
import type { MonthJudgmentStatus, Portfolio } from "@/src/domain/types";
import truth from "../fixtures/demo-sim-judgments.json";

const pad = (value: number) => String(value).padStart(2, "0");

function monthsBetween(start: string, end: string): string[] {
  const result: string[] = [];
  let [year, month] = start.split("-").map(Number);
  const [endYear, endMonth] = end.split("-").map(Number);
  while (year < endYear || (year === endYear && month <= endMonth)) {
    result.push(`${year}-${pad(month)}`);
    month += 1;
    if (month > 12) {
      month = 1;
      year += 1;
    }
  }
  return result;
}

function firstBuy(portfolio: Portfolio): string | null {
  const dates = portfolio.funds
    .flatMap((book) => book.transactions)
    .filter((tx) => tx.status === "confirmed" && (tx.type === "buy" || tx.type === "conversion_in"))
    .map(transactionAnchor)
    .filter(Boolean)
    .sort();
  return dates[0] ?? null;
}

describe("B5 demo story", () => {
  const sim = migratePortfolioDates(structuredClone(demoPortfolioJson) as Portfolio);
  const expectedMonths = monthsBetween(truth.months.start, truth.months.end);

  it("uses three funds including a non-broad bond fund and multi-year monthly trades", () => {
    expect(sim.funds.map((book) => book.code)).toEqual(["SYN-NDX", "SYN-A500", "DEMO-BOND"]);
    expect(sim.funds.find((book) => book.code === "DEMO-BOND")?.fund.name).toContain("债券");
    const buys = sim.funds.flatMap((book) => book.transactions).filter((tx) => tx.type === "buy" && tx.status === "confirmed");
    expect(buys.length).toBeGreaterThanOrEqual(130);
    expect(buys.map((tx) => tx.tradeDate).sort()[0]).toBe("2023-01-05");
    expect(buys.map((tx) => tx.tradeDate).sort().slice(-1)[0]).toBe("2026-10-20");
    expect(buys.every((tx) => {
      const day = new Date(`${tx.tradeDate}T00:00:00Z`).getUTCDay();
      return day !== 0 && day !== 6;
    })).toBe(true);
    expect(sim.funds.every((book) => book.valuations.length === 46)).toBe(true);
  });

  it("keeps every demo-sim transaction at L1 dates", () => {
    const transactions = sim.funds.flatMap((book) => book.transactions);
    expect(transactions.length).toBeGreaterThan(130);
    expect(transactions.every((tx) => tx.dateTruth?.level === "L1")).toBe(true);
    expect(transactions.every((tx) => Boolean(tx.rawDates?.tradeDate && tx.rawDates?.confirmDate))).toBe(true);
  });

  it("matches the declared judgment truth for every month", () => {
    for (const [code, expected] of Object.entries(truth.funds)) {
      const book = sim.funds.find((item) => item.code === code)!;
      const analysis = analyzeRhythm(book, truth.asOf);
      const actual = new Map(analysis.months.map((judgment) => [judgment.month, judgment.status]));
      const wanted = expectedMonths.map((month) => ({
        month,
        status: (expected.overrides as Record<string, MonthJudgmentStatus>)[month] ?? (expected.defaultStatus as MonthJudgmentStatus),
      }));
      expect([...actual.entries()].sort(([a], [b]) => a.localeCompare(b))).toEqual(
        wanted.map((item) => [item.month, item.status]),
      );
      expect(analysis.segments).toHaveLength(expected.segments.length);
      expect(analysis.segments.map((segment) => ({
        startDate: segment.startDate,
        endDate: segment.endDate ?? null,
        anchorDay: segment.anchorDay,
        referenceAmount: segment.referenceAmount,
      }))).toEqual(expected.segments);
      expect(analysis.stats.longest).toBe(expected.longestStreak);
      expect(analysis.stats.current).toBe(expected.currentStreak);
      expect(analysis.mode).toBe("monthly");
    }
  });

  it("shows a mature sim holding and a short real holding", () => {
    const simMaturity = maturityOf(firstBuy(sim), truth.asOf);
    expect(simMaturity.band).toBe("mature");
    expect(simMaturity.holdingDays).toBeGreaterThan(1095);
    expect(portfolioMaturity(sim, truth.asOf).band).toBe("mature");
    expect(demoStoryMonths).toBe(46);
    expect(sourceLabel("manual", "demo")).toBe("合成录入");
    expect(sourceLabel("manual", "user")).toBe("手动");

    const real = migratePortfolioDates(structuredClone(realPortfolioJson) as Portfolio);
    const realL1 = real.funds
      .flatMap((book) => book.transactions)
      .filter((tx) => tx.dateTruth?.level === "L1");
    expect(realL1.length).toBeGreaterThan(0);
    const realMaturity = maturityOf(firstBuy(real), real.meta.asOfDate);
    expect(realMaturity.band).toBe("short");
    expect(realMaturity.holdingDays).toBeLessThan(365);
  });

  it("keeps a skip, a made-up month and a down period in the story", () => {
    const main = sim.funds.find((book) => book.code === "SYN-NDX")!;
    const analysis = analyzeRhythm(main, truth.asOf);
    expect(analysis.months.some((judgment) => judgment.status === "skipped")).toBe(true);
    expect(analysis.months.some((judgment) => judgment.status === "made-up")).toBe(true);
    expect(analysis.segments.length).toBeGreaterThan(1);
    expect(analysis.stats.longest).toBeGreaterThanOrEqual(12);
    const january = main.valuations.find((valuation) => valuation.date === "2025-01-31")!.nav!;
    const april = main.valuations.find((valuation) => valuation.date === "2025-04-30")!.nav!;
    expect(april).toBeLessThan(january * 0.98);
  });
});
