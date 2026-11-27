import { useState } from "react";
import { useNavigate } from "react-router-dom";
import { ArrowLeft } from "lucide-react";
import { Button } from "@/components/ui/button";
import { useAppData } from "@/src/app/AppDataProvider";
import { disciplinePath } from "@/src/app/ledgerRoutes";
import { RhythmCalendar } from "@/src/components/discipline/RhythmCalendar";
import { RhythmDetailDialog } from "@/src/components/discipline/RhythmDetailDialog";
import { latestSegment, modeLabel } from "@/src/components/discipline/model";
import { todayISO } from "@/src/domain/date";
import { analyzeRhythm } from "@/src/domain/rhythm";
import { formatCurrency, formatDate } from "@/src/domain/format";
import type { MonthJudgment } from "@/src/domain/types";
import type { FundAnalytics } from "@/src/services/analytics";

export function RhythmPanel({ analytics }: { analytics: FundAnalytics }) {
  const { book } = analytics;
  const { source, readOnly, portfolio, rhythms, saveRhythm } = useAppData();
  const navigate = useNavigate();
  const [selected, setSelected] = useState<string | null>(null);
  const today = readOnly && portfolio ? portfolio.asOfDate : todayISO();
  const realCode = book.fund.fundCode ?? book.code;
  const record = rhythms.find((item) => item.fundCode === realCode);
  const analysis = analyzeRhythm(book, today, record);
  const segment = latestSegment(analysis.segments);
  const selectedJudgment: MonthJudgment | undefined = selected
    ? analysis.months.find((judgment) => judgment.month === selected) ??
      (selected === today.slice(0, 7)
        ? { fundCode: realCode, month: selected, status: "no-data", txIds: [] }
        : undefined)
    : undefined;

  return (
    <section className="grid gap-2 lg:grid-cols-[1.1fr_1fr]">
      <div className="statement-panel px-3 py-3">
        <div className="mb-2 flex flex-wrap items-baseline justify-between gap-2">
          <span className="serif text-[14px] font-semibold">节奏</span>
          <span className="text-[10px] text-muted-foreground">
            {modeLabel(analysis)} · 当前连续 {analysis.stats.current} 月 · 历史最长 {analysis.stats.longest} 月
          </span>
        </div>

        {analysis.mode === "none" ? (
          <div className="border border-rule bg-[color:var(--paper)]/50 px-3 py-4 text-[11px] leading-relaxed text-muted-foreground">
            {analysis.shortfallMonths > 0
              ? `节奏积累中，还差 ${analysis.shortfallMonths} 个月。至少覆盖 3 个自然月后才做执行判定。`
              : "未检测到固定节奏——不定期投入同样值得记录。"}
          </div>
        ) : (
          <>
            <div className="grid grid-cols-2 gap-2 border border-rule bg-[color:var(--paper)]/50 p-2 sm:grid-cols-4">
              <div>
                <div className="text-[9.5px] text-muted-foreground">锚点日</div>
                <div className="mono text-[13px]">{segment?.anchorDay ?? "—"}</div>
              </div>
              <div>
                <div className="text-[9.5px] text-muted-foreground">窗口</div>
                <div className="mono text-[13px]">±{segment?.windowDays ?? "—"} 天</div>
              </div>
              <div>
                <div className="text-[9.5px] text-muted-foreground">参考额</div>
                <div className="mono text-[13px]">{formatCurrency(segment?.referenceAmount ?? 0)}</div>
              </div>
              <div>
                <div className="text-[9.5px] text-muted-foreground">来源</div>
                <div className="text-[12px]">{segment?.origin === "user-set" ? "用户设定" : "推断"}</div>
              </div>
            </div>
            <div className="mt-2">
              <RhythmCalendar analysis={analysis} today={today} onSelect={(judgment) => setSelected(judgment.month)} />
            </div>
            <div className="mt-1 text-[9.5px] text-muted-foreground">
              点月份查看关窗交易与归属依据{readOnly ? "；只读演示" : "；可修正参数或单月改判"}。
            </div>
          </>
        )}
      </div>

      <div className="statement-panel px-3 py-3">
        <div className="mb-2 flex items-baseline justify-between">
          <span className="serif text-[14px] font-semibold">节奏分段</span>
          <Button size="xs" variant="outline" className="" onClick={() => navigate(disciplinePath(source))}>
            <ArrowLeft className="size-3" />
            执行对照
          </Button>
        </div>
        {analysis.segments.length === 0 ? (
          <div className="text-[10.5px] text-muted-foreground">还没有可显示的节奏分段。</div>
        ) : (
          <div className="space-y-1">
            {analysis.segments.map((item) => (
              <div key={item.id} className="border border-rule px-2 py-1.5 text-[10px]">
                <div className="flex flex-wrap items-baseline justify-between gap-1">
                  <span className="mono">
                    {formatDate(item.startDate)} — {item.endDate ? formatDate(item.endDate) : "至今"}
                  </span>
                  <span className="text-muted-foreground">{item.origin === "user-set" ? "用户设定" : "推断"}</span>
                </div>
                <div className="mt-0.5 text-muted-foreground">
                  锚点 {item.anchorDay} 日 · 窗口 ±{item.windowDays} 天 · 参考额 {formatCurrency(item.referenceAmount)} · {item.mode === "auto-debit" ? "自动扣款" : "月度节奏"}
                </div>
                {item.changeNote ? <div className="mt-0.5 text-[9.5px] text-muted-foreground">{item.changeNote}</div> : null}
              </div>
            ))}
          </div>
        )}
        <div className="mt-2 text-[9.5px] leading-relaxed text-muted-foreground">
          推断看历史，修正看事实。用户设定会保留编辑记录，不覆盖原始交易。
        </div>
      </div>

      {selectedJudgment ? (
        <RhythmDetailDialog
          open
          onOpenChange={(open) => {
            if (!open) setSelected(null);
          }}
          book={book}
          analysis={analysis}
          judgment={selectedJudgment}
          record={record}
          readOnly={readOnly}
          onSave={saveRhythm}
        />
      ) : null}
    </section>
  );
}
