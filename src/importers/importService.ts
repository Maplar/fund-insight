import { todayISO } from "@/src/domain/date";
import {
  confirmationLag,
  rawDatesOf,
  resolveDateTruth,
  shiftBusinessDays,
  transactionAnchor,
} from "@/src/domain/dateTruth";
import { compactFundText, matchFund, proposeFundMaster } from "@/src/domain/matching";
import type { FundMatch } from "@/src/domain/matching";
import { cumulativeShares } from "@/src/domain/fund";
import type { DateTruth, RawDates } from "@/src/domain/types";
import type {
  FundMaster,
  ImportKind,
  Portfolio,
  PortfolioSource,
  Transaction,
  Valuation,
} from "@/src/domain/types";
import type { ImportCommitPlan } from "@/src/services/types";
import type {
  BuildDraftOptions,
  DraftIssue,
  ImportDraft,
  ImportDraftFundGroup,
  ImportDraftRow,
  ImportDraftValuation,
  ImportDraftSummary,
  ParsedFile,
  ParsedTransaction,
} from "./types";

const DUPLICATE_TOLERANCE_DIGITS = 2;

function newId(prefix: string): string {
  if (typeof crypto !== "undefined" && "randomUUID" in crypto) {
    return `${prefix}-${crypto.randomUUID()}`;
  }
  return `${prefix}-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}`;
}

function transactionKey(tx: Transaction): string {
  return [
    tx.type,
    transactionAnchor(tx),
    tx.amount.toFixed(DUPLICATE_TOLERANCE_DIGITS),
    tx.shares?.toFixed(DUPLICATE_TOLERANCE_DIGITS) ?? tx.nav?.toFixed(4) ?? "",
  ].join("|");
}

function sameEvent(left: Transaction, right: Transaction): boolean {
  return left.type === right.type &&
    Math.abs(left.amount - right.amount) <= 0.01 &&
    (left.shares?.toFixed(DUPLICATE_TOLERANCE_DIGITS) ?? left.nav?.toFixed(4) ?? "") ===
      (right.shares?.toFixed(DUPLICATE_TOLERANCE_DIGITS) ?? right.nav?.toFixed(4) ?? "");
}

function datesOverlap(left: Transaction, right: Transaction): boolean {
  const leftDates = [rawDatesOf(left).tradeDate, rawDatesOf(left).confirmDate, rawDatesOf(left).availableDate].filter(Boolean);
  const rightDates = [rawDatesOf(right).tradeDate, rawDatesOf(right).confirmDate, rawDatesOf(right).availableDate].filter(Boolean);
  return leftDates.some((date) => rightDates.includes(date));
}

function dateMergeFor(
  existing: Transaction,
  incoming: Transaction,
  master: FundMaster,
): { dateTruth: DateTruth; rawDates: RawDates } | null {
  const existingRaw = rawDatesOf(existing);
  const incomingRaw = rawDatesOf(incoming);
  const trade = existingRaw.tradeDate ?? incomingRaw.tradeDate;
  const confirm = existingRaw.confirmDate ?? incomingRaw.confirmDate;
  if (!trade || !confirm) return null;
  const gainTrade = !existingRaw.tradeDate && Boolean(incomingRaw.tradeDate);
  const gainConfirm = !existingRaw.confirmDate && Boolean(incomingRaw.confirmDate);
  if (!gainTrade && !gainConfirm) return null;
  if (!existingRaw.tradeDate && !existingRaw.confirmDate) return null;
  if (!incomingRaw.tradeDate && !incomingRaw.confirmDate) return null;
  const complementary = Boolean(existingRaw.tradeDate) !== Boolean(incomingRaw.tradeDate) &&
    Boolean(existingRaw.confirmDate) !== Boolean(incomingRaw.confirmDate);
  if (complementary) {
    const lag = confirmationLag(master).days;
    const matches = shiftBusinessDays(trade, lag).date === confirm ||
      shiftBusinessDays(confirm, -lag).date === trade;
    if (!matches) return null;
  }
  const rawDates: RawDates = {
    tradeDate: trade,
    confirmDate: confirm,
    availableDate: existingRaw.availableDate ?? incomingRaw.availableDate,
    navDate: existingRaw.navDate ?? incomingRaw.navDate,
  };
  return {
    rawDates,
    dateTruth: {
      level: "L1",
      anchor: trade,
      anchorKind: "trade",
      origin: existing.sourceLevel === "manual" && incoming.sourceLevel === "manual" ? "user-marked" : "document",
      tradeDate: trade,
      confirmDate: confirm,
      inferredFields: [],
      calendarPrecision: "exact",
    },
  };
}

