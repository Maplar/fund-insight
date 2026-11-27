import { flowDate } from "./fund";
import type { FundBook, FundMaster, Platform, Portfolio, Transaction, Valuation } from "./types";

const SLICE_SEPARATOR = "@";

export function sliceFundCode(code: string, platform: Platform): string {
  return `${code}${SLICE_SEPARATOR}${platform}`;
}

export function isSliceCode(code: string): boolean {
  return code.includes(SLICE_SEPARATOR);
}

export function realFundCode(code: string): string {
  const index = code.indexOf(SLICE_SEPARATOR);
  return index >= 0 ? code.slice(0, index) : code;
}

export function bookPlatform(book: FundBook): Platform | null {
  if (book.fund.platform) return book.fund.platform;
  const platforms = [...new Set(book.transactions.map((tx) => tx.platform))];
  return platforms.length === 1 ? platforms[0] : null;
}

function sliceTransactions(book: FundBook): Map<Platform, Transaction[]> {
  const groups = new Map<Platform, Transaction[]>();
  for (const tx of book.transactions) {
    const list = groups.get(tx.platform) ?? [];
    list.push(tx);
    groups.set(tx.platform, list);
  }
  return groups;
}

function sharesAt(transactions: Transaction[], date: string, fund: FundMaster): number {
  return transactions.reduce((sum, tx) => {
    if (tx.status !== "confirmed") return sum;
    if (flowDate(tx, "trade", fund) > date) return sum;
    if (tx.type === "buy" || tx.type === "conversion_in") return sum + (tx.shares ?? 0);
    if (tx.type === "sell" || tx.type === "conversion_out") return sum - (tx.shares ?? 0);
    return sum;
  }, 0);
}

function allocateValuations(
  book: FundBook,
  groups: Map<Platform, Transaction[]>,
  platforms: Platform[],
): Map<Platform, Valuation[]> {
  const allocated = new Map<Platform, Valuation[]>(platforms.map((platform) => [platform, []]));
  for (const valuation of book.valuations) {
    const shares = platforms.map((platform) => Math.max(0, sharesAt(groups.get(platform) ?? [], valuation.date, book.fund)));
    const total = shares.reduce((sum, value) => sum + value, 0);
    const ratios = platforms.map((_, index) => (total > 0 ? shares[index] / total : 1 / platforms.length));
    let remainingValue = valuation.marketValue;
    let remainingShares = valuation.shares;
    platforms.forEach((platform, index) => {
      const isLast = index === platforms.length - 1;
      const marketValue = isLast ? remainingValue : Math.round(valuation.marketValue * ratios[index] * 100) / 100;
      remainingValue = Math.round((remainingValue - marketValue) * 100) / 100;
      let sliceShares: number | undefined;
      if (valuation.shares !== undefined) {
        sliceShares = isLast ? remainingShares : Math.round(valuation.shares * ratios[index] * 100) / 100;
        remainingShares = Math.round(((remainingShares ?? 0) - (sliceShares ?? 0)) * 100) / 100;
      }
      if (marketValue <= 0 && (sliceShares ?? 0) <= 0) return;
      allocated.get(platform)!.push({
        ...valuation,
        id: `${valuation.id}~${platform}`,
        platform,
        marketValue,
        shares: sliceShares,
        note: valuation.note ? `${valuation.note}（按平台份额拆分）` : "按平台份额拆分",
      });
    });
  }
  return allocated;
}

export function platformSlices(book: FundBook): FundBook[] {
  if (isSliceCode(book.code)) return [book];
  const groups = sliceTransactions(book);
  const platforms = [...groups.keys()];
  if (platforms.length === 0) {
    if (book.fund.platforms.length === 1) {
      return [
        {
          ...book,
          fund: {
            ...book.fund,
            fundCode: book.fund.fundCode ?? book.code,
            platform: book.fund.platforms[0],
          },
        },
      ];
    }
    return [book];
  }
  if (platforms.length === 1) {
    return [
      {
        ...book,
        fund: {
          ...book.fund,
          fundCode: book.fund.fundCode ?? book.code,
          platform: book.fund.platform ?? platforms[0],
        },
      },
    ];
  }
  const dates = [...new Set(book.valuations.map((valuation) => valuation.date))];
  const latestTxDate = book.transactions.map((tx) => tx.tradeDate ?? tx.confirmDate ?? "").filter(Boolean).sort().at(-1);
  if (latestTxDate) dates.push(latestTxDate);
  const negative = platforms.some((platform) =>
    dates.some((date) => sharesAt(groups.get(platform) ?? [], date, book.fund) < -0.02),
  );
  if (negative) return [{ ...book, sliceBlocked: "negative-shares" }];
  const valuations = allocateValuations(book, groups, platforms);
  return platforms.map((platform) => ({
    ...book,
    code: sliceFundCode(book.code, platform),
    fund: {
      ...book.fund,
      code: sliceFundCode(book.code, platform),
      fundCode: book.fund.fundCode ?? book.code,
      platform,
      aliases: [...new Set([...book.fund.aliases, book.code])],
    },
    transactions: groups.get(platform) ?? [],
    valuations: valuations.get(platform) ?? [],
  }));
}

export function expandPortfolioSlices(portfolio: Portfolio): Portfolio {
  return { ...portfolio, funds: portfolio.funds.flatMap((book) => platformSlices(book)) };
}
