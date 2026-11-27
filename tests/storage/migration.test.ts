import { describe, expect, it } from "vitest";
import { realPortfolio } from "@/src/data";
import { createBlankPortfolio, migratePortfolioDates, proposeFundMaster } from "@/src/domain";
import type { Portfolio } from "@/src/domain/types";
import { createMemoryRepository } from "@/src/storage/memory";
import { migrateToUserLedger } from "@/src/storage/migration";

function importedPortfolio(): Portfolio {
  const portfolio = structuredClone(realPortfolio);
  portfolio.source = "imported";
  portfolio.meta = { ...portfolio.meta, id: "imported", name: "导入账本" };
  return portfolio;
}

describe("migration to the single user ledger", () => {
  it("prefers imported data and is idempotent", async () => {
    const repository = createMemoryRepository({
      imported: importedPortfolio(),
      blank: createBlankPortfolio("2026-11-15"),
    });

    const first = await migrateToUserLedger(repository);
    expect(first.source).toBe("user");
    expect(first.meta.id).toBe("user");
    expect(first.funds).toHaveLength(2);

    const second = await migrateToUserLedger(repository);
    expect(second).toEqual(first);
    expect(await repository.getPortfolio("imported")).not.toBeNull();
    expect(await repository.getPortfolio("blank")).not.toBeNull();
  });

  it("falls back to blank when imported is absent", async () => {
    const blank = createBlankPortfolio("2026-11-15");
    blank.funds = [
      {
        code: "999999",
        fund: proposeFundMaster({ code: "999999", name: "手录基金" }),
        transactions: [],
        valuations: [],
        cleaningCases: [],
        sources: [],
        batches: [],
      },
    ];
    const repository = createMemoryRepository({ blank });

    const user = await migrateToUserLedger(repository);
    expect(user.funds).toHaveLength(1);
    expect(user.funds[0].code).toBe("999999");
  });

  it("migrates v2 transactions to date truth without changing raw dates or counts", () => {
    const legacy = structuredClone(realPortfolio) as Portfolio;
    const before = legacy.funds.find((book) => book.code === "019172")!.transactions.map((tx) => tx.tradeDate);
    const migrated = migratePortfolioDates(legacy);
    const book019 = migrated.funds.find((book) => book.code === "019172")!;
    const book022 = migrated.funds.find((book) => book.code === "022436")!;
    const flows019 = book019.transactions.filter(
      (tx) => tx.status === "confirmed" && ["buy", "sell", "dividend", "conversion_in", "conversion_out"].includes(tx.type),
    );
    const flows022 = book022.transactions.filter(
      (tx) => tx.status === "confirmed" && ["buy", "sell", "dividend", "conversion_in", "conversion_out"].includes(tx.type),
    );
    expect(flows019.filter((tx) => tx.dateTruth?.level === "L1")).toHaveLength(3);
    expect(flows019.filter((tx) => tx.dateTruth?.level === "L2")).toHaveLength(58);
    expect(flows019.filter((tx) => tx.dateTruth?.level === "L3")).toHaveLength(0);
    expect(flows022.filter((tx) => tx.dateTruth?.level === "L1")).toHaveLength(2);
    expect(flows022.filter((tx) => tx.dateTruth?.level === "L2")).toHaveLength(5);
    for (const tx of book019.transactions) {
      if (tx.dateTruth?.level === "L2") {
        expect(tx.rawDates?.confirmDate).toBeUndefined();
        expect(tx.confirmDate).toBeUndefined();
        expect(tx.dateTruth.confirmDate).toBeTruthy();
      }
    }
    expect(book019.transactions.map((tx) => tx.tradeDate)).toEqual(before);
    const again = migratePortfolioDates(migrated);
    expect(again).toBe(migrated);
  });

  it("creates an empty user ledger when no legacy data exists", async () => {
    const repository = createMemoryRepository();
    const user = await migrateToUserLedger(repository);
    expect(user.source).toBe("user");
    expect(user.funds).toHaveLength(0);
    expect(await repository.getPortfolio("user")).not.toBeNull();
  });
});