function issue(severity: DraftIssue["severity"], message: string): DraftIssue {
  return { severity, message };
}

export function isTrustedImportSource(level: Transaction["sourceLevel"]): boolean {
  return level === "statement" || level === "manual";
}

function rowIssues(
  parsed: ParsedTransaction,
  options: { unmatched: boolean; duplicate: boolean; duplicateKind?: "existing" | "batch"; trusted: boolean },
): DraftIssue[] {
  const issues: DraftIssue[] = [];
  if (options.unmatched) issues.push(issue("warning", "没有匹配到基金，请选择已有基金或新建"));
  if (options.duplicate) {
    const basis = options.duplicateKind === "batch" ? "同批次存在相同流水" : "与已有流水疑似重复";
    issues.push(
      issue(
        options.trusted ? "warning" : "info",
        options.trusted ? `${basis}；高可信来源已默认保留，可在导入后修改` : `${basis}；默认跳过，可手动保留`,
      ),
    );
  }
  if (parsed.confidence !== undefined && parsed.confidence < 70) {
    issues.push(issue("warning", "识别置信度偏低，请核对数字与日期"));
  }
  if (parsed.type === "buy" && parsed.status === "confirmed" && parsed.amount <= 0) {
    issues.push(issue("error", "买入金额必须大于 0"));
  }
  if (parsed.confirmDate && parsed.tradeDate && parsed.confirmDate < parsed.tradeDate) {
    issues.push(issue("error", "确认日早于交易日期"));
  }
  if ((parsed.tradeDate ?? parsed.confirmDate ?? "") > todayISO()) {
    issues.push(issue("warning", "交易日期在未来"));
  }
  if (parsed.currency !== "CNY") {
    issues.push(issue("warning", `外币 ${parsed.currency} 暂不支持折算`));
  }
  if (
    parsed.status === "confirmed" &&
    (parsed.type === "buy" || parsed.type === "sell") &&
    !parsed.shares
  ) {
    issues.push(issue("info", "缺少确认份额，单位成本无法计算"));
  }
  if (parsed.type === "conversion_in" || parsed.type === "conversion_out") {
    issues.push(issue("info", "转换需要与另一只基金的转入/转出配对"));
  }
  if (/快速过户/.test(parsed.rawTypeText ?? "") && parsed.amount === 0) {
    issues.push(issue("warning", "快速过户出，对账单清算金额为 0，请核对"));
  }
  return issues;
}

function toTransaction(
  parsed: ParsedTransaction,
  fundCode: string,
  id: string,
  at: string,
): Transaction {
  const rawDates: RawDates = {};
  if (parsed.tradeDate) rawDates.tradeDate = parsed.tradeDate;
  if (parsed.confirmDate) rawDates.confirmDate = parsed.confirmDate;
  if (parsed.availableDate) rawDates.availableDate = parsed.availableDate;
  if (parsed.navDate) rawDates.navDate = parsed.navDate;
  return {
    id,
    fundCode,
    platform: parsed.platform,
    channel: parsed.channel,
    type: parsed.type,
    status: parsed.status,
    currency: parsed.currency,
    amount: parsed.amount,
    fee: parsed.fee,
    shares: parsed.shares,
    nav: parsed.nav,
    navDate: parsed.navDate,
    tradeDate: parsed.tradeDate,
    confirmDate: parsed.confirmDate,
    availableDate: parsed.availableDate,
    rawDates,
    dateTruth: parsed.dateTruth,
    sourceLevel: parsed.sourceLevel,
    dateBasis: parsed.dateBasis ?? "trade",
    confidence: parsed.confidence,
    note: parsed.note,
    rawTypeText: parsed.rawTypeText,
    rawStatusText: parsed.rawStatusText,
    rawText: parsed.rawText,
    edits: [],
    createdAt: at,
    updatedAt: at,
  };
}

