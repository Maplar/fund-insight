import { diffDays, maxDate } from "./date";
import { flowDateInfo, transactionAnchor } from "./dateTruth";
import { xirr, type CashFlow } from "./xirr";
import type {
  DateBasis,
  FundBook,
  FundMaster,
  SourceLevel,
  Transaction,
  TxStatus,
  TxType,
  Valuation,
} from "./types";

const CASH_FLOW_TYPES: TxType[] = ["buy", "sell", "dividend", "conversion_in", "conversion_out"];
const EXTERNAL_CASH_FLOW_TYPES: TxType[] = ["buy", "sell", "dividend"];
const BUY_TYPES: TxType[] = ["buy", "conversion_in"];
const SELL_TYPES: TxType[] = ["sell", "conversion_out"];

export type FlowBasis = DateBasis;

export interface FundMetrics {
  code: string;
  fund: FundMaster;
  cutoff: string | null;
  netInvested: number;
  dividends: number;
  marketValue: number;
  pnl: number;
  simpleReturn: number | null;
  xirr: number | null;
  xirrReason: string | null;
  shares: number;
  unitCost: number | null;
  impliedNav: number | null;
  maxDrawdown: number | null;
  transactionCount: number;
  valuationCount: number;
  lastValuationDate: string | null;
  firstFlowDate: string | null;
  holdingDays: number | null;
  shortTerm: boolean;
  pendingAmount: number;
  pendingCount: number;
  postValuationAmount: number;
  postValuationCount: number;
  hasValuation: boolean;
  hasOpenPosition: boolean;
}

export interface ChartPoint {
  date: string;
  marketValue: number;
  netInvested: number;
  pnl: number;
  nav: number | null;
  drawdown: number | null;
  shares: number;
  unitCost: number | null;
}

export interface FundCashFlowRow {
  key: string;
  date: string;
  type: TxType | "terminal";
  label: string;
  amount: number;
  signedCashFlow: number;
  fee: number;
  shares?: number;
  nav?: number;
  tradeDate?: string;
  confirmDate?: string;
  inferredDate: boolean;
  status: TxStatus | "valuation";
  sourceLevel: SourceLevel;
  transaction?: Transaction;
  valuation?: Valuation;
}

export interface FundXirrExplanation {
  cutoff: string | null;
  terminalValue: number;
  terminalDate: string | null;
  flows: CashFlow[];
  rows: FundCashFlowRow[];
  firstFlowDate: string | null;
  holdingDays: number | null;
  shortTerm: boolean;
  expression: string;
  method: string;
  result: number | null;
  reason: string | null;
  simulatedLag: boolean;
  basis: FlowBasis;
}

export function isCashFlowType(type: TxType): boolean {
  return CASH_FLOW_TYPES.includes(type);
}

export function isExternalCashFlowType(type: TxType): boolean {
  return EXTERNAL_CASH_FLOW_TYPES.includes(type);
}

export function isConfirmedCashFlow(tx: Transaction): boolean {
  return tx.status === "confirmed" && isCashFlowType(tx.type) && tx.amount > 0;
}

export function flowDate(tx: Transaction, basis: FlowBasis, fund: FundMaster): string {
  return flowDateInfo(tx, basis, fund).date;
}

export function cashFlowAmount(tx: Transaction): number {
  return BUY_TYPES.includes(tx.type) ? -tx.amount : tx.amount;
}

export function latestValuationAtOrBefore(book: FundBook, cutoff?: string): Valuation | undefined {
  return book.valuations
    .filter((valuation) => !cutoff || valuation.date <= cutoff)
    .sort((a, b) => a.date.localeCompare(b.date))
    .at(-1);
}

export function latestValuationDate(book: FundBook): string | null {
  return latestValuationAtOrBefore(book)?.date ?? null;
}

export function fundFirstBuyDate(book: FundBook): string | null {
  const dates = book.transactions
    .filter((tx) => tx.status === "confirmed" && (tx.type === "buy" || tx.type === "conversion_in"))
    .map(transactionAnchor)
    .filter(Boolean)
    .sort();
  return dates[0] ?? null;
}

export function bookAsOf(book: FundBook): string {
  const valuationDate = latestValuationDate(book);
  if (valuationDate) return valuationDate;
  const dates = book.transactions.map(transactionAnchor).filter(Boolean);
  return dates.length > 0 ? maxDate(dates) : "1970-01-01";
}

