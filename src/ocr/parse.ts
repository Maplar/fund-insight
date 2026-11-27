import { matchFund } from "@/src/domain/matching";
import type {
  Channel,
  FundMaster,
  Platform,
  TxStatus,
  TxType,
} from "@/src/domain/types";

export type OcrPageType = "auto" | "cmb_detail" | "cmb_list" | "jpm_detail";

export interface OcrRow {
  id: string;
  fundCode: string;
  fundName: string;
  type: TxType;
  channel: Channel;
  status: TxStatus;
  platform: Platform;
  amount: number;
  fee: number;
  shares?: number;
  nav?: number;
  tradeDate?: string;
  confirmDate?: string;
  note?: string;
  confidence: number;
  warnings: string[];
  dateBasisHint: "trade" | "confirm";
}

export interface OcrResult {
  pageType: Exclude<OcrPageType, "auto">;
  rows: OcrRow[];
  rawText: string;
  warnings: string[];
}

function round(value: number, digits = 2): number {
  const factor = 10 ** digits;
  return Math.round((value + Number.EPSILON) * factor) / factor;
}

function matches(text: string, pattern: RegExp): string[] {
  return [...text.matchAll(pattern)].map((match) => match[1]).filter(Boolean);
}

function lastMatch(text: string, pattern: RegExp): string | undefined {
  return matches(text, pattern).at(-1);
}

export function maskSensitiveText(text: string): string {
  return text
    .replace(/(合同号\s*[:：]?\s*)\d{8,}/g, "$1****")
    .replace(/(卡\s*[（(])\d{4}([)）])/g, "$1****$2")
    .replace(/\d{12,}/g, "****");
}

function nearestFund(masters: FundMaster[], lines: string[], fallback: string) {
  for (const line of lines) {
    const result = matchFund({ text: line }, masters);
    if (result.code) return result;
  }
  return matchFund({ text: fallback }, masters);
}

function statusFrom(text: string): TxStatus {
  if (/失败|拒绝/.test(text)) return "failed";
  if (/撤单|撤销/.test(text)) return "cancelled";
  if (/交易中|待确认|确认中|处理中/.test(text)) return "pending";
  if (/修改分红|非现金/.test(text)) return "non_cash";
  return "confirmed";
}

function detectPageType(compact: string): Exclude<OcrPageType, "auto"> {
  if (compact.includes("确认信息") || compact.includes("委托类型") || compact.includes("业务类型")) {
    return compact.includes("赎回转申购") || compact.includes("转入确认") ? "jpm_detail" : "cmb_detail";
  }
  return "cmb_list";
}

function parseDetail(
  rawText: string,
  compact: string,
  masters: FundMaster[],
  pageType: Exclude<OcrPageType, "auto">,
  confidence: number,
): OcrResult {
  const isConversion = compact.includes("赎回转申购") || compact.includes("转入确认");
  const isRedemption = compact.includes("业务类型赎回") || compact.includes("委托类型赎回");
  const type: TxType = isConversion ? "conversion_in" : isRedemption ? "sell" : "buy";
  const channel: Channel = isConversion
    ? "转换转入"
    : isRedemption
      ? "赎回"
      : compact.includes("定时定额投资")
        ? "定投"
        : "申购";
  const status = statusFrom(compact);
  const platform: Platform =
    isConversion || compact.includes("摩根天添盈") ? "摩根资产管理" : "招商银行";
  const fundMatch = matchFund({ text: rawText }, masters);
  const warnings: string[] = [];

  let amount = 0;
  if (isConversion || isRedemption) {
    amount = round(Number(lastMatch(compact, /确认金额(\d+\.\d{2})/g) ?? 0), 2);
  } else {
    const beforeTimeline = compact.split("资金从账户扣除")[0] ?? "";
    const headerAmounts = matches(beforeTimeline, /(\d+\.\d{2})[%元=五]?/g);
    amount = round(
      Number(headerAmounts.at(-1) ?? lastMatch(compact, /确认金额(\d+\.\d{2})/g) ?? 0),
      2,
    );
  }

  const fee = round(Number(lastMatch(compact, /(?:确认费用|手续费)(\d+\.\d{2})/g) ?? 0), 2);
  const sharesRaw = lastMatch(compact, /确认份额(\d+\.\d{1,4})%?/g);
  const shares = sharesRaw ? round(Number(sharesRaw), 2) : undefined;
  const navRaw = lastMatch(compact, /(?:确认)?净值(\d+\.\d{4})/g);
  const nav = navRaw ? round(Number(navRaw), 4) : undefined;
  const confirmDate = lastMatch(compact, /确认日期(\d{4}-\d{2}-\d{2})/g);
  const tradeDate =
    lastMatch(compact, /交易日期(\d{4}-\d{2}-\d{2})/g) ??
    lastMatch(compact, /申请日期(\d{4}-\d{2}-\d{2})/g) ??
    compact.match(/资金从账户扣除.{0,80}?(\d{4}-\d{2}-\d{2})/)?.[1];

  const noteMatch = compact.match(/备注(.+?)(?:交易详情|$)/);
  const note = noteMatch?.[1] && noteMatch[1] !== "交易详情" ? noteMatch[1] : undefined;

  if (!fundMatch.code) warnings.push("没有匹配到当前账本里的基金，请在审核时选择或新建");
  if (status === "failed") warnings.push("失败交易会保留，但不会计入 XIRR");
  if (isConversion) warnings.push("内部转换，注意不要重复计入外部现金流");
  if (!amount && status !== "failed") warnings.push("金额识别为 0，请核对原始截图");
  if (amount === 0 && status === "failed") warnings.push("失败单金额为 0，属正常");
  if (compact.includes("10.00%") || compact.includes("0.00五")) {
    warnings.push("金额符号可能被误识别，已按数值处理");
  }
  if (!confirmDate) warnings.push("没有识别到确认日期");
  if (!tradeDate && !confirmDate) warnings.push("没有识别到交易/确认日期");

  const row: OcrRow = {
    id: `ocr-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`,
    fundCode: fundMatch.code ?? "",
    fundName: fundMatch.master?.name ?? "",
    type,
    channel,
    status,
    platform,
    amount,
    fee,
    shares,
    nav,
    tradeDate,
    confirmDate,
    note,
    confidence: Math.max(0, Math.min(100, Math.round(confidence))),
    warnings,
    dateBasisHint: tradeDate ? "trade" : "confirm",
  };

  return {
    pageType,
    rows: [row],
    rawText: maskSensitiveText(rawText),
    warnings: [],
  };
}