function emptyGroup(master: FundMaster, isNew: boolean, confirmed = !isNew): ImportDraftFundGroup {
  return {
    code: master.code,
    name: master.name,
    isNew,
    confirmed,
    master,
    rows: [],
    valuations: [],
  };
}

function summarize(draft: Omit<ImportDraft, "summary">): ImportDraftSummary {
  const rows = [...draft.groups.flatMap((group) => group.rows), ...draft.unmatched];
  const newRows = draft.groups.flatMap((group) => group.rows).filter((row) => row.status === "new").length;
  const duplicates = rows.filter((row) => row.status === "duplicate").length;
  return {
    rows: rows.length,
    newRows,
    duplicates,
    unmatched: draft.unmatched.length,
    newFunds: draft.groups.filter((group) => group.isNew).length,
    errors: rows.filter((row) => row.issues.some((item) => item.severity === "error")).length,
    fundsAffected: draft.groups.length,
    valuations: draft.groups.reduce((sum, group) => sum + group.valuations.length, 0),
  };
}

function recount(draft: ImportDraft): ImportDraft {
  return { ...draft, summary: summarize(draft) };
}

function isPseudoCode(code: string): boolean {
  return /^FUND-\d+$/i.test(code) || /^PDF-[a-z0-9-]+$/i.test(code) || !code.trim();
}

function nextNewCode(masters: FundMaster[], groups: Map<string, ImportDraftFundGroup>): string {
  const used = new Set(masters.map((master) => master.code));
  for (const group of groups.values()) used.add(group.code);
  let index = 1;
  while (used.has(`NEW-${index}`)) index += 1;
  return `NEW-${index}`;
}

function findDraftGroup(
  groups: Map<string, ImportDraftFundGroup>,
  code: string | undefined,
  name: string | undefined,
): ImportDraftFundGroup | undefined {
  const trimmedCode = code?.trim();
  if (trimmedCode) {
    const byCode = groups.get(trimmedCode);
    if (byCode) return byCode;
  }
  const compact = compactFundText(name ?? "");
  if (!compact) return undefined;
  for (const group of groups.values()) {
    const master = group.master;
    if (compactFundText(master.name) === compact) return group;
    if (master.aliases.some((alias) => compactFundText(alias) === compact)) return group;
  }
  return undefined;
}

