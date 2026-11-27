import { describe, expect, it } from "vitest";
import {
  buildFundTimeline,
  cashFlowsForFund,
  computeFundMetrics,
  hasOpenPosition,
  netInvestedForFund,
  offsetInfoForFund,
} from "@/src/domain/fund";
import type { FundBook, Transaction } from "@/src/domain/types";

function book(transactions: Transaction[], marketValue?: number): FundBook {
  return {
    code: "O1",
    fund: {
      code: "O1",
      name: "抵消测试基金",
      shortName: "抵消",
      aliases: [],
      currency: "CNY",
      color: "#3F5B8A",
      status: "active",
      platforms: ["手动"],
      createdAt: "2026-01-01",
    },
    transactions,
    valuations:
      marketValue === undefined
        ? []
        : [{ id: "v1", fundCode: "O1", date: "2026-12-31", marketValue, source: "manual" }],
    cleaningCases: [],
    sources: [],
    batches: [],
  };
}

function tx(patch: Partial<Transaction> & Pick<Transaction, "id" | "type" | "amount" | "tradeDate">): Transaction {
  return {
    fundCode: "O1",
    platform: "手动",
    channel: patch.type === "sell" ? "赎回" : "申购",
    status: "confirmed",
    currency: "CNY",
    fee: 0,
    sourceLevel: "manual",
    dateBasis: "trade",
    ...patch,
  };
}

describe("same-day buy/sell offsets", () => {
  it("excludes a matched pair from metrics and cash-flow count", () => {
    const b = book(
      [
        tx({ id: "b1", type: "buy", amount: 100, shares: 100, nav: 1, tradeDate: "2026-01-02" }),
        tx({ id: "s1", type: "sell", amount: 100, shares: 100, nav: 1, tradeDate: "2026-01-02" }),
        tx({ id: "b2", type: "buy", amount: 50, shares: 50, nav: 1, tradeDate: "2026-01-05" }),
      ],
      50,
    );
    const info = offsetInfoForFund(b);
    expect(info.wash).toBe(false);
    expect([...info.ids].sort()).toEqual(["b1", "s1"]);
    expect(hasOpenPosition(b)).toBe(true);
    expect(netInvestedForFund(b, "2026-12-31")).toBeCloseTo(50, 2);
    const metrics = computeFundMetrics(b);
    expect(metrics.transactionCount).toBe(1);
    expect(cashFlowsForFund(b, "trade")).toEqual([
      { date: "2026-01-05", amount: -50 },
      { date: "2026-12-31", amount: 50 },
    ]);
  });

  it("treats a zero-amount quick transfer as a redemption value from shares × nav", () => {
    const b = book(
      [
        tx({ id: "b1", type: "buy", amount: 90, shares: 90, nav: 1, tradeDate: "2026-02-02" }),
        tx({ id: "s1", type: "sell", amount: 0, shares: 90.01, nav: 1, tradeDate: "2026-02-02", channel: "赎回" }),
        tx({ id: "b2", type: "buy", amount: 10, shares: 10, nav: 1, tradeDate: "2026-02-03" }),
      ],
      10,
    );
    const info = offsetInfoForFund(b);
    expect(info.wash).toBe(false);
    expect([...info.ids].sort()).toEqual(["b1", "s1"]);
    expect(netInvestedForFund(b, "2026-12-31")).toBeCloseTo(10, 2);
  });
});

