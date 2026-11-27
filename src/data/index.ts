import type { Portfolio } from "@/src/domain/types";
import realPortfolioJson from "./fixtures/real-portfolio.json";
import demoPortfolioJson from "./fixtures/long-term-portfolio.json";

export const realPortfolio = realPortfolioJson as unknown as Portfolio;
export const demoPortfolio = demoPortfolioJson as unknown as Portfolio;
export const fixturePortfolios: Record<"real" | "demo", Portfolio> = {
  real: realPortfolio,
  demo: demoPortfolio,
};

export const demoStoryMonths = (() => {
  const first = demoPortfolio.funds
    .flatMap((book) => book.transactions)
    .filter((tx) => tx.status === "confirmed" && (tx.type === "buy" || tx.type === "conversion_in"))
    .map((tx) => tx.tradeDate ?? "")
    .filter(Boolean)
    .sort()[0];
  if (!first) return 0;
  const [startYear, startMonth] = first.split("-").map(Number);
  const [endYear, endMonth] = demoPortfolio.meta.asOfDate.split("-").map(Number);
  return (endYear - startYear) * 12 + (endMonth - startMonth) + 1;
})();
