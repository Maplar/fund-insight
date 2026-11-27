import { todayISO } from "./date";
import type { FundMaster, Portfolio, Transaction, TxType, Valuation } from "./types";

export type ManualIssueSeverity = "error" | "warning";

export interface ManualIssue {
  field: string;
  code: string;
  message: string;
  severity: ManualIssueSeverity;
}

export interface ManualTransactionDraft {
  fundCode: string;
  transaction: Transaction;
  newFund?: FundMaster;
}

export interface ManualValuationDraft {
  fundCode: string;
  valuation: Omit<Valuation, "fundCode"> & { fundCode?: string };
  newFund?: FundMaster;
}

const CASH_TYPES: TxType[] = ["buy", "sell", "dividend", "conversion_in", "conversion_out"];

function tolerance(amount: number): number {
  return Math.max(0.02, Math.abs(amount) * 0.005);
}

export function amountMatches(amount: number, shares?: number, nav?: number): boolean {
  if (shares === undefined || nav === undefined) return true;
  return Math.abs(amount - shares * nav) <= tolerance(amount);
}

export function isDuplicateTransaction(portfolio: Portfolio, candidate: Transaction): boolean {
  for (const book of portfolio.funds) {
    for (const tx of book.transactions) {
      if (tx.id === candidate.id) continue;
      if (tx.fundCode !== candidate.fundCode) continue;
      if (tx.type !== candidate.type || tx.tradeDate !== candidate.tradeDate) continue;
      if (Math.abs(tx.amount - candidate.amount) > 0.01) continue;
      if (candidate.shares !== undefined && tx.shares !== undefined && Math.abs(tx.shares - candidate.shares) > 0.01) {
        continue;
      }
      if (candidate.nav !== undefined && tx.nav !== undefined && Math.abs(tx.nav - candidate.nav) > 0.0001) {
        continue;
      }
      return true;
    }
  }
  return false;
}

function validateNewFund(master: FundMaster | undefined, portfolio: Portfolio): ManualIssue[] {
  if (!master) return [];
  const issues: ManualIssue[] = [];
  if (!master.code.trim()) {
    issues.push({ field: "newCode", code: "new-fund-code", message: "新建基金必须填写代码", severity: "error" });
  }
  if (!master.name.trim()) {
    issues.push({ field: "newName", code: "new-fund-name", message: "新建基金必须填写名称", severity: "error" });
  }
  if (portfolio.funds.some((book) => book.code === master.code)) {
    issues.push({ field: "newCode", code: "new-fund-exists", message: "基金代码已存在", severity: "error" });
  }
  if (master.currency !== "CNY") {
    issues.push({ field: "newCurrency", code: "currency", message: "P0 只支持人民币基金，不做外币折算", severity: "error" });
  }
  return issues;
}

export function validateManualTransaction(
  draft: ManualTransactionDraft,
  portfolio: Portfolio,
  today = todayISO(),
): ManualIssue[] {
  const issues: ManualIssue[] = [...validateNewFund(draft.newFund, portfolio)];
  const tx = draft.transaction;
  const code = draft.newFund?.code ?? draft.fundCode;

  if (!code) {
    issues.push({ field: "fundCode", code: "fund-required", message: "必须选择或新建基金", severity: "error" });
  }
  if (!tx.tradeDate) {
    issues.push({ field: "tradeDate", code: "date-required", message: "必须填写交易日期", severity: "error" });
  }
  if (tx.currency !== "CNY") {
    issues.push({ field: "currency", code: "currency", message: "P0 只支持人民币，不做外币折算", severity: "error" });
  }
  if (tx.tradeDate && tx.tradeDate > today) {
    if (tx.status !== "pending") {
      issues.push({
        field: "tradeDate",
        code: "future-date",
        message: "未来日期需标记为「在途/预约」后才能保存",
        severity: "error",
      });
    } else {
      issues.push({
        field: "tradeDate",
        code: "future-pending",
        message: "这是未来日期的在途/预约交易",
        severity: "warning",
      });
    }
  }
  if (tx.confirmDate && tx.tradeDate && tx.tradeDate > tx.confirmDate && tx.status !== "pending") {
    issues.push({
      field: "confirmDate",
      code: "date-order",
      message: "交易日期不能晚于确认日期",
      severity: "error",
    });
  }
  if (CASH_TYPES.includes(tx.type) && (tx.status === "confirmed" || tx.status === "pending") && tx.amount <= 0) {
    issues.push({ field: "amount", code: "amount-required", message: "现金类交易必须填写大于 0 的金额", severity: "error" });
  }
  if (!amountMatches(tx.amount, tx.shares, tx.nav)) {
    issues.push({
      field: "amount",
      code: "amount-mismatch",
      message: "金额、份额、净值不一致，请核对",
      severity: "warning",
    });
  }
  if (code && isDuplicateTransaction(portfolio, { ...tx, fundCode: code })) {
    issues.push({
      field: "fundCode",
      code: "duplicate",
      message: "可能已存在同基金、同类型、同日期、同金额的记录",
      severity: "warning",
    });
  }
  const book = portfolio.funds.find((item) => item.code === code);
  if (book && book.valuations.length === 0) {
    issues.push({
      field: "valuation",
      code: "no-valuation",
      message: "这只基金还没有估值，保存后 XIRR 暂不可算",
      severity: "warning",
    });
  }
  return issues;
}

export function validateManualValuation(
  draft: ManualValuationDraft,
  portfolio: Portfolio,
  today = todayISO(),
): ManualIssue[] {
  const issues: ManualIssue[] = [...validateNewFund(draft.newFund, portfolio)];
  const valuation = draft.valuation;
  const code = draft.newFund?.code ?? draft.fundCode;

  if (!code) {
    issues.push({ field: "fundCode", code: "fund-required", message: "必须选择或新建基金", severity: "error" });
  }
  if (!valuation.date) {
    issues.push({ field: "valuationDate", code: "date-required", message: "必须填写估值日期", severity: "error" });
  }
  if (valuation.date && valuation.date > today) {
    issues.push({ field: "valuationDate", code: "future-date", message: "估值日期不能晚于今天", severity: "error" });
  }
  if (!(valuation.marketValue > 0)) {
    issues.push({ field: "marketValue", code: "value-required", message: "持仓市值必须大于 0", severity: "error" });
  }
  if (valuation.shares !== undefined && !(valuation.shares > 0)) {
    issues.push({ field: "valuationShares", code: "shares-required", message: "份额必须大于 0", severity: "error" });
  }
  if (code && valuation.date) {
    const book = portfolio.funds.find((item) => item.code === code);
    if (book?.valuations.some((item) => item.date === valuation.date)) {
      issues.push({
        field: "valuationDate",
        code: "valuation-overwrite",
        message: "同日已有估值，保存会覆盖该日估值",
        severity: "warning",
      });
    }
  }
  return issues;
}

export function hasErrors(issues: ManualIssue[]): boolean {
  return issues.some((issue) => issue.severity === "error");
}

export function issueMessage(issues: ManualIssue[]): string {
  return issues.map((issue) => issue.message).join("；");
}