export function hasValuation(book: FundBook): boolean {
  return book.valuations.length > 0;
}

export function cumulativeShares(book: FundBook, cutoff?: string): number {
  return book.transactions.reduce((sum, tx) => {
    if (tx.status !== "confirmed") return sum;
    if (cutoff && flowDate(tx, "trade", book.fund) > cutoff) return sum;
    if (BUY_TYPES.includes(tx.type) && tx.shares) return sum + tx.shares;
    if (SELL_TYPES.includes(tx.type) && tx.shares) return sum - tx.shares;
    return sum;
  }, 0);
}

const OFFSET_TOLERANCE = 0.011;

export interface OffsetPair {
  date: string;
  buyId: string;
  sellId: string;
}

export interface FundOffsetInfo {
  ids: Set<string>;
  pairs: OffsetPair[];
  wash: boolean;
}

export function settledValue(tx: Transaction): number {
  if (tx.amount > 0) return tx.amount;
  return (tx.shares ?? 0) * (tx.nav ?? 0);
}

const pairCache = new WeakMap<Transaction[], { ids: Set<string>; pairs: OffsetPair[] }>();

function sameDayPairs(transactions: Transaction[]): { ids: Set<string>; pairs: OffsetPair[] } {
  const cached = pairCache.get(transactions);
  if (cached) return cached;
  const ids = new Set<string>();
  const pairs: OffsetPair[] = [];
  const byDate = new Map<string, Transaction[]>();
  for (const tx of transactions) {
    if (tx.status !== "confirmed") continue;
    if (tx.type !== "buy" && tx.type !== "sell") continue;
    if (settledValue(tx) <= 0) continue;
    const date = transactionAnchor(tx);
    if (!date) continue;
    const list = byDate.get(date) ?? [];
    list.push(tx);
    byDate.set(date, list);
  }
  for (const [date, list] of byDate) {
    const buys = list.filter((tx) => tx.type === "buy").sort((a, b) => a.id.localeCompare(b.id));
    const sells = list.filter((tx) => tx.type === "sell").sort((a, b) => a.id.localeCompare(b.id));
    const used = new Set<string>();
    for (const sell of sells) {
      const buy = buys.find(
        (candidate) =>
          !used.has(candidate.id) &&
          Math.abs(settledValue(candidate) - settledValue(sell)) <= OFFSET_TOLERANCE,
      );
      if (!buy) continue;
      used.add(buy.id);
      ids.add(buy.id);
      ids.add(sell.id);
      pairs.push({ date, buyId: buy.id, sellId: sell.id });
    }
  }
  const result = { ids, pairs };
  pairCache.set(transactions, result);
  return result;
}

function isWashFund(book: FundBook): boolean {
  let hasFlow = false;
  for (const tx of book.transactions) {
    if (tx.status === "confirmed" && (tx.type === "buy" || tx.type === "sell")) {
      hasFlow = true;
      break;
    }
  }
  if (!hasFlow) return false;
  const valuation = latestValuationAtOrBefore(book);
  if (valuation && valuation.marketValue > OFFSET_TOLERANCE) return false;
  const shares = valuation?.shares ?? cumulativeShares(book);
  return Math.abs(shares) <= 0.02;
}

export function offsetInfoForFund(book: FundBook): FundOffsetInfo {
  const pairs = sameDayPairs(book.transactions);
  const wash = isWashFund(book);
  const ids = wash ? new Set([...pairs.ids, ...washIdsForFund(book)]) : new Set(pairs.ids);
  return { ids, pairs: pairs.pairs, wash };
}

export function hasOpenPosition(book: FundBook): boolean {
  return !isWashFund(book);
}

function washIdsForFund(book: FundBook): Set<string> {
  return new Set(
    book.transactions
      .filter((tx) => tx.status === "confirmed" && (tx.type === "buy" || tx.type === "sell"))
      .map((tx) => tx.id),
  );
}

