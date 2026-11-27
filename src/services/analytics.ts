import {
  buildDateBasisComparison,
  buildFundBasisRow,
  buildFundChart,
  buildMonthlyInvestments,
  buildRollingXirr,
  type RollingXirrPoint,
  buildPortfolioChart,
  computeFundMetrics,
  computePortfolioMetrics,
  explainFundXirr,
  latestTransactions,
  latestValuationTotal,
  pendingTransactions,
  portfolioCutoff,
  postValuationTransactions,
  transactionAnchor,
  validateFundBook,
  validatePortfolio,
  type ChartPoint,
  type DateBasisComparison,
  type DateBasisRow,
  type FlowBasis,
  type FundMetrics,
  type FundXirrExplanation,
  type PortfolioMetrics,
  type ValidationResult,
} from "@/src/domain";
import type { FundBook, Portfolio, Transaction, Valuation } from "@/src/domain/types";

export interface PortfolioAnalytics {
  portfolio: Portfolio;
  metrics: PortfolioMetrics;
  quality: ValidationResult;
  comparison: DateBasisComparison;
  chart: ChartPoint[];
  monthly: ReturnType<typeof buildMonthlyInvestments>;
  pending: Transaction[];
  postValuation: Transaction[];
  recent: Transaction[];
  cutoff: string;
  valuationTotal: number;
  fundByCode: Map<string, FundBook>;
}

export function buildPortfolioAnalytics(
  portfolio: Portfolio,
  basis: FlowBasis = "trade",
): PortfolioAnalytics {
  return {
    portfolio,
    metrics: computePortfolioMetrics(portfolio, basis),
    quality: validatePortfolio(portfolio, basis),
    comparison: buildDateBasisComparison(portfolio),
    chart: buildPortfolioChart(portfolio),
    monthly: buildMonthlyInvestments(portfolio),
    pending: pendingTransactions(portfolio),
    postValuation: postValuationTransactions(portfolio, basis),
    recent: latestTransactions(portfolio, 8),
    cutoff: portfolioCutoff(portfolio),
    valuationTotal: latestValuationTotal(portfolio),
    fundByCode: new Map(portfolio.funds.map((book) => [book.code, book])),
  };
}

export function buildPortfolioNavSeries(chart: ChartPoint[]): ChartPoint[] {
  let peak: number | null = null;
  return chart.map((point) => {
    const nav = point.netInvested > 0 ? point.marketValue / point.netInvested : null;
    if (nav !== null) peak = peak === null ? nav : Math.max(peak, nav);
    return {
      ...point,
      nav,
      drawdown: nav !== null && peak !== null && peak > 0 ? nav / peak - 1 : null,
    };
  });
}

export type FundBasisComparison = DateBasisRow;

export interface FundAnalytics {
  book: FundBook;
  metrics: FundMetrics;
  explanation: FundXirrExplanation;
  chart: ChartPoint[];
  quality: ValidationResult;
  basisComparison: FundBasisComparison;
  rollingXirr: RollingXirrPoint[];
  transactions: Transaction[];
  valuations: Valuation[];
}

export function buildFundAnalytics(
  book: FundBook,
  basis: FlowBasis = "trade",
): FundAnalytics {
  return {
    book,
    metrics: computeFundMetrics(book, basis),
    explanation: explainFundXirr(book, basis),
    chart: buildFundChart(book),
    quality: validateFundBook(book, basis),
    basisComparison: buildFundBasisRow(book),
    rollingXirr: buildRollingXirr(book, basis),
    transactions: book.transactions.filter((tx) => tx.type !== "valuation").sort(
      (a, b) => transactionAnchor(b).localeCompare(transactionAnchor(a)) || b.id.localeCompare(a.id),
    ),
    valuations: [...book.valuations].sort((a, b) => b.date.localeCompare(a.date)),
  };
}
