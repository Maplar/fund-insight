import { transactionAnchor } from "./dateTruth";
import type {
  FundBook,
  MonthJudgment,
  MonthJudgmentStatus,
  Plan,
  Portfolio,
  RhythmOverride,
  RhythmRecord,
  RhythmSegment,
  Transaction,
} from "./types";

const BUY_TYPES = new Set(["buy", "conversion_in"]);

export interface RhythmAnalysis {
  fundCode: string;
  segments: RhythmSegment[];
  months: MonthJudgment[];
  stats: { current: number; longest: number; paused: number };
  coverageMonths: number;
  monthlyRatio: number;
  shortfallMonths: number;
  mode: "monthly" | "none" | "auto-debit";
}

export interface JudgmentExplanation {
  month: string;
  windowStart: string;
  windowEnd: string;
  txIds: string[];
  reason: string;
  segmentId?: string;
}

export interface RhythmAggregate {
  planned: number;
  invested: number;
  skipped: number;
  madeUp: number;
  paused: number;
}

interface BuyEntry {
  tx: Transaction;
  date: string;
  day: number;
}

interface MonthStat {
  month: string;
  firstDay: number;
  total: number;
  txs: BuyEntry[];
}

const pad = (value: number) => String(value).padStart(2, "0");

function monthOf(date: string): string {
  return date.slice(0, 7);
}

function daysInMonth(month: string): number {
  const [year, monthNumber] = month.split("-").map(Number);
  return new Date(Date.UTC(year, monthNumber, 0)).getUTCDate();
}

function monthStart(month: string): string {
  return `${month}-01`;
}

function monthEnd(month: string): string {
  return `${month}-${pad(daysInMonth(month))}`;
}

function addDays(date: string, days: number): string {
  const value = new Date(`${date}T00:00:00Z`);
  value.setUTCDate(value.getUTCDate() + days);
  return value.toISOString().slice(0, 10);
}

function addMonths(month: string, delta: number): string {
  const [year, monthNumber] = month.split("-").map(Number);
  const date = new Date(Date.UTC(year, monthNumber - 1 + delta, 1));
  return `${date.getUTCFullYear()}-${pad(date.getUTCMonth() + 1)}`;
}

function prevMonth(month: string): string {
  return addMonths(month, -1);
}

function monthList(start: string, end: string): string[] {
  if (start > end) return [];
  const months: string[] = [];
  let current = start;
  while (current <= end) {
    months.push(current);
    current = addMonths(current, 1);
  }
  return months;
}

function clamp(value: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, value));
}

function median(values: number[]): number {
  if (values.length === 0) return 0;
  const sorted = [...values].sort((a, b) => a - b);
  const middle = Math.floor(sorted.length / 2);
  return sorted.length % 2 === 0 ? (sorted[middle - 1] + sorted[middle]) / 2 : sorted[middle];
}

function round2(value: number): number {
  return Math.round(value * 100) / 100;
}

function dayOf(date: string): number {
  return Number(date.slice(8, 10));
}

function collectBuys(book: FundBook, today: string): BuyEntry[] {
  return book.transactions
    .filter((tx) => tx.status === "confirmed" && BUY_TYPES.has(tx.type) && tx.amount > 0)
    .map((tx) => ({ tx, date: transactionAnchor(tx) }))
    .filter((entry) => Boolean(entry.date) && entry.date <= today)
    .map((entry) => ({ ...entry, day: dayOf(entry.date) }))
    .sort((a, b) => a.date.localeCompare(b.date) || a.tx.id.localeCompare(b.tx.id));
}

function groupMonths(entries: BuyEntry[]): Map<string, MonthStat> {
  const months = new Map<string, MonthStat>();
  for (const entry of entries) {
    const month = monthOf(entry.date);
    const stat = months.get(month) ?? { month, firstDay: entry.day, total: 0, txs: [] };
    stat.total += entry.tx.amount;
    stat.firstDay = Math.min(stat.firstDay, entry.day);
    stat.txs.push(entry);
    months.set(month, stat);
  }
  return months;
}

interface History {
  entries: BuyEntry[];
  byMonth: Map<string, MonthStat>;
  buyMonths: string[];
  completedMonths: string[];
  rhythmMonths: string[];
  monthsWithBuy: string[];
  baselineMonths: string[];
  coverage: number;
  ratio: number;
}

