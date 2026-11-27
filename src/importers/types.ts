import type {
  Channel,
  Currency,
  DateTruth,
  FundMaster,
  ImportKind,
  IssueSeverity,
  Platform,
  PortfolioSource,
  RawDates,
  SourceLevel,
  Transaction,
  TxStatus,
  TxType,
} from "@/src/domain/types";
import type { FundMatchMethod } from "@/src/domain/matching";

export interface ParsedTransaction {
  sourceRow: number;
  fundCode: string;
  fundName: string;
  fundNameUnrecognized?: boolean;
  platform: Platform;
  channel: Channel;
  type: TxType;
  status: TxStatus;
  currency: Currency;
  amount: number;
  fee: number;
  shares?: number;
  nav?: number;
  navDate?: string;
  tradeDate?: string;
  confirmDate?: string;
  availableDate?: string;
  sourceLevel: SourceLevel;
  dateTruth?: DateTruth;
  dateBasis?: "trade" | "confirm";
  confidence?: number;
  note?: string;
  rawTypeText?: string;
  rawStatusText?: string;
  rawText?: string;
}

export interface ParsedValuation {
  fundCode: string;
  date: string;
  marketValue: number;
  shares?: number;
  nav?: number;
  source: SourceLevel;
  note?: string;
}

export interface ParsedPlan {
  fundCode: string;
  weeklyAmount: number;
  monthlyPlan: number;
  dayOfWeek: number;
  note?: string;
}

export interface ParsedFile {
  fileName: string;
  kind: ImportKind;
  transactions: ParsedTransaction[];
  valuations: ParsedValuation[];
  plans: ParsedPlan[];
  warnings: string[];
  platform?: Platform;
  sheets?: string[];
}

export interface DraftIssue {
  severity: IssueSeverity;
  message: string;
}

export type DraftRowStatus = "new" | "duplicate" | "unmatched" | "error";

export interface ImportDraftRow {
  id: string;
  sourceRow: number;
  selected: boolean;
  status: DraftRowStatus;
  matchMethod: FundMatchMethod;
  fundCode: string;
  fundName: string;
  transaction: Transaction;
  duplicateOf?: string;
  duplicateKind?: "existing" | "batch";
  duplicateDecision?: "keep" | "skip";
  dateMerge?: { transactionId: string; dateTruth: DateTruth; rawDates: RawDates };
  issues: DraftIssue[];
}

export interface ImportDraftValuation extends ParsedValuation {
  id: string;
  selected: boolean;
  duplicate: boolean;
  issues: DraftIssue[];
}

export interface ImportDraftFundGroup {
  code: string;
  name: string;
  isNew: boolean;
  confirmed: boolean;
  master: FundMaster;
  rows: ImportDraftRow[];
  valuations: ImportDraftValuation[];
}

export interface ImportDraftSummary {
  rows: number;
  newRows: number;
  duplicates: number;
  unmatched: number;
  newFunds: number;
  errors: number;
  fundsAffected: number;
  valuations: number;
}

export interface ImportDraft {
  id: string;
  source: PortfolioSource;
  kind: ImportKind;
  files: string[];
  createdAt: string;
  platform?: Platform;
  availableFunds: FundMaster[];
  groups: ImportDraftFundGroup[];
  unmatched: ImportDraftRow[];
  plans: ParsedPlan[];
  warnings: string[];
  summary: ImportDraftSummary;
}

export interface BuildDraftOptions {
  id?: string;
  createdAt?: string;
}
