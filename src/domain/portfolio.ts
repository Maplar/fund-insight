import { diffDays, minDate } from "./date";
import {
  basisComposition,
  compositionFromFlags,
  confirmationLag,
  flowDateInfo,
  flowIsInferred,
  primaryBasis,
  transactionAnchor,
  type BasisComposition,
} from "./dateTruth";
import {
  bookAsOf,
  cashFlowAmount,
  cashFlowsForFund,
  computeFundMetrics,
  flowDate,
  hasValuation,
  isConfirmedCashFlow,
  isExternalCashFlowType,
  latestValuationAtOrBefore,
  latestValuationDate,
  netInvestedForFund,
  offsetInfoForFund,
  type ChartPoint,
  type FlowBasis,
  type FundMetrics,
} from "./fund";
import { maturityOf, type Maturity } from "./maturity";
import { xirr, type CashFlow } from "./xirr";
import type { CalendarPrecision, DateBasis, FundBook, Portfolio, Transaction, TxType } from "./types";

export interface PortfolioMetrics {
  asOfDate: string;
  latestValuationTotal: number;
  totalNetInvested: number;
  totalDividends: number;
  totalMarketValue: number;
  totalPnl: number;
  totalReturn: number | null;
  xirr: number | null;
  xirrReason: string | null;
  fundMetrics: FundMetrics[];
  pendingAmount: number;
  pendingCount: number;
  postValuationAmount: number;
  postValuationCount: number;
  transactionCount: number;
  valuationCount: number;
  lastValuationDate: string | null;
  missingValuationFundCodes: string[];
  foreignFundCodes: string[];
}

export interface DateBasisRow {
  key: string;
  label: string;
  tradeRate: number | null;
  confirmRate: number | null;
  delta: number | null;
  tradeComposition: BasisComposition;
  confirmComposition: BasisComposition;
  primaryBasis: DateBasis;
  calendarPrecision: CalendarPrecision;
  assumedLag: boolean;
}

export interface DateBasisComparison {
  rows: DateBasisRow[];
  portfolioRow: DateBasisRow;
  tradeComposition: BasisComposition;
  confirmComposition: BasisComposition;
  primaryBasis: DateBasis;
  abnormal: boolean;
  calendarPrecision: CalendarPrecision;
  assumedLagFundCodes: string[];
}

export interface MonthlyInvestment {
  month: string;
  total: number;
  byFund: Record<string, number>;
}

export function createUserLedger(asOfDate = new Date().toISOString().slice(0, 10)): Portfolio {
  return {
    meta: {
      id: "user",
      name: "我的大账本",
      subtitle: "基金账本 + 统一可视化账本",
      sourceLabel: "用户大账本",
      masked: false,
      asOfDate,
      description: "正常使用只有这一本大账本；数据只保存在本机浏览器。",
      disclaimer: "仅为个人记账与收益计算，不构成投资建议。",
    },
    source: "user",
    ledgerId: "user",
    funds: [],
    conversionLinks: [],
    cleaningCases: [],
    asOfDate,
    valuationCutoff: asOfDate,
  };
}

export function createBlankPortfolio(asOfDate = new Date().toISOString().slice(0, 10)): Portfolio {
  return {
    meta: {
      id: "blank",
      name: "空白体验账本",
      subtitle: "从 0 开始：建基金 → 录流水 → 更新估值",
      sourceLabel: "可录入",
      masked: false,
      asOfDate,
      description: "空白体验账本只保存在本机浏览器，不与真实账本或合成示例混用。",
      disclaimer: "仅为个人记账与收益计算，不构成投资建议。",
    },
    source: "blank",
    funds: [],
    conversionLinks: [],
    cleaningCases: [],
    asOfDate,
    valuationCutoff: asOfDate,
  };
}

export function portfolioCutoff(portfolio: Portfolio): string {
  const dates = portfolio.funds
    .filter(hasValuation)
    .map((book) => latestValuationDate(book))
    .filter((date): date is string => Boolean(date));
  if (dates.length === 0) return portfolio.asOfDate;
  return minDate(dates);
}

export function eligibleFundCodes(portfolio: Portfolio): string[] {
  return portfolio.funds.filter(hasValuation).map((book) => book.code);
}