export function buildImportDraft(
  files: ParsedFile[],
  portfolio: Portfolio,
  source: PortfolioSource,
  options: BuildDraftOptions = {},
): ImportDraft {
  const draftId = options.id ?? newId("draft");
  const at = options.createdAt ?? new Date().toISOString();
  const masters = portfolio.funds.map((book) => book.fund);
  const groups = new Map<string, ImportDraftFundGroup>();
  const rows: ImportDraftRow[] = [];
  const warnings = files.flatMap((file) => file.warnings);
  let rowIndex = 0;

  const existingTransactions = new Map<string, Transaction[]>();
  for (const book of portfolio.funds) {
    existingTransactions.set(book.code, book.transactions);
  }
  const consumed = new Map<string, Set<string>>();
  const draftKeys = new Map<string, Map<string, string>>();

  const existingGroup = (code: string): ImportDraftFundGroup => {
    const existing = groups.get(code);
    if (existing) return existing;
    const master = masters.find((item) => item.code === code);
    if (!master) throw new Error(`unknown fund ${code}`);
    const group = emptyGroup(master, false);
    groups.set(code, group);
    return group;
  };

  for (const file of files) {
    for (const parsed of file.transactions) {
      const pseudo = isPseudoCode(parsed.fundCode);
      const match: FundMatch = parsed.fundNameUnrecognized
        ? { code: null, method: "none" }
        : matchFund(
            {
              code: pseudo ? undefined : parsed.fundCode,
              name: parsed.fundName,
            },
            masters,
          );
      let group: ImportDraftFundGroup | null = null;
      if (match.code) {
        group = existingGroup(match.code);
      } else if (!parsed.fundNameUnrecognized) {
        group = findDraftGroup(groups, pseudo ? undefined : parsed.fundCode, parsed.fundName) ?? null;
        if (!group && (parsed.fundName.trim() || !pseudo)) {
          const fallbackCode = nextNewCode(masters, groups);
          const master = proposeFundMaster(
            {
              code: pseudo ? undefined : parsed.fundCode,
              name: parsed.fundName || parsed.fundCode,
              platform: parsed.platform,
            },
            [...masters, ...[...groups.values()].map((item) => item.master)],
            fallbackCode,
          );
          group = groups.get(master.code) ?? emptyGroup(master, true);
          groups.set(master.code, group);
        }
      }

      const fundCode = group?.code ?? "";
      const rowId = `row-${draftId}-${rowIndex}`;
      const tx = toTransaction(parsed, fundCode, `imp-${draftId}-${rowIndex}`, at);
      if (!tx.dateTruth) {
        tx.dateTruth = resolveDateTruth(
          { ...rawDatesOf(tx), sourceLevel: tx.sourceLevel },
          group?.master ?? "unknown",
          { origin: file.kind === "manual" ? "user-marked" : "document" },
        );
      }
      rowIndex += 1;

      let duplicate = false;
      let duplicateOf: string | undefined;
      let duplicateKind: ImportDraftRow["duplicateKind"];
      let dateMerge: ImportDraftRow["dateMerge"];
      if (group) {
        const key = transactionKey(tx);
        const used = consumed.get(group.code) ?? new Set<string>();
        consumed.set(group.code, used);
        const available = (existingTransactions.get(group.code) ?? []).filter((item) => !used.has(item.id));
        const candidate =
          available.find((item) => transactionKey(item) === key) ??
          available.find(
            (item) => sameEvent(item, tx) && (Boolean(dateMergeFor(item, tx, group.master)) || datesOverlap(item, tx)),
          );
        if (candidate) {
          used.add(candidate.id);
          duplicate = true;
          duplicateOf = candidate.id;
          duplicateKind = "existing";
          const merge = dateMergeFor(candidate, tx, group.master);
          if (merge) dateMerge = { transactionId: candidate.id, ...merge };
        } else {
          const keys = draftKeys.get(group.code) ?? new Map<string, string>();
          draftKeys.set(group.code, keys);
          const inDraft = keys.get(key);
          if (inDraft) {
            duplicate = true;
            duplicateOf = inDraft;
            duplicateKind = "batch";
          } else {
            keys.set(key, rowId);
          }
        }
      }

      const trusted = isTrustedImportSource(parsed.sourceLevel);
      const issues = rowIssues(parsed, { unmatched: !group, duplicate, duplicateKind, trusted });
      if (dateMerge) {
        issues.push(issue("info", "与已有流水日期互补，将合并为双日期真实记录，等级升为 L1"));
      }
      const row: ImportDraftRow = {
        id: rowId,
        sourceRow: parsed.sourceRow,
        selected: (!duplicate || trusted) && !issues.some((item) => item.severity === "error"),
        status: !group ? "unmatched" : issues.some((item) => item.severity === "error") ? "error" : duplicate ? "duplicate" : "new",
        matchMethod: match.method,
        fundCode,
        fundName: group?.name ?? parsed.fundName,
        transaction: tx,
        duplicateOf,
        duplicateKind,
        dateMerge,
        issues,
      };
      rows.push(row);
      if (group) group.rows.push(row);
      else {
        // unmatched rows are moved into the draft below
      }
    }
  }

  const unmatched = rows.filter((row) => row.status === "unmatched" && !row.fundCode);

  const valuations: ImportDraftValuation[] = [];
  const draftValuationKeys = new Set<string>();
  let valuationIndex = 0;
  for (const file of files) {
    for (const parsed of file.valuations) {
      let group = groups.get(parsed.fundCode);
      if (!group) {
        const master = masters.find((item) => item.code === parsed.fundCode);
        if (master) group = existingGroup(master.code);
        else if (!isPseudoCode(parsed.fundCode)) {
          const proposed = proposeFundMaster(
            { code: parsed.fundCode, name: parsed.fundCode, platform: file.platform },
            [...masters, ...Array.from(groups.values()).map((item) => item.master)],
            nextNewCode(masters, groups),
          );
          group = groups.get(proposed.code) ?? emptyGroup(proposed, true);
          groups.set(proposed.code, group);
        }
      }
      if (!group) continue;
      const book = portfolio.funds.find((item) => item.code === group!.code);
      const valuationKey = `${group.code}:${parsed.date}`;
      const duplicate = Boolean(book?.valuations.some((valuation) => valuation.date === parsed.date)) ||
        draftValuationKeys.has(valuationKey);
      if (!duplicate) draftValuationKeys.add(valuationKey);
      const draftValuation: ImportDraftValuation = {
        ...parsed,
        id: `val-${draftId}-${valuationIndex}`,
        selected: !duplicate,
        duplicate,
        issues: duplicate ? [issue("info", "同一天已有估值，默认跳过")] : [],
      };
      valuationIndex += 1;
      group.valuations.push(draftValuation);
      valuations.push(draftValuation);
    }
  }

  const skippedWash: string[] = [];
  for (const [code, group] of [...groups]) {
    const book = portfolio.funds.find((item) => item.code === code);
    const existingShares = book ? cumulativeShares(book) : 0;
    if (Math.abs(existingShares) > 0.02) continue;
    let bought = 0;
    let sold = 0;
    for (const row of group.rows) {
      if (!row.selected || row.transaction.status !== "confirmed") continue;
      const tx = row.transaction;
      if (tx.type === "buy" || tx.type === "conversion_in") bought += tx.shares ?? 0;
      if (tx.type === "sell" || tx.type === "conversion_out") sold += tx.shares ?? 0;
    }
    if (bought <= 0 || sold <= 0 || Math.abs(bought - sold) > 0.02) continue;
    if (group.valuations.some((valuation) => valuation.selected && valuation.marketValue > 0.02)) continue;
    groups.delete(code);
    skippedWash.push(group.name);
  }
  if (skippedWash.length > 0) {
    warnings.push(`已跳过买卖相抵、持仓为 0 的基金：${skippedWash.join("、")}（未列入导入）`);
  }

  const draft: ImportDraft = {
    id: draftId,
    source,
    kind: files[0]?.kind ?? "manual",
    files: files.map((file) => file.fileName),
    createdAt: at,
    platform: files.find((file) => file.platform)?.platform,
    availableFunds: masters,
    groups: [...groups.values()].sort((a, b) => a.code.localeCompare(b.code)),
    unmatched,
    plans: files.flatMap((file) => file.plans),
    warnings,
    summary: {
      rows: 0,
      newRows: 0,
      duplicates: 0,
      unmatched: 0,
      newFunds: 0,
      errors: 0,
      fundsAffected: 0,
      valuations: 0,
    },
  };
  return recount(draft);
}

