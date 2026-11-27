import { describe, expect, it } from "vitest";
import { demoPortfolio, realPortfolio } from "@/src/data";
import { validateFundBook, validatePortfolio } from "@/src/domain";
import type { Portfolio } from "@/src/domain/types";

const real = realPortfolio as Portfolio;

describe("real ledger validation", () => {
  const result = validatePortfolio(real);
  const ids = result.issues.map((item) => item.id);

  it("surfaces every cleaning case", () => {
    expect(ids).toContain("pending-019172");
    expect(ids).toContain("post-valuation-022436");
    expect(ids).toContain("failed-019172");
    expect(ids).toContain("conversion-case");
    expect(ids).toContain("non-cash-022436");
    expect(ids).toContain("skips-019172");
  });

  it("has no blocking errors", () => {
    expect(result.errors).toBe(0);
    expect(result.infos).toBeGreaterThan(0);
  });

  it("groups issues per fund for the workbench", () => {
    expect(result.byFund["019172"].length).toBeGreaterThan(0);
    expect(result.byFund["022436"].length).toBeGreaterThan(0);
  });
});

describe("fund-level validation", () => {
  it("does not leak another fund's issues into a fund", () => {
    const fund022 = real.funds.find((book) => book.code === "022436")!;
    const result = validateFundBook(fund022);
    for (const issue of result.issues) {
      expect(issue.fundCode).toBe("022436");
    }
  });
});

describe("demo validation", () => {
  it("has no blocking errors", () => {
    expect(validatePortfolio(demoPortfolio as Portfolio).errors).toBe(0);
  });
});