export function latestValuationTotal(portfolio: Portfolio): number {
  return portfolio.funds.reduce((sum, book) => {
    if (book.fund.currency !== "CNY") return sum;
    const valuation = latestValuationAtOrBefore(book);
    return sum + (valuation?.marketValue ?? 0);
  }, 0);
}

export function cashFlowsForPortfolio(
  portfolio: Portfolio,
  basis: FlowBasis,
  cutoff: string,
): CashFlow[] {
  const flows: CashFlow[] = [];
  for (const book of portfolio.funds) {
    if (book.fund.currency !== "CNY") continue;
    if (!latestValuationAtOrBefore(book, cutoff)) continue;
    const offsetIds = offsetInfoForFund(book).ids;
    for (const tx of book.transactions) {
      if (tx.currency !== "CNY") continue;
      if (!isConfirmedCashFlow(tx) || !isExternalCashFlowType(tx.type)) continue;
      if (offsetIds.has(tx.id)) continue;
      const date = flowDate(tx, basis, book.fund);
      if (date > cutoff) continue;
      flows.push({ date, amount: cashFlowAmount(tx) });
    }
  }
  for (const book of portfolio.funds) {
    if (book.fund.currency !== "CNY") continue;
    const valuation = latestValuationAtOrBefore(book, cutoff);
    if (valuation) flows.push({ date: valuation.date, amount: valuation.marketValue });
  }
  return flows;
}

export function computePortfolioMetrics(
  portfolio: Portfolio,
  basis: FlowBasis = "trade",
): PortfolioMetrics {
  const cutoff = portfolioCutoff(portfolio);
  const fundMetrics = portfolio.funds.map((book) => computeFundMetrics(book, basis, cutoff));
  const included = fundMetrics.filter((item) => item.fund.currency === "CNY" && item.hasValuation);
  const totalNetInvested = included.reduce((sum, item) => sum + item.netInvested, 0);
  const totalDividends = included.reduce((sum, item) => sum + item.dividends, 0);
  const totalMarketValue = included.reduce((sum, item) => sum + item.marketValue, 0);
  const totalPnl = totalMarketValue + totalDividends - totalNetInvested;
  const totalReturn = totalNetInvested > 0 ? totalPnl / totalNetInvested : null;
  const transactions = portfolio.funds.flatMap((book) => book.transactions);
  const pending = transactions.filter((tx) => tx.status === "pending" && tx.type === "buy");
  const postValuation = portfolio.funds.flatMap((book) =>
    book.transactions.filter(
      (tx) => isConfirmedCashFlow(tx) && flowDate(tx, basis, book.fund) > cutoff,
    ),
  );
  const flows = cashFlowsForPortfolio(portfolio, basis, cutoff);
  const xirrRate = xirr(flows);

  return {
    asOfDate: cutoff,
    latestValuationTotal: latestValuationTotal(portfolio),
    totalNetInvested,
    totalDividends,
    totalMarketValue,
    totalPnl,
    totalReturn,
    xirr: xirrRate,
    xirrReason:
      xirrRate === null
        ? fundMetrics.some((item) => !item.hasValuation) || flows.length < 2
          ? "组合至少需要一笔买入、一笔正现金流和所有基金的最新估值"
          : "组合现金流无法收敛出年化收益率"
        : null,
    fundMetrics,
    pendingAmount: pending.reduce((sum, tx) => sum + tx.amount, 0),
    pendingCount: pending.length,
    postValuationAmount: postValuation.reduce((sum, tx) => sum + Math.abs(cashFlowAmount(tx)), 0),
    postValuationCount: postValuation.length,
    transactionCount: transactions.filter((tx) => isConfirmedCashFlow(tx)).length,
    valuationCount: portfolio.funds.reduce(
      (sum, book) => sum + book.valuations.filter((valuation) => valuation.date <= cutoff).length,
      0,
    ),
    lastValuationDate: cutoff,
    missingValuationFundCodes: portfolio.funds.filter((book) => !hasValuation(book)).map((book) => book.code),
    foreignFundCodes: portfolio.funds.filter((book) => book.fund.currency !== "CNY").map((book) => book.code),
  };
}

