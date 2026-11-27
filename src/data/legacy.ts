import { transactionAnchor } from "@/src/domain/dateTruth";
import { FUND_COLORS, shareClassFor } from "@/src/domain/matching";
import type {
  CleaningCase,
  Currency,
  FundMaster,
  Plan,
  Platform,
  Portfolio,
  PortfolioSource,
  SourceLevel,
  Transaction,
  TxStatus,
  TxType,
  Valuation,
} from "@/src/domain/types";

interface LegacyFund {
  code: string;
  name: string;
  shortName: string;
  color?: string;
}

type LegacyTransaction = Transaction;

interface LegacyPortfolio {
  meta: Portfolio["meta"];
  funds: LegacyFund[];
  transactions: LegacyTransaction[];
  valuations: Valuation[];
  plans: Plan[];
  cleaningCases: CleaningCase[];
}

export function isLegacyPortfolio(value: unknown): value is LegacyPortfolio {
  if (!value || typeof value !== "object") return false;
  const candidate = value as Record<string, unknown>;
  return (
    Array.isArray(candidate.funds) &&
    Array.isArray(candidate.transactions) &&
    Array.isArray(candidate.valuations) &&
    typeof candidate.meta === "object"
  );
}

function platformList(transactions: Transaction[]): Platform[] {
  const platforms = [...new Set(transactions.map((tx) => tx.platform))];
  return (platforms.length > 0 ? platforms : ["手动"]) as Platform[];
}

function sourceKind(level: SourceLevel) {
  if (level === "detail" || level === "list") return "ocr" as const;
  if (level === "excel") return "excel" as const;
  return "manual" as const;
}

function sourceLabel(level: SourceLevel): string {
  if (level === "excel") return "Excel 账本";
  if (level === "statement") return "对账单";
  if (level === "detail") return "详情截图";
  if (level === "list") return "列表截图";
  return "手工记录";
}

export function migrateLegacyPortfolio(old: LegacyPortfolio, source: PortfolioSource): Portfolio {
  const transactions: Transaction[] = old.transactions.map((tx, index) => ({
    ...tx,
    currency: (tx.currency ?? "CNY") as Currency,
    type: tx.type as TxType,
    status: tx.status as TxStatus,
    note: typeof tx.note === "string" ? tx.note : undefined,
    edits: [],
    createdAt: tx.createdAt ?? tx.tradeDate,
    updatedAt: tx.updatedAt ?? tx.tradeDate,
    id: tx.id || `${source}-${tx.fundCode}-${String(index + 1).padStart(3, "0")}`,
  }));

  const books = old.funds.map((fund, fundIndex) => {
    const ownTransactions = transactions
      .filter((tx) => tx.fundCode === fund.code)
      .sort((a, b) => transactionAnchor(a).localeCompare(transactionAnchor(b)) || a.id.localeCompare(b.id));
    const ownValuations = old.valuations
      .filter((valuation) => valuation.fundCode === fund.code)
      .sort((a, b) => a.date.localeCompare(b.date));
    const master: FundMaster = {
      code: fund.code,
      name: fund.name,
      shortName: fund.shortName,
      aliases: [],
      shareClass: shareClassFor(fund.name),
      currency: "CNY",
      color: FUND_COLORS[fundIndex % FUND_COLORS.length],
      status: "active",
      platforms: platformList(ownTransactions),
      createdAt: ownTransactions[0]?.tradeDate ?? old.meta.asOfDate,
    };
    const levels = [...new Set(ownTransactions.map((tx) => tx.sourceLevel))];
    return {
      code: fund.code,
      fund: master,
      transactions: ownTransactions,
      valuations: ownValuations,
      plan: old.plans?.find((plan) => plan.fundCode === fund.code),
      cleaningCases: (old.cleaningCases ?? []).filter(
        (item) =>
          item.transaction?.fundCode === fund.code ||
          item.relatedTransactions?.some((tx) => tx.fundCode === fund.code),
      ),
      sources: levels.map((level) => ({
        id: `source-${fund.code}-${level}`,
        kind: sourceKind(level),
        label: sourceLabel(level),
        platform: ownTransactions[0]?.platform,
        addedAt: ownTransactions[0]?.tradeDate ?? old.meta.asOfDate,
      })),
      batches: [],
    };
  });

  const valuationDates = books
    .map((book) => book.valuations.at(-1)?.date)
    .filter((date): date is string => Boolean(date))
    .sort();

  return {
    meta: old.meta,
    source,
    funds: books,
    conversionLinks: [],
    cleaningCases: old.cleaningCases ?? [],
    asOfDate: old.meta.asOfDate,
    valuationCutoff: valuationDates[0] ?? old.meta.asOfDate,
  };
}
