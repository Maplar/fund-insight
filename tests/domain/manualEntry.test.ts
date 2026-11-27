import { describe, expect, it } from "vitest";
import { realPortfolio } from "@/src/data";
import {
  amountMatches,
  hasErrors,
  isDuplicateTransaction,
  validateManualTransaction,
  validateManualValuation,
} from "@/src/domain/manualEntry";
import type { Transaction, Valuation } from "@/src/domain/types";

const TODAY = "2026-11-19";

function transaction(patch: Partial<Transaction> = {}): Transaction {
  return {
    id: "manual-tx-1",
    fundCode: "019172",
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
    confirmDate: "2026-11-20",
    sourceLevel: "manual",
    dateBasis: "trade",
    ...patch,
  };
}

function valuation(patch: Partial<Valuation> = {}): Valuation {
  return {
    id: "manual-val-1",
    fundCode: "019172",
    date: "2026-11-18",
    marketValue: 1000,
    shares: 100,
    nav: 10,
    source: "manual",
    ...patch,
  };
}

describe("manual transaction validation", () => {
  it("accepts a consistent transaction", () => {
    const issues = validateManualTransaction(
      { fundCode: "019172", transaction: transaction() },
      realPortfolio,
      TODAY,
    );
    expect(hasErrors(issues)).toBe(false);
    expect(amountMatches(10, 5.5, 1.8182)).toBe(true);
  });

  it("requires a fund", () => {
    const issues = validateManualTransaction(
      { fundCode: "", transaction: transaction() },
      realPortfolio,
      TODAY,
    );
    expect(issues).toContainEqual(expect.objectContaining({ code: "fund-required", severity: "error" }));
  });

  it("blocks future dates unless marked pending", () => {
    const blocked = validateManualTransaction(
      { fundCode: "019172", transaction: transaction({ tradeDate: "2026-12-01" }) },
      realPortfolio,
      TODAY,
    );
    expect(blocked).toContainEqual(expect.objectContaining({ code: "future-date", severity: "error" }));

    const pending = validateManualTransaction(
      {
        fundCode: "019172",
        transaction: transaction({ tradeDate: "2026-12-01", status: "pending" }),
      },
      realPortfolio,
      TODAY,
    );
    expect(hasErrors(pending)).toBe(false);
    expect(pending).toContainEqual(expect.objectContaining({ code: "future-pending", severity: "warning" }));
  });

  it("blocks trade date after confirm date", () => {
    const issues = validateManualTransaction(
      {
        fundCode: "019172",
        transaction: transaction({ tradeDate: "2026-11-18", confirmDate: "2026-11-17" }),
      },
      realPortfolio,
      TODAY,
    );
    expect(issues).toContainEqual(expect.objectContaining({ code: "date-order", severity: "error" }));
  });

  it("warns on amount/share/nav mismatch", () => {
    const issues = validateManualTransaction(
      { fundCode: "019172", transaction: transaction({ amount: 10, shares: 5, nav: 3 }) },
      realPortfolio,
      TODAY,
    );
    expect(issues).toContainEqual(expect.objectContaining({ code: "amount-mismatch", severity: "warning" }));
  });

  it("warns on duplicate transactions", () => {
    const first = realPortfolio.funds[0].transactions[0];
    const candidate = { ...first, id: "manual-duplicate" };
    expect(isDuplicateTransaction(realPortfolio, candidate)).toBe(true);
    const issues = validateManualTransaction(
      { fundCode: "019172", transaction: candidate },
      realPortfolio,
      TODAY,
    );
    expect(issues).toContainEqual(expect.objectContaining({ code: "duplicate", severity: "warning" }));
  });

  it("rejects foreign currency and duplicate new fund codes", () => {
    const foreign = validateManualTransaction(
      { fundCode: "019172", transaction: transaction({ currency: "USD" }) },
      realPortfolio,
      TODAY,
    );
    expect(foreign).toContainEqual(expect.objectContaining({ code: "currency", severity: "error" }));

    const duplicateFund = validateManualTransaction(
      {
        fundCode: "019172",
        newFund: {
          ...realPortfolio.funds[0].fund,
          code: "019172",
        },
        transaction: transaction(),
      },
      realPortfolio,
      TODAY,
    );
    expect(duplicateFund).toContainEqual(expect.objectContaining({ code: "new-fund-exists", severity: "error" }));
  });
});

describe("manual valuation validation", () => {
  it("accepts a valid valuation", () => {
    const issues = validateManualValuation(
      { fundCode: "019172", valuation: valuation() },
      realPortfolio,
      TODAY,
    );
    expect(hasErrors(issues)).toBe(false);
  });

  it("requires positive market value and rejects future dates", () => {
    const zero = validateManualValuation(
      { fundCode: "019172", valuation: valuation({ marketValue: 0 }) },
      realPortfolio,
      TODAY,
    );
    expect(zero).toContainEqual(expect.objectContaining({ code: "value-required", severity: "error" }));

    const future = validateManualValuation(
      { fundCode: "019172", valuation: valuation({ date: "2026-12-01" }) },
      realPortfolio,
      TODAY,
    );
    expect(future).toContainEqual(expect.objectContaining({ code: "future-date", severity: "error" }));
  });

  it("warns when overwriting an existing valuation", () => {
    const first = realPortfolio.funds[0].valuations[0];
    const issues = validateManualValuation(
      {
        fundCode: "019172",
        valuation: valuation({ date: first.date, marketValue: first.marketValue, shares: first.shares }),
      },
      realPortfolio,
      TODAY,
    );
    expect(issues).toContainEqual(expect.objectContaining({ code: "valuation-overwrite", severity: "warning" }));
  });
});
