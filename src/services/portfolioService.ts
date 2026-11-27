import { maxDate, minDate } from "@/src/domain/date";
import { migratePortfolioDates, rawDatesOf, resolveDateTruth, transactionAnchor } from "@/src/domain/dateTruth";
import { pairConversions } from "@/src/domain/conversion";
import { latestValuationDate } from "@/src/domain/fund";
import { createBlankPortfolio, createUserLedger } from "@/src/domain/portfolio";
import { assertWritable } from "./guards";
import type {
  ColumnTemplate,
  DashboardLayout,
  EditRecord,
  FundBook,
  FundMaster,
  ImportBatch,
  Plan,
  Platform,
  PlatformKind,
  Portfolio,
  PortfolioSource,
  RhythmRecord,
  SnapshotRecord,
  Transaction,
  Valuation,
} from "@/src/domain/types";
import type { BackupFile, PortfolioRepository } from "@/src/storage/types";
import type {
  ImportCommitPlan,
  ImportCommitResult,
  MutationOptions,
} from "./types";

interface HistoryEntry {
  id: string;
  source: PortfolioSource;
  label: string;
  at: string;
  before: Portfolio | null;
  after: Portfolio | null;
}

const MAX_HISTORY = 60;

function newId(prefix: string): string {
  if (typeof crypto !== "undefined" && "randomUUID" in crypto) {
    return `${prefix}-${crypto.randomUUID()}`;
  }
  return `${prefix}-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}`;
}

function normalizePortfolio(portfolio: Portfolio): Portfolio {
  const migrated = migratePortfolioDates(portfolio);
  const dates = [
    ...migrated.funds.flatMap((book) => book.valuations.map((valuation) => valuation.date)),
    ...migrated.funds.flatMap((book) => book.transactions.map(transactionAnchor)),
  ].filter(Boolean);
  const asOfDate = dates.length > 0 ? maxDate(dates) : migrated.asOfDate;
  const valuationDates = migrated.funds
    .map((book) => latestValuationDate(book))
    .filter((date): date is string => Boolean(date));
  return {
    ...migrated,
    asOfDate,
    valuationCutoff: valuationDates.length > 0 ? minDate(valuationDates) : asOfDate,
    conversionLinks: pairConversions(migrated.funds),
  };
}