const historyCache = new WeakMap<FundBook, { today: string; history: History }>();
const analysisCache = new WeakMap<FundBook, {
  today: string;
  record?: RhythmRecord;
  overrides?: RhythmOverride[];
  analysis: RhythmAnalysis;
}>();

function historyOf(book: FundBook, today: string): History {
  const cached = historyCache.get(book);
  if (cached?.today === today) return cached.history;
  const history = buildHistory(book, today);
  historyCache.set(book, { today, history });
  return history;
}

function buildHistory(book: FundBook, today: string): History {
  const entries = collectBuys(book, today);
  const byMonth = groupMonths(entries);
  const buyMonths = [...byMonth.keys()].sort();
  if (buyMonths.length === 0) {
    return {
      entries, byMonth, buyMonths, completedMonths: [], rhythmMonths: [],
      monthsWithBuy: [], baselineMonths: [], coverage: 0, ratio: 0,
    };
  }
  const currentMonth = today.slice(0, 7);
  const lastCompleted = prevMonth(currentMonth);
  const firstMonth = buyMonths[0];
  const completedMonths = firstMonth <= lastCompleted ? monthList(firstMonth, lastCompleted) : [];
  const currentHasBuy = byMonth.has(currentMonth);
  const rhythmMonths = [...completedMonths, ...(currentHasBuy ? [currentMonth] : [])];
  const monthsWithBuy = rhythmMonths.filter((month) => byMonth.has(month));
  const baselineMonths = monthsWithBuy.filter((month) => completedMonths.includes(month));
  return {
    entries,
    byMonth,
    buyMonths,
    completedMonths,
    rhythmMonths,
    monthsWithBuy,
    baselineMonths: baselineMonths.length > 0 ? baselineMonths : monthsWithBuy,
    coverage: buyMonths.length,
    ratio: rhythmMonths.length > 0 ? monthsWithBuy.length / rhythmMonths.length : 0,
  };
}

function anchorOf(months: string[], byMonth: Map<string, MonthStat>): number {
  const days = months.map((month) => byMonth.get(month)?.firstDay).filter((day): day is number => day !== undefined);
  return clamp(Math.round(median(days)), 1, 28);
}

function referenceOf(months: string[], byMonth: Map<string, MonthStat>): number {
  return round2(median(months.map((month) => byMonth.get(month)?.total ?? 0)));
}

function autoDebit(monthStats: MonthStat[]): boolean {
  const recent = monthStats.slice(-3);
  if (recent.length < 3) return false;
  if (monthList(recent[0].month, recent[2].month).length !== 3) return false;
  if (!recent.every((stat) => stat.firstDay === recent[0].firstDay && stat.total === recent[0].total)) return false;
  return recent.every((stat) => stat.txs.some((entry) =>
    /定投|自动扣款/.test(`${entry.tx.channel} ${entry.tx.note ?? ""} ${entry.tx.rawTypeText ?? ""}`),
  ));
}

function noneSegment(book: FundBook, history: History, changeNote: string): RhythmSegment[] {
  if (history.buyMonths.length === 0) return [];
  const firstMonth = history.buyMonths[0];
  return [{
    id: `seg-${book.code}-${firstMonth}-none`,
    fundCode: book.code,
    startDate: monthStart(firstMonth),
    anchorDay: anchorOf(history.baselineMonths, history.byMonth),
    windowDays: 5,
    referenceAmount: referenceOf(history.baselineMonths, history.byMonth),
    amountTolerance: 0.3,
    mode: "none",
    origin: "inferred",
    changeNote,
  }];
}

