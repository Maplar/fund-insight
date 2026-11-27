import type { DateBasis, PortfolioSource, SourceLevel, TxStatus, TxType } from "./types";

export const TYPE_LABELS: Record<TxType, string> = {
  buy: "买入",
  sell: "卖出",
  dividend: "分红",
  conversion_in: "转换转入",
  conversion_out: "转换转出",
  corporate_action: "非现金",
  skip: "跳过",
  valuation: "估值",
};

export const STATUS_LABELS: Record<TxStatus, string> = {
  confirmed: "已确认",
  pending: "在途",
  failed: "失败",
  cancelled: "撤单",
  non_cash: "非现金",
};

export const SOURCE_LABELS: Record<SourceLevel, string> = {
  excel: "Excel",
  detail: "详情页",
  list: "列表",
  statement: "对账单",
  manual: "手动",
};

export function sourceLabel(level: SourceLevel, source?: PortfolioSource): string {
  return source === "demo" && level === "manual" ? "合成录入" : SOURCE_LABELS[level];
}

export const DATE_BASIS_LABELS: Record<DateBasis, string> = {
  trade: "申购日",
  confirm: "确认日",
};

export const ISSUE_SEVERITY_LABELS = {
  error: "需修正",
  warning: "需核对",
  info: "提示",
} as const;
