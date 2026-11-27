import type { PortfolioSource } from "./types";

export const USER_LEDGER_ID = "user" as const;

export const PORTFOLIO_SOURCES = ["user", "real", "demo", "blank", "imported"] as const;

export type WritableSource = Extract<PortfolioSource, "user" | "blank" | "imported">;

const SOURCE_SET: ReadonlySet<string> = new Set(PORTFOLIO_SOURCES);
const WRITABLE_SET: ReadonlySet<string> = new Set<string>(["user", "blank", "imported"]);

export function isPortfolioSource(value: unknown): value is PortfolioSource {
  return typeof value === "string" && SOURCE_SET.has(value);
}

export function normalizePortfolioSource(value: unknown): PortfolioSource {
  return isPortfolioSource(value) ? value : "real";
}

export function isWritableSource(source: PortfolioSource): source is WritableSource {
  return WRITABLE_SET.has(source);
}