export function netInvestedForFund(book: FundBook, cutoff: string): number {
  const offsetIds = offsetInfoForFund(book).ids;
  return book.transactions.reduce((sum, tx) => {
    if (tx.status !== "confirmed" || !isExternalCashFlowType(tx.type)) return sum;
    if (offsetIds.has(tx.id)) return sum;
    if (flowDate(tx, "trade", book.fund) > cutoff) return sum;
    if (tx.type === "buy") return sum + tx.amount;
    if (tx.type === "sell") return sum - tx.amount;
    return sum;
  }, 0);
}

export function dividendsForFund(book: FundBook, cutoff: string): number {
  return book.transactions.reduce((sum, tx) => {
    if (tx.status !== "confirmed" || tx.type !== "dividend") return sum;
    if (flowDate(tx, "trade", book.fund) > cutoff) return sum;
    return sum + tx.amount;
  }, 0);
}

export function cashFlowsForFund(
  book: FundBook,
  basis: FlowBasis,
  cutoff = bookAsOf(book),
): CashFlow[] {
  const flows: CashFlow[] = [];
  const offsetIds = offsetInfoForFund(book).ids;
  for (const tx of book.transactions) {
    if (!isConfirmedCashFlow(tx)) continue;
    if (offsetIds.has(tx.id)) continue;
    const date = flowDate(tx, basis, book.fund);
    if (date > cutoff) continue;
    flows.push({ date, amount: cashFlowAmount(tx) });
  }
  const valuation = latestValuationAtOrBefore(book, cutoff);
  if (valuation) flows.push({ date: valuation.date, amount: valuation.marketValue });
  return flows;
}

export function xirrUnavailableReason(flows: CashFlow[]): string | null {
  if (flows.length < 2) return "现金流不足：至少需要一笔买入和一笔期末市值";
  if (!flows.some((flow) => flow.amount < 0)) return "没有负现金流，无法计算年化收益率";
  if (!flows.some((flow) => flow.amount > 0)) return "缺少期末市值，XIRR 不可算";
  if (xirr(flows) !== null) return null;
  return "现金流集中在同一天或无法收敛，未能求出年化收益率";
}

export function buildDrawdownSeries(book: FundBook, cutoff?: string): ChartPoint[] {
  const valuations = book.valuations
    .filter((valuation) => !cutoff || valuation.date <= cutoff)
    .sort((a, b) => a.date.localeCompare(b.date));
  let peak: number | null = null;
  return valuations.map((valuation) => {
    const shares = valuation.shares ?? cumulativeShares(book, valuation.date);
    const nav = valuation.nav ?? (shares > 0 ? valuation.marketValue / shares : null);
    if (nav !== null) peak = peak === null ? nav : Math.max(peak, nav);
    const drawdown = nav !== null && peak !== null && peak > 0 ? nav / peak - 1 : null;
    const netInvested = netInvestedForFund(book, valuation.date);
    return {
      date: valuation.date,
      marketValue: valuation.marketValue,
      netInvested,
      pnl: valuation.marketValue - netInvested,
      nav,
      drawdown,
      shares,
      unitCost: shares > 0 ? netInvested / shares : null,
    };
  });
}

export function maxDrawdownForFund(book: FundBook, cutoff?: string): number | null {
  const values = buildDrawdownSeries(book, cutoff)
    .map((point) => point.drawdown)
    .filter((value): value is number => value !== null);
  return values.length > 0 ? Math.min(...values) : null;
}

