import * as XLSX from "xlsx";
import type { ParsedPlan, ParsedTransaction, ParsedValuation, ParsedFile } from "./types";
import { excelDate, mapType, maskSensitive, num, sourceLevelFor, text } from "./normalize";

function allRows(sheet: XLSX.WorkSheet, raw = true): unknown[][] {
  return XLSX.utils.sheet_to_json<unknown[]>(sheet, {
    header: 1,
    raw,
    defval: null,
    blankrows: false,
  }) as unknown[][];
}
import { parseGenericRows } from "./genericRows";

const LEDGER_TYPES = ["买入", "卖出", "估值", "跳过", "分红"];

function parseLedgerSheet(
  rows: unknown[][],
  fundCode: string,
  fundName: string,
): { transactions: ParsedTransaction[]; valuations: ParsedValuation[] } {
  const headerIndex = rows.findIndex(
    (row) =>
      text(row?.[0]) === "日期" &&
      text(row?.[1]) === "类型" &&
      text(row?.[2]).includes("金额"),
  );
  if (headerIndex < 0) return { transactions: [], valuations: [] };

  const transactions: ParsedTransaction[] = [];
  const valuations: ParsedValuation[] = [];

  for (let rowIndex = headerIndex + 1; rowIndex < rows.length; rowIndex += 1) {
    const row = rows[rowIndex] ?? [];
    const date = excelDate(row[0]);
    const rawType = text(row[1]);
    if (!date || !LEDGER_TYPES.includes(rawType)) {
      if (!text(row[0])) break;
      continue;
    }
    const amount = num(row[2]);
    const shares = num(row[5]) || undefined;
    const note = maskSensitive(text(row[7]));
    const platform = note.includes("摩根") ? "摩根资产管理" : "招商银行";
    const mapped = mapType(rawType);
    const nav = shares ? amount / shares : undefined;
    const sourceLevel = sourceLevelFor(note);

    transactions.push({
      sourceRow: rowIndex + 1,
      fundCode,
      fundName,
      platform,
      channel: rawType === "跳过" ? "跳过" : mapped.channel,
      type: mapped.type,
      status: rawType === "跳过" ? "non_cash" : mapped.defaultStatus,
      currency: "CNY",
      amount,
      fee: 0,
      shares,
      nav,
      navDate: mapped.type === "valuation" ? date : undefined,
      tradeDate: date,
      sourceLevel,
      note,
      rawTypeText: rawType,
    });

    if (mapped.type === "valuation" && shares) {
      valuations.push({
        fundCode,
        date,
        marketValue: amount,
        shares,
        nav,
        source: "excel",
        note: "账本估值行",
      });
    }
  }

  return { transactions, valuations };
}

function parseSnapshotSheet(workbook: XLSX.WorkBook, fundCodes: Set<string>): ParsedValuation[] {
  const sheetName = Object.keys(workbook.Sheets).find((name) => name === "快照");
  if (!sheetName) return [];
  const rows = allRows(workbook.Sheets[sheetName]);
  const headerIndex = rows.findIndex(
    (row) =>
      text(row?.[0]) === "日期" &&
      text(row?.[1]) === "代码" &&
      text(row?.[2]).includes("持仓市值"),
  );
  if (headerIndex < 0) return [];

  const valuations: ParsedValuation[] = [];
  for (let rowIndex = headerIndex + 1; rowIndex < rows.length; rowIndex += 1) {
    const row = rows[rowIndex] ?? [];
    const date = excelDate(row[0]);
    const code = text(row[1]);
    if (!date || !fundCodes.has(code)) {
      if (!text(row[0]) && !text(row[1])) break;
      continue;
    }
    const marketValue = num(row[2]);
    if (marketValue <= 0) continue;
    const shares = num(row[10]) || undefined;
    valuations.push({
      fundCode: code,
      date,
      marketValue,
      shares,
      nav: shares ? marketValue / shares : undefined,
      source: "excel",
      note: "快照表",
    });
  }
  return valuations;
}

function parsePlans(workbook: XLSX.WorkBook, funds: { code: string }[]): ParsedPlan[] {
  const sheetName = Object.keys(workbook.Sheets).find((name) => name === "参数");
  if (!sheetName) return [];
  const rows = allRows(workbook.Sheets[sheetName]);
  const plans: ParsedPlan[] = [];
  for (const fund of funds) {
    const row = rows.find(
      (item) => text(item?.[0]).includes(fund.code) && text(item?.[0]).includes("月计划"),
    );
    if (!row) continue;
    const monthlyPlan = num(row[1]);
    if (monthlyPlan <= 0) continue;
    plans.push({
      fundCode: fund.code,
      weeklyAmount: Number((monthlyPlan / 4).toFixed(2)),
      monthlyPlan,
      dayOfWeek: 4,
      note: "从参数页读取的月计划，按每月 4 周折算。",
    });
  }
  return plans;
}

export function parseExcelBuffer(buffer: ArrayBuffer, fileName: string): ParsedFile {
  let workbook: XLSX.WorkBook;
  try {
    workbook = XLSX.read(buffer, { type: "array", cellDates: false });
  } catch {
    throw new Error("Excel 文件无法读取，请确认文件没有加密或损坏。");
  }

  const ledgerSheets = Object.keys(workbook.Sheets).filter((name) => name.startsWith("流水-"));
  const warnings: string[] = [];
  const transactions: ParsedTransaction[] = [];
  const valuations: ParsedValuation[] = [];
  const funds: { code: string; name: string; title: string }[] = [];

  ledgerSheets.forEach((sheetName) => {
    const code = sheetName.replace("流水-", "");
    if (!code) return;
    const rows = allRows(workbook.Sheets[sheetName]);
    const title = text(rows[0]?.[0]);
    const name = title.includes("·") ? title.split("·")[1]?.trim() ?? code : title || code;
    const parsed = parseLedgerSheet(rows, code, name);
    if (parsed.transactions.length === 0) {
      warnings.push(`工作表「${sheetName}」没有解析出流水`);
      return;
    }
    funds.push({ code, name, title });
    transactions.push(...parsed.transactions);
    valuations.push(...parsed.valuations);
  });

  if (funds.length === 0) {
    warnings.push("没有找到「流水-*」工作表，已按通用表头解析第一个工作表");
    const generic = parseGenericRows(allRows(workbook.Sheets[workbook.SheetNames[0]]), fileName);
    warnings.push(...generic.warnings);
    return {
      fileName,
      kind: "excel",
      transactions: generic.transactions,
      valuations: generic.valuations,
      plans: [],
      warnings,
      sheets: workbook.SheetNames,
    };
  }

  const fundCodes = new Set(funds.map((fund) => fund.code));
  const snapshots = parseSnapshotSheet(workbook, fundCodes);
  const seen = new Set(valuations.map((item) => `${item.fundCode}|${item.date}`));
  for (const snapshot of snapshots) {
    const key = `${snapshot.fundCode}|${snapshot.date}`;
    if (seen.has(key)) continue;
    seen.add(key);
    valuations.push(snapshot);
  }

  return {
    fileName,
    kind: "excel",
    transactions,
    valuations,
    plans: parsePlans(workbook, funds),
    warnings,
    platform: "招商银行",
    sheets: workbook.SheetNames,
  };
}
