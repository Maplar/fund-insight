import { diffDays, todayISO } from "./date";
import { transactionAnchor } from "./dateTruth";
import { formatCurrency, formatDate } from "./format";
import {
  bookAsOf,
  cashFlowAmount,
  cumulativeShares,
  isConfirmedCashFlow,
  flowDate,
  latestValuationAtOrBefore,
  latestValuationDate,
  type FlowBasis,
} from "./fund";
import { portfolioCutoff } from "./portfolio";
import type {
  FundBook,
  IssueSeverity,
  IssueTabId,
  Portfolio,
  Transaction,
} from "./types";

export interface Issue {
  id: string;
  severity: IssueSeverity;
  title: string;
  detail: string;
  fundCode?: string;
  transactionId?: string;
  tab: IssueTabId;
  actionLabel?: string;
}

export interface ValidationResult {
  issues: Issue[];
  byFund: Record<string, Issue[]>;
  errors: number;
  warnings: number;
  infos: number;
  score: number;
}

function issue(
  id: string,
  severity: IssueSeverity,
  title: string,
  detail: string,
  extra: Partial<Issue> = {},
): Issue {
  return { id, severity, title, detail, tab: "validation", ...extra };
}

function duplicateGroups(transactions: Transaction[]): Map<string, Transaction[]> {
  const groups = new Map<string, Transaction[]>();
  for (const tx of transactions) {
    if (tx.status !== "confirmed" || (tx.type !== "buy" && tx.type !== "sell")) continue;
    if (!tx.shares) continue;
    const key = [tx.fundCode, tx.tradeDate, tx.type, tx.amount.toFixed(2), tx.shares.toFixed(2)].join("|");
    const group = groups.get(key) ?? [];
    group.push(tx);
    groups.set(key, group);
  }
  return groups;
}