export function inferRhythm(book: FundBook, today: string): RhythmSegment[] {
  const history = historyOf(book, today);
  if (history.buyMonths.length === 0) return [];
  const shortfall = Math.max(0, 3 - history.coverage);
  if (shortfall > 0) return noneSegment(book, history, `节奏积累中，还差 ${shortfall} 个月`);
  if (history.ratio < 0.6) return noneSegment(book, history, "未检测到固定节奏——不定期投入同样值得记录");

  const executed = history.baselineMonths
    .map((month) => history.byMonth.get(month))
    .filter((stat): stat is MonthStat => Boolean(stat));
  const baseline = executed.slice(0, Math.min(3, executed.length));
  let anchorDay = anchorOf(baseline.map((stat) => stat.month), history.byMonth);
  let referenceAmount = referenceOf(baseline.map((stat) => stat.month), history.byMonth);
  const segments: RhythmSegment[] = [{
    id: `seg-${book.code}-${baseline[0]?.month ?? history.buyMonths[0]}-1`,
    fundCode: book.code,
    startDate: monthStart(baseline[0]?.month ?? history.buyMonths[0]),
    anchorDay,
    windowDays: 5,
    referenceAmount,
    amountTolerance: 0.3,
    mode: "monthly",
    origin: "inferred",
  }];

  for (let index = 2; index < executed.length; index += 1) {
    const run = executed.slice(index - 2, index + 1);
    const dayShift = run.every((stat) => Math.abs(stat.firstDay - anchorDay) > 7);
    const amountShift = referenceAmount > 0 &&
      run.every((stat) => Math.abs(stat.total - referenceAmount) / referenceAmount > 0.5);
    if (!dayShift && !amountShift) continue;
    const previous = segments.at(-1)!;
    previous.endDate = monthEnd(prevMonth(run[0].month));
    anchorDay = clamp(Math.round(median(run.map((stat) => stat.firstDay))), 1, 28);
    referenceAmount = round2(median(run.map((stat) => stat.total)));
    segments.push({
      id: `seg-${book.code}-${run[0].month}-${segments.length + 1}`,
      fundCode: book.code,
      startDate: monthStart(run[0].month),
      anchorDay,
      windowDays: 5,
      referenceAmount,
      amountTolerance: 0.3,
      mode: "monthly",
      origin: "inferred",
      changeNote: `节奏变更：${run[0].month} 起锚点/金额调整`,
    });
  }

  for (const segment of segments) {
    const monthsInSegment = executed.filter((stat) =>
      monthStart(stat.month) >= segment.startDate &&
      (!segment.endDate || monthEnd(stat.month) <= segment.endDate),
    );
    if (monthsInSegment.length > 0) {
      segment.anchorDay = anchorOf(monthsInSegment.map((stat) => stat.month), history.byMonth);
      segment.referenceAmount = referenceOf(monthsInSegment.map((stat) => stat.month), history.byMonth);
    }
  }
  if (autoDebit(executed)) {
    segments[segments.length - 1].mode = "auto-debit";
  }
  return segments;
}

export function rhythmSegmentForMonth(segments: RhythmSegment[], month: string): RhythmSegment | undefined {
  const start = monthStart(month);
  const end = monthEnd(month);
  return segments.find((segment) => segment.startDate <= end && (!segment.endDate || segment.endDate >= start));
}

function segmentForMonth(segments: RhythmSegment[], month: string): RhythmSegment | undefined {
  return rhythmSegmentForMonth(segments, month);
}

function windowOf(segment: RhythmSegment, month: string): { start: string; end: string } {
  const lastDay = daysInMonth(month);
  const from = clamp(segment.anchorDay - segment.windowDays, 1, lastDay);
  const to = clamp(segment.anchorDay + segment.windowDays, 1, lastDay);
  return { start: `${month}-${pad(from)}`, end: `${month}-${pad(to)}` };
}

function inWindow(txs: BuyEntry[] | undefined, window: { start: string; end: string }): BuyEntry[] {
  return (txs ?? []).filter((entry) => entry.date >= window.start && entry.date <= window.end);
}

function amountStatus(total: number, segment: RhythmSegment): MonthJudgmentStatus {
  const low = segment.referenceAmount * (1 - segment.amountTolerance);
  const high = segment.referenceAmount * (1 + segment.amountTolerance);
  if (total < low) return "reduced";
  if (total > high) return "extra";
  return "executed";
}

