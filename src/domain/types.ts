export type Currency = "CNY" | "USD" | "HKD";

export type Platform =
  | "招商银行"
  | "摩根资产管理"
  | "支付宝"
  | "天天基金"
  | "手动";

export type PlatformKind = "direct" | "agency";

export type TxType =
  | "buy"
  | "sell"
  | "dividend"
  | "conversion_in"
  | "conversion_out"
  | "corporate_action"
  | "skip"
  | "valuation";

export type TxStatus =
  | "confirmed"
  | "pending"
  | "failed"
  | "cancelled"
  | "non_cash";

export type SourceLevel = "excel" | "detail" | "list" | "statement" | "manual";

export type DateBasis = "trade" | "confirm";

export type FundCategory = "domestic" | "qdii" | "money" | "unknown";

export type DateTruthLevel = "L1" | "L2" | "L3";

export type DateTruthAnchorKind = "trade" | "confirm";

export type DateTruthOrigin = "document" | "user-marked" | "inferred" | "user-corrected";

export type CalendarPrecision = "exact" | "weekend-only";

export interface DateTruth {
  level: DateTruthLevel;
  anchor: string;
  anchorKind: DateTruthAnchorKind;
  origin: DateTruthOrigin;
  tradeDate?: string;
  confirmDate?: string;
  inferredFields: ("tradeDate" | "confirmDate")[];
  calendarPrecision?: CalendarPrecision;
}

export type ColumnDateRole = "trade" | "confirm" | "both";

export interface ColumnMapping {
  dateColumn: string;
  dateRole: ColumnDateRole;
  confirmColumn?: string;
  amountColumn: string;
  sharesColumn?: string;
  navColumn?: string;
  codeColumn?: string;
  nameColumn?: string;
  typeColumn?: string;
  statusColumn?: string;
  currencyColumn?: string;
  feeColumn?: string;
  noteColumn?: string;
}

export interface ColumnTemplate {
  id: string;
  name: string;
  headers: string[];
  mapping: ColumnMapping;
  createdAt: string;
  updatedAt: string;
}

export interface RawDates {
  tradeDate?: string;
  confirmDate?: string;
  availableDate?: string;
  navDate?: string;
}

export type Channel =
  | "定投"
  | "申购"
  | "赎回"
  | "转换转入"
  | "转换转出"
  | "红利"
  | "分红方式变更"
  | "估值"
  | "跳过";

export type FundStatus = "active" | "merged" | "archived";

export type PortfolioSource = "user" | "real" | "demo" | "blank" | "imported";

export type LedgerId = "user";

export type ImportKind = "excel" | "csv" | "pdf" | "ocr" | "manual";

export type BatchStatus = "draft" | "committed" | "rolled_back";

export type IssueSeverity = "error" | "warning" | "info";

export type IssueTabId =
  | "ledger"
  | "snapshots"
  | "validation"
  | "plan"
  | "sources";

export interface EditRecord {
  id: string;
  at: string;
  field: string;
  from: string | number | null;
  to: string | number | null;
  reason?: string;
}

export interface FundMaster {
  code: string;
  fundCode?: string;
  platform?: Platform;
  name: string;
  shortName: string;
  aliases: string[];
  shareClass?: string;
  currency: Currency;
  color: string;
  status: FundStatus;
  platforms: Platform[];
  createdAt: string;
  category?: FundCategory;
  note?: string;
}

export interface Transaction {
  id: string;
  fundCode: string;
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
  dateTruth?: DateTruth;
  rawDates?: RawDates;
  orderNo?: string;
  sourceLevel: SourceLevel;
  dateBasis: DateBasis;
  confidence?: number;
  note?: string;
  rawTypeText?: string;
  rawStatusText?: string;
  batchId?: string;
  counterpartyFundCode?: string;
  conversionGroupId?: string;
  originalFundCode?: string;
  rawText?: string;
  edits?: EditRecord[];
  createdAt?: string;
  updatedAt?: string;
}

export interface Valuation {
  id: string;
  fundCode: string;
  platform?: Platform;
  date: string;
  marketValue: number;
  shares?: number;
  nav?: number;
  source: SourceLevel;
  note?: string;
  batchId?: string;
  createdAt?: string;
}

export interface Plan {
  fundCode: string;
  weeklyAmount: number;
  monthlyPlan: number;
  dayOfWeek: number;
  note?: string;
}

export type RhythmMode = "monthly" | "none" | "auto-debit";

