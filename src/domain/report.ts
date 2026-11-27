import { addDays, diffDays, minDate, todayISO } from "./date";
import { formatDate } from "./format";
import { compositionFromFlags, flowIsInferred, type BasisComposition } from "./dateTruth";
import {
  cashFlowAmount,
  computeFundMetrics,
  cumulativeShares,
  dividendsForFund,
  flowDate,
  isConfirmedCashFlow,
  isExternalCashFlowType,
  latestValuationAtOrBefore,
  netInvestedForFund,
  offsetInfoForFund,
  type FlowBasis,
} from "./fund";
import { maturityOf, type Maturity } from "./maturity";
import { buildDateBasisComparison, buildFundBasisRow, cashFlowsForPortfolio } from "./portfolio";
import { analyzeRhythm, rhythmSegmentForMonth } from "./rhythm";
import { xirr } from "./xirr";
import type {
  DateBasis,
  FundBook,
  MonthJudgment,
  Portfolio,
  RhythmRecord,
  RhythmSegment,
} from "./types";

export type ReportPeriodKind = "month" | "quarter" | "year" | "custom";

export interface ReportPeriod {
  kind: ReportPeriodKind;
  from: string;
  to: string;
  label: string;
}

export interface ReportSegmentGroup {
  segment: RhythmSegment;
  judgments: MonthJudgment[];
}

export interface ReportExecution {
  planned: number;
  invested: number;
  skipped: number;
  madeUp: number;
  paused: number;
  judgments: MonthJudgment[];
  segments: ReportSegmentGroup[];
  rhythmChanged: boolean;
  changeNote: string | null;
  streakStart: number;
  streakEnd: number;
}

export interface ReportMonthly {
  month: string;
  total: number;
}

export interface ReportFund {
  code: string;
  name: string;
  shortName: string;
  color: string;
  currency: string;
  execution: ReportExecution;
  rhythmChanged: boolean;
  rhythmChangeNote: string | null;
  sharesStart: number;
  sharesEnd: number;
  sharesChange: number;
  periodBuyAmount: number;
  periodSellAmount: number;
  periodNetInvested: number;
  lifetimeNetInvested: number;
  periodDividends: number;
  monthly: ReportMonthly[];
  hasValuation: boolean;
  valuationCutoff: string;
  valuationDate: string | null;
  valuationDeferredDate: string | null;
  valuationStaleDays: number | null;
  stale: boolean;
  marketValue: number | null;
  pnl: number | null;
  absoluteReturn: number | null;
  xirr: number | null;
  xirrReason: string | null;
  unitCost: number | null;
  impliedNav: number | null;
  valuationShares: number | null;
  postValuationCount: number;
  postValuationAmount: number;
  maturity: Maturity;
  firstBuyDate: string | null;
  pendingCount: number;
  mode: "monthly" | "none" | "auto-debit";
  basis: DateBasis;
  realPct: number;
  inferredPct: number;
}

export interface ReportQuality {
  primaryBasis: DateBasis;
  realPct: number;
  inferredPct: number;
  periodFlowCount: number;
  delta: number | null;
  dataCutoff: string;
  valuationAsOf: string | null;
  valuationStaleDays: number | null;
  stale: boolean;
  staleLabel: string;
  missingValuationFundCodes: string[];
  pendingCount: number;
  pendingAmount: number;
  postValuationCount: number;
  postValuationAmount: number;
}

export interface ReportSummary {
  planned: number;
  invested: number;
  skipped: number;
  madeUp: number;
  paused: number;
  periodBuyAmount: number;
  periodSellAmount: number;
  periodNetInvested: number;
  lifetimeNetInvested: number;
  valuedNetInvested: number;
  periodDividends: number;
  sharesStart: number;
  sharesEnd: number;
  sharesChange: number;
  marketValue: number;
  pnl: number;
  absoluteReturn: number | null;
  xirr: number | null;
  xirrReason: string | null;
  maturity: Maturity;
  pendingCount: number;
  missingValuationCount: number;
  streakStart: number | null;
  streakEnd: number | null;
}

export interface PeriodReport {
  period: ReportPeriod;
  generatedAt: string;
  dataCutoff: string;
  funds: ReportFund[];
  summary: ReportSummary;
  quality: ReportQuality;
  empty: boolean;
  emptyMessage: string;
}

