import { describe, expect, it } from "vitest";
import { resolveDateTruth } from "@/src/domain/dateTruth";
import {
  aggregateMonthJudgments,
  analyzeRhythm,
  applyUserSegment,
  explainJudgment,
  inferRhythm,
  judgeMonths,
  migratePlansToRhythms,
  streakStats,
} from "@/src/domain/rhythm";
import type {
  FundBook,
  FundMaster,
  Portfolio,
  RhythmRecord,
  RhythmSegment,
  Transaction,
} from "@/src/domain/types";

function fund(code = "022436"): FundMaster {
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

function buy(
  master: FundMaster,
  id: string,
  date: string,
  amount = 100,
  patch: Partial<Transaction> = {},
): Transaction {
  const dateTruth = resolveDateTruth({ tradeDate: date }, master);
  return {
    id,
    fundCode: master.code,
    platform: "手动",
    channel: "申购",
    type: "buy",
    status: "confirmed",
    currency: "CNY",
    amount,
    fee: 0,
    tradeDate: date,
    dateTruth,
    rawDates: { tradeDate: date },
    sourceLevel: "manual",
    dateBasis: "trade",
    ...patch,
  };
}

function book(master: FundMaster, transactions: Transaction[]): FundBook {
  return {
    code: master.code,
    fund: master,
    transactions,
    valuations: [],
    cleaningCases: [],
    sources: [],
    batches: [],
  };
}

function buys(master: FundMaster, entries: [string, number?][]): Transaction[] {
  return entries.map(([date, amount], index) => buy(master, `tx-${index + 1}`, date, amount ?? 100));
}

describe("rhythm inference", () => {
  it("waits for three months of history", () => {
    const master = fund();
    const analysis = analyzeRhythm(
      book(master, buys(master, [["2026-01-10"], ["2026-02-10"]])),
      "2026-03-01",
    );
    expect(analysis.mode).toBe("none");
    expect(analysis.shortfallMonths).toBe(1);
    expect(analysis.coverageMonths).toBe(2);
    expect(analysis.segments[0]?.changeNote).toContain("还差 1 个月");
    expect(analysis.months).toHaveLength(0);
  });

  it("detects a monthly rhythm and its anchor/reference", () => {
    const master = fund();
    const analysis = analyzeRhythm(
      book(master, buys(master, [
        ["2026-01-20"], ["2026-02-20"], ["2026-03-20"],
        ["2026-04-20"], ["2026-05-20"], ["2026-06-20"],
      ])),
      "2026-07-01",
    );
    expect(analysis.mode).toBe("monthly");
    expect(analysis.segments).toHaveLength(1);
    expect(analysis.segments[0]).toMatchObject({
      anchorDay: 20,
      windowDays: 5,
      referenceAmount: 100,
      amountTolerance: 0.3,
      mode: "monthly",
      origin: "inferred",
    });
    expect(analysis.monthlyRatio).toBe(1);
    expect(analysis.months.every((month) => month.status === "executed")).toBe(true);
    expect(analysis.stats).toEqual({ current: 6, longest: 6, paused: 0 });
  });

  it("treats a 3-of-6 month pattern as no fixed rhythm", () => {
    const master = fund();
    const analysis = analyzeRhythm(
      book(master, buys(master, [
        ["2026-01-10"], ["2026-03-10"], ["2026-05-10"],
      ])),
      "2026-07-01",
    );
    expect(analysis.mode).toBe("none");
    expect(analysis.monthlyRatio).toBeCloseTo(0.5, 6);
    expect(analysis.months).toHaveLength(0);
  });

  it("marks a skipped month as made-up from the next month's early buy", () => {
    const master = fund();
    const txs = buys(master, [
      ["2026-01-20"], ["2026-02-20"], ["2026-04-05"],
    ]);
    const analysis = analyzeRhythm(book(master, txs), "2026-04-10");
    const march = analysis.months.find((month) => month.month === "2026-03");
    expect(march).toMatchObject({ status: "made-up", makeupFor: "2026-03" });
    expect(march?.txIds).toEqual(["tx-3"]);
    expect(analysis.stats.current).toBe(3);
  });

  it("labels reduced and extra amounts without counting them toward the streak", () => {
    const master = fund();
    const analysis = analyzeRhythm(
      book(master, buys(master, [
        ["2026-01-20", 100], ["2026-02-20", 60], ["2026-03-20", 150],
        ["2026-04-20", 120], ["2026-05-20", 100],
      ])),
      "2026-06-01",
    );
    const statuses = Object.fromEntries(analysis.months.map((month) => [month.month, month.status]));
    expect(statuses["2026-01"]).toBe("executed");
    expect(statuses["2026-02"]).toBe("reduced");
    expect(statuses["2026-03"]).toBe("extra");
    expect(statuses["2026-04"]).toBe("executed");
    expect(analysis.stats.current).toBe(3);
  });

  it("counts a buy within the 7-day grace window as a late execution", () => {
    const master = fund();
    const analysis = analyzeRhythm(
      book(master, buys(master, [
        ["2026-01-20"], ["2026-02-20"], ["2026-03-20"], ["2026-04-28"],
      ])),
      "2026-05-01",
    );
    const april = analysis.months.find((month) => month.month === "2026-04")!;
    expect(april).toMatchObject({ status: "executed", late: true });
    expect(analysis.stats.current).toBe(4);
  });

  it("accepts a makeup buy up to day 15 of the next month", () => {
    const master = fund();
    const analysis = analyzeRhythm(
      book(master, buys(master, [
        ["2026-01-20"], ["2026-02-20"], ["2026-04-14"],
      ])),
      "2026-04-20",
    );
    const march = analysis.months.find((month) => month.month === "2026-03")!;
    expect(march).toMatchObject({ status: "made-up", makeupFor: "2026-03" });
  });

  it("marks the current month as skipped after its grace window", () => {
    const master = fund();
    const analysis = analyzeRhythm(
      book(master, buys(master, [
        ["2025-12-05"], ["2026-01-05"], ["2026-02-05"], ["2026-03-20"],
      ])),
      "2026-03-20",
    );
    const march = analysis.months.find((month) => month.month === "2026-03")!;
    expect(march.status).toBe("skipped");
  });

  it("uses the month total for amount labels while window evidence stays window-only", () => {
    const master = fund();
    const txs = buys(master, [
      ["2026-01-20", 100], ["2026-02-20", 100], ["2026-03-05", 1000], ["2026-03-20", 100],
    ]);
    const analysis = analyzeRhythm(book(master, txs), "2026-04-01");
    const march = analysis.months.find((month) => month.month === "2026-03")!;
    expect(march.status).toBe("extra");
    expect(march.txIds).toEqual(["tx-4"]);
    expect(explainJudgment(march, analysis.segments).txIds).toEqual(["tx-4"]);
  });

  it("explains a judgment with its window and source transaction", () => {
    const master = fund();
    const txs = buys(master, [["2026-01-20"], ["2026-02-20"], ["2026-03-20"]]);
    const analysis = analyzeRhythm(book(master, txs), "2026-04-01");
    const january = analysis.months.find((month) => month.month === "2026-01")!;
    const explanation = explainJudgment(january, analysis.segments);
    expect(explanation.windowStart).toBe("2026-01-15");
    expect(explanation.windowEnd).toBe("2026-01-25");
    expect(explanation.txIds).toEqual(["tx-1"]);
    expect(explanation.reason).toContain("窗口");
  });

  it("does not break the streak for a paused month", () => {
    const master = fund();
    const txs = buys(master, [["2026-01-20"], ["2026-02-20"], ["2026-04-20"]]);
    const analysis = analyzeRhythm(book(master, txs), "2026-05-01", undefined, [
      { month: "2026-03", status: "paused", reason: "春节暂停", at: "2026-03-01" },
    ]);
    const march = analysis.months.find((month) => month.month === "2026-03");
    expect(march?.status).toBe("paused");
    expect(march?.override).toMatchObject({ status: "paused", reason: "春节暂停" });
    expect(march?.txIds).toEqual([]);
    expect(analysis.stats.paused).toBe(1);
    expect(analysis.stats.current).toBe(3);
    const explanation = explainJudgment(march!, analysis.segments);
    expect(explanation.reason).toContain("用户将本月改判为「主动暂停」");
  });

  it("splits a changed anchor into a new segment and keeps the old one", () => {
    const master = fund();
    const analysis = analyzeRhythm(
      book(master, buys(master, [
        ["2026-01-05"], ["2026-02-05"], ["2026-03-05"],
        ["2026-04-05"], ["2026-05-05"], ["2026-06-05"],
        ["2026-07-25", 200], ["2026-08-25", 200], ["2026-09-25", 200],
      ])),
      "2026-10-01",
    );
    expect(analysis.segments).toHaveLength(2);
    expect(analysis.segments[0]).toMatchObject({ anchorDay: 5, referenceAmount: 100 });
    expect(analysis.segments[0].endDate).toBe("2026-06-30");
    expect(analysis.segments[1]).toMatchObject({ anchorDay: 25, referenceAmount: 200, mode: "monthly" });
    expect(analysis.segments[1].startDate).toBe("2026-07-01");
    expect(analysis.segments[1].changeNote).toContain("2026-07");
    const september = analysis.months.find((month) => month.month === "2026-09");
    expect(september?.status).toBe("executed");
    expect(analysis.stats).toEqual({ current: 3, longest: 6, paused: 0 });
  });

  it("splits on three non-consecutive executed months after a gap", () => {
    const master = fund();
    const analysis = analyzeRhythm(
      book(master, buys(master, [
        ["2026-01-05"], ["2026-02-05"], ["2026-03-05"], ["2026-04-05"],
        ["2026-05-05"], ["2026-06-05"],
        ["2026-07-25", 200], ["2026-09-25", 200], ["2026-10-25", 200],
      ])),
      "2026-11-01",
    );
    expect(analysis.segments).toHaveLength(2);
    expect(analysis.segments[1]).toMatchObject({ startDate: "2026-07-01", anchorDay: 25, referenceAmount: 200 });
  });

  it("uses a user-set segment instead of the inferred anchor", () => {
    const master = fund();
    const txs = buys(master, [["2026-01-20"], ["2026-02-20"], ["2026-03-20"]]);
    const segment: RhythmSegment = {
      id: "user-segment",
      fundCode: master.code,
      startDate: "2026-01-01",
      anchorDay: 5,
      windowDays: 5,
      referenceAmount: 100,
      amountTolerance: 0.3,
      mode: "monthly",
      origin: "user-set",
    };
    const judgments = judgeMonths(book(master, txs), [segment], [], "2026-04-01");
    expect(judgments.every((month) => month.status === "skipped")).toBe(true);
    const record: RhythmRecord = {
      key: `user:${master.code}`,
      fundCode: master.code,
      segments: [segment],
      overrides: [],
    };
    const updated = applyUserSegment(record, { anchorDay: 20 }, "2026-04-01", "改为每月 20 日");
    expect(updated.segments[0]).toMatchObject({ anchorDay: 20, origin: "user-set" });
    expect(updated.segments[0].id).not.toBe("user-segment");
    expect(updated.edits?.at(-1)).toMatchObject({ field: "rhythmSegment", reason: "改为每月 20 日" });
  });

  it("edits the segment covering the selected month, not always the last one", () => {
    const first: RhythmSegment = {
      id: "seg-a", fundCode: "A", startDate: "2026-01-01", endDate: "2026-03-31",
      anchorDay: 5, windowDays: 5, referenceAmount: 100, amountTolerance: 0.3, mode: "monthly", origin: "inferred",
    };
    const second: RhythmSegment = {
      id: "seg-b", fundCode: "A", startDate: "2026-04-01",
      anchorDay: 20, windowDays: 5, referenceAmount: 100, amountTolerance: 0.3, mode: "monthly", origin: "inferred",
    };
    const record: RhythmRecord = { key: "user:A", fundCode: "A", segments: [first, second], overrides: [] };
    const updated = applyUserSegment(record, { anchorDay: 9 }, "2026-04-01", "修正五月", "seg-b");
    expect(updated.segments[0].anchorDay).toBe(5);
    expect(updated.segments[1].anchorDay).toBe(9);
    expect(updated.segments[1].origin).toBe("user-set");
  });

  it("recognizes automatic debit with three same-day same-amount months", () => {
    const master = fund();
    const txs = [
      buy(master, "tx-1", "2026-01-10", 100, { channel: "定投" }),
      buy(master, "tx-2", "2026-02-10", 100, { channel: "定投" }),
      buy(master, "tx-3", "2026-03-10", 100, { channel: "定投" }),
    ];
    const analysis = analyzeRhythm(book(master, txs), "2026-04-01");
    expect(analysis.mode).toBe("auto-debit");
  });

  it("does not call non-consecutive months automatic debit", () => {
    const master = fund();
    const txs = [
      buy(master, "tx-1", "2026-01-10", 100, { channel: "定投" }),
      buy(master, "tx-2", "2026-03-10", 100, { channel: "定投" }),
      buy(master, "tx-3", "2026-05-10", 100, { channel: "定投" }),
      buy(master, "tx-4", "2026-06-10", 100, { channel: "定投" }),
    ];
    const analysis = analyzeRhythm(book(master, txs), "2026-07-01");
    expect(analysis.mode).toBe("monthly");
  });

  it("aggregates planned, invested, skipped and made-up counts by month", () => {
    const a = fund("A");
    const b = fund("B");
    const bookA = book(a, buys(a, [["2026-01-20"], ["2026-02-20"], ["2026-03-20"]]));
    const bookB = book(b, buys(b, [["2026-01-20"], ["2026-02-20"], ["2026-05-20"]]));
    const analysisA = analyzeRhythm(bookA, "2026-06-01");
    const analysisB = analyzeRhythm(bookB, "2026-06-01");
    const aggregate = aggregateMonthJudgments([
      { book: bookA, analysis: analysisA },
      { book: bookB, analysis: analysisB },
    ], "2026-03");
    expect(aggregate).toMatchObject({ planned: 2, invested: 1, skipped: 1, madeUp: 0, paused: 0 });
  });
});

describe("rhythm performance", () => {
  it("analyzes 20 funds / 5000 buys within the interaction budget", () => {
    const entries: { book: FundBook; analysis: ReturnType<typeof analyzeRhythm> }[] = [];
    for (let fundIndex = 0; fundIndex < 20; fundIndex += 1) {
      const master = fund(`P${fundIndex}`);
      const transactions: Transaction[] = [];
      for (let month = 0; month < 250; month += 1) {
        const year = 2005 + Math.floor(month / 12);
        const monthNumber = (month % 12) + 1;
        const date = `${year}-${String(monthNumber).padStart(2, "0")}-20`;
        transactions.push(buy(master, `tx-${fundIndex}-${month}`, date));
      }
      const current = book(master, transactions);
      entries.push({ book: current, analysis: analyzeRhythm(current, "2026-01-01") });
    }
    const started = performance.now();
    for (const entry of entries) analyzeRhythm(entry.book, "2026-01-01");
    aggregateMonthJudgments(entries, "2025-12");
    const elapsed = performance.now() - started;
    expect(entries.every((entry) => entry.analysis.mode === "monthly")).toBe(true);
    expect(entries.every((entry) => entry.analysis.months.length > 0)).toBe(true);
    expect(elapsed).toBeLessThan(100);
  });
});

describe("legacy plan migration", () => {
  it("turns an old plan into a user-set rhythm segment idempotently", () => {
    const master = fund();
    const portfolio: Portfolio = {
      meta: {
        id: "user", name: "我的大账本", subtitle: "", sourceLabel: "用户大账本",
        masked: false, asOfDate: "2026-04-01", description: "", disclaimer: "",
      },
      source: "user",
      ledgerId: "user",
      funds: [{
        ...book(master, buys(master, [["2026-01-10"], ["2026-02-10"], ["2026-03-10"]])),
        plan: { fundCode: master.code, weeklyAmount: 25, monthlyPlan: 100, dayOfWeek: 4 },
      }],
      conversionLinks: [],
      cleaningCases: [],
      asOfDate: "2026-04-01",
      valuationCutoff: "2026-04-01",
    };
    const first = migratePlansToRhythms(portfolio, []);
    expect(first).toHaveLength(1);
    expect(first[0].segments[0]).toMatchObject({
      origin: "user-set",
      mode: "monthly",
      referenceAmount: 100,
      anchorDay: 10,
    });
    const second = migratePlansToRhythms(portfolio, first);
    expect(second).toEqual(first);
  });
});