export function bookIssues(book: FundBook, basis: FlowBasis = "trade"): Issue[] {
  const issues: Issue[] = [];
  const code = book.code;
  const latest = latestValuationAtOrBefore(book);
  const pending = book.transactions.filter((tx) => tx.status === "pending");
  const failed = book.transactions.filter((tx) => tx.status === "failed");
  const cancelled = book.transactions.filter((tx) => tx.status === "cancelled");
  const nonCash = book.transactions.filter((tx) => tx.type === "corporate_action");
  const skips = book.transactions.filter((tx) => tx.type === "skip");
  const postValuation = latest
    ? book.transactions.filter((tx) => isConfirmedCashFlow(tx) && flowDate(tx, basis, book.fund) > latest.date)
    : [];

  if (!latest) {
    issues.push(
      issue(
        `no-valuation-${code}`,
        "warning",
        `${book.fund.shortName} 缺少估值`,
        "没有市值快照，无法计算该基金的 XIRR 和收益；请在「估值快照」里更新一次市值。",
        { fundCode: code, tab: "snapshots", actionLabel: "更新估值" },
      ),
    );
  }

  if (pending.length > 0) {
    issues.push(
      issue(
        `pending-${code}`,
        "info",
        `${pending.length} 笔在途交易`,
        `合计 ${formatCurrency(pending.reduce((sum, tx) => sum + Math.abs(cashFlowAmount(tx)), 0))} 尚未确认，不计入 XIRR。`,
        { fundCode: code, tab: "ledger", actionLabel: "查看在途" },
      ),
    );
  }

  if (postValuation.length > 0 && latest) {
    const amount = postValuation.reduce((sum, tx) => sum + Math.abs(cashFlowAmount(tx)), 0);
    issues.push(
      issue(
        `post-valuation-${code}`,
        "warning",
        `${postValuation.length} 笔交易晚于最近估值`,
        `估值截至 ${formatDate(latest.date)}，之后还有 ${formatCurrency(amount)} 的已确认交易未计入；更新市值后再看 XIRR。`,
        { fundCode: code, tab: "snapshots", actionLabel: "更新估值" },
      ),
    );
  }

  if (failed.length > 0) {
    issues.push(
      issue(
        `failed-${code}`,
        "info",
        `${failed.length} 笔失败交易`,
        "已保留在账本中供追溯，但不计入现金流；不会把失败申购算成本金。",
        { fundCode: code, tab: "ledger", actionLabel: "查看失败单" },
      ),
    );
  }

  if (cancelled.length > 0) {
    issues.push(
      issue(
        `cancelled-${code}`,
        "info",
        `${cancelled.length} 笔已撤单交易`,
        "已保留并排除在 XIRR 之外。",
        { fundCode: code, tab: "ledger" },
      ),
    );
  }

  if (nonCash.length > 0) {
    issues.push(
      issue(
        `non-cash-${code}`,
        "info",
        `${nonCash.length} 笔非现金事件`,
        "例如修改分红方式、0.00 元红利，不是现金流入，不计入收益。",
        { fundCode: code, tab: "ledger" },
      ),
    );
  }

  if (skips.length > 0) {
    issues.push(
      issue(
        `skips-${code}`,
        "info",
        `${skips.length} 次定投跳过`,
        "保留留痕但不计入现金流；可用于「计划 vs 实投」，不假装这笔钱投出去了。",
        { fundCode: code, tab: "plan" },
      ),
    );
  }

  const missingShares = book.transactions.filter(
    (tx) => tx.status === "confirmed" && (tx.type === "buy" || tx.type === "sell") && !tx.shares,
  );
  if (missingShares.length > 0) {
    issues.push(
      issue(
        `missing-shares-${code}`,
        "warning",
        `${missingShares.length} 笔缺少确认份额`,
        "不影响 XIRR，但单位成本、隐含净值和回撤无法计算；可补录或从确认单补齐。",
        {
          fundCode: code,
          transactionId: missingShares[0].id,
          tab: "ledger",
          actionLabel: "核对这一笔",
        },
      ),
    );
  }

  if (latest?.shares) {
    const shares = cumulativeShares(book, latest.date);
    const tolerance = Math.max(0.05, shares * 0.005);
    if (Math.abs(latest.shares - shares) > tolerance) {
      issues.push(
        issue(
          `valuation-shares-${code}`,
          "warning",
          `${book.fund.shortName} 估值份额对不上`,
          `估值日 ${formatDate(latest.date)} 记录份额 ${latest.shares.toFixed(2)}，按流水累计 ${shares.toFixed(2)}，差额 ${(latest.shares - shares).toFixed(2)} 份。`,
          { fundCode: code, tab: "snapshots" },
        ),
      );
    }
  }

  const valuationDates = new Map<string, number>();
  for (const valuation of book.valuations) {
    valuationDates.set(valuation.date, (valuationDates.get(valuation.date) ?? 0) + 1);
  }
  for (const [date, count] of valuationDates) {
    if (count > 1) {
      issues.push(
        issue(
          `duplicate-valuation-${code}-${date}`,
          "warning",
          `${formatDate(date)} 有 ${count} 个估值`,
          "同一天应只有一条估值；请删除或合并重复快照，避免期末市值取错。",
          { fundCode: code, tab: "snapshots" },
        ),
      );
    }
  }

  for (const tx of book.transactions) {
    const expectedCode = book.fund.fundCode ?? code;
    if (tx.fundCode !== expectedCode && tx.fundCode !== code) {
      issues.push(
        issue(
          `unknown-fund-${tx.id}`,
          "error",
          `交易归属异常 ${tx.fundCode}`,
          `该笔交易在 ${code} 的账本里，却指向另一只基金，无法归集。`,
          { fundCode: code, transactionId: tx.id, tab: "ledger" },
        ),
      );
    }
    if (tx.status !== "confirmed" || !tx.shares || !tx.nav) continue;
    if (
      tx.type !== "buy" &&
      tx.type !== "sell" &&
      tx.type !== "conversion_in" &&
      tx.type !== "conversion_out"
    ) {
      continue;
    }
    const isBuy = tx.type === "buy" || tx.type === "conversion_in";
    const expected = isBuy ? tx.shares * tx.nav + tx.fee : tx.shares * tx.nav - tx.fee;
    const tolerance = Math.max(0.02, tx.amount * 0.005);
    if (Math.abs(tx.amount - expected) > tolerance) {
      issues.push(
        issue(
          `amount-mismatch-${tx.id}`,
          "warning",
          `金额与份额×净值不一致 · ${formatDate(transactionAnchor(tx))}`,
          `记录金额 ${formatCurrency(tx.amount)}，按份额/净值推算 ${formatCurrency(expected)}，差额 ${formatCurrency(tx.amount - expected)}。可能是费用、舍入或净值日期不同。`,
          { fundCode: code, transactionId: tx.id, tab: "ledger", actionLabel: "核对这一笔" },
        ),
      );
    }
  }

  for (const tx of book.transactions) {
    if (tx.confirmDate && tx.tradeDate && tx.confirmDate < tx.tradeDate) {
      issues.push(
        issue(
          `date-order-${tx.id}`,
          "error",
          `确认日早于申购日 · ${formatDate(tx.tradeDate)}`,
          `申购日 ${formatDate(tx.tradeDate)}，确认日 ${formatDate(tx.confirmDate)}，日期链异常。`,
          { fundCode: code, transactionId: tx.id, tab: "ledger", actionLabel: "核对日期" },
        ),
      );
    }
    if (tx.availableDate && tx.confirmDate && tx.availableDate < tx.confirmDate) {
      issues.push(
        issue(
          `available-order-${tx.id}`,
          "warning",
          `可查看日早于确认日 · ${formatDate(transactionAnchor(tx))}`,
          `确认日 ${formatDate(tx.confirmDate)}，可查看日 ${formatDate(tx.availableDate)}，请核对。`,
          { fundCode: code, transactionId: tx.id, tab: "ledger" },
        ),
      );
    }
    if (transactionAnchor(tx) > todayISO()) {
      issues.push(
        issue(
          `future-${tx.id}`,
          "warning",
          `交易日期在未来 · ${formatDate(transactionAnchor(tx))}`,
          "未来日期通常是年份或日期录入错误。",
          { fundCode: code, transactionId: tx.id, tab: "ledger" },
        ),
      );
    }
    if (tx.type === "buy" && tx.status === "confirmed" && tx.amount <= 0) {
      issues.push(
        issue(
          `nonpositive-${tx.id}`,
          "error",
          "买入金额必须大于 0",
          "金额一律填正数，现金流方向由类型决定。",
          { fundCode: code, transactionId: tx.id, tab: "ledger" },
        ),
      );
    }
    if (tx.currency !== "CNY") {
      issues.push(
        issue(
          `currency-${tx.id}`,
          "info",
          `外币交易 ${tx.currency}`,
          "当前版本按原币记录，尚未折算为人民币，组合 XIRR 可能不完整。",
          { fundCode: code, transactionId: tx.id, tab: "ledger" },
        ),
      );
    }
  }

  for (const group of duplicateGroups(book.transactions).values()) {
    if (group.length > 1) {
      issues.push(
        issue(
          `duplicate-${group[0].id}`,
          "info",
          `同日同额同份额 ${group.length} 笔`,
          `${formatDate(group[0].tradeDate)} 有 ${group.length} 笔金额和份额相同的记录；如果确实分批买入可忽略，否则请核对是否重复。`,
          { fundCode: code, transactionId: group[0].id, tab: "ledger", actionLabel: "核对流水" },
        ),
      );
    }
  }

  return issues;
}