export function allDraftRows(draft: ImportDraft): ImportDraftRow[] {
  return [...draft.groups.flatMap((group) => group.rows), ...draft.unmatched];
}

export function toggleDraftRow(draft: ImportDraft, rowId: string, selected: boolean): ImportDraft {
  const update = (row: ImportDraftRow) =>
    row.id === rowId
      ? {
          ...row,
          selected,
          duplicateDecision: row.status === "duplicate" ? (selected ? "keep" : "skip") : row.duplicateDecision,
        }
      : row;
  return recount({
    ...draft,
    groups: draft.groups.map((group) => ({ ...group, rows: group.rows.map(update) })),
    unmatched: draft.unmatched.map(update),
  });
}

export function decideDraftDuplicate(
  draft: ImportDraft,
  rowId: string,
  decision: "keep" | "skip",
): ImportDraft {
  const update = (row: ImportDraftRow) =>
    row.id === rowId && row.status === "duplicate"
      ? { ...row, selected: decision === "keep", duplicateDecision: decision }
      : row;
  return recount({
    ...draft,
    groups: draft.groups.map((group) => ({ ...group, rows: group.rows.map(update) })),
    unmatched: draft.unmatched.map(update),
  });
}

export function toggleDraftValuation(
  draft: ImportDraft,
  valuationId: string,
  selected: boolean,
): ImportDraft {
  return recount({
    ...draft,
    groups: draft.groups.map((group) => ({
      ...group,
      valuations: group.valuations.map((valuation) =>
        valuation.id === valuationId ? { ...valuation, selected } : valuation,
      ),
    })),
  });
}

