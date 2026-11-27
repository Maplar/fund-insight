import { describe, expect, it } from "vitest";
import { CHINA_CALENDAR, isBusinessDay } from "@/src/domain/holidays";
import {
  basisComposition,
  confirmationLag,
  flowDateInfo,
  fundCategory,
  primaryBasis,
  resolveDateTruth,
  shiftBusinessDays,
  transactionAnchor,
} from "@/src/domain/dateTruth";
import type { FundBook, FundMaster, Transaction } from "@/src/domain/types";

function fund(partial: Partial<FundMaster> & Pick<FundMaster, "code" | "name">): FundMaster {
  return {
    code: partial.code,
    name: partial.name,
    shortName: partial.shortName ?? partial.name,
    aliases: partial.aliases ?? [],
    currency: "CNY",
    color: "#000000",
    status: "active",
    platforms: [],
    createdAt: "2026-01-01",
    ...partial,
  };
}

const domestic = fund({ code: "022436", name: "中证A500指数" });
const qdii = fund({ code: "019172", name: "摩根纳斯达克100指数(QDII)" });
const money = fund({ code: "000198", name: "天弘余额宝货币" });
const unknown = fund({ code: "999999", name: "某长期基金" });

function tx(partial: Partial<Transaction> & Pick<Transaction, "id">): Transaction {
  return {
    id: partial.id,
    fundCode: partial.fundCode ?? "022436",
    platform: "手动",
    channel: "定投",
    type: "buy",
    status: "confirmed",
    currency: "CNY",
    amount: 10,
    fee: 0,
    sourceLevel: "manual",
    dateBasis: "trade",
    ...partial,
  };
}

describe("China business calendar", () => {
  it("knows makeup workdays and holidays", () => {
    expect(isBusinessDay("2026-02-14")).toBe(true);
    expect(isBusinessDay("2026-02-16")).toBe(false);
    expect(isBusinessDay("2026-10-10")).toBe(true);
    expect(isBusinessDay("2026-10-05")).toBe(false);
    expect(CHINA_CALENDAR.years.has(2026)).toBe(true);
  });

  it("shifts across weekends, holidays and makeup workdays", () => {
    expect(shiftBusinessDays("2026-02-13", 1)).toEqual({ date: "2026-02-14", precision: "exact" });
    expect(shiftBusinessDays("2026-02-13", 2)).toEqual({ date: "2026-02-24", precision: "exact" });
    expect(shiftBusinessDays("2026-04-30", 1)).toEqual({ date: "2026-05-06", precision: "exact" });
    expect(shiftBusinessDays("2026-05-06", -1)).toEqual({ date: "2026-04-30", precision: "exact" });
  });

  it("degrades to weekend-only outside the verified calendar", () => {
    expect(shiftBusinessDays("2027-01-04", 1)).toEqual({ date: "2027-01-05", precision: "weekend-only" });
  });
});

describe("date truth levels", () => {
  it("keeps dual document dates as L1", () => {
    const truth = resolveDateTruth({ tradeDate: "2026-11-02", confirmDate: "2026-11-04" }, domestic);
    expect(truth).toMatchObject({
      level: "L1",
      anchor: "2026-11-02",
      anchorKind: "trade",
      origin: "document",
      tradeDate: "2026-11-02",
      confirmDate: "2026-11-04",
      inferredFields: [],
    });
  });

  it("marks manual dual dates as user-marked L1", () => {
    const truth = resolveDateTruth(
      { tradeDate: "2026-11-02", confirmDate: "2026-11-03", sourceLevel: "manual" },
      domestic,
    );
    expect(truth.origin).toBe("user-marked");
    expect(truth.level).toBe("L1");
  });

  it("infers a domestic T+1 confirmation date as L2", () => {
    const truth = resolveDateTruth({ tradeDate: "2026-11-06", sourceLevel: "excel" }, domestic);
    expect(truth).toMatchObject({
      level: "L2",
      anchor: "2026-11-06",
      anchorKind: "trade",
      origin: "document",
      tradeDate: "2026-11-06",
      confirmDate: "2026-11-09",
      inferredFields: ["confirmDate"],
      calendarPrecision: "exact",
    });
  });

  it("infers a QDII T+2 confirmation date across the Labor holiday", () => {
    const truth = resolveDateTruth({ tradeDate: "2026-04-30" }, qdii);
    expect(truth.level).toBe("L2");
    expect(truth.confirmDate).toBe("2026-05-07");
    expect(truth.inferredFields).toEqual(["confirmDate"]);
  });

  it("defaults unknown fund types to T+1 and marks the assumption", () => {
    expect(confirmationLag(unknown)).toEqual({ days: 1, assumed: true });
    expect(fundCategory(unknown)).toBe("unknown");
    const truth = resolveDateTruth({ tradeDate: "2026-11-06" }, unknown);
    expect(truth.confirmDate).toBe("2026-11-09");
  });

  it("keeps a confirmation-only row as L3 without inventing a trade date", () => {
    const truth = resolveDateTruth({ confirmDate: "2026-05-06", sourceLevel: "detail" }, qdii);
    expect(truth).toMatchObject({
      level: "L3",
      anchor: "2026-05-06",
      anchorKind: "confirm",
      origin: "document",
      confirmDate: "2026-05-06",
      inferredFields: [],
    });
    expect(truth.tradeDate).toBeUndefined();
  });

  it("rejects rows without any date", () => {
    expect(() => resolveDateTruth({}, unknown)).toThrow();
  });
});

