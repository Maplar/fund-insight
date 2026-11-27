import { describe, expect, it } from "vitest";
import { resolveDateTruth } from "@/src/domain/dateTruth";
import { computeReport, resolveReportPeriod } from "@/src/domain/report";
import type { FundBook, FundMaster, Portfolio, Transaction, Valuation } from "@/src/domain/types";

function master(code: string, name: string): FundMaster {
  return {
    code,
    name,
    shortName: name,
    aliases: [],
    currency: "CNY",
    color: "#000000",
    status: "active",
    platforms: ["手动"],
    createdAt: "2026-01-01",
  };
}

function buy(fund: FundMaster, id: string, date: string, amount = 100): Transaction {
  return {
    id,
    fundCode: fund.code,
    platform: "手动",
    channel: "申购",
    type: "buy",
    status: "confirmed",
    currency: "CNY",
    amount,
    fee: 0,
    shares: 100,
    nav: 1,
    tradeDate: date,
    dateTruth: resolveDateTruth({ tradeDate: date }, fund),
    rawDates: { tradeDate: date },
    sourceLevel: "manual",
    dateBasis: "trade",
  };
}

function sell(fund: FundMaster, id: string, date: string, amount = 20): Transaction {
  return { ...buy(fund, id, date, amount), type: "sell", shares: amount, nav: 1 };
}

function valuation(fund: FundMaster, date: string, marketValue: number, shares: number): Valuation {
  return {
    id: `val-${fund.code}-${date}`,
    fundCode: fund.code,
    date,
    marketValue,
    shares,
    nav: shares > 0 ? marketValue / shares : null,
    source: "manual",
  };
}

function book(fund: FundMaster, transactions: Transaction[], valuations: Valuation[] = []): FundBook {
  return {
    code: fund.code,
    fund,
    transactions,
    valuations,
    cleaningCases: [],
    sources: [],
    batches: [],
  };
}

function portfolio(funds: FundBook[], asOfDate = "2026-03-31"): Portfolio {
  return {
    meta: {
      id: "user", name: "我的大账本", subtitle: "", sourceLabel: "用户大账本",
      masked: false, asOfDate, description: "", disclaimer: "",
    },
    source: "user",
    ledgerId: "user",
    funds,
    conversionLinks: [],
    cleaningCases: [],
    asOfDate,
    valuationCutoff: asOfDate,
  };
}

const fundA = master("022436", "中证A500");
const fundB = master("000001", "无估值基金");

function basePortfolio(): Portfolio {
  const a = book(
    fundA,
    ["2026-01-20", "2026-02-20", "2026-03-20"].map((date, index) => buy(fundA, `a-${index}`, date)),
    [valuation(fundA, "2026-03-31", 320, 300)],
  );
  const b = book(fundB, ["2026-01-20", "2026-02-20"].map((date, index) => buy(fundB, `b-${index}`, date)));
  return portfolio([a, b]);
}

describe("report periods", () => {
  it("resolves month, quarter, year and leap months", () => {
    expect(resolveReportPeriod("month", "2026-02-15")).toMatchObject({ from: "2026-02-01", to: "2026-02-28" });
    expect(resolveReportPeriod("month", "2024-02-15")).toMatchObject({ from: "2024-02-01", to: "2024-02-29" });
    expect(resolveReportPeriod("quarter", "2026-11-22")).toMatchObject({ from: "2026-10-01", to: "2026-12-31", label: "2026年Q4" });
    expect(resolveReportPeriod("year", "2026-11-22")).toMatchObject({ from: "2026-01-01", to: "2026-12-31", label: "2026年" });
  });

  it("accepts a valid custom range and rejects an inverted one", () => {
    expect(resolveReportPeriod("custom", "2026-07-01", "2026-01-01", "2026-03-31")).toMatchObject({
      from: "2026-01-01", to: "2026-03-31", kind: "custom",
    });
    expect(() => resolveReportPeriod("custom", "2026-07-01", "2026-03-31", "2026-01-01")).toThrow(/区间/);
    expect(() => resolveReportPeriod("custom", "2026-07-01", "2026-02-31", "2026-03-31")).toThrow(/区间/);
  });
});

