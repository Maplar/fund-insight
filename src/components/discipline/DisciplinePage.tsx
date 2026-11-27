import { useState } from "react";
import { useNavigate } from "react-router-dom";
import { ArrowRight, FileText, LayoutDashboard, Plus } from "lucide-react";
import { Button } from "@/components/ui/button";
import { ColdStart } from "@/src/components/common/ColdStart";
import { PageHeader } from "@/src/components/common/PageHeader";
import { StatStrip } from "@/src/components/common/StatStrip";
import { useAppData } from "@/src/app/AppDataProvider";
import { dashboardPath, fundPath, reportPath } from "@/src/app/ledgerRoutes";
import { todayISO } from "@/src/domain/date";
import { formatCurrency, formatDate, formatPercent, formatSignedCurrency, signClass } from "@/src/domain/format";
import { portfolioMaturity, type PortfolioMetrics } from "@/src/domain/portfolio";
import type { Maturity } from "@/src/domain/maturity";
import type { MonthJudgment, RhythmRecord } from "@/src/domain/types";
import { useUiStore } from "@/src/state/uiStore";
import {
  disciplineEntries,
  disciplineSummary,
  latestSegment,
  modeLabel,
} from "./model";
import { RhythmCalendar } from "./RhythmCalendar";
import { RhythmDetailDialog } from "./RhythmDetailDialog";

function ReturnCard({
  metrics,
  maturity,
  hasValuation,
}: {
  metrics: PortfolioMetrics;
  maturity: Maturity;
  hasValuation: boolean;
}) {
  const absolute = hasValuation ? metrics.totalReturn : null;
  const annual = hasValuation ? metrics.xirr : null;
  const folded = maturity.xirrEmphasis === "folded";
  const missingValuation = metrics.missingValuationFundCodes.length;
  const maturityHint = maturity.holdingDays === null
    ? maturity.label
    : `${maturity.label} · 持有 ${maturity.holdingDays} 天`;
  return (
    <section
      className="mb-4 rounded-xl border border-[color:var(--site-border)] bg-[color:var(--site-surface)] px-4 py-4 sm:px-5"
      data-testid="dual-return"
    >
      <div className="mb-3 flex flex-wrap items-baseline justify-between gap-2">
        <span className="text-[14px] font-semibold">双收益率与成本</span>
        <span className="text-[10px] text-muted-foreground">绝对收益率与 XIRR 并排，短期年化不冒充长期结论</span>
      </div>
      <StatStrip
        columns={6}
        items={[
          {
            label: "绝对收益率",
            value: absolute === null ? "待估值" : formatPercent(absolute),
            hint: absolute === null ? "没有期末估值，不硬算" : "市值 + 分红 − 净投入",
            tone: absolute === null ? "text-muted-foreground" : signClass(absolute),
          },
          {
            label: folded ? "XIRR（短期参考）" : "XIRR",
            value: annual === null ? "待估值" : formatPercent(annual),
            hint: annual === null ? metrics.xirrReason ?? "没有期末市值" : maturityHint,
            tone: annual === null ? "text-muted-foreground" : folded ? "text-muted-foreground" : signClass(annual),
          },
          {
            label: "持有期",
            value: maturity.holdingDays === null ? "—" : `${maturity.holdingDays} 天`,
            hint: "首笔买入至数据截止",
          },
          {
            label: "期末市值",
            value: hasValuation ? formatCurrency(metrics.totalMarketValue) : "待估值",
            hint: hasValuation ? `共同截止 ${formatDate(metrics.asOfDate)}` : "待估值",
          },
          { label: "净投入", value: formatCurrency(metrics.totalNetInvested), hint: "买入 − 卖出" },
          {
            label: "累计收益",
            value: hasValuation ? formatSignedCurrency(metrics.totalPnl) : "待估值",
            hint: hasValuation ? "含分红" : "待估值",
            tone: hasValuation ? signClass(metrics.totalPnl) : "text-muted-foreground",
          },
        ]}
      />
      {missingValuation > 0 ? (
        <div className="mt-2 text-[10px] text-[color:var(--amber)]">
          另有 {missingValuation} 只基金待估值，未计入绝对收益率与 XIRR。
        </div>
      ) : null}
    </section>
  );
}