describe("basis-specific flow dates", () => {
  it("computes an L3 trade date only at calculation time", () => {
    const truth = resolveDateTruth({ confirmDate: "2026-05-06" }, qdii);
    const row = tx({ id: "l3", fundCode: qdii.code, tradeDate: undefined, confirmDate: "2026-05-06", dateTruth: truth });
    expect(transactionAnchor(row)).toBe("2026-05-06");
    expect(flowDateInfo(row, "confirm", qdii)).toMatchObject({ date: "2026-05-06", inferred: false });
    expect(flowDateInfo(row, "trade", qdii)).toMatchObject({
      date: "2026-04-29",
      inferred: true,
      calendarPrecision: "exact",
    });
  });

  it("marks an L2 confirmation date as inferred but the trade date as real", () => {
    const truth = resolveDateTruth({ tradeDate: "2026-11-06" }, domestic);
    const row = tx({ id: "l2", tradeDate: "2026-11-06", dateTruth: truth });
    expect(flowDateInfo(row, "trade", domestic)).toMatchObject({ date: "2026-11-06", inferred: false });
    expect(flowDateInfo(row, "confirm", domestic)).toMatchObject({ date: "2026-11-09", inferred: true });
  });
});

describe("basis composition and primary basis", () => {
  it("counts real and inferred rows per basis", () => {
    const l1 = tx({
      id: "l1",
      tradeDate: "2026-11-02",
      confirmDate: "2026-11-04",
      dateTruth: resolveDateTruth({ tradeDate: "2026-11-02", confirmDate: "2026-11-04" }, domestic),
    });
    const l2 = tx({
      id: "l2",
      tradeDate: "2026-11-06",
      dateTruth: resolveDateTruth({ tradeDate: "2026-11-06" }, domestic),
    });
    const l3 = tx({
      id: "l3",
      tradeDate: undefined,
      confirmDate: "2026-11-05",
      dateTruth: resolveDateTruth({ confirmDate: "2026-11-05" }, domestic),
    });
    const book: FundBook = {
      code: domestic.code,
      fund: domestic,
      transactions: [l1, l2, l3],
      valuations: [],
      cleaningCases: [],
      sources: [],
      batches: [],
    };
    expect(basisComposition(book, "trade")).toEqual({ real: 2, inferred: 1, total: 3, realPct: 2 / 3, inferredPct: 1 / 3 });
    expect(basisComposition(book, "confirm")).toEqual({ real: 2, inferred: 1, total: 3, realPct: 2 / 3, inferredPct: 1 / 3 });
    expect(primaryBasis(basisComposition(book, "trade"), basisComposition(book, "confirm"))).toBe("confirm");
  });

  it("prefers the basis with the higher real share", () => {
    const tradeOnly = tx({
      id: "l2",
      tradeDate: "2026-11-06",
      dateTruth: resolveDateTruth({ tradeDate: "2026-11-06" }, domestic),
    });
    const book: FundBook = {
      code: domestic.code,
      fund: domestic,
      transactions: [tradeOnly],
      valuations: [],
      cleaningCases: [],
      sources: [],
      batches: [],
    };
    expect(primaryBasis(basisComposition(book, "trade"), basisComposition(book, "confirm"))).toBe("trade");
  });
});