describe("transaction timeline", () => {
  it("builds shares, cost and net invested from transactions with sparse valuation values", () => {
    const b = book(
      [
        tx({ id: "b1", type: "buy", amount: 100, shares: 100, nav: 1, tradeDate: "2026-01-02" }),
        tx({ id: "b2", type: "buy", amount: 50, shares: 33.33, nav: 1.5, tradeDate: "2026-01-05" }),
        tx({ id: "s1", type: "sell", amount: 20, shares: 10, nav: 2, tradeDate: "2026-01-10" }),
      ],
      130,
    );
    const timeline = buildFundTimeline(b);
    expect(timeline.map((point) => point.date)).toEqual([
      "2026-01-02",
      "2026-01-05",
      "2026-01-10",
      "2026-12-31",
    ]);
    expect(timeline[0]).toMatchObject({ shares: 100, netInvested: 100, marketValue: null, nav: null });
    expect(timeline[1].shares).toBeCloseTo(133.33, 2);
    expect(timeline[2].shares).toBeCloseTo(123.33, 2);
    expect(timeline[3]).toMatchObject({ marketValue: 130, nav: null });
    expect(timeline[3].shares).toBeCloseTo(123.33, 2);
    expect(timeline[3].unitCost).toBeCloseTo(130 / 123.33, 3);
  });

  it("anchors shares to the valuation snapshot when the ledger starts mid-history", () => {
    const b = book(
      [tx({ id: "b1", type: "buy", amount: 100, shares: 100, nav: 1, tradeDate: "2026-01-02" })],
      120,
    );
    b.valuations[0].shares = 120;
    const timeline = buildFundTimeline(b);
    expect(timeline[0].shares).toBe(100);
    expect(timeline[1].shares).toBe(120);
    expect(timeline[1].unitCost).toBeCloseTo(100 / 120, 3);
  });

  it("keeps conversions out of net invested and accumulates fees and dividends", () => {
    const b = book([
      tx({ id: "b1", type: "buy", amount: 100, shares: 100, nav: 1, fee: 1, tradeDate: "2026-02-02" }),
      tx({
        id: "c1",
        type: "conversion_in",
        amount: 20,
        shares: 10,
        nav: 2,
        tradeDate: "2026-02-03",
        channel: "转换转入",
      }),
      tx({ id: "d1", type: "dividend", amount: 5, tradeDate: "2026-02-04", channel: "红利" }),
      tx({
        id: "c2",
        type: "conversion_out",
        amount: 10,
        shares: 5,
        nav: 2,
        tradeDate: "2026-02-05",
        channel: "转换转出",
      }),
    ]);
    const last = buildFundTimeline(b).at(-1)!;
    expect(last.netInvested).toBe(100);
    expect(last.shares).toBe(105);
    expect(last.fees).toBe(1);
    expect(last.dividends).toBe(5);
  });
});

describe("whole-fund wash", () => {  it("marks every buy/sell as offset when totals cancel and no value remains", () => {
    const b = book([
      tx({ id: "b1", type: "buy", amount: 100, shares: 100, nav: 1, tradeDate: "2026-03-02" }),
      tx({ id: "b2", type: "buy", amount: 10, shares: 10, nav: 1, tradeDate: "2026-03-03" }),
      tx({ id: "s1", type: "sell", amount: 100, shares: 100, nav: 1, tradeDate: "2026-03-05" }),
      tx({ id: "s2", type: "sell", amount: 10, shares: 10, nav: 1, tradeDate: "2026-03-06" }),
    ]);
    const info = offsetInfoForFund(b);
    expect(info.wash).toBe(true);
    expect([...info.ids].sort()).toEqual(["b1", "b2", "s1", "s2"]);
    expect(hasOpenPosition(b)).toBe(false);
    expect(netInvestedForFund(b, "2026-12-31")).toBeCloseTo(0, 2);
    expect(computeFundMetrics(b).transactionCount).toBe(0);
    expect(cashFlowsForFund(b, "trade")).toEqual([]);
  });

  it("does not treat the terminal valuation as a redemption", () => {
    const b = book(
      [
        tx({ id: "b1", type: "buy", amount: 100, shares: 100, nav: 1, tradeDate: "2026-04-02" }),
        tx({ id: "s1", type: "sell", amount: 100, shares: 100, nav: 1, tradeDate: "2026-04-03" }),
      ],
      5,
    );
    const info = offsetInfoForFund(b);
    expect(info.wash).toBe(false);
    expect(info.ids.size).toBe(0);
    expect(cashFlowsForFund(b, "trade")).toEqual([
      { date: "2026-04-02", amount: -100 },
      { date: "2026-04-03", amount: 100 },
      { date: "2026-12-31", amount: 5 },
    ]);
    expect(computeFundMetrics(b).transactionCount).toBe(2);
  });

  it("ignores a fund with no remaining position even when buy and sell totals differ", () => {
    const b = book([
      tx({ id: "b1", type: "buy", amount: 100, shares: 100, nav: 1, tradeDate: "2026-05-02" }),
      tx({ id: "s1", type: "sell", amount: 120, shares: 100, nav: 1.2, tradeDate: "2026-05-20" }),
    ]);
    const info = offsetInfoForFund(b);
    expect(info.wash).toBe(true);
    expect([...info.ids].sort()).toEqual(["b1", "s1"]);
    expect(netInvestedForFund(b, "2026-12-31")).toBeCloseTo(0, 2);
    expect(computeFundMetrics(b).transactionCount).toBe(0);
  });

  it("treats a zero-value valuation with no shares as no position", () => {
    const b = book(
      [
        tx({ id: "b1", type: "buy", amount: 100, shares: 100, nav: 1, tradeDate: "2026-06-02" }),
        tx({ id: "s1", type: "sell", amount: 100, shares: 100, nav: 1, tradeDate: "2026-06-20" }),
      ],
      0,
    );
    const info = offsetInfoForFund(b);
    expect(info.wash).toBe(true);
    expect(computeFundMetrics(b).transactionCount).toBe(0);
  });
});
