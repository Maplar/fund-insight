import { describe, expect, it } from "vitest";
import { realPortfolio } from "@/src/data";
import {
  assignRowsToFund,
  buildImportDraft,
  createDraftFund,
  decideDraftDuplicate,
  draftToCommitPlan,
  setDraftFundConfirmed,
  validateDraft,
} from "@/src/importers";
import { proposeFundMaster } from "@/src/domain/matching";
import type { ParsedFile, ParsedTransaction } from "@/src/importers/types";

function tx(patch: Partial<ParsedTransaction> = {}): ParsedTransaction {
  return {
    sourceRow: 2,
    fundCode: "019172",
    fundName: "摩根纳斯达克100指数（QDII）人民币A",
    platform: "招商银行",
    channel: "定投",
    type: "buy",
    status: "confirmed",
    currency: "CNY",
    amount: 10,
    fee: 0,
    shares: 6.71,
    nav: 1.4903,
    tradeDate: "2026-12-01",
    sourceLevel: "excel",
    ...patch,
  };
}

function file(transactions: ParsedTransaction[], extra: Partial<ParsedFile> = {}): ParsedFile {
  return {
    fileName: "test.xlsx",
    kind: "excel",
    transactions,
    valuations: [],
    plans: [],
    warnings: [],
    ...extra,
  };
}

const options = { id: "d1", createdAt: "2026-11-07T00:00:00.000Z" };

describe("automatic fund splitting", () => {
  it("groups parsed rows into the matching fund books", () => {
    const draft = buildImportDraft(
      [file([tx(), tx({ fundCode: "022436", fundName: "摩根中证A500ETF联接A", amount: 20 })])],
      realPortfolio,
      "real",
      options,
    );
    expect(draft.groups).toHaveLength(2);
    expect(draft.groups.every((group) => !group.isNew)).toBe(true);
    expect(draft.groups.find((group) => group.code === "019172")?.rows).toHaveLength(1);
    expect(draft.summary.rows).toBe(2);
    expect(draft.summary.errors).toBe(0);
  });

  it("proposes a new fund but requires confirmation", () => {
    const draft = buildImportDraft(
      [file([tx({ fundCode: "999999", fundName: "测试基金A", amount: 30 })])],
      realPortfolio,
      "real",
      options,
    );
    const group = draft.groups.find((item) => item.code === "999999")!;
    expect(group.isNew).toBe(true);
    expect(group.confirmed).toBe(false);
    expect(validateDraft(draft)).toContain("新基金 999999 尚未确认");

    const confirmed = setDraftFundConfirmed(draft, "999999", true);
    expect(validateDraft(confirmed)).toHaveLength(0);
    const plan = draftToCommitPlan(confirmed);
    expect(plan.newFunds.map((master) => master.code)).toEqual(["999999"]);
    expect(plan.updates.find((update) => update.code === "999999")?.transactions).toHaveLength(1);
  });

  it("merges same-name rows into one proposed fund inside the batch", () => {
    const draft = buildImportDraft(
      [
        file([
          tx({ fundCode: "PDF-abcde", fundName: "摩根标普500人民币", amount: 10, tradeDate: "2026-12-01" }),
          tx({ fundCode: "PDF-abcde", fundName: "摩根标普500人民币", amount: 20, tradeDate: "2026-12-02", sourceRow: 3 }),
          tx({ fundCode: "PDF-abcde", fundName: "摩根标普500人民币", amount: 30, tradeDate: "2026-12-03", sourceRow: 4 }),
        ]),
      ],
      realPortfolio,
      "real",
      options,
    );
    expect(draft.groups).toHaveLength(1);
    const group = draft.groups[0];
    expect(group.isNew).toBe(true);
    expect(group.name).toBe("摩根标普500人民币");
    expect(group.rows).toHaveLength(3);
    expect(draft.summary.newFunds).toBe(1);
  });

  it("keeps an unrecognized fund name as an unmatched row", () => {
    const draft = buildImportDraft(
      [
        file([
          tx({
            fundCode: "PDF-unknown-abc12",
            fundName: "未识别基金（2026-09-23）",
            fundNameUnrecognized: true,
          }),
        ]),
      ],
      realPortfolio,
      "real",
      options,
    );
    expect(draft.groups).toHaveLength(0);
    expect(draft.unmatched).toHaveLength(1);
    expect(draft.unmatched[0].fundName).toBe("未识别基金（2026-09-23）");
    expect(validateDraft(draft).some((message) => message.includes("未匹配"))).toBe(true);
  });

  it("sends rows without a fund to the unmatched pile", () => {
    const draft = buildImportDraft(
      [file([tx({ fundCode: "", fundName: "", sourceLevel: "manual" })])],
      realPortfolio,
      "real",
      options,
    );
    expect(draft.summary.unmatched).toBe(1);
    expect(validateDraft(draft).some((message) => message.includes("未匹配"))).toBe(true);

    const assigned = assignRowsToFund(draft, [draft.unmatched[0].id], "019172");
    expect(assigned.unmatched).toHaveLength(0);
    expect(validateDraft(assigned)).toHaveLength(0);
  });

  it("can create a new fund from unmatched rows", () => {
    const draft = buildImportDraft(
      [file([tx({ fundCode: "", fundName: "", sourceLevel: "manual" })])],
      realPortfolio,
      "real",
      options,
    );
    const master = proposeFundMaster({ code: "888888", name: "新基金" }, [], "888888");
    const withFund = createDraftFund(draft, master, [draft.unmatched[0].id]);
    expect(withFund.unmatched).toHaveLength(0);
    expect(validateDraft(withFund)).toHaveLength(0);
    expect(draftToCommitPlan(withFund).newFunds[0].code).toBe("888888");
  });
});