export function computeFundMetrics(
  book: FundBook,
  basis: FlowBasis = "trade",
  cutoffOverride?: string,
): FundMetrics {
  const cutoff = cutoffOverride ?? bookAsOf(book);
  const valuation = latestValuationAtOrBefore(book, cutoff);
  const shares = valuation?.shares ?? cumulativeShares(book, cutoff);
  const netInvested = netInvestedForFund(book, cutoff);
  const dividends = dividendsForFund(book, cutoff);
  const marketValue = valuation?.marketValue ?? 0;
  const pnl = marketValue + dividends - netInvested;
  const simpleReturn = netInvested > 0 ? pnl / netInvested : null;
  const unitCost = shares > 0 ? netInvested / shares : null;
  const impliedNav = shares > 0 ? marketValue / shares : null;
  const flows = cashFlowsForFund(book, basis, cutoff);
  const cashFlows = flows.filter((flow) => flow.amount < 0);
  const firstFlowDate = cashFlows[0]?.date ?? null;
  const holdingDays = firstFlowDate ? diffDays(firstFlowDate, cutoff) : null;
  const offsetIds = offsetInfoForFund(book).ids;
  const confirmedInRange = book.transactions.filter((tx) => {
    if (!isConfirmedCashFlow(tx) || offsetIds.has(tx.id)) return false;
    return flowDate(tx, basis, book.fund) <= cutoff;
  });
  const pending = book.transactions.filter((tx) => tx.status === "pending" && BUY_TYPES.includes(tx.type));
  const postValuation = book.transactions.filter(
    (tx) => isConfirmedCashFlow(tx) && !offsetIds.has(tx.id) && flowDate(tx, basis, book.fund) > cutoff,
  );
  const xirrRate = xirr(flows);

  return {
    code: book.code,
    fund: book.fund,
    cutoff: valuation ? cutoff : null,
    netInvested,
    dividends,
    marketValue,
    pnl,
    simpleReturn,
    xirr: xirrRate,
    xirrReason: xirrRate === null ? xirrUnavailableReason(flows) : null,
    shares,
    unitCost,
    impliedNav,
    maxDrawdown: maxDrawdownForFund(book, cutoff),
    transactionCount: confirmedInRange.length,
    valuationCount: book.valuations.filter((valuationItem) => valuationItem.date <= cutoff).length,
    lastValuationDate: valuation?.date ?? null,
    firstFlowDate,
    holdingDays,
    shortTerm: holdingDays !== null && holdingDays < 365,
    pendingAmount: pending.reduce((sum, tx) => sum + tx.amount, 0),
    pendingCount: pending.length,
    postValuationAmount: postValuation.reduce((sum, tx) => sum + Math.abs(cashFlowAmount(tx)), 0),
    postValuationCount: postValuation.length,
    hasValuation: Boolean(valuation),
    hasOpenPosition: !isWashFund(book),
  };
}

export interface FundTimelinePoint {
  date: string;
  marketValue: number | null;
  netInvested: number;
  nav: number | null;
  drawdown: number | null;
  shares: number;
  unitCost: number | null;
  fees: number;
  dividends: number;
}

export function buildFundTimeline(book: FundBook): FundTimelinePoint[] {
  const offsetIds = offsetInfoForFund(book).ids;
  const events = book.transactions
    .filter((tx) => tx.status === "confirmed" && !offsetIds.has(tx.id))
    .map((tx) => ({ date: transactionAnchor(tx), tx }))
    .filter((event) => Boolean(event.date))
    .sort((a, b) => a.date.localeCompare(b.date));
  const valuationByDate = new Map(book.valuations.map((valuation) => [valuation.date, valuation]));
  const drawdownByDate = new Map(buildDrawdownSeries(book).map((chartPoint) => [chartPoint.date, chartPoint.drawdown]));
  const dates = [...new Set([...events.map((event) => event.date), ...book.valuations.map((valuation) => valuation.date)])].sort();
  let txShares = 0;
  let netInvested = 0;
  let fees = 0;
  let dividends = 0;
  let shareOffset = 0;
  let index = 0;
  return dates.map((date) => {
    while (index < events.length && events[index].date <= date) {
      const tx = events[index].tx;
      fees += tx.fee ?? 0;
      if (tx.type === "buy") {
        txShares += tx.shares ?? 0;
        netInvested += tx.amount;
      } else if (tx.type === "sell") {
        txShares -= tx.shares ?? 0;
        netInvested -= tx.amount;
      } else if (tx.type === "conversion_in") {
        txShares += tx.shares ?? 0;
      } else if (tx.type === "conversion_out") {
        txShares -= tx.shares ?? 0;
      } else if (tx.type === "dividend") {
        dividends += tx.amount;
      }
      index += 1;
    }
    const valuation = valuationByDate.get(date);
    if (valuation?.shares !== undefined) shareOffset = valuation.shares - txShares;
    const shares = txShares + shareOffset;
    const nav = valuation ? valuation.nav ?? (valuation.shares ? valuation.marketValue / valuation.shares : null) : null;
    return {
      date,
      marketValue: valuation ? valuation.marketValue : null,
      netInvested,
      nav,
      drawdown: drawdownByDate.get(date) ?? null,
      shares,
      unitCost: shares > 0 ? netInvested / shares : null,
      fees,
      dividends,
    };
  });
}

