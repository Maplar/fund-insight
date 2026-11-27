import { describe, expect, it } from "vitest";
import { realPortfolio } from "@/src/data";
import { parseOcrText } from "@/src/ocr/parse";
import { buildOcrDraft, ocrResultToParsedFile } from "@/src/services/ocrService";
import detail1029 from "@/src/ocr/__fixtures__/1029_detail.txt?raw";
import conversionText from "@/src/ocr/__fixtures__/conversion.txt?raw";
import redeem0831 from "@/src/ocr/__fixtures__/0831_redeem.txt?raw";
import failed0729 from "@/src/ocr/__fixtures__/0729_failed.txt?raw";
import a500 from "@/src/ocr/__fixtures__/1013_a500.txt?raw";
import listOct from "@/src/ocr/__fixtures__/list_oct.txt?raw";
import listSep from "@/src/ocr/__fixtures__/list_sep.txt?raw";
import listNov from "@/src/ocr/__fixtures__/list_nov.txt?raw";

const masters = realPortfolio.funds.map((book) => book.fund);

describe("OCR detail parser", () => {
  it("reads the 2026-10-29 CMB auto-invest detail", () => {
    const result = parseOcrText(detail1029, masters, "auto", 92);
    expect(result.pageType).toBe("cmb_detail");
    expect(result.rows).toHaveLength(1);
    const row = result.rows[0];
    expect(row.fundCode).toBe("019172");
    expect(row.type).toBe("buy");
    expect(row.channel).toBe("定投");
    expect(row.status).toBe("confirmed");
    expect(row.amount).toBeCloseTo(10, 2);
    expect(row.fee).toBeCloseTo(0.01, 2);
    expect(row.shares).toBeCloseTo(5.77, 2);
    expect(row.nav).toBeCloseTo(1.7311, 4);
    expect(row.tradeDate).toBe("2026-10-29");
    expect(row.confirmDate).toBe("2026-11-02");
  });

  it("reads the failed subscription and keeps it out of XIRR", () => {
    const result = parseOcrText(failed0729, masters, "auto", 90);
    const row = result.rows[0];
    expect(row.status).toBe("failed");
    expect(row.type).toBe("buy");
    expect(row.amount).toBe(0);
    expect(row.shares).toBe(0);
    expect(row.nav).toBeCloseTo(1.6264, 4);
    expect(row.tradeDate).toBe("2026-07-29");
    expect(row.confirmDate).toBe("2026-07-31");
    expect(row.note).toContain("大额");
    expect(row.warnings.join(" ")).toContain("不会计入 XIRR");
  });

  it("reads the redemption", () => {
    const result = parseOcrText(redeem0831, masters, "auto", 91);
    const row = result.rows[0];
    expect(row.type).toBe("sell");
    expect(row.channel).toBe("赎回");
    expect(row.status).toBe("confirmed");
    expect(row.amount).toBeCloseTo(153.05, 2);
    expect(row.fee).toBeCloseTo(0.15, 2);
    expect(row.shares).toBeCloseTo(87.49, 2);
    expect(row.nav).toBeCloseTo(1.7511, 4);
    expect(row.tradeDate).toBe("2026-08-31");
    expect(row.confirmDate).toBe("2026-09-02");
  });

  it("reads the A500 purchase", () => {
    const result = parseOcrText(a500, masters, "auto", 93);
    const row = result.rows[0];
    expect(row.fundCode).toBe("022436");
    expect(row.type).toBe("buy");
    expect(row.channel).toBe("申购");
    expect(row.amount).toBeCloseTo(10, 2);
    expect(row.fee).toBeCloseTo(0.01, 2);
    expect(row.shares).toBeCloseTo(9.28, 2);
    expect(row.nav).toBeCloseTo(1.0769, 4);
    expect(row.tradeDate).toBe("2026-10-13");
    expect(row.confirmDate).toBe("2026-10-15");
  });

  it("reads the J.P. Morgan conversion into the QDII fund", () => {
    const result = parseOcrText(conversionText, masters, "auto", 88);
    expect(result.pageType).toBe("jpm_detail");
    const row = result.rows[0];
    expect(row.type).toBe("conversion_in");
    expect(row.fundCode).toBe("019172");
    expect(row.platform).toBe("摩根资产管理");
    expect(row.amount).toBeCloseTo(10, 2);
    expect(row.shares).toBeCloseTo(5.9, 2);
    expect(row.nav).toBeCloseTo(1.6955, 4);
    expect(row.tradeDate).toBe("2026-07-22");
    expect(row.confirmDate).toBe("2026-07-27");
    expect(row.warnings.join(" ")).toContain("内部转换");
  });

  it("falls back to the timeline date when the trade-date row is cropped", () => {
    const cropped = detail1029.replace(/交\s*易\s*日\s*期\s*\d{4}-\d{2}-\d{2}/, "");
    const result = parseOcrText(cropped, masters, "auto", 90);
    const row = result.rows[0];
    expect(row.tradeDate).toBe("2026-10-29");
    expect(row.confirmDate).toBe("2026-11-02");
    expect(row.amount).toBeCloseTo(10, 2);
    expect(row.fee).toBeCloseTo(0.01, 4);
    expect(row.shares).toBeCloseTo(5.77, 2);
    expect(row.nav).toBeCloseTo(1.7311, 4);
  });

  it("masks order and card numbers in the raw text", () => {
    const result = parseOcrText(detail1029, masters, "auto", 92);
    expect(result.rawText).not.toMatch(/\d{12,}/);
    expect(result.rawText).toContain("****");
  });
});

