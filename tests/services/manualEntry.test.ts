import { describe, expect, it } from "vitest";
import { proposeFundMaster } from "@/src/domain";
import type { Transaction } from "@/src/domain/types";
import { createManualEntryService } from "@/src/services/manualEntryService";
import { createUserLedgerService } from "@/src/services/userLedgerService";
import { createMemoryRepository } from "@/src/storage/memory";

function transaction(patch: Partial<Transaction> = {}): Transaction {
  return {
    id: "manual-tx-1",
    fundCode: "999999",
    platform: "手动",
    channel: "定投",
    type: "buy",
    status: "confirmed",
    currency: "CNY",
    amount: 10,
    fee: 0,
    shares: 5.5,
    nav: 1.8182,
    tradeDate: "2026-11-18",
    sourceLevel: "manual",
    dateBasis: "trade",
    ...patch,
  };
}

async function setup() {
  const repository = createMemoryRepository();
  const ledger = createUserLedgerService(repository);
  await ledger.ensure();
  await ledger.addFund(proposeFundMaster({ code: "999999", name: "手录测试基金" }));
  return { repository, ledger, manual: createManualEntryService(ledger) };
}

describe("manual entry service", () => {
  it("writes a manual transaction with a manual batch and snapshot", async () => {
    const { repository, ledger, manual } = await setup();
    const portfolio = await manual.save({
      mode: "transaction",
      fundCode: "999999",
      transaction: transaction(),
    });

    const book = portfolio.funds.find((item) => item.code === "999999")!;
    expect(book.transactions).toHaveLength(1);
    expect(book.transactions[0].sourceLevel).toBe("manual");

    const batches = await ledger.listBatches();
    expect(batches).toHaveLength(1);
    expect(batches[0]).toMatchObject({ kind: "manual", fileName: "手动录入", status: "committed" });
    expect(await repository.getSnapshot(batches[0].rollbackSnapshotId)).not.toBeNull();
  });

  it("writes a manual valuation and supports latest-batch rollback", async () => {
    const { ledger, manual } = await setup();
    await manual.save({ mode: "transaction", fundCode: "999999", transaction: transaction() });
    const portfolio = await manual.save({
      mode: "valuation",
      fundCode: "999999",
      valuation: {
        id: "manual-val-1",
        date: "2026-11-18",
        marketValue: 1000,
        shares: 100,
        nav: 10,
        source: "manual",
      },
    });
    expect(portfolio.funds.find((item) => item.code === "999999")?.valuations).toHaveLength(1);

    const batches = await ledger.listBatches();
    expect(batches).toHaveLength(2);
    const latest = batches[0];
    const older = batches[1];
    await expect(ledger.rollbackBatch(older.id)).rejects.toThrow("只能回滚最后一批");
    const rolledBack = await ledger.rollbackBatch(latest.id);
    expect(rolledBack.funds.find((item) => item.code === "999999")?.valuations).toHaveLength(0);
  });

  it("creates a new fund and its first transaction in one manual batch", async () => {
    const { ledger, manual } = await setup();
    const master = proposeFundMaster({ code: "888888", name: "手动新建基金" });
    const portfolio = await manual.save({
      mode: "transaction",
      fundCode: "888888",
      newFund: master,
      transaction: transaction({ id: "manual-tx-888", fundCode: "888888" }),
    });
    expect(portfolio.funds.find((item) => item.code === "888888")?.transactions).toHaveLength(1);
    const batches = await ledger.listBatches();
    expect(batches[0].newFundCodes).toContain("888888");
  });
});