export function judgeMonths(
  book: FundBook,
  segments: RhythmSegment[],
  overrides: RhythmOverride[],
  today: string,
): MonthJudgment[] {
  if (segments.length === 0 || segments.every((segment) => segment.mode === "none")) return [];
  const history = historyOf(book, today);
  if (history.buyMonths.length === 0) return [];
  const currentMonth = today.slice(0, 7);
  const lastCompleted = prevMonth(currentMonth);
  const firstMonth = history.buyMonths[0];
  const months = firstMonth <= lastCompleted ? monthList(firstMonth, lastCompleted) : [];
  const currentHasData = history.byMonth.has(currentMonth) || overrides.some((item) => item.month === currentMonth);
  if (currentHasData && !months.includes(currentMonth)) months.push(currentMonth);

  return months.map((month) => {
    const segment = segmentForMonth(segments, month);
    const override = overrides.find((item) => item.month === month);
    if (!segment || segment.mode === "none") {
      return withOverride({
        fundCode: book.code, month, status: "no-data", txIds: [],
      }, override);
    }
    const window = windowOf(segment, month);
    const cap = monthEnd(month);
    const graceCandidate = addDays(window.end, 7);
    const graceEnd = graceCandidate > cap ? cap : graceCandidate;
    const stat = history.byMonth.get(month);
    const windowTxs = inWindow(stat?.txs, window);
    const graceTxs = (stat?.txs ?? []).filter((entry) => entry.date > window.end && entry.date <= graceEnd);
    const evidence = windowTxs.length > 0 ? windowTxs : graceTxs;
    const late = windowTxs.length === 0 && graceTxs.length > 0;
    let judgment: MonthJudgment;
    if (evidence.length > 0) {
      judgment = {
        fundCode: book.code,
        month,
        status: amountStatus(stat?.total ?? 0, segment),
        txIds: evidence.map((entry) => entry.tx.id),
        late,
      };
    } else if (month === currentMonth && !override) {
      const graceOpen = today.slice(0, 10) <= graceEnd;
      judgment = { fundCode: book.code, month, status: graceOpen ? "no-data" : "skipped", txIds: [] };
    } else {
      const nextMonth = addMonths(month, 1);
      const nextSegment = segmentForMonth(segments, nextMonth) ?? segment;
      const nextStat = history.byMonth.get(nextMonth);
      const nextWindow = windowOf(nextSegment, nextMonth);
      const nextWindowTxs = inWindow(nextStat?.txs, nextWindow);
      const early = (nextStat?.txs ?? []).filter((entry) => entry.day <= 15);
      if (nextStat && nextWindowTxs.length === 0 && early.length > 0) {
        judgment = {
          fundCode: book.code,
          month,
          status: "made-up",
          txIds: early.map((entry) => entry.tx.id),
          makeupFor: month,
        };
      } else {
        judgment = { fundCode: book.code, month, status: "skipped", txIds: [] };
      }
    }
    return withOverride(judgment, override);
  });
}

function withOverride(judgment: MonthJudgment, override: RhythmOverride | undefined): MonthJudgment {
  if (!override) return judgment;
  const keepEvidence = override.status === "executed" || override.status === "reduced" ||
    override.status === "extra" || override.status === "made-up";
  return {
    ...judgment,
    status: override.status,
    txIds: keepEvidence ? judgment.txIds : [],
    makeupFor: override.status === "made-up" ? judgment.makeupFor : undefined,
    override: { status: override.status, reason: override.reason, at: override.at },
  };
}

const STATUS_LABELS: Record<MonthJudgmentStatus, string> = {
  executed: "执行",
  reduced: "减额执行",
  extra: "超额执行",
  skipped: "跳过",
  "made-up": "补投",
  paused: "主动暂停",
  "no-data": "无数据",
};

function statsFor(judgments: MonthJudgment[]): { current: number; longest: number; paused: number } {
  let current = 0;
  for (let index = judgments.length - 1; index >= 0; index -= 1) {
    const status = judgments[index].status;
    if (status === "no-data" || status === "paused") continue;
    if (status === "reduced" || status === "extra") continue;
    if (status === "skipped") break;
    current += 1;
  }
  let longest = 0;
  let run = 0;
  let paused = 0;
  for (const judgment of judgments) {
    if (judgment.status === "paused") {
      paused += 1;
      continue;
    }
    if (judgment.status === "no-data") continue;
    if (judgment.status === "reduced" || judgment.status === "extra") continue;
    if (judgment.status === "skipped") {
      run = 0;
      continue;
    }
    run += 1;
    longest = Math.max(longest, run);
  }
  return { current, longest, paused };
}

export function streakStats(
  judgments: MonthJudgment[],
  segments?: RhythmSegment[],
): { current: number; longest: number; paused: number } {
  if (!segments || segments.length === 0) return statsFor(judgments);
  const combined = { current: 0, longest: 0, paused: 0 };
  segments.forEach((segment, index) => {
    const startMonth = segment.startDate.slice(0, 7);
    const endMonth = segment.endDate?.slice(0, 7) ?? "9999-12";
    const subset = judgments.filter((judgment) => judgment.month >= startMonth && judgment.month <= endMonth);
    const stats = statsFor(subset);
    combined.longest = Math.max(combined.longest, stats.longest);
    combined.paused += stats.paused;
    if (index === segments.length - 1) combined.current = stats.current;
  });
  return combined;
}

