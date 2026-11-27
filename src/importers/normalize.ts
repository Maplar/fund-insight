import type {
  Channel,
  Currency,
  Platform,
  SourceLevel,
  TxStatus,
  TxType,
} from "@/src/domain/types";

const BUY_WORDS = ["买入", "申购", "定投", "定时定额", "购买", "认申购"];
const SELL_WORDS = ["卖出", "赎回"];
const DIVIDEND_WORDS = ["分红", "红利"];
const SKIP_WORDS = ["跳过", "未买入", "未投"];
const VALUATION_WORDS = ["估值", "市值"];
const CONVERSION_IN_WORDS = ["转换转入", "转入"];
const CONVERSION_OUT_WORDS = ["转换转出", "转出"];
const CORPORATE_WORDS = ["分红方式", "修改分红"];

const pad = (value: number) => String(value).padStart(2, "0");

export function excelDate(value: unknown): string | null {
  if (typeof value === "number" && Number.isFinite(value)) {
    if (value > 20_000 && value < 80_000) {
      const date = new Date(Math.round((value - 25_569) * 86_400_000));
      if (!Number.isNaN(date.getTime())) {
        return `${date.getUTCFullYear()}-${pad(date.getUTCMonth() + 1)}-${pad(date.getUTCDate())}`;
      }
    }
    return null;
  }
  if (value instanceof Date) {
    return `${value.getUTCFullYear()}-${pad(value.getUTCMonth() + 1)}-${pad(value.getUTCDate())}`;
  }
  if (typeof value === "string") {
    const match = value.match(/(\d{4})[-/年.](\d{1,2})[-/月.](\d{1,2})/);
    if (match) return `${match[1]}-${pad(Number(match[2]))}-${pad(Number(match[3]))}`;
    const compact = value.match(/^(\d{4})(\d{2})(\d{2})$/);
    if (compact) return `${compact[1]}-${compact[2]}-${compact[3]}`;
  }
  return null;
}

export function num(value: unknown, fallback = 0): number {
  if (typeof value === "number") return Number.isFinite(value) ? value : fallback;
  if (typeof value === "string") {
    const cleaned = value.replace(/[,，¥￥元份\s]/g, "");
    if (!cleaned) return fallback;
    const parsed = Number(cleaned);
    return Number.isFinite(parsed) ? parsed : fallback;
  }
  return fallback;
}

export function text(value: unknown): string {
  return value === null || value === undefined ? "" : String(value).trim();
}

export function maskSensitive(value: string): string {
  return value.replace(/\d{12,}/g, "****");
}

export function normalizeKey(value: string): string {
  return value.toLowerCase().replace(/[\s_\-()（）]/g, "");
}

export function pick(row: Record<string, unknown>, aliases: string[]): unknown {
  const entries = Object.entries(row);
  for (const alias of aliases) {
    const wanted = normalizeKey(alias);
    for (const [key, value] of entries) {
      if (normalizeKey(key) === wanted && text(value) !== "") return value;
    }
  }
  for (const alias of aliases) {
    const wanted = normalizeKey(alias);
    for (const [key, value] of entries) {
      if (normalizeKey(key).includes(wanted) && text(value) !== "") return value;
    }
  }
  return undefined;
}

export function includesAny(value: string, words: string[]): boolean {
  return words.some((word) => value.includes(word));
}

export function mapType(raw: string): { type: TxType; channel: Channel; defaultStatus: TxStatus } {
  if (CORPORATE_WORDS.some((word) => raw.includes(word))) {
    return { type: "corporate_action", channel: "分红方式变更", defaultStatus: "non_cash" };
  }
  if (includesAny(raw, VALUATION_WORDS)) return { type: "valuation", channel: "估值", defaultStatus: "confirmed" };
  if (includesAny(raw, SKIP_WORDS)) return { type: "skip", channel: "跳过", defaultStatus: "non_cash" };
  if (includesAny(raw, CONVERSION_IN_WORDS)) return { type: "conversion_in", channel: "转换转入", defaultStatus: "confirmed" };
  if (includesAny(raw, CONVERSION_OUT_WORDS)) return { type: "conversion_out", channel: "转换转出", defaultStatus: "confirmed" };
  if (includesAny(raw, DIVIDEND_WORDS)) return { type: "dividend", channel: "红利", defaultStatus: "confirmed" };
  if (includesAny(raw, SELL_WORDS)) return { type: "sell", channel: "赎回", defaultStatus: "confirmed" };
  if (includesAny(raw, BUY_WORDS)) {
    const channel: Channel = raw.includes("定投") ? "定投" : "申购";
    return { type: "buy", channel, defaultStatus: "confirmed" };
  }
  return { type: "buy", channel: "申购", defaultStatus: "confirmed" };
}

export function mapStatus(raw: string, fallback: TxStatus): TxStatus {
  if (!raw) return fallback;
  if (raw.includes("失败") || raw.includes("拒绝")) return "failed";
  if (raw.includes("撤单") || raw.includes("撤销")) return "cancelled";
  if (raw.includes("交易中") || raw.includes("待确认") || raw.includes("处理中") || raw.includes("确认中")) return "pending";
  if (raw.includes("修改分红") || raw.includes("非现金")) return "non_cash";
  if (raw.includes("成功") || raw.includes("确认") || raw.includes("完成")) return "confirmed";
  return fallback;
}

export function mapCurrency(raw: string): Currency {
  if (raw.includes("美元") || raw.toUpperCase().includes("USD")) return "USD";
  if (raw.includes("港币") || raw.toUpperCase().includes("HKD")) return "HKD";
  return "CNY";
}

export function mapPlatform(raw: string, fallback: Platform): Platform {
  const value = raw.toLowerCase();
  if (raw.includes("招行") || raw.includes("招商")) return "招商银行";
  if (raw.includes("摩根")) return "摩根资产管理";
  if (raw.includes("支付宝") || raw.includes("蚂蚁")) return "支付宝";
  if (raw.includes("天天基金")) return "天天基金";
  if (value === "") return fallback;
  return fallback;
}

export function sourceLevelFor(note: string): SourceLevel {
  if (note.includes("对账单")) return "statement";
  if (note.includes("截图")) return "list";
  return "excel";
}
