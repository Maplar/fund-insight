import type { FundMaster, Portfolio, Transaction, Valuation } from "@/src/domain/types";
import type { ImportCommitPlan } from "./types";
import type { UserLedgerService } from "./userLedgerService";

export interface ManualTransactionEntry {
  mode: "transaction";
  fundCode: string;
  transaction: Transaction;
  newFund?: FundMaster;
}

export interface ManualValuationEntry {
  mode: "valuation";
  fundCode: string;
  valuation: Omit<Valuation, "fundCode"> & { fundCode?: string };
  newFund?: FundMaster;
}

export type ManualEntryInput = ManualTransactionEntry | ManualValuationEntry;

export function buildManualEntryPlan(entry: ManualEntryInput): ImportCommitPlan {
  if (entry.newFund && entry.newFund.code !== entry.fundCode) {
    throw new Error("新建基金代码与录入目标不一致");
  }

  const transactions: Transaction[] =
    entry.mode === "transaction"
      ? [
          {
            ...entry.transaction,
            fundCode: entry.fundCode,
            sourceLevel: "manual",
            batchId: undefined,
          },
        ]
      : [];
  const valuations =
    entry.mode === "valuation"
      ? [
          {
            ...entry.valuation,
            fundCode: entry.fundCode,
            source: "manual" as const,
            batchId: undefined,
          },
        ]
      : [];

  return {
    kind: "manual",
    fileName: "手动录入",
    newFunds: entry.newFund ? [entry.newFund] : [],
    updates: [
      {
        code: entry.fundCode,
        transactions,
        valuations,
      },
    ],
    skipped: 0,
    duplicates: 0,
    errors: 0,
  };
}

export class ManualEntryService {
  constructor(private readonly ledger: UserLedgerService) {}

  async save(entry: ManualEntryInput): Promise<Portfolio> {
    const { portfolio } = await this.ledger.commitImport(buildManualEntryPlan(entry));
    return portfolio;
  }
}

export function createManualEntryService(ledger: UserLedgerService): ManualEntryService {
  return new ManualEntryService(ledger);
}