export function DisciplinePage() {
  const { portfolio, displayPortfolio, analytics, source, readOnly, rhythms, saveRhythm, loading } = useAppData();
  const navigate = useNavigate();
  const openManualEntry = useUiStore((state) => state.openManualEntry);
  const [selected, setSelected] = useState<{ fundCode: string; month: string } | null>(null);
  const liveToday = todayISO();
  const today = readOnly && portfolio ? portfolio.asOfDate : liveToday;

  if (loading && !portfolio) {
    return <div className="mx-auto max-w-[900px] px-4 py-16 text-center text-xs text-muted-foreground">正在读取账本…</div>;
  }

  if (!portfolio || portfolio.funds.length === 0) {
    return (
      <div className="mx-auto max-w-[900px] px-4 py-10">
        <div className="statement-frame px-5 py-6">
          <h1 className="serif text-[22px] font-semibold">执行对照</h1>
          <p className="mt-2 max-w-[70ch] text-[12px] leading-relaxed text-muted-foreground">
            {readOnly
              ? "这份演示快照没有基金记录。请回到明账查看或录入。"
              : "正常使用只有这一本大账本。先录入至少 3 个月的买入，才能推断你的投入节奏，看到计划与实投的对照。"}
          </p>
          {readOnly ? (
            <div className="mt-5">
              <Button variant="outline" className="" onClick={() => navigate("/")}>
                回到明账
              </Button>
            </div>
          ) : (
            <div className="mt-5">
              <ColdStart />
            </div>
          )}
        </div>
      </div>
    );
  }

  const entries = disciplineEntries(displayPortfolio ?? portfolio, rhythms, today);
  const currentMonth = today.slice(0, 7);
  const summary = disciplineSummary(entries, currentMonth);
  const sourceLabel = source === "real"
    ? "真实演示快照（已脱敏）· 只读"
    : source === "demo"
      ? "模拟演示快照（合成）· 只读"
      : "明账";
  const maturity = portfolioMaturity(displayPortfolio ?? portfolio, portfolio.asOfDate);
  const hasValuation = portfolio.funds.some((book) => book.valuations.length > 0);
  const monthHasAction = summary.invested + summary.skipped + summary.madeUp + summary.paused > 0;
  const selectedEntry = selected ? entries.find((entry) => entry.book.code === selected.fundCode) : undefined;
  const selectedJudgment: MonthJudgment | undefined = selectedEntry && selected
    ? selectedEntry.analysis.months.find((judgment) => judgment.month === selected.month) ??
      (selected.month === currentMonth
        ? { fundCode: selectedEntry.book.code, month: selected.month, status: "no-data", txIds: [] }
        : undefined)
    : undefined;
  const selectedRecord: RhythmRecord | undefined = selectedEntry
    ? rhythms.find((record) => record.fundCode === selectedEntry.book.code)
    : undefined;

  return (
    <div className="mx-auto w-full max-w-[1200px] px-4 py-4 sm:px-6">
      <PageHeader
        title="执行对照"
        meta={`${entries.length} 只基金 · ${currentMonth} · 数据截至 ${formatDate(portfolio.asOfDate)}`}
        actions={
          <>
            <span className="rounded-full border border-[color:var(--site-border)] px-2.5 py-1 text-[10px] text-muted-foreground">
              {sourceLabel} · 固定布局
            </span>
            <Button size="sm" variant="outline" onClick={() => navigate(reportPath(source))}>
              <FileText className="size-3.5" />
              看报告
            </Button>
            <Button size="sm" variant="outline" onClick={() => navigate(dashboardPath(source))}>
              <LayoutDashboard className="size-3.5" />
              看仪表盘
            </Button>
            {!readOnly ? (
              <Button size="sm" variant="outline" onClick={() => openManualEntry()}>
                <Plus className="size-3.5" />
                手动录入
              </Button>
            ) : null}
          </>
        }
      />
      <p className="mb-4 max-w-[75ch] text-[11px] leading-relaxed text-muted-foreground">
        从流水推断每只基金的投入节奏。执行月历与连续月数只陈述事实，不评价、不预测；跳过和补投都可以点开查看依据。
      </p>
      <div className="mb-4">
        <StatStrip
          columns={7}
          items={[
            { label: "本月计划", value: `${summary.planned} 笔`, hint: `${summary.monthlyFunds} 只月度节奏` },
            {
              label: "已执行",
              value: `${summary.invested} 笔`,
              hint: monthHasAction ? "窗口内或补投" : "本月进行中",
              tone: "text-[color:var(--site-accent)]",
            },
            {
              label: "跳过",
              value: `${summary.skipped} 笔`,
              hint: "窗口内无买入",
              tone: summary.skipped > 0 ? "text-[color:var(--site-audit)]" : undefined,
            },
            { label: "补投", value: `${summary.madeUp} 笔`, hint: "次月 1–10 日归属" },
            { label: "主动暂停", value: `${summary.paused} 笔`, hint: "不打断连续" },
            {
              label: "连续坚持",
              value: summary.weakestStreak === null ? "—" : `${summary.weakestStreak} 个月`,
              hint: "按最弱一只基金",
              tone: "text-[color:var(--site-accent)]",
            },
            {
              label: "历史最长",
              value: summary.monthlyFunds > 0 ? `${summary.longestStreak} 个月` : "—",
              hint: "逐只基金保留",
            },
          ]}
        />
      </div>

      {analytics ? <ReturnCard metrics={analytics.metrics} maturity={maturity} hasValuation={hasValuation} /> : null}

      {summary.monthlyFunds === 0 ? (
        <div className="mb-2 border border-rule bg-[color:var(--sheet)] px-3 py-2 text-[11px] text-muted-foreground">
          还没有检测到固定节奏。买入覆盖不足 3 个月时先积累；不定期投入同样值得记录，可在单基金页查看投资时间线与 XIRR。
        </div>
      ) : null}

      <div className="grid gap-2">
        {entries.map((entry) => {
          const { book, analysis } = entry;
          const segment = latestSegment(analysis.segments);
          return (
            <section key={book.code} className="border border-rule bg-[color:var(--sheet)] px-3 py-2.5" data-fund={book.code}>
              <div className="flex flex-wrap items-start justify-between gap-2">
                <div className="min-w-0">
                  <div className="flex flex-wrap items-baseline gap-2">
                    <span className="size-2 rounded-full" style={{ backgroundColor: book.fund.color }} aria-hidden="true" />
                    <span className="mono text-[11px] text-muted-foreground">{book.code}</span>
                    <span className="text-[13px] font-medium">{book.fund.shortName}</span>
                    <span className="border border-rule px-1 text-[9px] text-muted-foreground">{modeLabel(analysis)}</span>
                    {analysis.segments.length > 1 ? (
                      <span className="border border-[color:var(--pencil)] px-1 text-[9px] text-[color:var(--pencil)]" title="节奏分段已变化，点单基金节奏查看历史段">
                        已变更 {analysis.segments.length - 1} 次
                      </span>
                    ) : null}
                    {segment?.origin === "user-set" ? (
                      <span className="border border-[color:var(--pencil)] px-1 text-[9px] text-[color:var(--pencil)]">用户设定</span>
                    ) : null}
                  </div>
                  {analysis.mode !== "none" && segment ? (
                    <div className="mt-1 flex flex-wrap gap-x-3 gap-y-0.5 text-[9.5px] text-muted-foreground">
                      <span>锚点 {segment.anchorDay} 日</span>
                      <span>窗口 ±{segment.windowDays} 天</span>
                      <span>参考额 {formatCurrency(segment.referenceAmount)}</span>
                      <span>当前连续 {analysis.stats.current} 月</span>
                      <span>历史最长 {analysis.stats.longest} 月</span>
                    </div>
                  ) : null}
                </div>
                <div className="flex items-center gap-1.5">
                  <button
                    type="button"
                    className="inline-flex items-center gap-1 text-[10px] text-pine hover:underline"
                    onClick={() => navigate(`${fundPath(source, book.code)}?tab=plan`)}
                  >
                    单基金节奏
                    <ArrowRight className="size-3" />
                  </button>
                </div>
              </div>

              {analysis.mode === "none" ? (
                <div className="mt-2 border-t border-rule pt-2 text-[10.5px] text-muted-foreground">
                  {analysis.shortfallMonths > 0
                    ? `节奏积累中，还差 ${analysis.shortfallMonths} 个月；暂不做执行判定。`
                    : "未检测到固定节奏——不定期投入同样值得记录。"}
                </div>
              ) : (
                <div className="mt-2 border-t border-rule pt-2">
                  <RhythmCalendar analysis={analysis} today={today} onSelect={(judgment) => setSelected({ fundCode: book.code, month: judgment.month })} />
                  <div className="mt-1 text-[9px] text-muted-foreground">
                    点任一月份查看关窗交易与归属依据{readOnly ? "；演示只读" : "；可修正节奏参数或单月改判"}。
                  </div>
                </div>
              )}
            </section>
          );
        })}
      </div>

      {selectedEntry && selectedJudgment ? (
        <RhythmDetailDialog
          open
          onOpenChange={(open) => {
            if (!open) setSelected(null);
          }}
          book={selectedEntry.book}
          analysis={selectedEntry.analysis}
          judgment={selectedJudgment}
          record={selectedRecord}
          readOnly={readOnly}
          onSave={saveRhythm}
        />
      ) : null}
    </div>
  );
}