export function buildFundChart(book: FundBook, cutoff?: string): ChartPoint[] {
  return buildDrawdownSeries(book, cutoff);
}

const TYPE_LABELS: Record<TxType, string> = {
  buy: "买入",
  sell: "卖出",
  dividend: "分红",
  conversion_in: "转换转入",
  conversion_out: "转换转出",
  corporate_action: "非现金",
  skip: "跳过",
  valuation: "估值",
};

export function buildFundCashFlowRows(
  book: FundBook,
  basis: FlowBasis,
  cutoff = bookAsOf(book),
): FundCashFlowRow[] {
  const rows: FundCashFlowRow[] = [];
  const offsetIds = offsetInfoForFund(book).ids;
  for (const tx of book.transactions) {
    if (!isConfirmedCashFlow(tx)) continue;
    if (offsetIds.has(tx.id)) continue;
    const info = flowDateInfo(tx, basis, book.fund);
    if (info.date > cutoff) continue;
    rows.push({
      key: tx.id,
      date: info.date,
      type: tx.type,
      label: TYPE_LABELS[tx.type],
      amount: tx.amount,
      signedCashFlow: cashFlowAmount(tx),
      fee: tx.fee,
      shares: tx.shares,
      nav: tx.nav,
      tradeDate: tx.dateTruth?.tradeDate ?? tx.tradeDate,
      confirmDate: tx.dateTruth?.confirmDate ?? tx.confirmDate,
      inferredDate: info.inferred,
      status: tx.status,
      sourceLevel: tx.sourceLevel,
      transaction: tx,
    });
  }
  rows.sort((a, b) => a.date.localeCompare(b.date) || a.key.localeCompare(b.key));
  const valuation = latestValuationAtOrBefore(book, cutoff);
  if (valuation) {
    rows.push({
      key: valuation.id,
      date: valuation.date,
      type: "terminal",
      label: "期末市值",
      amount: valuation.marketValue,
      signedCashFlow: valuation.marketValue,
      fee: 0,
      shares: valuation.shares,
      nav: valuation.nav,
      inferredDate: false,
      status: "valuation",
      sourceLevel: valuation.source,
      valuation,
    });
  }
  return rows;
}

export interface RollingXirrPoint {
  date: string;
  marketValue: number;
  xirr: number | null;
}

export function buildRollingXirr(
  book: FundBook,
  basis: FlowBasis = "trade",
): RollingXirrPoint[] {
  return [...book.valuations]
    .sort((a, b) => a.date.localeCompare(b.date))
    .map((valuation) => ({
      date: valuation.date,
      marketValue: valuation.marketValue,
      xirr: xirr(cashFlowsForFund(book, basis, valuation.date)),
    }));
}

export function explainFundXirr(
  book: FundBook,
  basis: FlowBasis = "trade",
  cutoffOverride?: string,
): FundXirrExplanation {
  const cutoff = cutoffOverride ?? bookAsOf(book);
  const rows = buildFundCashFlowRows(book, basis, cutoff);
  const flows = cashFlowsForFund(book, basis, cutoff);
  const terminalValuation = latestValuationAtOrBefore(book, cutoff);
  const negativeFlows = flows.filter((flow) => flow.amount < 0);
  const firstFlowDate = negativeFlows[0]?.date ?? null;
  const holdingDays = firstFlowDate ? diffDays(firstFlowDate, cutoff) : null;
  const result = xirr(flows);
  const simulated = book.transactions.some((tx) => {
    if (!isConfirmedCashFlow(tx)) return false;
    return flowDateInfo(tx, basis, book.fund).inferred;
  });

  return {
    cutoff,
    terminalValue: terminalValuation?.marketValue ?? 0,
    terminalDate: terminalValuation?.date ?? null,
    flows,
    rows,
    firstFlowDate,
    holdingDays,
    shortTerm: holdingDays !== null && holdingDays < 365,
    expression: "Σ CFᵢ / (1 + r)^(daysᵢ / 365) = 0",
    method: "Newton-Raphson，失败时改用区间二分搜索",
    result,
    reason: result === null ? xirrUnavailableReason(flows) : null,
    simulatedLag: simulated,
    basis,
  };
}