describe("dedupe", () => {
  it("marks an existing transaction as duplicate and leaves it unselected", () => {
    const first = realPortfolio.funds[0].transactions[0];
    const draft = buildImportDraft(
      [
        file([
          tx({
            tradeDate: first.tradeDate,
            amount: first.amount,
            shares: first.shares,
            nav: first.nav,
          }),
        ]),
      ],
      realPortfolio,
      "real",
      options,
    );
    const row = draft.groups[0].rows[0];
    expect(row.status).toBe("duplicate");
    expect(row.selected).toBe(false);
    expect(row.duplicateOf).toBe(first.id);
    expect(draft.summary.duplicates).toBe(1);
    expect(draftToCommitPlan(draft).skipped).toBe(1);
  });

  it("marks a duplicate inside the same batch", () => {
    const draft = buildImportDraft(
      [file([tx(), tx({ sourceRow: 3 })])],
      realPortfolio,
      "real",
      options,
    );
    const rows = draft.groups.find((group) => group.code === "019172")!.rows;
    expect(rows).toHaveLength(2);
    expect(rows.filter((row) => row.status === "duplicate")).toHaveLength(1);
  });

  it("matches identical rows by multiplicity against the ledger", () => {
    const first = realPortfolio.funds[0].transactions[0];
    const draft = buildImportDraft(
      [
        file([
          tx({
            tradeDate: first.tradeDate,
            amount: first.amount,
            shares: first.shares,
            nav: first.nav,
            sourceLevel: "statement",
            sourceRow: 2,
          }),
          tx({
            tradeDate: first.tradeDate,
            amount: first.amount,
            shares: first.shares,
            nav: first.nav,
            sourceLevel: "statement",
            sourceRow: 3,
          }),
        ]),
      ],
      realPortfolio,
      "real",
      options,
    );
    const rows = draft.groups.find((group) => group.code === "019172")!.rows;
    expect(rows).toHaveLength(2);
    expect(rows[0]).toMatchObject({ status: "duplicate", duplicateKind: "existing", selected: true });
    expect(rows[1]).toMatchObject({ status: "new", selected: true });
    expect(draft.summary.duplicates).toBe(1);
  });

  it("keeps trusted duplicates selected without a second confirmation", () => {
    const first = realPortfolio.funds[0].transactions[0];
    const draft = buildImportDraft(
      [
        file([
          tx({
            tradeDate: first.tradeDate,
            amount: first.amount,
            shares: first.shares,
            nav: first.nav,
            sourceLevel: "statement",
          }),
        ]),
      ],
      realPortfolio,
      "real",
      options,
    );
    const row = draft.groups.find((group) => group.code === "019172")!.rows[0];
    expect(row.status).toBe("duplicate");
    expect(row.selected).toBe(true);
    expect(validateDraft(draft).join(" ")).not.toContain("疑似重复");
    expect(draftToCommitPlan(draft).updates[0].transactions).toHaveLength(1);

    const skipped = decideDraftDuplicate(draft, row.id, "skip");
    const skippedRow = skipped.groups.find((group) => group.code === "019172")!.rows[0];
    expect(skippedRow).toMatchObject({ selected: false, duplicateDecision: "skip" });
    expect(draftToCommitPlan(skipped).skipped).toBe(1);
  });

  it("keeps same-batch duplicates selected for trusted statements", () => {
    const draft = buildImportDraft(
      [
        file([
          tx({ tradeDate: "2026-12-05", amount: 42, shares: 20, nav: 2.1, sourceLevel: "statement", sourceRow: 2 }),
          tx({ tradeDate: "2026-12-05", amount: 42, shares: 20, nav: 2.1, sourceLevel: "statement", sourceRow: 3 }),
        ]),
      ],
      realPortfolio,
      "real",
      options,
    );
    const rows = draft.groups.find((group) => group.code === "019172")!.rows;
    expect(rows.map((row) => row.status)).toEqual(["new", "duplicate"]);
    expect(rows[1]).toMatchObject({ duplicateKind: "batch", selected: true });
    expect(validateDraft(draft)).toHaveLength(0);
    expect(draftToCommitPlan(draft).updates[0].transactions).toHaveLength(2);
  });

  it("drops a new fund whose buys and sells offset to zero", () => {
    const draft = buildImportDraft(
      [
        file([
          tx({ fundCode: "PDF-abcde", fundName: "摩根天添盈E", type: "buy", shares: 100, amount: 100, tradeDate: "2026-12-01", sourceRow: 2 }),
          tx({ fundCode: "PDF-abcde", fundName: "摩根天添盈E", type: "sell", channel: "赎回", shares: 100, amount: 100, tradeDate: "2026-12-02", sourceRow: 3 }),
        ]),
      ],
      realPortfolio,
      "real",
      options,
    );
    expect(draft.groups).toHaveLength(0);
    expect(draft.warnings.join(" ")).toContain("买卖相抵");
  });

  it("keeps a zero-net batch when the fund already has a position", () => {
    const draft = buildImportDraft(
      [
        file([
          tx({ fundCode: "019172", fundName: "摩根纳斯达克100指数（QDII）人民币A", type: "buy", shares: 10, amount: 10, tradeDate: "2026-12-01", sourceRow: 2 }),
          tx({ fundCode: "019172", fundName: "摩根纳斯达克100指数（QDII）人民币A", type: "sell", channel: "赎回", shares: 10, amount: 10, tradeDate: "2026-12-02", sourceRow: 3 }),
        ]),
      ],
      realPortfolio,
      "real",
      options,
    );
    expect(draft.groups.some((group) => group.code === "019172")).toBe(true);
  });

  it("skips a valuation that already exists on the same day", () => {
    const draft = buildImportDraft(
      [
        file([], {
          valuations: [
            {
              fundCode: "019172",
              date: "2026-11-04",
              marketValue: 1183.82,
              shares: 711.56,
              nav: 1.6638,
              source: "excel",
            },
          ],
        }),
      ],
      realPortfolio,
      "real",
      options,
    );
    expect(draft.groups[0].valuations[0].duplicate).toBe(true);
    expect(draft.groups[0].valuations[0].selected).toBe(false);
  });
});

describe("draft to commit plan", () => {
  it("counts skipped, duplicates and errors", () => {
    const draft = buildImportDraft(
      [
        file([
          tx(),
          tx({ sourceRow: 3, tradeDate: "2026-12-02", amount: 0 }),
        ]),
      ],
      realPortfolio,
      "real",
      options,
    );
    const plan = draftToCommitPlan(draft);
    expect(plan.skipped).toBe(1);
    expect(plan.errors).toBe(1);
    expect(plan.updates[0].transactions).toHaveLength(1);
  });
});
