import Papa from "papaparse";
import type { ColumnDateRole, ColumnMapping, ColumnTemplate, DateTruth } from "@/src/domain/types";
import type { ParsedFile, ParsedTransaction, ParsedValuation } from "./types";
import { excelDate, mapCurrency, mapStatus, mapType, maskSensitive, num, text } from "./normalize";

export interface TableInspection {
  fileName: string;
  kind: "csv" | "excel";
  headers: string[];
  rows: unknown[][];
  headerRow: number;
}

const TRADE_DATE_ALIASES = ["交易日期", "申购日", "申请日期", "买入日期"];
const CONFIRM_DATE_ALIASES = ["确认日期", "确认日", "确认时间"];
const AMOUNT_ALIASES = ["金额", "确认金额", "申购金额", "赎回金额"];
const SHARES_ALIASES = ["份额", "确认份额", "赎回份额"];
const NAV_ALIASES = ["净值", "确认净值"];
const CODE_ALIASES = ["基金代码", "代码"];
const NAME_ALIASES = ["基金名称", "产品名称", "名称"];
const TYPE_ALIASES = ["类型", "业务类型", "交易类型"];
const STATUS_ALIASES = ["状态", "交易状态"];
const CURRENCY_ALIASES = ["币种", "货币"];
const FEE_ALIASES = ["费用", "手续费", "确认费用"];
const NOTE_ALIASES = ["备注", "说明"];

function findHeader(headers: string[], aliases: string[]): string | undefined {
  return headers.find((header) => aliases.includes(header) || aliases.some((alias) => header.includes(alias)));
}

function findDateHeader(headers: string[], aliases: string[]): string | undefined {
  return headers.find((header) => aliases.includes(header) || (header.includes("日期") && aliases.some((alias) => header.includes(alias))));
}

function headerRowIndex(rows: unknown[][]): number {
  return rows.findIndex((row) => {
    const cells = (row ?? []).map((cell) => text(cell));
    return (
      cells.some((cell) => TRADE_DATE_ALIASES.includes(cell) || CONFIRM_DATE_ALIASES.includes(cell) || cell.includes("日期")) &&
      cells.some((cell) => AMOUNT_ALIASES.some((alias) => cell.includes(alias)))
    );
  });
}

function fromRows(fileName: string, kind: "csv" | "excel", rows: unknown[][]): TableInspection | null {
  const headerRow = headerRowIndex(rows);
  if (headerRow < 0) return null;
  const headers = (rows[headerRow] ?? []).map((cell) => text(cell));
  if (headers.length === 0 || !headers.some(Boolean)) return null;
  return { fileName, kind, headers, rows, headerRow };
}

export async function inspectTableFile(file: File): Promise<TableInspection | null> {
  const lower = file.name.toLowerCase();
  if (lower.endsWith(".csv") || lower.endsWith(".txt")) {
    const parsed = Papa.parse<string[]>(await file.text(), { header: false, skipEmptyLines: true });
    const rows = (parsed.data as unknown[][]).map((row) => row.map((cell) => cell));
    return fromRows(file.name, "csv", rows);
  }
  if (lower.endsWith(".xlsx") || lower.endsWith(".xls")) {
    const XLSX = await import("xlsx");
    const workbook = XLSX.read(await file.arrayBuffer(), { type: "array" });
    const sheetNames = Object.keys(workbook.Sheets);
    if (sheetNames.some((name) => name.startsWith("流水-") || name === "快照" || name === "参数")) return null;
    for (const sheetName of sheetNames) {
      const rows = XLSX.utils.sheet_to_json<unknown[]>(workbook.Sheets[sheetName], {
        header: 1,
        raw: true,
        defval: null,
        blankrows: false,
      }) as unknown[][];
      const inspection = fromRows(file.name, "excel", rows);
      if (inspection) return inspection;
    }
    return null;
  }
  return null;
}

export function detectColumnMapping(headers: string[]): ColumnMapping {
  const tradeHeader = findDateHeader(headers, TRADE_DATE_ALIASES) ??
    headers.find((header) => header === "日期" || (header.includes("日期") && !/确认|到账|净值/.test(header)));
  const confirmHeader = findDateHeader(headers, CONFIRM_DATE_ALIASES) ??
    headers.find((header) => header.includes("确认") && !tradeHeader?.includes(header));
  const dateColumn = tradeHeader ?? confirmHeader ?? headers[0] ?? "";
  const dateRole: ColumnDateRole = confirmHeader && tradeHeader && confirmHeader !== tradeHeader
    ? "both"
    : confirmHeader && !tradeHeader
      ? "confirm"
      : "trade";
  return {
    dateColumn,
    dateRole,
    confirmColumn: dateRole === "both" ? confirmHeader : undefined,
    amountColumn: findHeader(headers, AMOUNT_ALIASES) ?? "",
    sharesColumn: findHeader(headers, SHARES_ALIASES),
    navColumn: findHeader(headers, NAV_ALIASES),
    codeColumn: findHeader(headers, CODE_ALIASES),
    nameColumn: findHeader(headers, NAME_ALIASES),
    typeColumn: findHeader(headers, TYPE_ALIASES),
    statusColumn: findHeader(headers, STATUS_ALIASES),
    currencyColumn: findHeader(headers, CURRENCY_ALIASES),
    feeColumn: findHeader(headers, FEE_ALIASES),
    noteColumn: findHeader(headers, NOTE_ALIASES),
  };
}

export function columnMappingError(mapping: ColumnMapping): string | null {
  if (!mapping.dateColumn) return "请选择日期列";
  if (!mapping.amountColumn) return "请选择金额列";
  if (mapping.dateRole === "both" && !mapping.confirmColumn) return "请选择确认日期列";
  if (mapping.dateRole === "both" && mapping.confirmColumn === mapping.dateColumn) return "双日期需要两个不同的日期列";
  return null;
}

