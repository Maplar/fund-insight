import type { ParsedTransaction, ParsedValuation } from "./types";
import {
  excelDate,
  mapCurrency,
  mapPlatform,
  mapStatus,
  mapType,
  maskSensitive,
  num,
  pick,
  text,
} from "./normalize";

export interface GenericParseResult {
  transactions: ParsedTransaction[];
  valuations: ParsedValuation[];
  warnings: string[];
}

export const CSV_TEMPLATE = [
  "交易日期,基金代码,基金名称,类型,状态,金额,费用,份额,净值,确认日期,币种,备注",
  "2026-10-29,019172,摩根纳斯达克100指数（QDII）人民币A,定投,成功,10.00,0.01,5.77,1.7311,2026-11-02,CNY,示例行",
].join("\n");

export function parseGenericRows(rows: unknown[][], fileName: string): GenericParseResult {
  const headerIndex = rows.findIndex((row) => {
    const cells = (row ?? []).map((cell) => text(cell));
    return (
      cells.some((cell) => ["日期", "交易日期", "申购日"].includes(cell)) &&
      cells.some((cell) => ["金额", "确认金额", "申购金额"].includes(cell))
    );
  });
  if (headerIndex < 0) {
    throw new Error(`没有在「${fileName}」里找到可识别的表头（至少需要日期与金额列）。`);
  }

  const headers = (rows[headerIndex] ?? []).map((cell) => text(cell));
  const transactions: ParsedTransaction[] = [];
  const valuations: ParsedValuation[] = [];
  const warnings: string[] = [];
  const pseudoFunds = new Map<string, string>();
  let skippedRows = 0;

  for (let rowIndex = headerIndex + 1; rowIndex < rows.length; rowIndex += 1) {
    const row = rows[rowIndex] ?? [];
    const record: Record<string, unknown> = {};
    headers.forEach((header, index) => {
      if (header) record[header] = row[index];
    });
    const rawType = text(pick(record, ["类型", "业务类型", "交易类型"]));
    const tradeDate = excelDate(pick(record, ["交易日期", "申购日", "申请日期", "日期"])) ?? undefined;
    const confirmDate = excelDate(pick(record, ["确认日期"])) ?? undefined;
    const anchorDate = tradeDate ?? confirmDate;
    if (!anchorDate) {
      if (row.some((cell) => text(cell) !== "")) skippedRows += 1;
      continue;
    }
    const name = text(pick(record, ["基金名称", "产品名称", "名称"]));
    const rawCode = text(pick(record, ["基金代码", "代码"]));
    let code = rawCode;
    if (!code) {
      const key = name || `未命名-${pseudoFunds.size + 1}`;
      if (!pseudoFunds.has(key)) pseudoFunds.set(key, `FUND-${pseudoFunds.size + 1}`);
      code = pseudoFunds.get(key)!;
    }
    const fundName = name || code;
    const mapped = mapType(rawType);
    const rawStatus = text(pick(record, ["状态", "交易状态"]));
    const amount = num(pick(record, ["金额", "确认金额", "申购金额", "赎回金额"]));
    const shares = num(pick(record, ["份额", "确认份额", "赎回份额"])) || undefined;
    const nav = num(pick(record, ["净值", "确认净值"])) || (shares ? amount / shares : undefined);
    const note = maskSensitive(text(pick(record, ["备注", "说明"])));
    const currency = mapCurrency(text(pick(record, ["币种", "货币"])));
    const platform = mapPlatform(text(pick(record, ["平台", "渠道", "机构"])), "手动");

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
      fee: num(pick(record, ["费用", "手续费", "确认费用"])),
      shares,
      nav,
      navDate: mapped.type === "valuation" ? anchorDate : undefined,
      tradeDate,
      confirmDate,
      sourceLevel: "manual",
      note,
      rawTypeText: rawType,
      rawStatusText: rawStatus,
    });

    if (mapped.type === "valuation" && amount > 0) {
      valuations.push({
        fundCode: code,
        date: anchorDate,
        marketValue: amount,
        shares,
        nav,
        source: "manual",
        note: "导入估值行",
      });
    }
  }

  if (skippedRows > 0) warnings.push(`跳过 ${skippedRows} 行无法识别日期的记录`);
  if (transactions.length === 0) {
    throw new Error(`没有在「${fileName}」里找到可用的交易记录。`);
  }
  return { transactions, valuations, warnings };
}