const pad = (value: number) => String(value).padStart(2, "0");

function monthOf(date: string): string {
  return date.slice(0, 7);
}

function monthEnd(month: string): string {
  const [year, monthNumber] = month.split("-").map(Number);
  const lastDay = new Date(Date.UTC(year, monthNumber, 0)).getUTCDate();
  return `${month}-${pad(lastDay)}`;
}

function validDate(value: string | undefined | null): value is string {
  if (!value || !/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const [year, month, day] = value.split("-").map(Number);
  const date = new Date(Date.UTC(year, month - 1, day));
  return date.getUTCFullYear() === year && date.getUTCMonth() === month - 1 && date.getUTCDate() === day;
}

export function resolveReportPeriod(
  kind: ReportPeriodKind,
  today: string,
  customFrom?: string,
  customTo?: string,
): ReportPeriod {
  if (!validDate(today)) throw new Error("报告日期无效");
  const year = Number(today.slice(0, 4));
  const monthNumber = Number(today.slice(5, 7));

  if (kind === "month") {
    const month = `${year}-${pad(monthNumber)}`;
    return { kind, from: `${month}-01`, to: monthEnd(month), label: `${year}年${monthNumber}月` };
  }
  if (kind === "quarter") {
    const quarter = Math.floor((monthNumber - 1) / 3) + 1;
    const firstMonth = (quarter - 1) * 3 + 1;
    const lastMonth = firstMonth + 2;
    return {
      kind,
      from: `${year}-${pad(firstMonth)}-01`,
      to: monthEnd(`${year}-${pad(lastMonth)}`),
      label: `${year}年Q${quarter}`,
    };
  }
  if (kind === "year") {
    return { kind, from: `${year}-01-01`, to: `${year}-12-31`, label: `${year}年` };
  }
  if (!validDate(customFrom) || !validDate(customTo) || customFrom > customTo) {
    throw new Error("报告区间无效");
  }
  return { kind: "custom", from: customFrom, to: customTo, label: `${customFrom} 至 ${customTo}` };
}

function firstBuyDate(book: FundBook, asOf: string): string | null {
  const dates = book.transactions
    .filter((tx) => tx.status === "confirmed" && (tx.type === "buy" || tx.type === "conversion_in"))
    .map((tx) => tx.dateTruth?.anchor ?? tx.tradeDate ?? "")
    .filter((date) => Boolean(date) && date <= asOf)
    .sort();
  return dates[0] ?? null;
}

function periodExternalNet(book: FundBook, from: string, to: string): number {
  const before = addDays(from, -1);
  return netInvestedForFund(book, to) - netInvestedForFund(book, before);
}

function periodDividends(book: FundBook, from: string, to: string): number {
  const before = addDays(from, -1);
  return dividendsForFund(book, to) - dividendsForFund(book, before);
}

function periodFlowAmounts(book: FundBook, from: string, to: string): { buy: number; sell: number } {
  let buy = 0;
  let sell = 0;
  const offsetIds = offsetInfoForFund(book).ids;
  for (const tx of book.transactions) {
    if (!isConfirmedCashFlow(tx) || offsetIds.has(tx.id)) continue;
    const date = tx.dateTruth?.anchor ?? tx.tradeDate ?? "";
    if (date < from || date > to) continue;
    if (tx.type === "buy" || tx.type === "conversion_in") buy += tx.amount;
    if (tx.type === "sell" || tx.type === "conversion_out") sell += tx.amount;
  }
  return { buy, sell };
}

function monthlyInPeriod(book: FundBook, period: ReportPeriod, effectiveTo: string): ReportMonthly[] {
  if (effectiveTo < period.from) return [];
  const fromMonth = monthOf(period.from);
  const toMonth = monthOf(effectiveTo);
  const totals = new Map<string, number>();
  let current = fromMonth;
  while (current <= toMonth) {
    totals.set(current, 0);
    const [year, monthNumber] = current.split("-").map(Number);
    const date = new Date(Date.UTC(year, monthNumber, 1));
    current = `${date.getUTCFullYear()}-${pad(date.getUTCMonth() + 1)}`;
  }
  const offsetIds = offsetInfoForFund(book).ids;
  for (const tx of book.transactions) {
    if (tx.status !== "confirmed" || (tx.type !== "buy" && tx.type !== "conversion_in")) continue;
    if (offsetIds.has(tx.id)) continue;
    const date = tx.dateTruth?.anchor ?? tx.tradeDate ?? "";
    if (date < period.from || date > effectiveTo) continue;
    const month = monthOf(date);
    totals.set(month, (totals.get(month) ?? 0) + tx.amount);
  }
  return [...totals.entries()].map(([month, total]) => ({ month, total }));
}

function buildExecution(
  book: FundBook,
  record: RhythmRecord | undefined,
  period: ReportPeriod,
  effectiveTo: string,
): { execution: ReportExecution; analysis: ReturnType<typeof analyzeRhythm> } {
  const executionAsOf = effectiveTo === period.to && period.to === monthEnd(monthOf(period.to))
    ? addDays(period.to, 1)
    : effectiveTo;
  const analysis = analyzeRhythm(book, executionAsOf, record);
  const judgments = analysis.months.filter(
    (judgment) => judgment.month >= monthOf(period.from) && judgment.month <= monthOf(period.to),
  );
  const groups = new Map<string, ReportSegmentGroup>();
  for (const judgment of judgments) {
    const segment = rhythmSegmentForMonth(analysis.segments, judgment.month);
    if (!segment) continue;
    const group = groups.get(segment.id) ?? { segment, judgments: [] };
    group.judgments.push(judgment);
    groups.set(segment.id, group);
  }
  const startDay = addDays(period.from, -1);
  const streakStart = startDay >= (firstBuyDate(book, period.to) ?? "9999-12-31")
    ? analyzeRhythm(book, startDay, record).stats.current
    : 0;
  const count = (statuses: MonthJudgment["status"][]) =>
    judgments.filter((judgment) => statuses.includes(judgment.status)).length;
  return {
    analysis,
    execution: {
      planned: judgments.filter((judgment) => judgment.status !== "no-data").length,
      invested: count(["executed", "reduced", "extra", "made-up"]),
      skipped: count(["skipped"]),
      madeUp: count(["made-up"]),
      paused: count(["paused"]),
      judgments,
      segments: [...groups.values()],
      rhythmChanged: groups.size > 1,
      changeNote: groups.size > 1 ? "期间发生节奏变更，按月历分段呈现" : null,
      streakStart,
      streakEnd: analysis.stats.current,
    },
  };
}

function buildFundReport(
  book: FundBook,
  record: RhythmRecord | undefined,
  period: ReportPeriod,
  effectiveTo: string,
  valuationCutoff: string,
  today: string,
): ReportFund {
  const { execution, analysis } = buildExecution(book, record, period, effectiveTo);
  const row = buildFundBasisRow(book, effectiveTo);
  const basis = row.primaryBasis;
  const valuation = latestValuationAtOrBefore(book, valuationCutoff);
  const laterValuation = latestValuationAtOrBefore(book, effectiveTo);
  const metricCutoff = valuation?.date ?? effectiveTo;
  const metrics = computeFundMetrics(book, basis, metricCutoff);
  const flows = periodFlowAmounts(book, period.from, effectiveTo);
  const valuationStaleDays = valuation ? diffDays(valuation.date, today) : null;
  const firstBuy = firstBuyDate(book, effectiveTo);
  const composition = basis === "trade" ? row.tradeComposition : row.confirmComposition;
  const hasValuation = Boolean(valuation);
  const postValuation = valuation
    ? book.transactions.filter((tx) => {
        if (!isConfirmedCashFlow(tx)) return false;
        const date = flowDate(tx, basis, book.fund);
        return date > valuation.date && date <= period.to;
      })
    : [];
  return {
    code: book.code,
    name: book.fund.name,
    shortName: book.fund.shortName,
    color: book.fund.color,
    currency: book.fund.currency,
    execution,
    rhythmChanged: execution.rhythmChanged,
    rhythmChangeNote: execution.changeNote,
    sharesStart: cumulativeShares(book, addDays(period.from, -1)),
    sharesEnd: cumulativeShares(book, effectiveTo),
    sharesChange: cumulativeShares(book, effectiveTo) - cumulativeShares(book, addDays(period.from, -1)),
    periodBuyAmount: flows.buy,
    periodSellAmount: flows.sell,
    periodNetInvested: periodExternalNet(book, period.from, effectiveTo),
    lifetimeNetInvested: metrics.netInvested,
    periodDividends: periodDividends(book, period.from, effectiveTo),
    monthly: monthlyInPeriod(book, period, effectiveTo),
    hasValuation,
    valuationCutoff,
    valuationDate: valuation?.date ?? null,
    valuationDeferredDate: valuation ? null : laterValuation?.date ?? null,
    valuationStaleDays,
    stale: valuationStaleDays !== null && valuationStaleDays >= 30,
    marketValue: hasValuation ? metrics.marketValue : null,
    pnl: hasValuation ? metrics.pnl : null,
    absoluteReturn: hasValuation ? metrics.simpleReturn : null,
    xirr: hasValuation ? metrics.xirr : null,
    xirrReason: hasValuation ? metrics.xirrReason : laterValuation ? "待估值：期末估值晚于共同截止" : "待估值：没有期末市值",
    unitCost: metrics.unitCost,
    impliedNav: hasValuation ? metrics.impliedNav : null,
    valuationShares: hasValuation ? metrics.shares : null,
    postValuationCount: postValuation.length,
    postValuationAmount: postValuation.reduce((sum, tx) => sum + Math.abs(cashFlowAmount(tx)), 0),
    maturity: maturityOf(firstBuy, effectiveTo),
    firstBuyDate: firstBuy,
    pendingCount: book.transactions.filter((tx) => tx.status === "pending").length,
    mode: analysis.mode,
    basis,
    realPct: composition.realPct,
    inferredPct: composition.inferredPct,
  };
}

function periodComposition(
  portfolio: Portfolio,
  basis: FlowBasis,
  from: string,
  to: string,
): BasisComposition {
  const flags: boolean[] = [];
  for (const book of portfolio.funds) {
    if (book.fund.currency !== "CNY") continue;
    for (const tx of book.transactions) {
      if (!isConfirmedCashFlow(tx) || !isExternalCashFlowType(tx.type)) continue;
      const date = tx.dateTruth?.anchor ?? tx.tradeDate ?? "";
      if (date < from || date > to) continue;
      flags.push(flowIsInferred(tx, basis, book.fund));
    }
  }
  return compositionFromFlags(flags);
}

function portfolioCutoffAt(portfolio: Portfolio, to: string): string {
  const dates = portfolio.funds
    .filter((book) => book.fund.currency === "CNY")
    .map((book) => latestValuationAtOrBefore(book, to)?.date)
    .filter((date): date is string => Boolean(date));
  return dates.length > 0 ? minDate(dates) : to;
}

function periodHasTrades(portfolio: Portfolio, period: ReportPeriod): boolean {
  return portfolio.funds.some((book) =>
    book.transactions.some((tx) => {
      if (tx.status !== "confirmed" || !isConfirmedCashFlow(tx)) return false;
      const date = tx.dateTruth?.anchor ?? tx.tradeDate ?? "";
      return date >= period.from && date <= period.to;
    }),
  );
}

export function computeReport(
  portfolio: Portfolio,
  rhythms: RhythmRecord[],
  period: ReportPeriod,
  options: { today?: string; basis?: FlowBasis } = {},
): PeriodReport {
  const today = options.today ?? todayISO();
  const effectiveTo = period.to < portfolio.asOfDate ? period.to : portfolio.asOfDate;
  const reportCutoff = portfolioCutoffAt(portfolio, effectiveTo);
  const funds = portfolio.funds
    .filter((book) => book.fund.status === "active")
    .map((book) => buildFundReport(
      book,
      rhythms.find((record) => record.fundCode === (book.fund.fundCode ?? book.code)),
      period,
      effectiveTo,
      reportCutoff,
      today,
    ));
  const comparison = buildDateBasisComparison(portfolio);
  const primaryBasis = options.basis ?? comparison.primaryBasis;
  const flows = cashFlowsForPortfolio(portfolio, primaryBasis, reportCutoff);
  const portfolioXirr = xirr(flows);
  const valued = funds.filter((fund) => fund.hasValuation);
  const valuedNetInvested = valued.reduce((sum, fund) => sum + fund.lifetimeNetInvested, 0);
  const marketValue = valued.reduce((sum, fund) => sum + (fund.marketValue ?? 0), 0);
  const pnl = valued.reduce((sum, fund) => sum + (fund.pnl ?? 0), 0);
  const absoluteReturn = valuedNetInvested > 0 ? pnl / valuedNetInvested : null;
  const firstBuy = funds
    .map((fund) => fund.firstBuyDate)
    .filter((date): date is string => Boolean(date))
    .sort()[0] ?? null;
  const missingValuationFundCodes = funds.filter((fund) => !fund.hasValuation).map((fund) => fund.code);
  const monthly = funds.filter((fund) => fund.mode === "monthly" || fund.mode === "auto-debit");
  const pending = portfolio.funds.flatMap((book) => book.transactions.filter((tx) => tx.status === "pending"));
  const valuationAsOf = valued.length > 0 ? reportCutoff : null;
  const valuationStaleDays = valuationAsOf ? diffDays(valuationAsOf, today) : null;
  const periodTruth = periodComposition(portfolio, primaryBasis, period.from, effectiveTo);
  const quality: ReportQuality = {
    primaryBasis,
    realPct: periodTruth.realPct,
    inferredPct: periodTruth.inferredPct,
    periodFlowCount: periodTruth.total,
    delta: comparison.portfolioRow.delta,
    dataCutoff: portfolio.asOfDate,
    valuationAsOf,
    valuationStaleDays,
    stale: valuationStaleDays !== null && valuationStaleDays >= 30,
    staleLabel: valuationAsOf ? `估值截至 ${formatDate(valuationAsOf)}` : "待估值",
    missingValuationFundCodes,
    pendingCount: pending.length,
    pendingAmount: pending.reduce((sum, tx) => sum + tx.amount, 0),
    postValuationCount: funds.reduce((sum, fund) => sum + fund.postValuationCount, 0),
    postValuationAmount: funds.reduce((sum, fund) => sum + fund.postValuationAmount, 0),
  };
  const empty = !periodHasTrades(portfolio, period);
  const weakest = monthly.reduce<(typeof monthly)[number] | null>(
    (current, fund) => (!current || fund.execution.streakEnd < current.execution.streakEnd ? fund : current),
    null,
  );
  const summary: ReportSummary = {
    planned: funds.reduce((sum, fund) => sum + fund.execution.planned, 0),
    invested: funds.reduce((sum, fund) => sum + fund.execution.invested, 0),
    skipped: funds.reduce((sum, fund) => sum + fund.execution.skipped, 0),
    madeUp: funds.reduce((sum, fund) => sum + fund.execution.madeUp, 0),
    paused: funds.reduce((sum, fund) => sum + fund.execution.paused, 0),
    periodBuyAmount: funds.reduce((sum, fund) => sum + fund.periodBuyAmount, 0),
    periodSellAmount: funds.reduce((sum, fund) => sum + fund.periodSellAmount, 0),
    periodNetInvested: funds.reduce((sum, fund) => sum + fund.periodNetInvested, 0),
    lifetimeNetInvested: funds.reduce((sum, fund) => sum + fund.lifetimeNetInvested, 0),
    valuedNetInvested,
    periodDividends: funds.reduce((sum, fund) => sum + fund.periodDividends, 0),
    sharesStart: funds.reduce((sum, fund) => sum + fund.sharesStart, 0),
    sharesEnd: funds.reduce((sum, fund) => sum + fund.sharesEnd, 0),
    sharesChange: funds.reduce((sum, fund) => sum + fund.sharesChange, 0),
    marketValue,
    pnl,
    absoluteReturn,
    xirr: portfolioXirr,
    xirrReason: portfolioXirr === null
      ? "组合至少需要一笔买入、一笔正现金流和所有基金的最新估值"
      : null,
    maturity: maturityOf(firstBuy, effectiveTo),
    pendingCount: pending.length,
    missingValuationCount: missingValuationFundCodes.length,
    streakStart: weakest ? weakest.execution.streakStart : null,
    streakEnd: weakest ? weakest.execution.streakEnd : null,
  };
  return {
    period,
    generatedAt: today,
    dataCutoff: portfolio.asOfDate,
    funds,
    summary,
    quality,
    empty,
    emptyMessage: "该区间无投入记录",
  };
}