export function analyzeRhythm(
  book: FundBook,
  today: string,
  record?: RhythmRecord,
  overrides?: RhythmOverride[],
): RhythmAnalysis {
  const cached = analysisCache.get(book);
  if (cached && cached.today === today && cached.record === record && cached.overrides === overrides) {
    return cached.analysis;
  }
  const history = historyOf(book, today);
  const segments = record?.segments.length ? record.segments : inferRhythm(book, today);
  const effectiveOverrides = overrides ?? record?.overrides ?? [];
  const mode = segments.at(-1)?.mode ?? "none";
  const months = mode === "none" ? [] : judgeMonths(book, segments, effectiveOverrides, today);
  const analysis: RhythmAnalysis = {
    fundCode: book.code,
    segments,
    months,
    stats: streakStats(months, segments),
    coverageMonths: history.coverage,
    monthlyRatio: history.ratio,
    shortfallMonths: Math.max(0, 3 - history.coverage),
    mode,
  };
  analysisCache.set(book, { today, record, overrides, analysis });
  return analysis;
}

export function explainJudgment(judgment: MonthJudgment, segments: RhythmSegment[]): JudgmentExplanation {
  const segment = segmentForMonth(segments, judgment.month);
  if (!segment) {
    return { month: judgment.month, windowStart: "", windowEnd: "", txIds: judgment.txIds, reason: "没有匹配的节奏分段" };
  }
  const window = windowOf(segment, judgment.month);
  if (judgment.override) {
    return {
      month: judgment.month,
      windowStart: window.start,
      windowEnd: window.end,
      txIds: judgment.txIds,
      reason: `用户将本月改判为「${STATUS_LABELS[judgment.override.status]}」${judgment.override.reason ? `：${judgment.override.reason}` : ""}。窗口 ${window.start} 至 ${window.end}。`,
      segmentId: segment.id,
    };
  }
  let reason: string;
  switch (judgment.status) {
    case "executed":
    case "reduced":
    case "extra":
      reason = `该月窗口 ${window.start} 至 ${window.end} 内有 ${judgment.txIds.length} 笔买入；金额相对参考额 ${segment.referenceAmount} 为${judgment.status === "reduced" ? "减额" : judgment.status === "extra" ? "超额" : "足额"}。${judgment.late ? "买入发生在窗口后 7 天宽限内，记为迟投，不打断连续。" : ""}`;
      break;
    case "made-up":
      reason = `该月窗口 ${window.start} 至 ${window.end} 内没有买入；次月 1–10 日的买入且次月窗口无买入，归属为本月补投。`;
      break;
    case "paused":
      reason = `本月标记为主动暂停。窗口 ${window.start} 至 ${window.end}。`;
      break;
    case "skipped":
      reason = `该月窗口 ${window.start} 至 ${window.end} 内没有买入，且次月 1–10 日没有可归属的补投。`;
      break;
    default:
      reason = `本月窗口 ${window.start} 至 ${window.end} 尚未完成或暂无买入。`;
  }
  return {
    month: judgment.month,
    windowStart: window.start,
    windowEnd: window.end,
    txIds: judgment.txIds,
    reason,
    segmentId: segment.id,
  };
}

export function aggregateMonthJudgments(
  entries: { book: FundBook; analysis: RhythmAnalysis }[],
  month: string,
): RhythmAggregate {
  const aggregate: RhythmAggregate = { planned: 0, invested: 0, skipped: 0, madeUp: 0, paused: 0 };
  for (const entry of entries) {
    const segment = segmentForMonth(entry.analysis.segments, month);
    if (!segment || segment.mode === "none") continue;
    aggregate.planned += 1;
    const judgment = entry.analysis.months.find((item) => item.month === month);
    if (!judgment) continue;
    if (judgment.status === "executed" || judgment.status === "reduced" || judgment.status === "extra") {
      aggregate.invested += 1;
    } else if (judgment.status === "made-up") {
      aggregate.invested += 1;
      aggregate.madeUp += 1;
    } else if (judgment.status === "skipped") {
      aggregate.skipped += 1;
    } else if (judgment.status === "paused") {
      aggregate.paused += 1;
    }
  }
  return aggregate;
}

