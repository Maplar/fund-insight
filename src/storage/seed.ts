import { demoPortfolio, realPortfolio } from "@/src/data";
import { isLegacyPortfolio, migrateLegacyPortfolio } from "@/src/data/legacy";
import type { Portfolio } from "@/src/domain/types";
import type { PortfolioRepository } from "./types";

export const LEGACY_STORAGE_KEY = "fund-insight-store";

const APPLE_COLORS: Record<string, string> = {
  "#3F5B8A": "#0071E3",
  "#A66A1F": "#FF9500",
  "#7A4468": "#BF5AF2",
};

export function applyIdentityColors(portfolio: Portfolio): boolean {
  let changed = false;
  for (const book of portfolio.funds) {
    const next = APPLE_COLORS[book.fund.color.toUpperCase()] ?? APPLE_COLORS[book.fund.color];
    if (next && next !== book.fund.color) {
      book.fund = { ...book.fund, color: next };
      changed = true;
    }
  }
  return changed;
}

type ReadableStorage = Pick<Storage, "getItem" | "removeItem">;

function defaultStorage(): ReadableStorage | null {
  if (typeof localStorage === "undefined") return null;
  return localStorage;
}

export function readLegacyImported(storage: ReadableStorage | null = defaultStorage()): Portfolio | null {
  if (!storage) return null;
  const raw = storage.getItem(LEGACY_STORAGE_KEY);
  if (!raw) return null;
  try {
    const parsed = JSON.parse(raw) as { state?: { imported?: unknown } };
    const imported = parsed.state?.imported;
    if (!isLegacyPortfolio(imported)) return null;
    return migrateLegacyPortfolio(imported, "imported");
  } catch {
    return null;
  }
}

export async function ensureSeeded(
  repository: PortfolioRepository,
  storage: ReadableStorage | null = defaultStorage(),
): Promise<void> {
  if (!(await repository.getPortfolio("real"))) {
    await repository.savePortfolio(structuredClone(realPortfolio));
  }
  if (!(await repository.getPortfolio("demo"))) {
    await repository.savePortfolio(structuredClone(demoPortfolio));
  }
  if (!(await repository.getPortfolio("imported"))) {
    const legacy = readLegacyImported(storage);
    if (legacy) await repository.savePortfolio(legacy);
  }
  for (const source of ["real", "demo", "imported"] as const) {
    const portfolio = await repository.getPortfolio(source);
    if (portfolio && applyIdentityColors(portfolio)) {
      await repository.savePortfolio(portfolio);
    }
  }
  storage?.removeItem(LEGACY_STORAGE_KEY);
}
