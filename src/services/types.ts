import type {
  DateTruth,
  FundMaster,
  ImportKind,
  Plan,
  Platform,
  PortfolioSource,
  RawDates,
  Transaction,
  Valuation,
} from "@/src/domain/types";

export interface ImportCommitFundUpdate {
  code: string;
  transactions: Transaction[];
  valuations: Valuation[];
  dateMerges?: { transactionId: string; dateTruth: DateTruth; rawDates: RawDates }[];
  plan?: Plan;
  masterPatch?: Partial<Pick<FundMaster, "name" | "shortName" | "aliases" | "shareClass" | "color">>;
}

export interface ImportCommitPlan {
  kind: ImportKind;
  fileName?: string;
  platform?: Platform;
  newFunds: FundMaster[];
  updates: ImportCommitFundUpdate[];
  skipped: number;
  duplicates: number;
  errors: number;
}

export interface ImportCommitResult {
  batchId: string;
  transactionCount: number;
  valuationCount: number;
  newFundCodes: string[];
}

export interface MutationOptions {
  reason?: string;
  label?: string;
}

export type SourceChangeHandler = (source: PortfolioSource, portfolio: import("@/src/domain/types").Portfolio) => void;
