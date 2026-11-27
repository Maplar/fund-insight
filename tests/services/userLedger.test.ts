import { describe, expect, it } from "vitest";
import { realPortfolio } from "@/src/data";
import { createBlankPortfolio, createUserLedger, proposeFundMaster } from "@/src/domain";
import type { Portfolio, Transaction } from "@/src/domain/types";
import { createUserLedgerService } from "@/src/services";
import { createMemoryRepository } from "@/src/storage/memory";

function sourcePortfolio(source: "real" | "demo" | "imported"): Portfolio {
  const portfolio = structuredClone(realPortfolio);
  portfolio.source = source;
  portfolio.meta = { ...portfolio.meta, id: source, name: source };
  return portfolio;
}

function sampleTransaction(patch: Partial<Transaction> = {}): Transaction {
  return {
    id: "tx-user-1",
    fundCode: "999999",
    platform: "手动",
    channel: "定投",
    type: "buy",
    status: "confirmed",
    currency: "CNY",
    amount: 10,
    fee: 0,
    shares: 5.5,
    nav: 1.81,
    tradeDate: "2026-11-15",
    sourceLevel: "manual",
    dateBasis: "trade",
    ...patch,
  };
}

describe("user ledger service", () => {
  it("creates the user ledger and persists writes without a source argument", async () => {
    const repository = createMemoryRepository();
    const service = createUserLedgerService(repository);

    const ledger = await service.ensure();
    expect(ledger.source).toBe("user");
    expect(ledger.funds).toHaveLength(0);

    await service.addFund(proposeFundMaster({ code: "999999", name: "测试基金" }));
    const updated = await service.addTransaction("999999", sampleTransaction());
    const book = updated.funds.find((item) => item.code === "999999")!;
    expect(book.transactions).toHaveLength(1);
    expect((await repository.getPortfolio("user"))?.funds[0].transactions).toHaveLength(1);
  });

  it("commits and rolls back manual batches on the user ledger", async () => {
    const repository = createMemoryRepository();
    const service = createUserLedgerService(repository);
    await service.ensure();
    await service.addFund(proposeFundMaster({ code: "999999", name: "测试基金" }));

    const { result } = await service.commitImport({
      kind: "manual",
      fileName: "手动录入",
      newFunds: [],
      updates: [
        {
          code: "999999",
          transactions: [sampleTransaction()],
          valuations: [],
        },
      ],
      skipped: 0,
      duplicates: 0,
      errors: 0,
    });
    expect(await service.listBatches()).toHaveLength(1);

    const rolledBack = await service.rollbackBatch(result.batchId);
    expect(rolledBack.funds.find((item) => item.code === "999999")?.transactions).toHaveLength(0);
  });

  it("exports only user data through the ledger service even when legacy fund codes overlap", async () => {
    const repository = createMemoryRepository({
      user: createUserLedger("2026-11-15"),
      real: sourcePortfolio("real"),
      demo: sourcePortfolio("demo"),
      blank: createBlankPortfolio("2026-11-15"),
      imported: sourcePortfolio("imported"),
    });
    const service = createUserLedgerService(repository);
    const { result } = await service.commitImport({
      kind: "manual",
      newFunds: [proposeFundMaster({ code: "019172", name: "我的基金" })],
      updates: [{ code: "019172", transactions: [sampleTransaction({ fundCode: "019172" })], valuations: [] }],
      skipped: 0, duplicates: 0, errors: 0,
    });
    const userBatch = (await repository.listBatches("user"))[0];
    await repository.saveBatch({ ...userBatch, id: "batch-legacy-demo", source: "demo" });
    const userLayout = {
      source: "user" as const, version: 1, locked: true, items: [],
    };
    await service.saveLayout(userLayout);
    await repository.saveLayout({ ...userLayout, source: "demo", locked: false });
    const before = await repository.exportAll();
    const snapshot = await repository.getSnapshot(userBatch.rollbackSnapshotId);

    const backup = await service.exportBackup();

    expect(backup).toEqual({
      version: 2,
      exportedAt: expect.any(String),
      portfolios: { user: before.portfolios.user },
      batches: [userBatch],
      layouts: [userLayout],
    });
    expect(backup.portfolios.user?.funds[0].transactions[0].batchId).toBe(result.batchId);
    expect(await repository.exportAll()).toEqual({ ...before, exportedAt: expect.any(String) });
    expect(await repository.getSnapshot(userBatch.rollbackSnapshotId)).toEqual(snapshot);
  });

  it("does not migrate a missing user ledger while exporting a backup", async () => {
    const imported = sourcePortfolio("imported");
    const repository = createMemoryRepository({ imported });

    await expect(createUserLedgerService(repository).exportBackup()).rejects.toThrow(/我的大账本|user/);

    expect(await repository.getPortfolio("user")).toBeNull();
    expect(await repository.getPortfolio("imported")).toEqual(imported);
  });

  it("resets only the user ledger", async () => {
    const repository = createMemoryRepository({
      real: sourcePortfolio("real"),
      blank: createBlankPortfolio("2026-11-15"),
    });
    const service = createUserLedgerService(repository);
    await service.ensure();
    await service.addFund(proposeFundMaster({ code: "999999", name: "测试基金" }));

    const reset = await service.reset();
    expect(reset?.source).toBe("user");
    expect(reset?.funds).toHaveLength(0);
    expect((await repository.getPortfolio("real"))?.funds).toHaveLength(2);
    expect(await repository.getPortfolio("blank")).not.toBeNull();
  });
});
