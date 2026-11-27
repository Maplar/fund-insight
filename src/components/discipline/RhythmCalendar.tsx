import { cn } from "@/lib/utils";
import type { RhythmAnalysis } from "@/src/domain/rhythm";
import type { MonthJudgment, MonthJudgmentStatus } from "@/src/domain/types";
import { judgmentLabel, monthGrid, monthLabel, STATUS_LABELS } from "./model";

const CELL_STYLES: Record<MonthJudgmentStatus, string> = {
  executed:
    "border-[color:var(--site-border)] border-l-2 border-l-[color:var(--site-accent)] bg-[color:var(--site-surface)] text-ink",
  reduced: "border-[color:var(--amber)]/40 bg-[color:var(--amber)]/5 text-[color:var(--amber)]",
  extra: "border-[color:var(--site-border)] bg-[color:var(--site-accent-soft)] text-[color:var(--site-accent)]",
  skipped: "border-[color:var(--audit)]/40 bg-[color:var(--audit)]/5 text-[color:var(--audit)]",
  "made-up":
    "border-[color:var(--site-accent)]/50 border-dashed bg-[color:var(--site-accent-soft)] text-[color:var(--site-accent)]",
  paused: "border-[color:var(--site-border)] bg-[color:var(--site-bg)] text-muted-foreground",
  "no-data": "border-[color:var(--site-border)]/60 text-muted-foreground/60",
};

export function RhythmCalendar({
  analysis,
  today,
  onSelect,
  className,
}: {
  analysis: RhythmAnalysis;
  today: string;
  onSelect: (judgment: MonthJudgment) => void;
  className?: string;
}) {
  const cells = monthGrid(analysis, today, 12);
  return (
    <div className={cn("grid grid-cols-6 gap-1.5 sm:grid-cols-12", className)}>
      {cells.map((cell) => (
        <button
          key={cell.month}
          type="button"
          data-status={cell.status}
          disabled={!cell.judgment}
          aria-label={`${cell.month} ${cell.judgment ? judgmentLabel(cell.judgment) : STATUS_LABELS[cell.status]}`}
          title={`${cell.month} · ${cell.judgment ? judgmentLabel(cell.judgment) : STATUS_LABELS[cell.status]}`}
          onClick={() => cell.judgment && onSelect(cell.judgment)}
          className={cn(
            "flex min-h-[44px] flex-col items-start justify-between border px-2 py-1.5 text-left transition-colors disabled:cursor-default",
            CELL_STYLES[cell.status],
            cell.judgment ? "hover:brightness-95" : "",
          )}
        >
          <span className="mono text-[9.5px] opacity-70">{monthLabel(cell.month)}</span>
          <span className="text-[10.5px] font-medium">{cell.judgment ? judgmentLabel(cell.judgment) : STATUS_LABELS[cell.status]}</span>
        </button>
      ))}
    </div>
  );
}
