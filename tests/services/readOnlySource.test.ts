import { describe, expect, it } from "vitest";
import { realPortfolio } from "@/src/data";
import { createBlankPortfolio, createUserLedger, proposeFundMaster } from "@/src/domain";
import type { Portfolio, PortfolioSource, Transaction } from "@/src/domain/types";
import { createPortfolioService } from "@/src/services";
import { createMemoryRepository } from "@/src/storage/memory";

function sourcePortfolio(source: "real" | "demo" | "imported"): Portfolio {
  const portfolio = structuredClone(realPortfolio);
  portfolio.source = source;
  portfolio.meta = { ...portfolio.meta, id: source, name: source };
  return portfolio;
}

function makeRepository() {
  return createMemoryRepository({
    real: sourcePortfolio("real"),
    demo: sourcePortfolio("demo"),
    imported: sourcePortfolio("imported"),
    blank: createBlankPortfolio("2026-11-15"),
    user: createUserLedger("2026-11-15"),
  });
}

function sampleTransaction(patch: Partial<Transaction> = {}): Transaction {
  return {
    id: "tx-readonly-1",
    fundCode: "019172",
    platform: "招商银行",
    channel: "定投",
    type: "buy",
    status: "confirmed",
    currency: "CNY",
    amount: 10,
    fee: 0,
    shares: 5.5,
    nav: 1.81,
    tradeDate: "2026-12-01",
    sourceLevel: "manual",
    dateBasis: "trade",
    ...patch,
  };
}

function writeAttempts(
  service: ReturnType<typeof createPortfolioService>,
  source: PortfolioSource,
): Array<[string, () => Promise<unknown>]> {
  const first = realPortfolio.funds[0].transactions[0];
  return [
    ["addFund", () => service.addFund(source, proposeFundMaster({ code: "999999", name: "测试基金" }))],
    ["updateFund", () => service.updateFund(source, "019172", { note: "只读测试" })],
    ["setFundStatus", () => service.setFundStatus(source, "019172", "archived")],
    ["addTransaction", () => service.addTransaction(source, "019172", sampleTransaction({ id: `tx-${source}` }))],
    [
      "updateTransaction",
      () => service.updateTransaction(source, "019172", first.id, { amount: first.amount + 1 }),
    ],
    [
      "addValuation",
      () =>
        service.addValuation(source, "019172", {
          id: "",
          date: "2026-11-04",
          marketValue: 1200,
          shares: 711.56,
          nav: 1.6864,
          source: "manual",
        }),
    ],
    ["updatePlan", () => service.updatePlan(source, "019172", null)],
    ["replacePortfolio", () => service.replacePortfolio(source, structuredClone(realPortfolio))],
    [
      "commitImport",
      () =>
        service.commitImport(source, {
          kind: "manual",
          fileName: "只读测试",
          newFunds: [],
          updates: [],
          skipped: 0,
          duplicates: 0,
          errors: 0,
        }),
    ],
    ["rollbackBatch", () => service.rollbackBatch(source, "missing-batch")],
    ["resetSource", () => service.resetSource(source)],
  ];
}

describe.each(["real", "demo"] as const)("%s is read-only", (source) => {
  it("rejects every ledger write and leaves data unchanged", async () => {
    const repository = makeRepository();
    const service = createPortfolioService(repository);
    const before = await repository.getPortfolio(source);

    for (const [name, run] of writeAttempts(service, source)) {
      await expect(run(), name).rejects.toMatchObject({ code: "READ_ONLY_SOURCE" });
    }

    expect(await repository.getPortfolio(source)).toEqual(before);
  });
});

describe("writable sources", () => {
  it("allows writes on blank and imported", async () => {
    const repository = makeRepository();
    const service = createPortfolioService(repository);

    const added = await service.addFund("blank", proposeFundMaster({ code: "999999", name: "测试债券" }));
    expect(added.funds).toHaveLength(1);
    expect(added.source).toBe("blank");

    const updated = await service.updateFund("imported", "019172", { note: "允许写入" });
    expect(updated.funds.find((book) => book.code === "019172")?.fund.note).toBe("允许写入");

    const userAdded = await service.addFund("user", proposeFundMaster({ code: "888888", name: "用户基金" }));
    expect(userAdded.funds).toHaveLength(1);
  });

  it("keeps layout writes available on read-only sources", async () => {
    const repository = makeRepository();
    const service = createPortfolioService(repository);

    await service.saveLayout({ source: "real", version: 3, locked: false, items: [] });
    expect(await service.loadLayout("real")).toMatchObject({ source: "real", items: [] });
  });
});
