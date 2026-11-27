import { hasOpenPosition } from "@/src/domain/fund";
import { aggregateMonthJudgments, analyzeRhythm, type RhythmAnalysis } from "@/src/domain/rhythm";
import type {
  FundBook,
  MonthJudgment,
  MonthJudgmentStatus,
  Portfolio,
  RhythmRecord,
  RhythmSegment,
} from "@/src/domain/types";

export interface DisciplineEntry {
  book: FundBook;
  analysis: RhythmAnalysis;
}

export interface CalendarCell {
  month: string;
  status: MonthJudgmentStatus;
  judgment?: MonthJudgment;
}

export interface DisciplineSummary {
  planned: number;
  invested: number;
  skipped: number;
  madeUp: number;
  paused: number;
  weakestStreak: number | null;
  longestStreak: number;
  monthlyFunds: number;
}

export function recordFor(records: RhythmRecord[], fundCode: string): RhythmRecord | undefined {
  return records.find((record) => record.fundCode === fundCode);
}

export function disciplineEntries(
  portfolio: Portfolio,
  records: RhythmRecord[],
  today: string,
): DisciplineEntry[] {
  return portfolio.funds
    .filter((book) => book.fund.status === "active" && hasOpenPosition(book))
    .map((book) => ({
      book,
      analysis: analyzeRhythm(book, today, recordFor(records, book.fund.fundCode ?? book.code)),
    }));
}

export function recentMonths(today: string, count = 12): string[] {
  const [year, month] = today.slice(0, 7).split("-").map(Number);
  const months: string[] = [];
  for (let offset = count - 1; offset >= 0; offset -= 1) {
    const date = new Date(Date.UTC(year, month - 1 - offset, 1));
    months.push(`${date.getUTCFullYear()}-${String(date.getUTCMonth() + 1).padStart(2, "0")}`);
  }
  return months;
}

export function monthGrid(analysis: RhythmAnalysis, today: string, count = 12): CalendarCell[] {
  const byMonth = new Map(analysis.months.map((judgment) => [judgment.month, judgment]));
  const currentMonth = today.slice(0, 7);
  return recentMonths(today, count).map((month) => {
    const existing = byMonth.get(month);
    const judgment = existing ?? (month === currentMonth
      ? { fundCode: analysis.fundCode, month, status: "no-data" as const, txIds: [] }
      : undefined);
    return { month, status: judgment?.status ?? "no-data", judgment };
  });
}

export function disciplineSummary(entries: DisciplineEntry[], month: string): DisciplineSummary {
  const aggregate = aggregateMonthJudgments(
    entries.map((entry) => ({ book: entry.book, analysis: entry.analysis })),
    month,
  );
  const monthly = entries.filter((entry) => entry.analysis.mode === "monthly" || entry.analysis.mode === "auto-debit");
  return {
    ...aggregate,
    weakestStreak: monthly.length > 0 ? Math.min(...monthly.map((entry) => entry.analysis.stats.current)) : null,
    longestStreak: monthly.length > 0 ? Math.max(...monthly.map((entry) => entry.analysis.stats.longest)) : 0,
    monthlyFunds: monthly.length,
  };
}

export const STATUS_LABELS: Record<MonthJudgmentStatus, string> = {
  executed: "执行",
  reduced: "减额",
  extra: "超额",
  skipped: "跳过",
  "made-up": "补投",
  paused: "暂停",
  "no-data": "—",
};

export function judgmentLabel(judgment: MonthJudgment): string {
  if (judgment.late && judgment.status === "executed") return "迟投";
  return STATUS_LABELS[judgment.status];
}

export function monthLabel(month: string): string {
  return `${Number(month.slice(5))}月`;
}

export function modeLabel(analysis: RhythmAnalysis): string {
  if (analysis.mode === "auto-debit") return "自动扣款 · 坚持见证";
  if (analysis.mode === "monthly") return "月度节奏";
  if (analysis.shortfallMonths > 0) return `节奏积累中，还差 ${analysis.shortfallMonths} 个月`;
  return "未检测到固定节奏";
}

export function latestSegment(segments: RhythmSegment[]): RhythmSegment | undefined {
  return segments.at(-1);
}