export function setDraftFundConfirmed(draft: ImportDraft, code: string, confirmed: boolean): ImportDraft {
  return recount({
    ...draft,
    groups: draft.groups.map((group) => (group.code === code ? { ...group, confirmed } : group)),
  });
}

export function assignRowsToFund(draft: ImportDraft, rowIds: string[], code: string): ImportDraft {
  let target = draft.groups.find((group) => group.code === code);
  const groups = [...draft.groups];
  if (!target) {
    const master = draft.availableFunds.find((item) => item.code === code);
    if (!master) throw new Error(`target fund ${code} not found`);
    target = emptyGroup(master, false);
    groups.push(target);
  }
  const wanted = new Set(rowIds);
  const moving: ImportDraftRow[] = [];
  const mapped = groups.map((group) => {
    if (group.code === code) return group;
    const remaining: ImportDraftRow[] = [];
    for (const row of group.rows) {
      if (wanted.has(row.id)) moving.push(row);
      else remaining.push(row);
    }
    return { ...group, rows: remaining };
  });
  const unmatched: ImportDraftRow[] = [];
  for (const row of draft.unmatched) {
    if (wanted.has(row.id)) moving.push(row);
    else unmatched.push(row);
  }
  const moved = moving.map((row) => {
    const raw = rawDatesOf(row.transaction);
    const existingTruth = row.transaction.dateTruth;
    const truthOrigin = existingTruth?.origin;
    const dateTruth = existingTruth?.origin === "user-marked" ? existingTruth : resolveDateTruth(
      { ...raw, sourceLevel: row.transaction.sourceLevel },
      target!.master,
      { origin: truthOrigin },
    );
    return {
      ...row,
      selected: true,
      fundCode: code,
      fundName: target!.name,
      status: row.status === "unmatched" ? ("new" as const) : row.status,
      issues: row.issues.filter((item) => !item.message.includes("没有匹配到基金")),
      transaction: { ...row.transaction, fundCode: code, rawDates: raw, dateTruth },
    };
  });
  return recount({
    ...draft,
    groups: mapped.map((group) =>
      group.code === code ? { ...group, rows: [...group.rows, ...moved] } : group,
    ),
    unmatched,
  });
}

export function createDraftFund(
  draft: ImportDraft,
  master: FundMaster,
  rowIds: string[] = [],
): ImportDraft {
  if (draft.groups.some((group) => group.code === master.code)) {
    throw new Error(`fund ${master.code} already exists in draft`);
  }
  const withFund: ImportDraft = {
    ...draft,
    groups: [...draft.groups, emptyGroup(master, true, true)],
  };
  return rowIds.length > 0 ? assignRowsToFund(withFund, rowIds, master.code) : recount(withFund);
}

export function updateDraftFundMaster(
  draft: ImportDraft,
  code: string,
  patch: Partial<FundMaster>,
): ImportDraft {
  const group = draft.groups.find((item) => item.code === code);
  if (!group) throw new Error(`fund ${code} not found`);
  const nextCode = patch.code?.trim() || code;
  if (nextCode !== code && draft.groups.some((item) => item.code === nextCode)) {
    throw new Error(`fund ${nextCode} already exists`);
  }
  const master = { ...group.master, ...patch, code: nextCode };
  const groups = draft.groups.map((item) => {
    if (item.code !== code) return item;
    return {
      ...item,
      code: nextCode,
      name: master.name,
      master,
      rows: item.rows.map((row) => {
        const raw = rawDatesOf(row.transaction);
        const existingTruth = row.transaction.dateTruth;
        const truthOrigin = existingTruth?.origin;
        return {
          ...row,
          fundCode: nextCode,
          fundName: master.name,
          transaction: {
            ...row.transaction,
            fundCode: nextCode,
            rawDates: raw,
            dateTruth: existingTruth?.origin === "user-marked" ? existingTruth : resolveDateTruth(
              { ...raw, sourceLevel: row.transaction.sourceLevel },
              master,
              { origin: truthOrigin },
            ),
          },
        };
      }),
      valuations: item.valuations.map((valuation) => ({ ...valuation, fundCode: nextCode })),
    };
  });
  return recount({ ...draft, groups });
}