describe("period report", () => {
  it("summarizes execution, shares, returns and valuation freshness", () => {
    const period = resolveReportPeriod("custom", "2026-04-30", "2026-01-01", "2026-03-31");
    const report = computeReport(basePortfolio(), [], period, { today: "2026-04-30" });
    const a = report.funds.find((fund) => fund.code === "022436")!;
    const b = report.funds.find((fund) => fund.code === "000001")!;

    expect(report.summary).toMatchObject({
      planned: 3,
      invested: 3,
      skipped: 0,
      madeUp: 0,
      paused: 0,
      periodNetInvested: 500,
      sharesStart: 0,
      sharesEnd: 500,
      marketValue: 320,
    });
    expect(report.summary.absoluteReturn).toBeCloseTo(320 / 300 - 1, 6);
    expect(report.summary.xirr).not.toBeNull();
    expect(a).toMatchObject({ hasValuation: true, marketValue: 320, valuationDate: "2026-03-31" });
    expect(a.maturity.band).toBe("short");
    expect(a.execution).toMatchObject({ planned: 3, invested: 3 });
    expect(b).toMatchObject({ hasValuation: false, xirr: null });
    expect(b.xirrReason).toContain("待估值");

    expect(report.quality).toMatchObject({
      valuationAsOf: "2026-03-31",
      valuationStaleDays: 30,
      stale: true,
      dataCutoff: "2026-03-31",
      primaryBasis: "trade",
      realPct: 1,
      periodFlowCount: 5,
    });
    expect(report.quality.staleLabel).toContain("估值截至");
    expect(report.quality.missingValuationFundCodes).toEqual(["000001"]);
    expect(report.empty).toBe(false);
  });

  it("returns an empty report for a period with no trades", () => {
    const period = resolveReportPeriod("custom", "2026-04-30", "2025-01-01", "2025-03-31");
    const report = computeReport(basePortfolio(), [], period, { today: "2026-04-30" });
    expect(report.empty).toBe(true);
    expect(report.summary.periodNetInvested).toBe(0);
    expect(report.summary.invested).toBe(0);
    expect(report.emptyMessage).toContain("该区间无投入记录");
    expect(report.quality.periodFlowCount).toBe(0);
    expect(report.quality.postValuationCount).toBe(0);
  });

  it("caps monthly buys at the data cutoff and leaves undisciplined funds in none mode", () => {
    const transactions = ["2026-01-20", "2026-04-10"]
      .map((date, index) => buy(fundA, `d-${index}`, date));
    const report = computeReport(
      portfolio([book(fundA, transactions, [valuation(fundA, "2026-03-31", 320, 300)])], "2026-03-31"),
      [],
      resolveReportPeriod("custom", "2026-04-30", "2026-01-01", "2026-04-30"),
      { today: "2026-04-30" },
    );
    const a = report.funds[0];
    expect(a.execution.segments).toHaveLength(0);
    expect(a.execution.planned).toBe(0);
    expect(a.monthly.map((month) => month.month)).toEqual(["2026-01", "2026-02", "2026-03"]);
    expect(a.monthly.reduce((sum, month) => sum + month.total, 0)).toBe(100);
    expect(a.periodNetInvested).toBe(100);
    expect(a.postValuationCount).toBe(1);
    expect(a.postValuationAmount).toBe(100);
  });

  it("uses a common valuation cutoff and defers funds valued later", () => {
    const fundC = master("000002", "晚估值基金");
    const a = book(fundA, [buy(fundA, "a-1", "2026-01-20")], [valuation(fundA, "2026-03-31", 320, 300)]);
    const c = book(fundC, [buy(fundC, "c-1", "2026-01-20")], [valuation(fundC, "2026-04-15", 120, 100)]);
    const report = computeReport(
      portfolio([a, c], "2026-04-30"),
      [],
      resolveReportPeriod("custom", "2026-04-30", "2026-01-01", "2026-04-30"),
      { today: "2026-04-30" },
    );
    const later = report.funds.find((fund) => fund.code === "000002")!;
    expect(report.quality.valuationAsOf).toBe("2026-03-31");
    expect(later).toMatchObject({
      hasValuation: false,
      marketValue: null,
      valuationDeferredDate: "2026-04-15",
      valuationCutoff: "2026-03-31",
      postValuationCount: 0,
    });
    expect(report.quality.missingValuationFundCodes).toEqual(["000002"]);
    expect(report.summary.marketValue).toBe(320);
  });

  it("does not report a post-valuation trade outside the selected period", () => {
    const a = book(
      fundA,
      [buy(fundA, "p-1", "2026-01-20"), buy(fundA, "p-2", "2026-05-10")],
      [valuation(fundA, "2026-03-31", 320, 300)],
    );
    const report = computeReport(
      portfolio([a], "2026-05-31"),
      [],
      resolveReportPeriod("custom", "2026-05-31", "2026-01-01", "2026-03-31"),
      { today: "2026-05-31" },
    );
    expect(report.funds[0].postValuationCount).toBe(0);
    expect(report.quality.postValuationCount).toBe(0);
  });

  it("separates buys and sells from net external investment", () => {
    const a = book(
      fundA,
      [buy(fundA, "s-1", "2026-01-20", 100), sell(fundA, "s-2", "2026-02-10", 20)],
      [valuation(fundA, "2026-03-31", 90, 80)],
    );
    const report = computeReport(
      portfolio([a], "2026-03-31"),
      [],
      resolveReportPeriod("custom", "2026-04-30", "2026-01-01", "2026-03-31"),
      { today: "2026-04-30" },
    );
    const fund = report.funds[0];
    expect(fund).toMatchObject({
      periodBuyAmount: 100,
      periodSellAmount: 20,
      periodNetInvested: 80,
    });
    expect(report.summary).toMatchObject({
      periodBuyAmount: 100,
      periodSellAmount: 20,
      periodNetInvested: 80,
    });
  });

  it("groups a report across a rhythm change", () => {
    const transactions: Transaction[] = [];
    const days = [
      "2026-01-05", "2026-02-05", "2026-03-05", "2026-04-05", "2026-05-05", "2026-06-05",
      "2026-07-25", "2026-08-25", "2026-09-25",
    ];
    days.forEach((date, index) => {
      transactions.push(buy(fundA, `c-${index}`, date, index >= 6 ? 200 : 100));
    });
    const report = computeReport(
      portfolio([book(fundA, transactions, [valuation(fundA, "2026-09-30", 2000, 1800)])], "2026-09-30"),
      [],
      resolveReportPeriod("custom", "2026-10-01", "2026-01-01", "2026-09-30"),
      { today: "2026-10-01" },
    );
    const a = report.funds[0];
    expect(a.rhythmChanged).toBe(true);
    expect(a.execution.segments).toHaveLength(2);
    expect(a.rhythmChangeNote).toContain("期间发生节奏变更");
    expect(report.summary.invested).toBe(9);
  });
});