function parseList(
  rawText: string,
  masters: FundMaster[],
  confidence: number,
): OcrResult {
  const lines = rawText
    .split(/\r?\n/)
    .map((line) => line.replace(/\s+/g, " ").trim())
    .filter(Boolean);
  const rows: OcrRow[] = [];
  const warnings: string[] = [];

  for (let index = 0; index < lines.length; index += 1) {
    const line = lines[index];
    const dateMatch = line.match(/(\d{4}-\d{2}-\d{2})(?!\d)/);
    if (!dateMatch) continue;
    const date = dateMatch[1];
    const before = lines.slice(Math.max(0, index - 6), index + 1).reverse();
    const after = lines.slice(index + 1, index + 3);

    let amount = 0;
    let amountLine = "";
    let amountFound = false;
    for (const candidate of before.slice(0, 5)) {
      const amountMatch = candidate.match(/(\d+\.\d{2})\s*元/) ?? candidate.match(/(\d+\.\d{2})(?!\d)/);
      if (amountMatch) {
        amount = Number(amountMatch[1]);
        amountLine = candidate;
        amountFound = true;
        break;
      }
    }
    if (!amountFound) continue;

    const typeContext = [amountLine, ...before.slice(1, 3)].join(" ");
    const isCashDividend = /红利|分红/.test(typeContext) && !/修改分红方式/.test(typeContext);
    const isCorporate = /修改分红方式/.test(typeContext);
    const isRedemption = /赎回/.test(typeContext);
    const isBuy = /定投|购买|申购/.test(typeContext);
    if (!isCashDividend && !isCorporate && !isRedemption && !isBuy) continue;

    const fundMatch = nearestFund(masters, before.slice(0, 6), rawText);
    const status = isCorporate ? "non_cash" : statusFrom(`${line} ${after.join(" ")}`);
    const type: TxType = isCorporate
      ? "corporate_action"
      : isCashDividend
        ? "dividend"
        : isRedemption
          ? "sell"
          : "buy";
    const rowWarnings: string[] = [];
    if (!fundMatch.code) rowWarnings.push("没有匹配到基金，请选择或新建");
    rowWarnings.push("列表日期通常是确认日；申购日需要详情页补齐，请逐笔核对");

    rows.push({
      id: `ocr-list-${Date.now()}-${rows.length}-${Math.random().toString(36).slice(2, 6)}`,
      fundCode: fundMatch.code ?? "",
      fundName: fundMatch.master?.name ?? "",
      type,
      channel: isCorporate
        ? "分红方式变更"
        : isCashDividend
          ? "红利"
          : isRedemption
            ? "赎回"
            : /定投/.test(typeContext)
              ? "定投"
              : "申购",
      status,
      platform: "招商银行",
      amount,
      fee: 0,
      tradeDate: undefined,
      confirmDate: date,
      note: "列表识别，日期为确认日",
      confidence: Math.max(0, Math.min(100, Math.round(confidence))),
      warnings: rowWarnings,
      dateBasisHint: "confirm",
    });
  }

  if (rows.length === 0) warnings.push("没有从列表截图中解析出交易行");
  return { pageType: "cmb_list", rows, rawText: maskSensitiveText(rawText), warnings };
}

export function parseOcrText(
  rawText: string,
  masters: FundMaster[],
  pageType: OcrPageType = "auto",
  confidence = 0,
): OcrResult {
  const compact = rawText.replace(/\s+/g, "");
  const detected = pageType === "auto" ? detectPageType(compact) : pageType;
  if (detected === "cmb_list") return parseList(rawText, masters, confidence);
  return parseDetail(rawText, compact, masters, detected, confidence);
}
