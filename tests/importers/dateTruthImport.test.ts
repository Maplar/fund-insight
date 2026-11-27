import { describe, expect, it } from "vitest";
import { createUserLedger, resolveDateTruth } from "@/src/domain";
import type { FundBook, FundMaster, Portfolio, Transaction } from "@/src/domain/types";
import { assignRowsToFund, buildImportDraft, draftToCommitPlan, toggleDraftRow } from "@/src/importers/importService";
import type { ParsedFile } from "@/src/importers/types";
import { createPortfolioService } from "@/src/services";
import { createMemoryRepository } from "@/src/storage/memory";

const qdii: FundMaster = {
  code: "019172",
  name: "摩根纳斯达克100指数(QDII)",
  shortName: "纳指100",
  aliases: [],
  currency: "CNY",
  color: "#000000",
  status: "active",
  platforms: ["招商银行"],
  createdAt: "2026-01-01",
};

function portfolioWith(transactions: Transaction[]): Portfolio {
  const ledger = createUserLedger("2026-05-10");
  const book: FundBook = {
    code: qdii.code,
    fund: qdii,
    transactions,
    valuations: [{ id: "v1", fundCode: qdii.code, date: "2026-05-08", marketValue: 110, shares: 10, nav: 11, source: "manual", createdAt: "2026-05-08" }],
    cleaningCases: [],
    sources: [],
    batches: [],
  };
  ledger.funds = [book];
  return ledger;
}

function tradeOnly(): Transaction {
  const rawDates = { tradeDate: "2026-04-30" };
  return {
    id: "tx-existing",
    fundCode: qdii.code,
    platform: "招商银行",
    channel: "申购",
    type: "buy",
    status: "confirmed",
    currency: "CNY",
    amount: 10,
    fee: 0,
    shares: 10,
    nav: 1,
    tradeDate: "2026-04-30",
    rawDates,
    dateTruth: resolveDateTruth(rawDates, qdii),
    sourceLevel: "excel",
    dateBasis: "trade",
  };
}

function dualDate(): Transaction {
  const rawDates = { tradeDate: "2026-04-30", confirmDate: "2026-05-07" };
  return {
    ...tradeOnly(),
    confirmDate: "2026-05-07",
    rawDates,
    dateTruth: resolveDateTruth(rawDates, qdii),
  };
}

function parsed(confirmDate: string, sourceRow = 2): ParsedFile {
  return {
    fileName: "confirm-only.csv",
    kind: "csv",
    platform: "招商银行",
    warnings: [],
    plans: [],
    valuations: [],
    transactions: [{
      sourceRow,
      fundCode: qdii.code,
      fundName: qdii.name,
      platform: "招商银行",
      channel: "申购",
      type: "buy",
      status: "confirmed",
      currency: "CNY",
      amount: 10,
      fee: 0,
      shares: 10,
      nav: 1,
      confirmDate,
      sourceLevel: "detail",
      dateBasis: "confirm",
    }],
  };
}

function unmatchedFile(): ParsedFile {
  return {
    ...parsed("2026-05-07"),
    transactions: [{
      ...parsed("2026-05-07").transactions[0],
      fundCode: "",
      fundName: "",
      tradeDate: "2026-04-30",
      confirmDate: undefined,
      dateBasis: "trade",
    }],
  };
}

describe("date truth on import", () => {
  it("recomputes the lag when an unmatched row is assigned to a QDII fund", () => {
    const draft = buildImportDraft([unmatchedFile()], portfolioWith([]), "user");
    const row = draft.unmatched[0];
    expect(row.transaction.dateTruth?.confirmDate).toBe("2026-05-06");
    const assigned = assignRowsToFund(draft, [row.id], qdii.code);
    const moved = assigned.groups.find((group) => group.code === qdii.code)!.rows[0];
    expect(moved.status).toBe("new");
    expect(moved.transaction.dateTruth).toMatchObject({
      level: "L2",
      tradeDate: "2026-04-30",
      confirmDate: "2026-05-07",
    });
  });

  it("merges a confirm-only duplicate into an existing trade-only row as L1", async () => {
    const portfolio = portfolioWith([tradeOnly()]);
    const draft = buildImportDraft([parsed("2026-05-07")], portfolio, "user");
    const row = draft.groups[0].rows[0];
    expect(row.status).toBe("duplicate");
    expect(row.selected).toBe(false);
    expect(row.dateMerge?.transactionId).toBe("tx-existing");
    expect(row.dateMerge?.dateTruth).toMatchObject({ level: "L1", tradeDate: "2026-04-30", confirmDate: "2026-05-07" });

    const plan = draftToCommitPlan(draft);
    const repository = createMemoryRepository({ user: portfolio });
    await createPortfolioService(repository).commitImport("user", plan);
    const user = await repository.getPortfolio("user");
    expect(user!.funds[0].transactions).toHaveLength(1);
    expect(user!.funds[0].transactions[0].dateTruth).toMatchObject({
      level: "L1",
      tradeDate: "2026-04-30",
      confirmDate: "2026-05-07",
      inferredFields: [],
    });
  });

  it("treats a confirm-only repeat of an existing L1 as a duplicate, not a new row", () => {
    const portfolio = portfolioWith([dualDate()]);
    const draft = buildImportDraft([parsed("2026-05-07")], portfolio, "user");
    const row = draft.groups[0].rows[0];
    expect(row.status).toBe("duplicate");
    expect(row.selected).toBe(false);
    expect(row.dateMerge).toBeUndefined();
    const plan = draftToCommitPlan(draft);
    expect(plan.updates).toHaveLength(0);
  });

  it("does not double count when a merge row is selected", async () => {
    const portfolio = portfolioWith([tradeOnly()]);
    const draft = buildImportDraft([parsed("2026-05-07")], portfolio, "user");
    const row = draft.groups[0].rows[0];
    const selected = toggleDraftRow(draft, row.id, true);
    const plan = draftToCommitPlan(selected);
    const repository = createMemoryRepository({ user: portfolio });
    await createPortfolioService(repository).commitImport("user", plan);
    const user = await repository.getPortfolio("user");
    expect(user!.funds[0].transactions).toHaveLength(1);
    expect(user!.funds[0].transactions[0].dateTruth).toMatchObject({
      level: "L1",
      tradeDate: "2026-04-30",
      confirmDate: "2026-05-07",
    });
  });

  it("keeps a confirm-only row as L3 instead of inventing a trade date", () => {
    const portfolio = portfolioWith([]);
    const draft = buildImportDraft([parsed("2026-05-07")], portfolio, "user");
    const row = draft.groups[0].rows[0];
    expect(row.status).toBe("new");
    expect(row.transaction.tradeDate).toBeUndefined();
    expect(row.transaction.confirmDate).toBe("2026-05-07");
    expect(row.transaction.dateTruth).toMatchObject({
      level: "L3",
      anchor: "2026-05-07",
      anchorKind: "confirm",
      inferredFields: [],
    });
    expect(row.transaction.dateTruth?.tradeDate).toBeUndefined();
  });
});
