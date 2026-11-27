import { createUserLedger } from "@/src/domain/portfolio";
import type { Portfolio } from "@/src/domain/types";
import type { PortfolioRepository } from "./types";

function adoptLegacyLedger(ledger: Portfolio): Portfolio {
  return {
    ...structuredClone(ledger),
    source: "user",
    ledgerId: "user",
    meta: {
      ...ledger.meta,
      id: "user",
      name: "我的大账本",
      sourceLabel: "用户大账本",
      masked: false,
    },
  };
}

export async function migrateToUserLedger(repository: PortfolioRepository): Promise<Portfolio> {
  const existing = await repository.getPortfolio("user");
  if (existing) return existing;

  const imported = await repository.getPortfolio("imported");
  const legacy = imported ?? (await repository.getPortfolio("blank"));
  const ledger = legacy ? adoptLegacyLedger(legacy) : createUserLedger();
  await repository.savePortfolio(ledger);
  return ledger;
}