export function buildPortfolioChart(portfolio: Portfolio, cutoff = portfolioCutoff(portfolio)): ChartPoint[] {
  const valued = portfolio.funds.filter((book) => book.fund.currency === "CNY" && hasValuation(book));
  const dates = [
    ...new Set(
      valued
        .flatMap((book) => book.valuations)
        .filter((valuation) => valuation.date <= cutoff)
        .map((valuation) => valuation.date),
    ),
  ].sort();
  if (dates.length === 0) return [];

  return dates.map((date) => {
    const marketValue = valued.reduce((sum, book) => {
      const valuation = latestValuationAtOrBefore(book, date);
      return sum + (valuation?.marketValue ?? 0);
    }, 0);
    const netInvested = valued.reduce(
      (sum, book) => sum + netInvestedForFund(book, date),
      0,
    );
    return {
      date,
      marketValue,
      netInvested,
      pnl: marketValue - netInvested,
      nav: null,
      drawdown: null,
      shares: 0,
      unitCost: null,
    };
  });
}

export function buildMonthlyInvestments(
  portfolio: Portfolio,
  cutoff = portfolioCutoff(portfolio),
): MonthlyInvestment[] {
  const months = new Map<string, MonthlyInvestment>();
  for (const book of portfolio.funds) {
    for (const tx of book.transactions) {
      if (tx.status !== "confirmed" || tx.type !== "buy") continue;
      const anchor = transactionAnchor(tx);
      if (!anchor || anchor > cutoff) continue;
      const month = anchor.slice(0, 7);
      const entry = months.get(month) ?? { month, total: 0, byFund: {} };
      entry.byFund[book.code] = (entry.byFund[book.code] ?? 0) + tx.amount;
      entry.total += tx.amount;
      months.set(month, entry);
    }
  }
  return [...months.values()].sort((a, b) => a.month.localeCompare(b.month));
}

function bookCalendarPrecision(book: FundBook): CalendarPrecision {
  for (const tx of book.transactions) {
    if (!isConfirmedCashFlow(tx)) continue;
    for (const basis of ["trade", "confirm"] as const) {
      const info = flowDateInfo(tx, basis, book.fund);
      if (info.inferred && info.calendarPrecision === "weekend-only") return "weekend-only";
    }
  }
  return "exact";
}

function portfolioComposition(
  portfolio: Portfolio,
  basis: FlowBasis,
  cutoff: string,
): BasisComposition {
  const flags: boolean[] = [];
  for (const book of portfolio.funds) {
    if (book.fund.currency !== "CNY" || !latestValuationAtOrBefore(book, cutoff)) continue;
    for (const tx of book.transactions) {
      if (tx.currency !== "CNY") continue;
      if (!isConfirmedCashFlow(tx) || !isExternalCashFlowType(tx.type)) continue;
      if (flowDate(tx, basis, book.fund) > cutoff) continue;
      flags.push(flowIsInferred(tx, basis, book.fund));
    }
  }
  return compositionFromFlags(flags);
}

function comparisonRow(
  key: string,
  label: string,
  tradeRate: number | null,
  confirmRate: number | null,
  tradeComposition: BasisComposition,
  confirmComposition: BasisComposition,
  calendarPrecision: CalendarPrecision,
  assumedLag: boolean,
): DateBasisRow {
  return {
    key,
    label,
    tradeRate,
    confirmRate,
    delta: tradeRate !== null && confirmRate !== null ? confirmRate - tradeRate : null,
    tradeComposition,
    confirmComposition,
    primaryBasis: primaryBasis(tradeComposition, confirmComposition),
    calendarPrecision,
    assumedLag,
  };
}

export function buildFundBasisRow(book: FundBook, cutoff = bookAsOf(book)): DateBasisRow {
  const tradeComposition = basisComposition(book, "trade", cutoff);
  const confirmComposition = basisComposition(book, "confirm", cutoff);
  const assumedLag = confirmationLag(book.fund).assumed && book.transactions.some(
    (tx) => isConfirmedCashFlow(tx) && flowIsInferred(tx, "confirm", book.fund) &&
      flowDate(tx, "confirm", book.fund) <= cutoff,
  );
  return comparisonRow(
    book.code,
    book.fund.shortName,
    xirr(cashFlowsForFund(book, "trade", cutoff)),
    xirr(cashFlowsForFund(book, "confirm", cutoff)),
    tradeComposition,
    confirmComposition,
    bookCalendarPrecision(book),
    assumedLag,
  );
}