export function headerKey(headers: string[]): string {
  return headers.map((header) => header.trim().toLowerCase()).join("|");
}

export function templateMatches(template: ColumnTemplate, headers: string[]): boolean {
  return headerKey(template.headers) === headerKey(headers);
}

export function createColumnTemplate(
  fileName: string,
  headers: string[],
  mapping: ColumnMapping,
): ColumnTemplate {
  const at = new Date().toISOString();
  const id = typeof crypto !== "undefined" && "randomUUID" in crypto
    ? crypto.randomUUID()
    : `tpl-${Date.now().toString(36)}`;
  return { id, name: `${fileName} · ${headers.length} 列`, headers: [...headers], mapping, createdAt: at, updatedAt: at };
}

function markedTruth(date: string, role: ColumnDateRole, confirmDate?: string): DateTruth {
  if (role === "both") {
    return {
      level: "L1",
      anchor: date,
      anchorKind: "trade",
      origin: "user-marked",
      tradeDate: date,
      confirmDate,
      inferredFields: [],
      calendarPrecision: "exact",
    };
  }
  return {
    level: "L1",
    anchor: date,
    anchorKind: role === "confirm" ? "confirm" : "trade",
    origin: "user-marked",
    tradeDate: role === "trade" ? date : undefined,
    confirmDate: role === "confirm" ? date : undefined,
    inferredFields: role === "trade" ? ["confirmDate"] : ["tradeDate"],
    calendarPrecision: "exact",
  };
}

function valueAt(row: unknown[], headers: string[], header: string | undefined): unknown {
  if (!header) return undefined;
  const index = headers.indexOf(header);
  return index >= 0 ? row[index] : undefined;
}

export function parseTableWithMapping(inspection: TableInspection, mapping: ColumnMapping): ParsedFile {
  const error = columnMappingError(mapping);
  if (error) throw new Error(error);
  const { headers, rows, headerRow } = inspection;
  const transactions: ParsedTransaction[] = [];
  const valuations: ParsedValuation[] = [];
  const warnings: string[] = [];
  const pseudoFunds = new Map<string, string>();
  let skippedRows = 0;

  for (let rowIndex = headerRow + 1; rowIndex < rows.length; rowIndex += 1) {
    const row = rows[rowIndex] ?? [];
    const date = excelDate(valueAt(row, headers, mapping.dateColumn));
    if (!date) {
      if (row.some((cell) => text(cell) !== "")) skippedRows += 1;
      continue;
    }
    const confirmDate = mapping.dateRole === "both"
      ? excelDate(valueAt(row, headers, mapping.confirmColumn))
      : undefined;
    if (mapping.dateRole === "both" && !confirmDate) {
      skippedRows += 1;
      continue;
    }
    const name = text(valueAt(row, headers, mapping.nameColumn));
    const rawCode = text(valueAt(row, headers, mapping.codeColumn));
    let code = rawCode;
    if (!code) {
      const key = name || `未命名-${pseudoFunds.size + 1}`;
      if (!pseudoFunds.has(key)) pseudoFunds.set(key, `FUND-${pseudoFunds.size + 1}`);
      code = pseudoFunds.get(key)!;
    }
    const fundName = name || code;
    const rawType = text(valueAt(row, headers, mapping.typeColumn));
    const rawStatus = text(valueAt(row, headers, mapping.statusColumn));
    const mapped = mapType(rawType);
    const amount = num(valueAt(row, headers, mapping.amountColumn));
    const shares = num(valueAt(row, headers, mapping.sharesColumn)) || undefined;
    const nav = num(valueAt(row, headers, mapping.navColumn)) || (shares ? amount / shares : undefined);
    const note = maskSensitive(text(valueAt(row, headers, mapping.noteColumn)));
    const currency = mapCurrency(text(valueAt(row, headers, mapping.currencyColumn)));
    const platform = "手动" as const;
    const role = mapping.dateRole;
    const dateTruth = markedTruth(date, role, confirmDate ?? undefined);
    const tradeDate = role === "confirm" ? undefined : date;
    const confirm = role === "trade" ? undefined : (role === "both" ? confirmDate ?? undefined : date);

    transactions.push({
      sourceRow: rowIndex + 1,
      fundCode: code,
      fundName,
      platform,
      channel: mapped.channel,
      type: mapped.type,
      status: mapStatus(rawStatus, mapped.defaultStatus),
      currency,
      amount,
      fee: num(valueAt(row, headers, mapping.feeColumn)),
      shares,
      nav,
      navDate: mapped.type === "valuation" ? date : undefined,
      tradeDate,
      confirmDate: confirm,
      dateTruth,
      sourceLevel: "manual",
      dateBasis: role === "confirm" ? "confirm" : "trade",
      note,
      rawTypeText: rawType,
      rawStatusText: rawStatus,
      rawText: row.map((cell) => text(cell)).join(" | "),
    });

    if (mapped.type === "valuation" && amount > 0) {
      valuations.push({
        fundCode: code,
        date,
        marketValue: amount,
        shares,
        nav,
        source: "manual",
        note: "列标记导入估值行",
      });
    }
  }

  if (skippedRows > 0) warnings.push(`跳过 ${skippedRows} 行缺少日期或确认日期`);
  if (!mapping.typeColumn) warnings.push("未标记类型列，表内记录按买入处理；估值/卖出请先补充类型列");
  if (transactions.length === 0) throw new Error(`没有在「${inspection.fileName}」里找到可用的交易记录。`);
  return { fileName: inspection.fileName, kind: inspection.kind, transactions, valuations, plans: [], warnings };
}