function planSegment(book: FundBook, plan: Plan, today: string): RhythmSegment {
  const history = historyOf(book, today);
  const anchorDay = history.baselineMonths.length > 0
    ? anchorOf(history.baselineMonths, history.byMonth)
    : clamp(dayOf(today), 1, 28);
  const referenceAmount = plan.monthlyPlan > 0
    ? plan.monthlyPlan
    : plan.weeklyAmount > 0
      ? round2(plan.weeklyAmount * 4)
      : referenceOf(history.baselineMonths, history.byMonth);
  const firstDate = history.entries[0]?.date ?? today;
  return {
    id: `seg-${book.code}-legacy`,
    fundCode: book.code,
    startDate: monthStart(monthOf(firstDate)),
    anchorDay,
    windowDays: 5,
    referenceAmount,
    amountTolerance: 0.3,
    mode: "monthly",
    origin: "user-set",
    changeNote: "由旧定投计划迁移",
  };
}

export function migratePlansToRhythms(
  portfolio: Portfolio,
  existing: RhythmRecord[],
  today = portfolio.asOfDate,
): RhythmRecord[] {
  const records = new Map(existing.map((record) => [record.key, record]));
  let changed = false;
  for (const book of portfolio.funds) {
    if (!book.plan) continue;
    const key = `user:${book.code}`;
    if (records.has(key)) continue;
    if (book.plan.monthlyPlan <= 0 && book.plan.weeklyAmount <= 0) continue;
    records.set(key, {
      key,
      fundCode: book.code,
      segments: [planSegment(book, book.plan, today)],
      overrides: [],
    });
    changed = true;
  }
  return changed ? [...records.values()].sort((a, b) => a.key.localeCompare(b.key)) : existing;
}

function rhythmEdit(at: string, field: string, from: unknown, to: unknown, reason?: string) {
  return {
    id: `rhythm-edit-${field}-${at}`,
    at,
    field,
    from: from === null || from === undefined ? null : typeof from === "string" ? from : JSON.stringify(from),
    to: to === null || to === undefined ? null : typeof to === "string" ? to : JSON.stringify(to),
    reason,
  };
}

export function applyUserSegment(
  record: RhythmRecord,
  patch: Partial<RhythmSegment>,
  at: string,
  reason?: string,
  segmentId?: string,
): RhythmRecord {
  const targetIndex = segmentId
    ? record.segments.findIndex((segment) => segment.id === segmentId)
    : record.segments.length - 1;
  const target = targetIndex >= 0 ? record.segments[targetIndex] : undefined;
  if (!target) {
    const created: RhythmSegment = {
      id: `user-${record.fundCode}-${at}`,
      fundCode: record.fundCode,
      startDate: patch.startDate ?? `${at.slice(0, 7)}-01`,
      anchorDay: clamp(patch.anchorDay ?? 1, 1, 28),
      windowDays: clamp(patch.windowDays ?? 5, 0, 20),
      referenceAmount: Math.max(0, patch.referenceAmount ?? 0),
      amountTolerance: clamp(patch.amountTolerance ?? 0.3, 0, 1),
      mode: patch.mode ?? "monthly",
      origin: "user-set",
      changeNote: patch.changeNote,
    };
    return { ...record, segments: [created], edits: [...(record.edits ?? []), rhythmEdit(at, "rhythmSegment", null, created, reason)] };
  }
  const updated: RhythmSegment = {
    ...target,
    ...patch,
    id: `user-${record.fundCode}-${at}`,
    anchorDay: clamp(patch.anchorDay ?? target.anchorDay, 1, 28),
    windowDays: clamp(patch.windowDays ?? target.windowDays, 0, 20),
    referenceAmount: Math.max(0, patch.referenceAmount ?? target.referenceAmount),
    amountTolerance: clamp(patch.amountTolerance ?? target.amountTolerance, 0, 1),
    origin: "user-set",
  };
  return {
    ...record,
    segments: record.segments.map((segment, index) => index === targetIndex ? updated : segment),
    edits: [...(record.edits ?? []), rhythmEdit(at, "rhythmSegment", target, updated, reason)],
  };
}

export function applyMonthOverride(
  record: RhythmRecord,
  month: string,
  status: MonthJudgmentStatus,
  reason: string,
  at: string,
): RhythmRecord {
  const previous = record.overrides.find((item) => item.month === month) ?? null;
  const overrides = record.overrides.filter((item) => item.month !== month);
  const next = { month, status, reason, at };
  overrides.push(next);
  return {
    ...record,
    overrides: overrides.sort((a, b) => a.month.localeCompare(b.month)),
    edits: [...(record.edits ?? []), rhythmEdit(at, "monthJudgment", previous, next, reason)],
  };
}