describe("OCR list parser", () => {
  it("splits a multi-row list across two funds", () => {
    const result = parseOcrText(listOct, masters, "cmb_list", 85);
    expect(result.rows).toHaveLength(2);
    expect(result.rows[0]).toMatchObject({
      fundCode: "019172",
      type: "buy",
      channel: "定投",
      amount: 10,
      tradeDate: undefined,
      confirmDate: "2026-10-29",
      status: "confirmed",
      dateBasisHint: "confirm",
    });
    expect(result.rows[1]).toMatchObject({
      fundCode: "022436",
      amount: 10,
      tradeDate: undefined,
      confirmDate: "2026-10-13",
    });
  });

  it("distinguishes redemption and failure rows", () => {
    const result = parseOcrText(listSep, masters, "cmb_list", 84);
    expect(result.rows).toHaveLength(2);
    expect(result.rows[0]).toMatchObject({ type: "sell", amount: 153.05, status: "confirmed" });
    expect(result.rows[1]).toMatchObject({ type: "buy", amount: 10, status: "failed" });
  });

  it("keeps pending, zero dividend and non-cash rows", () => {
    const result = parseOcrText(listNov, masters, "cmb_list", 82);
    expect(result.rows).toHaveLength(3);
    expect(result.rows[0]).toMatchObject({ fundCode: "022436", status: "pending", amount: 10 });
    expect(result.rows[1]).toMatchObject({ type: "dividend", amount: 0, status: "confirmed" });
    expect(result.rows[2]).toMatchObject({ type: "corporate_action", status: "non_cash" });
  });
});

describe("OCR to import draft", () => {
  it("marks list rows as confirmation-date basis and groups them by fund", () => {
    const result = parseOcrText(listOct, masters, "cmb_list", 85);
    const parsed = ocrResultToParsedFile(result, "列表截图.png");
    expect(parsed.kind).toBe("ocr");
    expect(parsed.transactions[0].sourceLevel).toBe("list");
    expect(parsed.transactions[0].dateBasis).toBe("confirm");

    const draft = buildOcrDraft(
      [{ fileName: "列表截图.png", result, parsed }],
      realPortfolio,
      "real",
      { id: "ocr-draft", createdAt: "2026-11-07T00:00:00.000Z" },
    );
    expect(draft.kind).toBe("ocr");
    expect(draft.groups).toHaveLength(2);
    expect(draft.summary.rows).toBe(2);
    expect(draft.groups.find((group) => group.code === "019172")?.rows[0].transaction.dateBasis).toBe(
      "confirm",
    );
  });
});
