import { describe, expect, it } from "vitest";
import accountJson from "../fixtures/pdf/account-pages.json";
import checksheetJson from "../fixtures/pdf/checksheet-pages.json";
import { parsePdfPages, type PdfTextPage } from "@/src/importers/pdfAdapter";
import { buildImportDraft } from "@/src/importers/importService";
import { createUserLedger } from "@/src/domain/portfolio";

const account = (accountJson as { pages: PdfTextPage[] }).pages;
const checksheet = (checksheetJson as { pages: PdfTextPage[] }).pages;

describe("PDF text-layer adapter", () => {
  it("parses holdings and market values from the account statement", () => {
    const file = parsePdfPages(account, "account.pdf");
    expect(file.kind).toBe("pdf");
    expect(file.transactions).toHaveLength(0);
    expect(file.valuations).toEqual([
      expect.objectContaining({ fundCode: "022436", date: "2026-11-21", marketValue: 107.28, shares: 108.39, nav: 0.9898 }),
      expect.objectContaining({ fundCode: "019172", date: "2026-11-21", marketValue: 1157.63, shares: 736.17, nav: 1.5725 }),
    ]);
    expect(file.warnings.join(" ")).toContain("只识别到持仓估值");
  });

  it("parses confirm-only transactions and holdings from the checksheet", () => {
    const file = parsePdfPages(checksheet, "checksheet.pdf");
    expect(file.transactions.length).toBeGreaterThan(30);
    expect(file.valuations).toHaveLength(2);
    const buy = file.transactions.find((tx) => tx.confirmDate === "2026-11-20")!;
    expect(buy).toMatchObject({
      fundCode: "022436",
      type: "buy",
      status: "confirmed",
      confirmDate: "2026-11-20",
      sourceLevel: "statement",
      dateBasis: "confirm",
    });
    expect(buy.tradeDate).toBeUndefined();
    expect(buy.amount).toBeGreaterThan(0);
    expect(buy.shares).toBeGreaterThan(0);
    expect(file.transactions.every((tx) => Boolean(tx.confirmDate))).toBe(true);
    expect(file.transactions.some((tx) => tx.fundCode === "019172")).toBe(true);
    expect(file.transactions.some((tx) => tx.type === "corporate_action" && tx.status === "non_cash")).toBe(true);
    expect(file.warnings.join(" ")).not.toContain("待裁定");
    expect(file.transactions.every((tx) => !tx.fundNameUnrecognized)).toBe(true);

    const sameBaseline = file.transactions.find((tx) => tx.confirmDate === "2026-09-23")!;
    expect(sameBaseline.fundName).toBe("摩根纳斯达克100人民币A");
    expect(sameBaseline.fundCode).toBe("019172");

    const inlineName = file.transactions.find((tx) => tx.confirmDate === "2026-08-07")!;
    expect(inlineName.fundName).toBe("摩根天添盈E");
    expect(inlineName.amount).toBe(100);

    const a500 = file.transactions.filter((tx) => tx.fundCode === "022436");
    expect(a500.length).toBeGreaterThan(0);
    expect(a500.every((tx) => tx.fundName === "摩根中证A500ETF联接A")).toBe(true);
  });

  it("keeps quick-transfer rows as zero-amount redemptions with an explicit warning", () => {
    const file = parsePdfPages(checksheet, "checksheet.pdf");
    const quick = file.transactions.find((item) => /快速过户/.test(item.rawTypeText ?? ""))!;
    const draft = buildImportDraft(
      [{ ...file, transactions: [quick], valuations: [] }],
      createUserLedger("2026-12-01"),
      "user",
    );
    const row = draft.groups[0].rows[0];
    expect(row.transaction.type).toBe("sell");
    expect(row.transaction.amount).toBe(0);
    expect(row.issues).toContainEqual(
      expect.objectContaining({ severity: "warning", message: "快速过户出，对账单清算金额为 0，请核对" }),
    );
  });

  it("drops funds whose buys and sells offset to zero from the draft", () => {
    const file = parsePdfPages(checksheet, "checksheet.pdf");
    const draft = buildImportDraft([file], createUserLedger("2026-12-01"), "user");
    expect(draft.groups.some((group) => group.name.includes("天添盈"))).toBe(false);
    expect(draft.groups.some((group) => group.name.includes("标普500"))).toBe(false);
    expect(draft.warnings.join(" ")).toContain("买卖相抵");
  });

  it("marks duplicate valuations across paired PDFs as unselected in the draft", () => {
    const accountFile = parsePdfPages(account, "account.pdf");
    const checksheetFile = parsePdfPages(checksheet, "checksheet.pdf");
    const draft = buildImportDraft([accountFile, checksheetFile], createUserLedger("2026-12-01"), "user");
    const valuations = draft.groups.flatMap((group) => group.valuations);
    expect(valuations).toHaveLength(4);
    expect(valuations.filter((valuation) => valuation.selected)).toHaveLength(2);
    expect(valuations.filter((valuation) => valuation.duplicate)).toHaveLength(2);
  });

  it("flags a transaction whose fund name is missing instead of inventing a fund", () => {
    const pages: PdfTextPage[] = [
      {
        items: [
          { x: 239, y: 90, str: "摩根基金管理（中国）有限公司" },
          { x: 287, y: 760, str: "交易对账单 对账单 Statement of Account" },
          { x: 38, y: 700, str: "2026-09-23" },
          { x: 144, y: 700, str: "人民币" },
          { x: 187, y: 700, str: "摩根基金" },
          { x: 245, y: 700, str: "赎回" },
          { x: 293, y: 700, str: "5.72" },
          { x: 337, y: 700, str: "1.7999" },
          { x: 390, y: 700, str: "0.00" },
          { x: 439, y: 700, str: "0.00" },
          { x: 487, y: 700, str: "0.00" },
          { x: 533, y: 700, str: "10.30" },
        ],
      },
    ];
    const file = parsePdfPages(pages, "unknown.pdf");
    expect(file.transactions).toHaveLength(1);
    expect(file.transactions[0].fundNameUnrecognized).toBe(true);
    expect(file.transactions[0].fundName).toBe("未识别基金（2026-09-23）");
    expect(file.warnings.join(" ")).toContain("待裁定");
  });

  it("rejects a text layer with no recognizable fund table", () => {
    expect(() => parsePdfPages([{ items: [{ x: 0, y: 0, str: "short" }] }], "scan.pdf")).toThrow(/文本层/);
  });

  it("does not contain personal identifier fields in fixtures", () => {
    const raw = JSON.stringify([accountJson, checksheetJson]);
    expect(raw).not.toMatch(/客户姓名|证件号码|基金账号|Identity certificate|Account Number/);
  });
});
