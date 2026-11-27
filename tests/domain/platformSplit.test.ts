import { describe, expect, it } from "vitest";
import { hasOpenPosition } from "@/src/domain/fund";
import { expandPortfolioSlices, platformSlices, realFundCode } from "@/src/domain/platformSplit";
import type { FundBook, Transaction } from "@/src/domain/types";

function tx(patch: Partial<Transaction> & Pick<Transaction, "id" | "platform" | "tradeDate">): Transaction {
  return {
    fundCode: "019172",
    channel: "申购",
    type: "buy",
    status: "confirmed",
    currency: "CNY",
    amount: 100,
    fee: 0,
    shares: 100,
    nav: 1,
    sourceLevel: "statement",
    dateBasis: "trade",
    ...patch,
  };
}

function book(transactions: Transaction[]): FundBook {
  return {
    code: "019172",
    fund: {
      code: "019172",
      name: "摩根纳斯达克100人民币A",
      shortName: "纳指100",
      aliases: [],
      currency: "CNY",
      color: "#0071E3",
      status: "active",
      platforms: ["招商银行"],
      createdAt: "2026-01-01",
    },
    transactions,
    valuations: [{ id: "v1", fundCode: "019172", date: "2026-12-31", marketValue: 165, shares: 150, nav: 1.1, source: "statement" }],
    cleaningCases: [],
    sources: [],
    batches: [],
  };
}

describe("platform slices", () => {
  it("splits one fund into platform books and allocates valuations by shares", () => {
    const slices = platformSlices(
      book([
        tx({ id: "a1", platform: "招商银行", tradeDate: "2026-01-02" }),
        tx({ id: "b1", platform: "摩根资产管理", tradeDate: "2026-01-03", shares: 50, amount: 50 }),
      ]),
    );
    expect(slices.map((item) => item.code)).toEqual(["019172@招商银行", "019172@摩根资产管理"]);
    expect(slices.every((item) => item.fund.fundCode === "019172")).toBe(true);
    expect(slices.find((item) => item.fund.platform === "招商银行")?.valuations[0]).toMatchObject({
      marketValue: 110,
      shares: 100,
      nav: 1.1,
    });
    expect(slices.find((item) => item.fund.platform === "摩根资产管理")?.valuations[0]).toMatchObject({
      marketValue: 55,
      shares: 50,
    });
    expect(slices[0].valuations[0].note).toContain("按平台份额拆分");
    expect(realFundCode(slices[0].code)).toBe("019172");
  });

  it("keeps a single-platform fund's code and labels its platform", () => {
    const original = book([tx({ id: "a1", platform: "招商银行", tradeDate: "2026-01-02" })]);
    const slices = platformSlices(original);
    expect(slices).toHaveLength(1);
    expect(slices[0].code).toBe("019172");
    expect(slices[0].fund.platform).toBe("招商银行");
    expect(slices[0].fund.fundCode).toBe("019172");
  });

  it("hides a split slice that has no remaining position", () => {
    const slices = platformSlices(
      book([
        tx({ id: "a1", platform: "招商银行", tradeDate: "2026-01-02" }),
        tx({ id: "b1", platform: "摩根资产管理", tradeDate: "2026-01-03", shares: 50, amount: 50 }),
        tx({
          id: "b2",
          platform: "摩根资产管理",
          tradeDate: "2026-06-01",
          type: "sell",
          channel: "赎回",
          shares: 50,
          amount: 60,
        }),
      ]),
    );
    const exited = slices.find((item) => item.fund.platform === "摩根资产管理")!;
    expect(hasOpenPosition(exited)).toBe(false);
    expect(hasOpenPosition(slices.find((item) => item.fund.platform === "招商银行")!)).toBe(true);
  });

  it("keeps the fund combined when a slice would have negative shares", () => {
    const original = book([
      tx({ id: "a1", platform: "招商银行", tradeDate: "2026-01-02" }),
      tx({ id: "b1", platform: "摩根资产管理", tradeDate: "2026-01-03", shares: 50, amount: 50 }),
      tx({
        id: "b2",
        platform: "摩根资产管理",
        tradeDate: "2026-06-01",
        type: "sell",
        channel: "赎回",
        shares: 60,
        amount: 70,
      }),
    ]);
    const slices = platformSlices(original);
    expect(slices).toHaveLength(1);
    expect(slices[0].code).toBe("019172");
    expect(slices[0].sliceBlocked).toBe("negative-shares");
  });

  it("expands every fund in a portfolio", () => {
    const portfolio = {
      meta: {
        id: "u",
        name: "u",
        subtitle: "",
        sourceLabel: "",
        masked: true,
        asOfDate: "2026-12-31",
        description: "",
        disclaimer: "",
      },
      source: "user" as const,
      funds: [
        book([
          tx({ id: "a1", platform: "招商银行", tradeDate: "2026-01-02" }),
          tx({ id: "b1", platform: "摩根资产管理", tradeDate: "2026-01-03" }),
        ]),
      ],
      conversionLinks: [],
      cleaningCases: [],
      asOfDate: "2026-12-31",
      valuationCutoff: "2026-12-31",
    };
    expect(expandPortfolioSlices(portfolio).funds).toHaveLength(2);
  });
});
