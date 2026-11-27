import { describe, expect, it } from "vitest";
import { pairConversions } from "@/src/domain/conversion";
import { cashFlowsForPortfolio } from "@/src/domain/portfolio";
import type { FundBook, Portfolio, Transaction } from "@/src/domain/types";

function tx(patch: Partial<Transaction>): Transaction {
  return {
    id: "tx",
    fundCode: "A",
    platform: "招商银行",
    channel: "申购",
    type: "buy",
    status: "confirmed",
    currency: "CNY",
    amount: 100,
    fee: 0,
    tradeDate: "2026-01-02",
    sourceLevel: "excel",
    dateBasis: "trade",
    ...patch,
  };
}

function book(code: string, transactions: Transaction[]): FundBook {
  return {
    code,
    fund: {
      code,
      name: code,
      shortName: code,
      aliases: [],
      currency: "CNY",
      color: "#3F5B8A",
      status: "active",
      platforms: ["招商银行"],
      createdAt: "2026-01-01",
    },
    transactions,
    valuations: [{ id: `${code}-v`, fundCode: code, date: "2026-02-01", marketValue: 100, source: "excel" }],
    cleaningCases: [],
    sources: [],
    batches: [],
  };
}

describe("conversion pairing", () => {
  it("pairs an out and an in with the same amount inside the window", () => {
    const out = tx({ id: "out", fundCode: "A", type: "conversion_out", amount: 100 });
    const into = tx({ id: "in", fundCode: "B", type: "conversion_in", amount: 100, tradeDate: "2026-01-05" });
    const links = pairConversions([book("A", [out]), book("B", [into])]);
    expect(links).toHaveLength(1);
    expect(links[0].status).toBe("matched");
    expect(links[0].outFundCode).toBe("A");
    expect(links[0].inFundCode).toBe("B");
  });

  it("does not treat a lone conversion as an error without a group id", () => {
    const into = tx({ id: "in", fundCode: "B", type: "conversion_in", amount: 100 });
    expect(pairConversions([book("B", [into])])).toHaveLength(0);
  });

  it("flags an explicit group that is missing its partner", () => {
    const out = tx({
      id: "out",
      fundCode: "A",
      type: "conversion_out",
      amount: 100,
      conversionGroupId: "conv-1",
    });
    const links = pairConversions([book("A", [out])]);
    expect(links).toHaveLength(1);
    expect(links[0].status).toBe("unmatched");
  });

  it("keeps conversions out of portfolio external cash flows", () => {
    const out = tx({ id: "out", fundCode: "A", type: "conversion_out", amount: 100 });
    const into = tx({ id: "in", fundCode: "B", type: "conversion_in", amount: 100, tradeDate: "2026-01-05" });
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
      funds: [book("A", [out]), book("B", [into])],
      conversionLinks: [],
      cleaningCases: [],
      asOfDate: "2026-02-01",
      valuationCutoff: "2026-02-01",
    };
    const flows = cashFlowsForPortfolio(portfolio, "trade", 0, "2026-02-01");
    expect(flows.some((flow) => Math.abs(flow.amount) === 100 && flow.date === "2026-01-02")).toBe(false);
    expect(flows.filter((flow) => flow.amount === 100)).toHaveLength(2);
  });
});
