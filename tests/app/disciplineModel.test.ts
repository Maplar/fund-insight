import { describe, expect, it } from "vitest";
import {
  disciplineEntries,
  disciplineSummary,
  monthGrid,
  modeLabel,
  recentMonths,
  recordFor,
} from "@/src/components/discipline/model";
import { resolveDateTruth } from "@/src/domain/dateTruth";
import type { FundBook, FundMaster, Portfolio, RhythmRecord, Transaction } from "@/src/domain/types";

function master(code = "022436"): FundMaster {
  return {
    code,
    name: "中证A500指数",
    shortName: "中证A500",
    aliases: [],
    currency: "CNY",
    color: "#000000",
    status: "active",
    platforms: ["手动"],
    createdAt: "2026-01-01",
  };
}

function book(fund: FundMaster, dates: string[]): FundBook {
  const transactions: Transaction[] = dates.map((date, index) => ({
    id: `tx-${index + 1}`,
    fundCode: fund.code,
    platform: "手动",
    channel: "申购",
    type: "buy",
    status: "confirmed",
    currency: "CNY",
    amount: 100,
    fee: 0,
    shares: 100,
    nav: 1,
    tradeDate: date,
    dateTruth: resolveDateTruth({ tradeDate: date }, fund),
    rawDates: { tradeDate: date },
    sourceLevel: "manual",
    dateBasis: "trade",
  }));
  return {
    code: fund.code,
    fund,
    transactions,
    valuations: [],
    cleaningCases: [],
    sources: [],
    batches: [],
  };
}

function portfolio(funds: FundBook[]): Portfolio {
  return {
    meta: {
      id: "user", name: "我的大账本", subtitle: "", sourceLabel: "用户大账本",
      masked: false, asOfDate: "2026-04-01", description: "", disclaimer: "",
    },
    source: "user",
    ledgerId: "user",
    funds,
    conversionLinks: [],
    cleaningCases: [],
    asOfDate: "2026-04-01",
    valuationCutoff: "2026-04-01",
  };
}

describe("discipline view model", () => {
  it("builds twelve recent months ending at the current month", () => {
    const months = recentMonths("2026-04-10", 12);
    expect(months).toHaveLength(12);
    expect(months[0]).toBe("2025-05");
    expect(months.at(-1)).toBe("2026-04");
  });

  it("maps month judgments onto the calendar and summarizes the current month", () => {
    const fund = master();
    const bookA = book(fund, ["2026-01-20", "2026-02-20", "2026-03-20"]);
    const entries = disciplineEntries(portfolio([bookA]), [], "2026-04-01");
    expect(entries).toHaveLength(1);
    expect(entries[0].analysis.mode).toBe("monthly");
    expect(modeLabel(entries[0].analysis)).toBe("月度节奏");

    const grid = monthGrid(entries[0].analysis, "2026-04-01", 12);
    expect(grid).toHaveLength(12);
    expect(grid.find((cell) => cell.month === "2026-03")).toMatchObject({ status: "executed" });
    expect(grid.find((cell) => cell.month === "2026-04")).toMatchObject({ status: "no-data" });
    expect(grid.find((cell) => cell.month === "2026-04")?.judgment).toBeTruthy();

    const summary = disciplineSummary(entries, "2026-03");
    expect(summary).toMatchObject({ planned: 1, invested: 1, skipped: 0, monthlyFunds: 1, weakestStreak: 3, longestStreak: 3 });
  });

  it("filters archived funds and finds persisted rhythm records by fund code", () => {
    const active = book(master("A"), []);
    const archived = { ...book(master("B"), []), fund: { ...master("B"), status: "archived" as const } };
    const records: RhythmRecord[] = [{
      key: "user:A",
      fundCode: "A",
      segments: [],
      overrides: [],
    }];
    expect(disciplineEntries(portfolio([active, archived]), records, "2026-04-01")).toHaveLength(1);
    expect(recordFor(records, "A")?.key).toBe("user:A");
    expect(recordFor(records, "B")).toBeUndefined();
  });

  it("hides a fund whose buys and sells net to zero, matching the fund rail", () => {
    const wash = book(master("W"), ["2026-01-10"]);
    wash.transactions.push({
      ...wash.transactions[0],
      id: "tx-sell",
      type: "sell",
      channel: "赎回",
      tradeDate: "2026-02-10",
    });
    expect(disciplineEntries(portfolio([wash]), [], "2026-04-01")).toHaveLength(0);
  });
});