export interface RhythmSegment {
  id: string;
  fundCode: string;
  startDate: string;
  endDate?: string;
  anchorDay: number;
  windowDays: number;
  referenceAmount: number;
  amountTolerance: number;
  mode: RhythmMode;
  origin: "inferred" | "user-set";
  changeNote?: string;
}

export type MonthJudgmentStatus =
  | "executed"
  | "reduced"
  | "extra"
  | "skipped"
  | "made-up"
  | "paused"
  | "no-data";

export interface RhythmOverride {
  month: string;
  status: MonthJudgmentStatus;
  reason: string;
  at: string;
}

export interface MonthJudgment {
  fundCode: string;
  month: string;
  status: MonthJudgmentStatus;
  txIds: string[];
  late?: boolean;
  makeupFor?: string;
  override?: { status: MonthJudgmentStatus; reason: string; at: string };
}

export interface RhythmRecord {
  key: string;
  fundCode: string;
  segments: RhythmSegment[];
  overrides: RhythmOverride[];
  autoDebitHint?: boolean;
  edits?: EditRecord[];
}

export type CleaningCaseKind =
  | "conversion"
  | "failed"
  | "pending"
  | "non_cash"
  | "date";

export interface CleaningCase {
  id: string;
  kind: CleaningCaseKind;
  title: string;
  description: string;
  expectedHandling: string;
  transaction?: Transaction;
  relatedTransactions?: Transaction[];
}

export interface SourceRef {
  id: string;
  kind: ImportKind;
  label: string;
  platform?: Platform;
  batchId?: string;
  addedAt: string;
}

export interface FundBook {
  code: string;
  fund: FundMaster;
  transactions: Transaction[];
  valuations: Valuation[];
  plan?: Plan;
  cleaningCases: CleaningCase[];
  sources: SourceRef[];
  batches: string[];
  sliceBlocked?: "negative-shares";
}

export interface ConversionLink {
  id: string;
  outTransactionId: string;
  inTransactionId: string;
  outFundCode: string;
  inFundCode: string;
  amount: number;
  date: string;
  status: "matched" | "unmatched";
  note?: string;
}

export interface PortfolioMeta {
  id: string;
  name: string;
  subtitle: string;
  sourceLabel: string;
  masked: boolean;
  asOfDate: string;
  description: string;
  disclaimer: string;
}

export interface Portfolio {
  meta: PortfolioMeta;
  source: PortfolioSource;
  ledgerId?: LedgerId;
  funds: FundBook[];
  conversionLinks: ConversionLink[];
  cleaningCases: CleaningCase[];
  platformKinds?: Partial<Record<Platform, PlatformKind>>;
  asOfDate: string;
  valuationCutoff: string;
}

export type BigLedger = Portfolio;
export type FundLedger = FundBook;

export type DemoSnapshotId = "demo-real" | "demo-sim";

export interface DemoSnapshot {
  id: DemoSnapshotId;
  label: string;
  bigLedger: BigLedger;
  layout: DashboardLayout;
}

export interface ImportBatch {
  id: string;
  source: PortfolioSource;
  kind: ImportKind;
  fileName?: string;
  platform?: Platform;
  importedAt: string;
  rowCount: number;
  fundCodes: string[];
  newFundCodes: string[];
  status: BatchStatus;
  rollbackSnapshotId: string;
  summary: {
    transactions: number;
    valuations: number;
    skipped: number;
    duplicates: number;
    errors: number;
  };
}

export interface SnapshotRecord {
  id: string;
  source: PortfolioSource;
  createdAt: string;
  portfolio: Portfolio;
}

export type DashboardWidgetType =
  | "core-metrics"
  | "allocation"
  | "invested-vs-value"
  | "fund-xirr"
  | "monthly-investment"
  | "recent-and-quality"
  | "drawdown"
  | "cashflow-calendar"
  | "date-basis"
  | "fund-comparison"
  | "plan-vs-actual"
  | "shares-change"
  | "asset-growth"
  | "nav-comparison"
  | "quality-detail"
  | "valuation-freshness"
  | "return-contribution"
  | "xirr-sensitivity"
  | "latest-transactions"
  | "empty-guide";

export interface DashboardItem {
  id: string;
  type: DashboardWidgetType;
  x: number;
  y: number;
  w: number;
  h: number;
}

export interface DashboardLayout {
  source: PortfolioSource;
  version: number;
  locked: boolean;
  items: DashboardItem[];
}