export function portfolioIssues(portfolio: Portfolio): Issue[] {
  const issues: Issue[] = [];
  const cutoff = portfolioCutoff(portfolio);

  const conversionCase = portfolio.cleaningCases.find((item) => item.kind === "conversion");
  if (conversionCase) {
    issues.push(
      issue(
        "conversion-case",
        "info",
        "存在基金内部转换",
        "转换转入/转出属于内部资金搬移，组合层不产生外部现金流；基金层按转入/转出分别记账。真实演示快照保持 Excel 的买入记法，不重记。",
        { tab: "ledger", actionLabel: "定位转换流水" },
      ),
    );
  }

  for (const link of portfolio.conversionLinks) {
    if (link.status !== "unmatched") continue;
    issues.push(
      issue(
        `conversion-unmatched-${link.id}`,
        "warning",
        "转换对未匹配",
        link.note ??
          `金额 ${formatCurrency(link.amount)} 的转换只有一侧，请核对转出/转入日期与金额。`,
        { fundCode: link.outFundCode || link.inFundCode, tab: "ledger" },
      ),
    );
  }

  const aliases = new Map<string, string[]>();
  for (const book of portfolio.funds) {
    for (const alias of [book.code, ...book.fund.aliases]) {
      const key = alias.trim();
      if (!key) continue;
      const owners = aliases.get(key) ?? [];
      owners.push(book.code);
      aliases.set(key, owners);
    }
  }
  for (const [alias, owners] of aliases) {
    const unique = [...new Set(owners)];
    if (unique.length > 1) {
      issues.push(
        issue(
          `alias-conflict-${alias}`,
          "error",
          `基金别名冲突 ${alias}`,
          `同一代码/别名被 ${unique.join("、")} 同时使用，导入时无法自动分账。`,
          { tab: "sources" },
        ),
      );
    }
  }

  for (const book of portfolio.funds) {
    if (book.fund.currency === "CNY") continue;
    issues.push(
      issue(
        `foreign-fund-${book.code}`,
        "warning",
        `${book.fund.shortName} 是 ${book.fund.currency} 计价`,
        "P0 只支持人民币，不做汇率折算；该基金不参与组合 XIRR，金额仍按原币保留。",
        { fundCode: book.code, tab: "sources" },
      ),
    );
  }

  const staleDays = diffDays(cutoff, portfolio.asOfDate);
  if (staleDays > 7) {
    issues.push(
      issue(
        "stale-valuation",
        "warning",
        `估值已 ${staleDays} 天未更新`,
        `最近共同估值日 ${formatDate(cutoff)}，数据截至 ${formatDate(portfolio.asOfDate)}。建议更新市值后再看 XIRR。`,
        { tab: "snapshots", actionLabel: "更新估值" },
      ),
    );
  }

  return issues;
}

