import { describe, expect, it } from "vitest";
import { realPortfolio } from "@/src/data";
import {
  matchFund,
  nextFundColor,
  proposeFundMaster,
  shortNameFor,
  type FundMaster,
} from "@/src/domain";

const masters: FundMaster[] = realPortfolio.funds.map((book) => book.fund);

describe("fund matching", () => {
  it("matches an exact code", () => {
    expect(matchFund({ code: "019172" }, masters)).toMatchObject({ code: "019172", method: "code" });
  });

  it("matches an alias", () => {
    expect(
      matchFund({ code: "OLD-019172" }, [{ ...masters[0], aliases: ["OLD-019172"] }, masters[1]]),
    ).toMatchObject({ code: "019172", method: "code" });
  });

  it("matches a full OCR line by code or name", () => {
    expect(
      matchFund({ text: "招商银行 基金代码 022436 摩根中证A500ETF联接A 买入 10.00" }, masters),
    ).toMatchObject({ code: "022436" });
    expect(
      matchFund({ text: "摩根纳斯达克100指数（QDII）人民币A" }, masters),
    ).toMatchObject({ code: "019172" });
  });

  it("returns none for an unknown fund", () => {
    expect(matchFund({ text: "完全不认识的基金 999999" }, masters)).toMatchObject({ code: null, method: "none" });
  });
});

describe("new fund proposals", () => {
  it("infers a short name, share class and unused color", () => {
    const proposed = proposeFundMaster(
      { code: "123456", name: "某公司中证红利ETF联接A" },
      masters,
    );
    expect(proposed.shortName).toBe("某公司中证红利");
    expect(proposed.shareClass).toBe("A");
    expect(nextFundColor(masters)).not.toBe(masters[0].color);
    expect(proposed.status).toBe("active");
  });

  it("keeps a fallback code when OCR did not find one", () => {
    const proposed = proposeFundMaster({ name: "未知基金" }, masters, "NEW-TEST");
    expect(proposed.code).toBe("NEW-TEST");
  });

  it("shortens the two real fund names", () => {
    expect(shortNameFor("摩根纳斯达克100指数（QDII）人民币A")).toBe("纳斯达克100");
    expect(shortNameFor("摩根中证A500ETF联接A")).toBe("中证A500");
  });
});