function sameValue(left: unknown, right: unknown): boolean {
  return JSON.stringify(left ?? null) === JSON.stringify(right ?? null);
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function isNonemptyString(value: unknown): value is string {
  return typeof value === "string" && value.trim().length > 0;
}

function isStringArray(value: unknown): value is string[] {
  return Array.isArray(value) && value.every((item) => typeof item === "string");
}

function isFiniteNumber(value: unknown): value is number {
  return typeof value === "number" && Number.isFinite(value);
}

// Validate consumed structures here; financial consistency belongs to domain validation.
function isBackupFund(value: unknown): boolean {
  if (!isRecord(value) || !isNonemptyString(value.code) || !isRecord(value.fund)) return false;
  const fund = value.fund;
  const plan = value.plan;
  return isNonemptyString(fund.code) &&
    [fund.name, fund.shortName, fund.currency, fund.color, fund.status, fund.createdAt]
      .every((item) => typeof item === "string") &&
    [fund.shareClass, fund.note].every((item) => item == null || typeof item === "string") &&
    isStringArray(fund.aliases) && isStringArray(fund.platforms) &&
    (plan === undefined || (isRecord(plan) && typeof plan.fundCode === "string" &&
      [plan.weeklyAmount, plan.monthlyPlan, plan.dayOfWeek].every(isFiniteNumber) &&
      (plan.note == null || typeof plan.note === "string"))) &&
    Array.isArray(value.transactions) && value.transactions.every((tx) =>
      isRecord(tx) && isNonemptyString(tx.id) && isNonemptyString(tx.fundCode) &&
      (typeof tx.tradeDate === "string" || typeof tx.confirmDate === "string") &&
      (tx.tradeDate == null || typeof tx.tradeDate === "string") &&
      (tx.rawDates == null || isBackupRawDates(tx.rawDates)) &&
      (tx.dateTruth == null || isBackupDateTruth(tx.dateTruth)) &&
      [tx.platform, tx.channel, tx.type, tx.status, tx.currency, tx.sourceLevel, tx.dateBasis]
        .every((item) => typeof item === "string") &&
      isFiniteNumber(tx.amount) && isFiniteNumber(tx.fee) &&
      [tx.shares, tx.nav, tx.confidence].every((item) => item == null || isFiniteNumber(item)) &&
      [tx.confirmDate, tx.availableDate, tx.navDate, tx.orderNo, tx.note, tx.rawTypeText, tx.rawStatusText,
        tx.batchId, tx.counterpartyFundCode, tx.conversionGroupId, tx.originalFundCode, tx.rawText, tx.createdAt, tx.updatedAt]
        .every((item) => item == null || typeof item === "string") &&
      (tx.edits == null || (Array.isArray(tx.edits) && tx.edits.every((edit) =>
        isRecord(edit) && isNonemptyString(edit.id) && typeof edit.at === "string" && typeof edit.field === "string" &&
        [edit.from, edit.to].every((item) => item === null || typeof item === "string" || isFiniteNumber(item)) &&
        (edit.reason == null || typeof edit.reason === "string"),
      ))),
    ) &&
    Array.isArray(value.valuations) && value.valuations.every((valuation) =>
      isRecord(valuation) && isNonemptyString(valuation.id) && isNonemptyString(valuation.fundCode) &&
      typeof valuation.date === "string" && isFiniteNumber(valuation.marketValue) && typeof valuation.source === "string" &&
      [valuation.shares, valuation.nav].every((item) => item == null || isFiniteNumber(item)) &&
      [valuation.note, valuation.batchId, valuation.createdAt].every((item) => item == null || typeof item === "string"),
    ) &&
    Array.isArray(value.cleaningCases) && value.cleaningCases.every(isBackupCleaningCase) &&
    Array.isArray(value.sources) && value.sources.every((ref) =>
      isRecord(ref) && isNonemptyString(ref.id) &&
      [ref.kind, ref.label, ref.addedAt].every((item) => typeof item === "string") &&
      [ref.platform, ref.batchId].every((item) => item == null || typeof item === "string"),
    ) &&
    isStringArray(value.batches);
}

function isBackupCleaningCase(value: unknown): boolean {
  return isRecord(value) && isNonemptyString(value.id) &&
    [value.kind, value.title, value.description, value.expectedHandling].every((item) => typeof item === "string");
}

function isBackupRawDates(value: unknown): boolean {
  return isRecord(value) &&
    [value.tradeDate, value.confirmDate, value.availableDate, value.navDate]
      .every((item) => item == null || typeof item === "string");
}

const MONTH_STATUSES = ["executed", "reduced", "extra", "skipped", "made-up", "paused", "no-data"];
const RHYTHM_MODES = ["monthly", "none", "auto-debit"];

function isBackupRhythmSegment(value: unknown, fundCode: string): boolean {
  return isRecord(value) && isNonemptyString(value.id) && value.fundCode === fundCode &&
    typeof value.startDate === "string" &&
    (value.endDate == null || typeof value.endDate === "string") &&
    isFiniteNumber(value.anchorDay) && value.anchorDay >= 1 && value.anchorDay <= 28 &&
    isFiniteNumber(value.windowDays) && value.windowDays >= 0 && value.windowDays <= 20 &&
    isFiniteNumber(value.referenceAmount) && value.referenceAmount >= 0 &&
    isFiniteNumber(value.amountTolerance) && value.amountTolerance >= 0 && value.amountTolerance <= 1 &&
    RHYTHM_MODES.includes(String(value.mode)) && (value.origin === "inferred" || value.origin === "user-set") &&
    (value.changeNote == null || typeof value.changeNote === "string");
}

function isBackupRhythm(value: unknown): value is RhythmRecord {
  return isRecord(value) && value.key === `user:${value.fundCode}` && isNonemptyString(value.fundCode) &&
    Array.isArray(value.segments) && value.segments.every((segment) => isBackupRhythmSegment(segment, value.fundCode as string)) &&
    Array.isArray(value.overrides) && value.overrides.every((override) =>
      isRecord(override) && typeof override.month === "string" &&
      MONTH_STATUSES.includes(String(override.status)) &&
      typeof override.reason === "string" && typeof override.at === "string",
    ) &&
    (value.autoDebitHint == null || typeof value.autoDebitHint === "boolean") &&
    (value.edits == null || (Array.isArray(value.edits) && value.edits.every((edit) =>
      isRecord(edit) && isNonemptyString(edit.id) && typeof edit.at === "string" &&
      typeof edit.field === "string" &&
      [edit.from, edit.to].every((item) => item === null || typeof item === "string" || isFiniteNumber(item)) &&
      (edit.reason == null || typeof edit.reason === "string"),
    )));
}

function isBackupDateTruth(value: unknown): boolean {
  if (!isRecord(value)) return false;
  return ["L1", "L2", "L3"].includes(String(value.level)) &&
    isNonemptyString(value.anchor) &&
    (value.anchorKind === "trade" || value.anchorKind === "confirm") &&
    ["document", "user-marked", "inferred", "user-corrected"].includes(String(value.origin)) &&
    isStringArray(value.inferredFields) &&
    value.inferredFields.every((field) => field === "tradeDate" || field === "confirmDate") &&
    [value.tradeDate, value.confirmDate].every((item) => item == null || typeof item === "string") &&
    (value.calendarPrecision == null || value.calendarPrecision === "exact" || value.calendarPrecision === "weekend-only");
}

function isBackupBatch(batch: ImportBatch): boolean {
  return isNonemptyString(batch.importedAt) && Number.isFinite(Date.parse(batch.importedAt)) &&
    ["draft", "committed", "rolled_back"].includes(batch.status) &&
    ["excel", "csv", "pdf", "ocr", "manual"].includes(batch.kind) &&
    isNonemptyString(batch.rollbackSnapshotId) && isFiniteNumber(batch.rowCount) &&
    isStringArray(batch.fundCodes) && isStringArray(batch.newFundCodes) &&
    (batch.fileName == null || typeof batch.fileName === "string") &&
    isRecord(batch.summary) &&
    [batch.summary.transactions, batch.summary.valuations, batch.summary.skipped, batch.summary.duplicates, batch.summary.errors]
      .every(isFiniteNumber);
}

function isBackupLayout(layout: DashboardLayout): boolean {
  return isFiniteNumber(layout.version) && typeof layout.locked === "boolean" &&
    layout.items.every((item) => isRecord(item) && isNonemptyString(item.id) && isNonemptyString(item.type) &&
      [item.x, item.y, item.w, item.h].every(isFiniteNumber));
}

function assertSnapshotSource(snapshot: SnapshotRecord, source: PortfolioSource): void {
  if (snapshot.source !== source || snapshot.portfolio?.source !== source) {
    throw new Error("批次快照来源与当前账本不一致，无法恢复或回滚");
  }
}

export class PortfolioService {
  private undoStack: HistoryEntry[] = [];
  private redoStack: HistoryEntry[] = [];

  constructor(private readonly repository: PortfolioRepository) {}

  async load(source: PortfolioSource): Promise<Portfolio | null> {
    const portfolio = await this.repository.getPortfolio(source);
    return portfolio ? normalizePortfolio(portfolio) : null;
  }

  async ensureBlank(source: PortfolioSource = "blank"): Promise<Portfolio> {
    if (source !== "blank") throw new Error("ensureBlank 只支持 blank 数据源");
    const existing = await this.repository.getPortfolio("blank");
    if (existing) return normalizePortfolio(existing);
    const blank = createBlankPortfolio();
    await this.repository.savePortfolio(blank);
    return blank;
  }

  async listBatches(source: PortfolioSource): Promise<ImportBatch[]> {
    return this.repository.listBatches(source);
  }

  async updateTransaction(
    source: PortfolioSource,
    fundCode: string,
    transactionId: string,
    patch: Partial<Transaction>,
    options: MutationOptions = {},
  ): Promise<Portfolio> {
    assertWritable(source);
    return this.mutate(source, options.label ?? "编辑交易", (portfolio) => {
      const at = new Date().toISOString();
      const book = portfolio.funds.find((item) => item.code === fundCode);
      if (!book) throw new Error(`找不到基金 ${fundCode}`);
      const index = book.transactions.findIndex((tx) => tx.id === transactionId);
      if (index < 0) throw new Error(`找不到交易 ${transactionId}`);
      const previous = book.transactions[index];
      const edits: EditRecord[] = [...(previous.edits ?? [])];
      for (const [field, value] of Object.entries(patch)) {
        const before = (previous as unknown as Record<string, unknown>)[field];
        if (sameValue(before, value)) continue;
        edits.push({
          id: newId("edit"),
          at,
          field,
          from: (before ?? null) as string | number | null,
          to: (value ?? null) as string | number | null,
          reason: options.reason,
        });
      }
      const applied: Partial<Transaction> = { ...patch };
      if ("tradeDate" in patch || "confirmDate" in patch) {
        const raw = rawDatesOf(previous);
        if ("tradeDate" in patch) {
          if (patch.tradeDate) raw.tradeDate = patch.tradeDate;
          else delete raw.tradeDate;
        }
        if ("confirmDate" in patch) {
          if (patch.confirmDate) raw.confirmDate = patch.confirmDate;
          else delete raw.confirmDate;
        }
        applied.rawDates = raw;
        applied.dateTruth = resolveDateTruth(
          { ...raw, sourceLevel: previous.sourceLevel },
          book.fund,
          { origin: "user-corrected" },
        );
      }
      book.transactions[index] = { ...previous, ...applied, edits, updatedAt: at };
      return portfolio;
    });
  }

  async addTransaction(
    source: PortfolioSource,
    fundCode: string,
    transaction: Transaction,
    options: MutationOptions = {},
  ): Promise<Portfolio> {
    assertWritable(source);
    return this.mutate(source, options.label ?? "新增交易", (portfolio) => {
      const at = new Date().toISOString();
      const book = portfolio.funds.find((item) => item.code === fundCode);
      if (!book) throw new Error(`找不到基金 ${fundCode}`);
      if (book.transactions.some((tx) => tx.id === transaction.id)) {
        throw new Error("交易编号已存在");
      }
      book.transactions.push({
        ...transaction,
        fundCode,
        edits: transaction.edits ?? [],
        createdAt: transaction.createdAt ?? at,
        updatedAt: at,
      });
      book.transactions.sort(
        (a, b) => transactionAnchor(a).localeCompare(transactionAnchor(b)) || a.id.localeCompare(b.id),
      );
      return portfolio;
    });
  }

  async addValuation(
    source: PortfolioSource,
    fundCode: string,
    valuation: Omit<Valuation, "fundCode"> & { fundCode?: string },
    options: MutationOptions = {},
  ): Promise<Portfolio> {
    assertWritable(source);
    return this.mutate(source, options.label ?? "更新估值", (portfolio) => {
      const book = portfolio.funds.find((item) => item.code === fundCode);
      if (!book) throw new Error(`找不到基金 ${fundCode}`);
      const next: Valuation = {
        ...valuation,
        id: valuation.id || `val-${fundCode}-${valuation.date}`,
        fundCode,
        createdAt: valuation.createdAt ?? new Date().toISOString(),
      };
      const index = book.valuations.findIndex((item) => item.date === next.date);
      if (index >= 0) book.valuations[index] = next;
      else book.valuations.push(next);
      book.valuations.sort((a, b) => a.date.localeCompare(b.date));
      return portfolio;
    });
  }

  async addFund(
    source: PortfolioSource,
    master: FundMaster,
    options: MutationOptions = {},
  ): Promise<Portfolio> {
    assertWritable(source);
    return this.mutate(source, options.label ?? "添加基金", (portfolio) => {
      if (portfolio.funds.some((book) => book.code === master.code)) {
        throw new Error(`基金 ${master.code} 已存在`);
      }
      const book: FundBook = {
        code: master.code,
        fund: master,
        transactions: [],
        valuations: [],
        cleaningCases: [],
        sources: [],
        batches: [],
      };
      portfolio.funds.push(book);
      portfolio.funds.sort((a, b) => a.code.localeCompare(b.code));
      return portfolio;
    });
  }

  async updateFund(
    source: PortfolioSource,
    code: string,
    patch: Partial<FundMaster>,
    options: MutationOptions = {},
  ): Promise<Portfolio> {
    assertWritable(source);
    return this.mutate(source, options.label ?? "编辑基金", (portfolio) => {
      const book = portfolio.funds.find((item) => item.code === code);
      if (!book) throw new Error(`找不到基金 ${code}`);
      book.fund = { ...book.fund, ...patch, code: book.fund.code };
      return portfolio;
    });
  }

  async setFundStatus(
    source: PortfolioSource,
    code: string,
    status: FundMaster["status"],
    options: MutationOptions = {},
  ): Promise<Portfolio> {
    assertWritable(source);
    return this.mutate(source, options.label ?? (status === "archived" ? "归档基金" : "恢复基金"), (portfolio) => {
      const book = portfolio.funds.find((item) => item.code === code);
      if (!book) throw new Error(`找不到基金 ${code}`);
      book.fund = { ...book.fund, status };
      return portfolio;
    });
  }

  async setPlatformKind(
    source: PortfolioSource,
    platform: Platform,
    kind: PlatformKind | null,
    options: MutationOptions = {},
  ): Promise<Portfolio> {
    assertWritable(source);
    return this.mutate(source, options.label ?? `平台类型：${platform}`, (portfolio) => {
      const kinds = { ...(portfolio.platformKinds ?? {}) };
      if (kind) kinds[platform] = kind;
      else delete kinds[platform];
      if (Object.keys(kinds).length > 0) portfolio.platformKinds = kinds;
      else delete portfolio.platformKinds;
      return portfolio;
    });
  }

  async updatePlan(
    source: PortfolioSource,
    code: string,
    plan: Plan | null,
    options: MutationOptions = {},
  ): Promise<Portfolio> {    assertWritable(source);
    return this.mutate(source, options.label ?? "更新计划", (portfolio) => {
      const book = portfolio.funds.find((item) => item.code === code);
      if (!book) throw new Error(`找不到基金 ${code}`);
      book.plan = plan ?? undefined;
      return portfolio;
    });
  }

  async replacePortfolio(
    source: PortfolioSource,
    portfolio: Portfolio,
    options: MutationOptions = {},
  ): Promise<Portfolio> {
    assertWritable(source);
    const before = await this.repository.getPortfolio(source);
    const next = normalizePortfolio({ ...portfolio, source });
    await this.repository.savePortfolio(next);
    this.pushHistory({
      id: newId("history"),
      source,
      label: options.label ?? "替换账本",
      at: new Date().toISOString(),
      before,
      after: next,
    });
    return next;
  }

  async resetSource(source: PortfolioSource): Promise<Portfolio | null> {
    assertWritable(source);
    const before = await this.repository.getPortfolio(source);
    if (source === "user") {
      await this.repository.clearSource("user");
      const next = createUserLedger();
      await this.repository.savePortfolio(next);
      this.pushHistory({
        id: newId("history"),
        source,
        label: "清空明账",
        at: new Date().toISOString(),
        before,
        after: next,
      });
      return next;
    }
    if (source === "blank") {
      await this.repository.clearSource("blank");
      const next = createBlankPortfolio();
      await this.repository.savePortfolio(next);
      this.pushHistory({
        id: newId("history"),
        source,
        label: "清空体验账本",
        at: new Date().toISOString(),
        before,
        after: next,
      });
      return next;
    }
    await this.repository.clearSource("imported");
    this.pushHistory({
      id: newId("history"),
      source,
      label: "清除旧导入备份",
      at: new Date().toISOString(),
      before,
      after: null,
    });
    return null;
  }

  async commitImport(
    source: PortfolioSource,
    plan: ImportCommitPlan,
  ): Promise<{ portfolio: Portfolio; result: ImportCommitResult }> {
    assertWritable(source);
    const before = await this.repository.getPortfolio(source);
    if (!before) throw new Error(`找不到数据源 ${source}`);
    const batchId = newId("batch");
    const snapshotId = `snap-${batchId}`;
    const existingBatches = await this.repository.listBatches(source);
    const latestAt = existingBatches[0]?.importedAt ?? "";
    const latestMs = latestAt ? Date.parse(latestAt) : 0;
    const at = new Date(Math.max(Date.now(), latestMs + 1)).toISOString();
    await this.repository.saveSnapshot({
      id: snapshotId,
      source,
      createdAt: at,
      portfolio: structuredClone(before),
    });

    const next = structuredClone(before);
    let transactionCount = 0;
    let valuationCount = 0;
    let dateMergeCount = 0;
    const newFundCodes: string[] = [];

    for (const master of plan.newFunds) {
      if (next.funds.some((book) => book.code === master.code)) continue;
      next.funds.push({
        code: master.code,
        fund: master,
        transactions: [],
        valuations: [],
        cleaningCases: [],
        sources: [],
        batches: [batchId],
      });
      newFundCodes.push(master.code);
    }

    for (const update of plan.updates) {
      const book = next.funds.find((item) => item.code === update.code);
      if (!book) continue;
      if (update.masterPatch) book.fund = { ...book.fund, ...update.masterPatch };
      const knownTransactions = new Set(book.transactions.map((tx) => tx.id));
      for (const tx of update.transactions) {
        if (knownTransactions.has(tx.id)) continue;
        knownTransactions.add(tx.id);
        book.transactions.push({ ...tx, fundCode: book.code, batchId });
        transactionCount += 1;
      }
      for (const merge of update.dateMerges ?? []) {
        const target = book.transactions.find((tx) => tx.id === merge.transactionId);
        if (!target) continue;
        target.rawDates = merge.rawDates;
        target.dateTruth = merge.dateTruth;
        if (merge.dateTruth.tradeDate) target.tradeDate = merge.dateTruth.tradeDate;
        if (merge.dateTruth.confirmDate) target.confirmDate = merge.dateTruth.confirmDate;
        target.updatedAt = at;
        dateMergeCount += 1;
      }
      book.transactions.sort(
        (a, b) => transactionAnchor(a).localeCompare(transactionAnchor(b)) || a.id.localeCompare(b.id),
      );
      const knownValuations = new Set(book.valuations.map((item) => item.date));
      for (const valuation of update.valuations) {
        if (knownValuations.has(valuation.date)) continue;
        knownValuations.add(valuation.date);
        book.valuations.push({ ...valuation, fundCode: book.code, batchId });
        valuationCount += 1;
      }
      book.valuations.sort((a, b) => a.date.localeCompare(b.date));
      if (update.plan) book.plan = update.plan;
      if (!book.batches.includes(batchId)) book.batches.push(batchId);
      book.sources.push({
        id: `source-${batchId}-${book.code}`,
        kind: plan.kind,
        label: plan.fileName ?? (plan.kind === "ocr" ? "截图识别" : "导入"),
        platform: plan.platform,
        batchId,
        addedAt: at,
      });
    }

    const normalized = normalizePortfolio(next);
    const batch: ImportBatch = {
      id: batchId,
      source,
      kind: plan.kind,
      fileName: plan.fileName,
      platform: plan.platform,
      importedAt: at,
      rowCount: transactionCount + valuationCount + dateMergeCount,
      fundCodes: plan.updates.map((update) => update.code),
      newFundCodes,
      status: "committed",
      rollbackSnapshotId: snapshotId,
      summary: {
        transactions: transactionCount,
        valuations: valuationCount,
        skipped: plan.skipped,
        duplicates: plan.duplicates,
        errors: plan.errors,
      },
    };
    await this.repository.savePortfolio(normalized);
    await this.repository.saveBatch(batch);
    this.pushHistory({
      id: newId("history"),
      source,
      label: `导入 ${plan.fileName ?? plan.kind}`,
      at,
      before,
      after: normalized,
    });
    return {
      portfolio: normalized,
      result: {
        batchId,
        transactionCount,
        valuationCount,
        newFundCodes,
      },
    };
  }

  async rollbackBatch(source: PortfolioSource, batchId: string): Promise<Portfolio> {
    assertWritable(source);
    const batches = await this.repository.listBatches(source);
    const batch = batches.find((item) => item.id === batchId);
    if (!batch) throw new Error("找不到导入批次");
    if (batch.status !== "committed") throw new Error("该批次不是已提交状态");
    const newer = batches.find(
      (item) =>
        item.status === "committed" &&
        item.importedAt > batch.importedAt,
    );
    if (newer) throw new Error("只能回滚最后一批已提交导入，请先回滚更新的批次");
    const snapshot = await this.repository.getSnapshot(batch.rollbackSnapshotId);
    if (!snapshot) throw new Error("批次快照已丢失，无法回滚");
    assertSnapshotSource(snapshot, source);
    const before = await this.repository.getPortfolio(source);
    await this.repository.savePortfolio(snapshot.portfolio);
    await this.repository.saveBatch({ ...batch, status: "rolled_back" });
    this.pushHistory({
      id: newId("history"),
      source,
      label: `回滚导入 ${batch.fileName ?? batch.kind}`,
      at: new Date().toISOString(),
      before,
      after: snapshot.portfolio,
    });
    return snapshot.portfolio;
  }

  canUndo(): boolean {
    return this.undoStack.length > 0;
  }

  canRedo(): boolean {
    return this.redoStack.length > 0;
  }

  undoLabel(): string | null {
    return this.undoStack.at(-1)?.label ?? null;
  }

  redoLabel(): string | null {
    return this.redoStack.at(-1)?.label ?? null;
  }

  async undo(): Promise<Portfolio | null> {
    const entry = this.undoStack.at(-1);
    if (!entry) return null;
    assertWritable(entry.source);
    this.undoStack.pop();
    if (entry.before) await this.repository.savePortfolio(entry.before);
    else await this.repository.clearSource(entry.source);
    this.redoStack.push(entry);
    return entry.before;
  }

  async redo(): Promise<Portfolio | null> {
    const entry = this.redoStack.at(-1);
    if (!entry) return null;
    assertWritable(entry.source);
    this.redoStack.pop();
    if (entry.after) await this.repository.savePortfolio(entry.after);
    else await this.repository.clearSource(entry.source);
    this.undoStack.push(entry);
    return entry.after;
  }

  async loadLayout(source: PortfolioSource): Promise<DashboardLayout | null> {
    return this.repository.loadLayout(source);
  }

  async saveLayout(layout: DashboardLayout): Promise<void> {
    await this.repository.saveLayout(layout);
  }

  async exportBackup(): Promise<BackupFile> {
    const stored = await this.repository.getPortfolio("user");
    if (!stored) throw new Error("找不到明账（user），无法导出备份");
    const user = migratePortfolioDates(stored);
    const [batches, layout, rhythms, columnTemplates] = await Promise.all([
      this.repository.listBatches("user"),
      this.repository.loadLayout("user"),
      this.repository.loadRhythms(),
      this.repository.loadColumnTemplates(),
    ]);
    return {
      version: 2,
      exportedAt: new Date().toISOString(),
      portfolios: { user },
      batches,
      layouts: layout ? [layout] : [],
      ...(rhythms.length > 0 ? { rhythms } : {}),
      ...(columnTemplates.length > 0 ? { columnTemplates } : {}),
    };
  }

  async importBackup(backup: BackupFile): Promise<void> {
    // JSON input is untrusted even though callers use the v2 TypeScript contract.
    if (
      !isRecord(backup) || backup.version !== 2 || !isRecord(backup.portfolios) ||
      !Array.isArray(backup.batches) || !Array.isArray(backup.layouts)
    ) {
      throw new Error("不是有效的备份文件");
    }
    const storedUser = backup.portfolios.user;
    if (
      !isRecord(storedUser) || storedUser.source !== "user" || !isRecord(storedUser.meta) ||
      !isNonemptyString(storedUser.meta.id) ||
      ![storedUser.meta.name, storedUser.meta.subtitle, storedUser.meta.sourceLabel, storedUser.meta.asOfDate, storedUser.meta.description, storedUser.meta.disclaimer]
        .every((item) => typeof item === "string") || typeof storedUser.meta.masked !== "boolean" ||
      !Array.isArray(storedUser.funds) || !storedUser.funds.every(isBackupFund) ||
      !Array.isArray(storedUser.conversionLinks) || !storedUser.conversionLinks.every((link) =>
        isRecord(link) && isNonemptyString(link.id) && typeof link.status === "string" &&
        typeof link.outFundCode === "string" && typeof link.inFundCode === "string",
      ) ||
      !Array.isArray(storedUser.cleaningCases) || !storedUser.cleaningCases.every(isBackupCleaningCase) ||
      typeof storedUser.asOfDate !== "string" || typeof storedUser.valuationCutoff !== "string"
    ) {
      throw new Error("备份缺少有效的明账（user）");
    }
    const user = migratePortfolioDates(storedUser as unknown as Portfolio);
    if (
      backup.batches.some((batch) =>
        !isRecord(batch) || typeof batch.source !== "string" ||
        !isNonemptyString(batch.id) || (batch.source === "user" && !isBackupBatch(batch)),
      ) ||
      backup.layouts.some((layout) =>
        !isRecord(layout) || typeof layout.source !== "string" || !Array.isArray(layout.items) ||
        (layout.source === "user" && !isBackupLayout(layout)),
      )
    ) {
      throw new Error("备份中的批次或布局格式无效");
    }
    if (backup.rhythms != null && (!Array.isArray(backup.rhythms) || !backup.rhythms.every(isBackupRhythm))) {
      throw new Error("备份中的节奏格式无效");
    }
    if (backup.columnTemplates != null && (!Array.isArray(backup.columnTemplates) || !backup.columnTemplates.every(isBackupColumnTemplate))) {
      throw new Error("备份中的列模板格式无效");
    }

    const batches = backup.batches.filter((batch) => batch.source === "user");
    const legacyBatchIds = new Set(
      (await this.repository.listBatches())
        .filter((batch) => batch.source !== "user")
        .map((batch) => batch.id),
    );
    const collision = batches.find((batch) => legacyBatchIds.has(batch.id));
    if (collision) throw new Error(`备份批次 ${collision.id} 与旧数据源批次 ID 冲突，无法恢复`);
    for (const batch of batches) {
      const snapshot = await this.repository.getSnapshot(batch.rollbackSnapshotId);
      if (snapshot) assertSnapshotSource(snapshot, "user");
    }

    // Keep repository key-upsert semantics; omitted records and snapshots stay untouched.
    await this.repository.importAll({
      version: 2,
      exportedAt: backup.exportedAt,
      portfolios: { user },
      batches,
      layouts: backup.layouts.filter((layout) => layout.source === "user"),
      rhythms: backup.rhythms ?? [],
      columnTemplates: backup.columnTemplates ?? [],
    });
    this.undoStack = [];
    this.redoStack = [];
  }

  private pushHistory(entry: HistoryEntry): void {
    this.undoStack.push(entry);
    if (this.undoStack.length > MAX_HISTORY) this.undoStack.shift();
    this.redoStack = [];
  }

  private async mutate(
    source: PortfolioSource,
    label: string,
    mutator: (portfolio: Portfolio) => Portfolio,
  ): Promise<Portfolio> {
    const before = await this.repository.getPortfolio(source);
    if (!before) throw new Error(`找不到数据源 ${source}`);
    const next = normalizePortfolio(mutator(structuredClone(before)));
    await this.repository.savePortfolio(next);
    this.pushHistory({
      id: newId("history"),
      source,
      label,
      at: new Date().toISOString(),
      before,
      after: next,
    });
    return next;
  }
}

function isBackupColumnTemplate(value: unknown): value is ColumnTemplate {
  if (!isRecord(value) || !isNonemptyString(value.id) || !isNonemptyString(value.name) ||
    !Array.isArray(value.headers) || !value.headers.every((header) => typeof header === "string") ||
    !isRecord(value.mapping)) return false;
  const mapping = value.mapping;
  return isNonemptyString(mapping.dateColumn) && isNonemptyString(mapping.amountColumn) &&
    ["trade", "confirm", "both"].includes(String(mapping.dateRole)) &&
    (mapping.dateRole !== "both" || isNonemptyString(mapping.confirmColumn));
}

export function createPortfolioService(repository: PortfolioRepository): PortfolioService {
  return new PortfolioService(repository);
}