export function toValidationResult(issues: Issue[], funds: FundBook[]): ValidationResult {
  const byFund: Record<string, Issue[]> = Object.fromEntries(
    funds.map((book) => [book.code, []]),
  );
  for (const item of issues) {
    if (!item.fundCode) continue;
    (byFund[item.fundCode] ??= []).push(item);
  }
  const errors = issues.filter((item) => item.severity === "error").length;
  const warnings = issues.filter((item) => item.severity === "warning").length;
  const infos = issues.filter((item) => item.severity === "info").length;
  const score = Math.max(0, Math.min(100, 100 - errors * 15 - warnings * 5 - infos));
  return { issues, byFund, errors, warnings, infos, score };
}

export function validateFundBook(book: FundBook, basis: FlowBasis = "trade"): ValidationResult {
  return toValidationResult(bookIssues(book, basis), [book]);
}

export function validatePortfolio(portfolio: Portfolio, basis: FlowBasis = "trade"): ValidationResult {
  const issues = [
    ...portfolio.funds.flatMap((book) => bookIssues(book, basis)),
    ...portfolioIssues(portfolio),
  ];
  return toValidationResult(issues, portfolio.funds);
}

export function issueSeverityLabel(severity: IssueSeverity): string {
  if (severity === "error") return "需修正";
  if (severity === "warning") return "需核对";
  return "提示";
}

export function fundStatusOf(book: FundBook): {
  tone: "ok" | "pending" | "stale" | "issue" | "missing";
  label: string;
} {
  const latest = latestValuationDate(book);
  const issues = bookIssues(book);
  if (!latest) return { tone: "missing", label: "待估值" };
  if (issues.some((item) => item.severity === "error")) return { tone: "issue", label: "有问题" };
  if (book.transactions.some((tx) => tx.status === "pending")) {
    return { tone: "pending", label: "有待确认" };
  }
  if (diffDays(latest, todayISO()) > 7) return { tone: "stale", label: "估值滞后" };
  return { tone: "ok", label: "正常" };
}

export function bookAsOfDate(book: FundBook): string {
  return bookAsOf(book);
}
