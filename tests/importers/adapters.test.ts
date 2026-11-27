import { describe, expect, it } from "vitest";
import * as XLSX from "xlsx";
import { parseCsvText } from "@/src/importers/csvAdapter";
import { parseExcelBuffer } from "@/src/importers/excelAdapter";

function workbookBuffer(): ArrayBuffer {
  const workbook = XLSX.utils.book_new();
  const ledger = [
    ["我的账本·摩根纳斯达克100指数（QDII）人民币A"],
    ["日期", "类型", "金额", "状态", "渠道", "份额", "净值", "备注"],
    ["2026-01-02", "买入", 10, "成功", "定投", 5, 2, "定投"],
    ["2026-01-09", "估值", 55, "成功", "估值", 27.5, 2, "快照"],
  ];
  XLSX.utils.book_append_sheet(workbook, XLSX.utils.aoa_to_sheet(ledger), "流水-019172");
  const ledger2 = [
    ["我的账本·摩根中证A500ETF联接A"],
    ["日期", "类型", "金额", "状态", "渠道", "份额", "净值", "备注"],
    ["2026-01-03", "买入", 20, "成功", "定投", 20, 1, "定投"],
  ];
  XLSX.utils.book_append_sheet(workbook, XLSX.utils.aoa_to_sheet(ledger2), "流水-022436");
  const snapshot = [
    ["日期", "代码", "持仓市值", "", "", "", "", "", "", "", "份额"],
    ["2026-01-31", "019172", 60, null, null, null, null, null, null, null, 30],
  ];
  XLSX.utils.book_append_sheet(workbook, XLSX.utils.aoa_to_sheet(snapshot), "快照");
  const params = [
    ["参数", "值"],
    ["019172 月计划", 40],
  ];
  XLSX.utils.book_append_sheet(workbook, XLSX.utils.aoa_to_sheet(params), "参数");
  return XLSX.write(workbook, { type: "array", bookType: "xlsx" }) as ArrayBuffer;
}

describe("excel adapter", () => {
  it("splits ledger sheets by fund code", () => {
    const parsed = parseExcelBuffer(workbookBuffer(), "账本.xlsx");
    expect(parsed.kind).toBe("excel");
    expect(parsed.transactions).toHaveLength(3);
    expect(parsed.transactions.filter((tx) => tx.fundCode === "019172")).toHaveLength(2);
    expect(parsed.transactions.filter((tx) => tx.fundCode === "022436")).toHaveLength(1);
    expect(parsed.transactions[0].fundName).toContain("纳斯达克");
  });

  it("reads snapshots and plans", () => {
    const parsed = parseExcelBuffer(workbookBuffer(), "账本.xlsx");
    expect(parsed.valuations).toHaveLength(2);
    expect(parsed.valuations.find((item) => item.date === "2026-01-31")).toMatchObject({
      fundCode: "019172",
      marketValue: 60,
    });
    expect(parsed.plans[0]).toMatchObject({ fundCode: "019172", monthlyPlan: 40, weeklyAmount: 10 });
  });

  it("falls back to a generic header", () => {
    const workbook = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(
      workbook,
      XLSX.utils.aoa_to_sheet([
        ["交易日期", "基金代码", "基金名称", "类型", "金额", "份额", "净值", "确认日期"],
        ["2026-02-01", "123456", "通用基金A", "申购", 100, 50, 2, "2026-02-03"],
      ]),
      "Sheet1",
    );
    const parsed = parseExcelBuffer(
      XLSX.write(workbook, { type: "array", bookType: "xlsx" }) as ArrayBuffer,
      "通用.xlsx",
    );
    expect(parsed.transactions[0]).toMatchObject({
      fundCode: "123456",
      amount: 100,
      confirmDate: "2026-02-03",
    });
    expect(parsed.warnings.join("")).toContain("通用表头");
  });
});

describe("csv adapter", () => {
  it("maps the documented template", () => {
    const csv = [
      "交易日期,基金代码,基金名称,类型,状态,金额,费用,份额,净值,确认日期,币种,备注",
      "2026-10-29,019172,摩根纳斯达克100指数（QDII）人民币A,定投,成功,10.00,0.01,5.77,1.7311,2026-11-02,CNY,示例行",
    ].join("\n");
    const parsed = parseCsvText(csv, "账本.csv");
    expect(parsed.transactions).toHaveLength(1);
    expect(parsed.transactions[0]).toMatchObject({
      fundCode: "019172",
      amount: 10,
      fee: 0.01,
      shares: 5.77,
      confirmDate: "2026-11-02",
    });
  });
});
