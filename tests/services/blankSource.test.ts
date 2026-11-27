import { describe, expect, it } from "vitest";
import { realPortfolio } from "@/src/data";
import { createBlankPortfolio, proposeFundMaster } from "@/src/domain";
import type { Portfolio, Transaction } from "@/src/domain/types";
import { createPortfolioService } from "@/src/services";
import { createMemoryRepository } from "@/src/storage/memory";
import { ensureSeeded } from "@/src/storage";

function sourcePortfolio(source: "real" | "demo" | "imported"): Portfolio {
  const portfolio = structuredClone(realPortfolio);
  portfolio.source = source;
  portfolio.meta = { ...portfolio.meta, id: source, name: source };
  return portfolio;
}

function transaction(patch: Partial<Transaction> = {}): Transaction {
  return {
    id: "tx-blank-1",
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

function fakeStorage() {
  return { getItem: () => null, removeItem: () => undefined };
}

describe("blank source", () => {
  it("creates and persists a blank portfolio lazily", async () => {
    const repository = createMemoryRepository();
    const service = createPortfolioService(repository);

    const first = await service.ensureBlank();
    expect(first.source).toBe("blank");
    expect(first.funds).toHaveLength(0);
    expect(await repository.getPortfolio("blank")).not.toBeNull();

    const second = await service.ensureBlank();
    expect(second.asOfDate).toBe(first.asOfDate);
    expect(second.funds).toHaveLength(0);
  });

  it("does not seed blank on startup", async () => {
    const repository = createMemoryRepository();
    await ensureSeeded(repository, fakeStorage());
    expect(await repository.getPortfolio("real")).not.toBeNull();
    expect(await repository.getPortfolio("demo")).not.toBeNull();
    expect(await repository.getPortfolio("blank")).toBeNull();
  });

  it("rejects ensureBlank for non-blank sources", async () => {
    const service = createPortfolioService(createMemoryRepository());
    await expect(service.ensureBlank("real")).rejects.toThrow("只支持 blank");
  });

  it("resets blank without touching other sources or leaving snapshots", async () => {
    const repository = createMemoryRepository({ real: sourcePortfolio("real") });
    const service = createPortfolioService(repository);
    await service.ensureBlank();

    const master = proposeFundMaster({ code: "999999", name: "合成债券基金" });
    const { result } = await service.commitImport("blank", {
      kind: "manual",
      fileName: "手动录入",
      newFunds: [master],
      updates: [
        {
          code: "999999",
          transactions: [transaction()],
          valuations: [],
        },
      ],
      skipped: 0,
      duplicates: 0,
      errors: 0,
    });
    const batch = (await service.listBatches("blank"))[0];
    expect(batch.rollbackSnapshotId).toBeTruthy();
    expect(await repository.getSnapshot(batch.rollbackSnapshotId)).not.toBeNull();
    expect(result.batchId).toBe(batch.id);

    const reset = await service.resetSource("blank");
    expect(reset).toEqual(createBlankPortfolio(reset!.asOfDate));
    expect(await service.listBatches("blank")).toHaveLength(0);
    expect(await repository.getSnapshot(batch.rollbackSnapshotId)).toBeNull();
    expect((await repository.getPortfolio("real"))?.funds).toHaveLength(2);
  });
});