export function buildDateBasisComparison(portfolio: Portfolio): DateBasisComparison {
  const cutoff = portfolioCutoff(portfolio);
  const rows: DateBasisRow[] = portfolio.funds.map((book) => buildFundBasisRow(book, cutoff));
  const tradeComposition = portfolioComposition(portfolio, "trade", cutoff);
  const confirmComposition = portfolioComposition(portfolio, "confirm", cutoff);
  const portfolioRow = comparisonRow(
    "portfolio",
    "组合",
    xirr(cashFlowsForPortfolio(portfolio, "trade", cutoff)),
    xirr(cashFlowsForPortfolio(portfolio, "confirm", cutoff)),
    tradeComposition,
    confirmComposition,
    rows.some((row) => row.calendarPrecision === "weekend-only") ? "weekend-only" : "exact",
    rows.some((row) => row.assumedLag),
  );
  return {
    rows,
    portfolioRow,
    tradeComposition,
    confirmComposition,
    primaryBasis: portfolioRow.primaryBasis,
    abnormal: portfolioRow.delta !== null && Math.abs(portfolioRow.delta) > 0.01,
    calendarPrecision: portfolioRow.calendarPrecision,
    assumedLagFundCodes: rows.filter((row) => row.assumedLag).map((row) => row.key),
  };
}

export function pendingTransactions(portfolio: Portfolio): Transaction[] {
  return portfolio.funds
    .flatMap((book) => book.transactions)
    .filter((tx) => tx.status === "pending")
    .sort((a, b) => transactionAnchor(b).localeCompare(transactionAnchor(a)));
}

export function postValuationTransactions(
  portfolio: Portfolio,
  basis: FlowBasis = "trade",
): Transaction[] {
  const cutoff = portfolioCutoff(portfolio);
  return portfolio.funds
    .flatMap((book) =>
      book.transactions
        .filter((tx) => isConfirmedCashFlow(tx) && flowDate(tx, basis, book.fund) > cutoff)
        .map((tx) => ({ tx, anchor: transactionAnchor(tx) })),
    )
    .sort((a, b) => b.anchor.localeCompare(a.anchor))
    .map((item) => item.tx);
}

export function snapshotRows(portfolio: Portfolio, fundCode?: string) {
  return portfolio.funds
    .filter((book) => !fundCode || book.code === fundCode)
    .flatMap((book) => book.valuations)
    .sort((a, b) => b.date.localeCompare(a.date) || a.fundCode.localeCompare(b.fundCode));
}

export function latestTransactions(portfolio: Portfolio, limit = 8): Transaction[] {
  return portfolio.funds
    .flatMap((book) => book.transactions)
    .filter((tx) => tx.type !== "valuation")
    .sort((a, b) => transactionAnchor(b).localeCompare(transactionAnchor(a)) || b.id.localeCompare(a.id))
    .slice(0, limit);
}

export function fundBook(portfolio: Portfolio, code: string): FundBook | undefined {
  return portfolio.funds.find((book) => book.code === code);
}

export function portfolioFirstBuyDate(portfolio: Portfolio): string | null {
  const dates = portfolio.funds
    .flatMap((book) => book.transactions)
    .filter((tx) => tx.status === "confirmed" && (tx.type === "buy" || tx.type === "conversion_in"))
    .map(transactionAnchor)
    .filter(Boolean)
    .sort();
  return dates[0] ?? null;
}

export function portfolioMaturity(portfolio: Portfolio, asOf = portfolio.asOfDate): Maturity {
  return maturityOf(portfolioFirstBuyDate(portfolio), asOf);
}

export function findFundByAlias(portfolio: Portfolio, value: string): FundBook | undefined {
  const wanted = value.trim();
  if (!wanted) return undefined;
  return portfolio.funds.find(
    (book) =>
      book.code === wanted ||
      book.fund.aliases.includes(wanted) ||
      book.fund.name === wanted ||
      book.fund.shortName === wanted,
  );
}

export function fundAsOf(book: FundBook): string {
  return bookAsOf(book);
}

export function transactionTypesInBook(book: FundBook): TxType[] {
  return [...new Set(book.transactions.map((tx) => tx.type))];
}

export function daysBetween(from: string, to: string): number {
  return diffDays(from, to);
}