export function removeDraftFund(draft: ImportDraft, code: string): ImportDraft {
  const group = draft.groups.find((item) => item.code === code);
  if (!group || !group.isNew) return draft;
  const orphaned = group.rows.map((row) => ({
    ...row,
    fundCode: "",
    status: "unmatched" as const,
    selected: false,
    issues: [...row.issues, issue("warning", "没有匹配到基金，请选择已有基金或新建")],
    transaction: { ...row.transaction, fundCode: "" },
  }));
  return recount({
    ...draft,
    groups: draft.groups.filter((item) => item.code !== code),
    unmatched: [...draft.unmatched, ...orphaned],
  });
}

export function validateDraft(draft: ImportDraft): string[] {
  const blockers: string[] = [];
  const selectedUnmatched = draft.unmatched.filter((row) => row.selected);
  if (selectedUnmatched.length > 0) {
    blockers.push(`还有 ${selectedUnmatched.length} 行未匹配，请选择基金或新建`);
  }
  for (const group of draft.groups) {
    if (group.isNew && !group.confirmed) blockers.push(`新基金 ${group.code} 尚未确认`);
  }
  const selectedRows = allDraftRows(draft).filter((row) => row.selected);
  const selectedValuations = draft.groups.flatMap((group) => group.valuations).filter((item) => item.selected);
  const newFunds = draft.groups.filter((group) => group.isNew);
  if (selectedRows.length === 0 && selectedValuations.length === 0 && newFunds.length === 0) {
    const rows = allDraftRows(draft);
    const allDuplicates = rows.length > 0 && rows.every((row) => row.status === "duplicate");
    if (!allDuplicates) blockers.push("没有选中任何要导入的数据");
  }
  if (draft.groups.some((group) => group.isNew && draft.groups.filter((item) => item.code === group.code).length > 1)) {
    blockers.push("存在重复的新基金代码");
  }
  return blockers;
}

export function draftToCommitPlan(draft: ImportDraft): ImportCommitPlan {
  const blockers = validateDraft(draft);
  if (blockers.length > 0) throw new Error(blockers.join("；"));

  const newFunds = draft.groups.filter((group) => group.isNew).map((group) => group.master);
  const updates = draft.groups
    .map((group) => {
      const transactions = group.rows
        .filter((row) => row.selected && !row.dateMerge)
        .map((row) => row.transaction);
      const dateMerges = group.rows
        .map((row) => row.dateMerge)
        .filter((merge): merge is NonNullable<typeof merge> => Boolean(merge));
      const valuations: Valuation[] = group.valuations
        .filter((valuation) => valuation.selected)
        .map(({ id, selected, duplicate, issues, ...parsed }) => ({
          ...parsed,
          id,
          fundCode: group.code,
        }));
      const plan = draft.plans.find((item) => item.fundCode === group.code);
      return {
        code: group.code,
        transactions,
        valuations,
        dateMerges,
        plan,
        masterPatch: group.isNew
          ? {
              name: group.master.name,
              shortName: group.master.shortName,
              aliases: group.master.aliases,
              shareClass: group.master.shareClass,
              color: group.master.color,
            }
          : undefined,
      };
    })
    .filter((update) =>
      update.transactions.length > 0 || update.valuations.length > 0 ||
      update.dateMerges.length > 0 || update.plan,
    );

  const rows = allDraftRows(draft);
  const skipped = rows.filter((row) => !row.selected).length;
  const duplicates = rows.filter((row) => row.status === "duplicate").length;
  const errors = rows.filter((row) => row.issues.some((item) => item.severity === "error")).length;

  return {
    kind: draft.kind as ImportKind,
    fileName: draft.files.join(", "),
    platform: draft.platform,
    newFunds,
    updates,
    skipped,
    duplicates,
    errors,
  };
}
