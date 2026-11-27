import { useMemo, useState } from "react";
import { useLocation, useNavigate } from "react-router-dom";
import { ArrowLeft, FileJson, LayoutDashboard, Printer } from "lucide-react";
import { Button } from "@/components/ui/button";
import { useAppData } from "@/src/app/AppDataProvider";
import { dashboardPath, disciplinePath } from "@/src/app/ledgerRoutes";
import { STATUS_LABELS, monthLabel } from "@/src/components/discipline/model";
import { todayISO } from "@/src/domain/date";
import { formatCurrency, formatDate, formatPercent, formatSignedCurrency, signClass } from "@/src/domain/format";
import {
  computeReport,
  resolveReportPeriod,
  type ReportFund,
  type ReportPeriod,
  type ReportPeriodKind,
} from "@/src/domain/report";
import { downloadText } from "@/src/lib/download";

const PREFS_KEY = "fund-insight-ui";
const KINDS: { value: ReportPeriodKind; label: string }[] = [
  { value: "month", label: "本月" },
  { value: "quarter", label: "本季" },
  { value: "year", label: "本年" },
];

interface PeriodState {
  kind: ReportPeriodKind;
  anchor: string;
  from: string;
  to: string;
}

function validDate(value: string | null | undefined): value is string {
  return Boolean(value) && /^\d{4}-\d{2}-\d{2}$/.test(value!);
}

function readInitialPeriod(today: string): PeriodState {
  if (typeof window === "undefined") return { kind: "year", anchor: today, from: "", to: "" };
  const params = new URLSearchParams(window.location.search);
  const kind = params.get("kind");
  const from = params.get("from");
  const to = params.get("to");
  const anchor = params.get("anchor") ?? today;
  if (validDate(from) && validDate(to)) return { kind: "custom", anchor, from, to };
  if (kind === "month" || kind === "quarter" || kind === "year") return { kind, anchor, from: "", to: "" };
  try {
    const prefs = JSON.parse(localStorage.getItem(PREFS_KEY) ?? "{}") as { reportPeriod?: PeriodState };
    const saved = prefs.reportPeriod;
    if (saved && ["month", "quarter", "year", "custom"].includes(saved.kind)) {
      return {
        kind: saved.kind,
        anchor: validDate(saved.anchor) ? saved.anchor : today,
        from: validDate(saved.from) ? saved.from : "",
        to: validDate(saved.to) ? saved.to : "",
      };
    }
  } catch {
    // Use the default period when local preferences are unavailable.
  }
  return { kind: "year", anchor: today, from: "", to: "" };
}

function Metric({ label, value, hint, tone }: { label: string; value: string; hint?: string; tone?: string }) {
  return (
    <div className="min-w-0">
      <div className="text-[9.5px] text-muted-foreground">{label}</div>
      <div className={`mono mt-0.5 truncate text-[18px] font-semibold leading-tight ${tone ?? ""}`}>{value}</div>
      {hint ? <div className="mt-0.5 text-[9px] text-muted-foreground">{hint}</div> : null}
    </div>
  );
}

function FundSection({ fund }: { fund: ReportFund }) {
  const maxMonthly = Math.max(1, ...fund.monthly.map((month) => month.total));
  const managed = fund.execution.segments.length > 0;
  const foldedXirr = fund.maturity.xirrEmphasis === "folded";
  return (
    <section className="report-card border border-[color:var(--site-border)] bg-[color:var(--site-surface)] px-3 py-3">
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div className="min-w-0">
          <div className="flex flex-wrap items-baseline gap-2">
            <span className="size-2 rounded-full" style={{ backgroundColor: fund.color }} aria-hidden="true" />
            <span className="mono text-[11px] text-muted-foreground">{fund.code}</span>
            <span className="text-[13px] font-medium">{fund.shortName}</span>
            <span className="border border-[color:var(--site-border)] px-1 text-[9px] text-muted-foreground">{fund.maturity.label}</span>
            <span className="border border-[color:var(--site-border)] px-1 text-[9px] text-muted-foreground">
              主口径 {fund.basis === "trade" ? "申购日" : "确认日"} · 真实 {Math.round(fund.realPct * 100)}%
            </span>
          </div>
          <div className="mt-1 flex flex-wrap gap-x-3 gap-y-0.5 text-[9.5px] text-muted-foreground">
            {managed ? (
              <>
                <span>区间计划 {fund.execution.planned}</span>
                <span>已执行 {fund.execution.invested}</span>
                <span>跳过 {fund.execution.skipped}</span>
                <span>补投 {fund.execution.madeUp}</span>
                <span>暂停 {fund.execution.paused}</span>
                <span>连续 {fund.execution.streakStart} → {fund.execution.streakEnd} 月</span>
              </>
            ) : (
              <span>未设节奏 · 仅列示区间投入</span>
            )}
            {fund.pendingCount > 0 ? <span className="text-[color:var(--amber)]">在途 {fund.pendingCount} 笔</span> : null}
          </div>
        </div>
      </div>

      {fund.rhythmChanged ? (
        <div className="mt-2 border border-[color:var(--pencil)]/40 bg-[color:var(--pencil)]/5 px-2 py-1 text-[10px] text-[color:var(--pencil)]">
          {fund.rhythmChangeNote}
        </div>
      ) : null}

      <div className="mt-2 grid gap-2 sm:grid-cols-2">
        <div className="space-y-1">
          {!managed ? (
            <div className="text-[10.5px] text-muted-foreground">未设节奏，仅列示区间投入；可在纪律视图设定参考额。</div>
          ) : (
            fund.execution.segments.map((group) => (
              <div key={group.segment.id} className="border border-[color:var(--site-border)] px-2 py-1.5">
                <div className="flex flex-wrap items-baseline justify-between gap-1 text-[9.5px]">
                  <span className="mono">
                    {formatDate(group.segment.startDate)} — {group.segment.endDate ? formatDate(group.segment.endDate) : "至今"}
                  </span>
                  <span className="text-muted-foreground">
                    锚点 {group.segment.anchorDay} 日 · 窗口 ±{group.segment.windowDays} 天 · 参考额 {formatCurrency(group.segment.referenceAmount)}
                  </span>
                </div>
                <div className="mt-1 flex flex-wrap gap-1">
                  {group.judgments.map((judgment) => (
                    <span
                      key={judgment.month}
                      className={`border px-1 py-0.5 text-[9px] ${
                        judgment.status === "skipped"
                          ? "border-[color:var(--audit)] text-[color:var(--audit)]"
                          : judgment.status === "paused"
                            ? "border-[color:var(--site-border)] text-muted-foreground"
                            : judgment.status === "made-up"
                              ? "border-dashed border-[color:var(--pine)] text-[color:var(--pine)]"
                              : "border-[color:var(--pine)]/40 text-[color:var(--pine)]"
                      }`}
                    >
                      {monthLabel(judgment.month)} {STATUS_LABELS[judgment.status]}
                    </span>
                  ))}
                </div>
              </div>
            ))
          )}
        </div>

        <div className="border border-[color:var(--site-border)] px-2 py-1.5">
          <div className="mb-1 flex items-baseline justify-between text-[9.5px] text-muted-foreground">
            <span>区间买入节奏</span>
            <span>份额 {fund.sharesStart.toFixed(2)} → {fund.sharesEnd.toFixed(2)}</span>
          </div>
          <div className="space-y-1">
            {fund.monthly.length === 0 ? (
              <div className="text-[9.5px] text-muted-foreground">数据截止前区间内无买入。</div>
            ) : fund.monthly.map((month) => (
              <div key={month.month} className="flex items-center gap-2 text-[9.5px]">
                <span className="mono w-12 shrink-0 text-muted-foreground">{monthLabel(month.month)}</span>
                <span className="h-2 flex-1 bg-[color:var(--paper)]">
                  <span className="block h-full bg-[color:var(--pine)]" style={{ width: `${(month.total / maxMonthly) * 100}%` }} />
                </span>
                <span className="mono w-16 shrink-0 text-right">{formatCurrency(month.total)}</span>
              </div>
            ))}
          </div>
          <div className="mt-2 grid grid-cols-2 gap-2 text-[9.5px] text-muted-foreground">
            <span>区间买入/转入 {formatCurrency(fund.periodBuyAmount)}</span>
            {fund.periodSellAmount > 0 ? <span>区间卖出/转出 {formatCurrency(fund.periodSellAmount)}</span> : null}
            <span>区间净投入 {formatCurrency(fund.periodNetInvested)}</span>
            <span>份额变化 {fund.sharesChange.toFixed(2)}</span>
            <span>区间分红 {formatCurrency(fund.periodDividends)}</span>
            <span>累计净投入 {formatCurrency(fund.lifetimeNetInvested)}</span>
          </div>
        </div>
      </div>

      <div className="mt-2 border-t border-[color:var(--site-border)] pt-2">
        <div className="mb-1 flex flex-wrap items-baseline justify-between gap-1">
          <span className="text-[10.5px] font-medium">成本摊薄与估值</span>
          <span className={`text-[9.5px] ${fund.stale ? "text-[color:var(--amber)]" : "text-muted-foreground"}`}>
            {fund.valuationDate
              ? `估值截至 ${formatDate(fund.valuationDate)}`
              : fund.valuationDeferredDate
                ? `估值 ${formatDate(fund.valuationDeferredDate)} 晚于共同截止`
                : "待估值"}
          </span>
        </div>
        {fund.hasValuation ? (
          <div className="grid grid-cols-2 gap-2 text-[10px] sm:grid-cols-4 lg:grid-cols-7">
            <div><div className="text-[9px] text-muted-foreground">期末市值</div><div className="mono">{formatCurrency(fund.marketValue ?? 0)}</div></div>
            <div><div className="text-[9px] text-muted-foreground">累计收益</div><div className={`mono ${signClass(fund.pnl)}`}>{formatSignedCurrency(fund.pnl ?? 0)}</div></div>
            <div><div className="text-[9px] text-muted-foreground">绝对收益率</div><div className={`mono ${signClass(fund.absoluteReturn)}`}>{formatPercent(fund.absoluteReturn)}</div></div>
            <div><div className="text-[9px] text-muted-foreground">单位成本</div><div className="mono">{fund.unitCost === null ? "—" : fund.unitCost.toFixed(4)}</div></div>
            <div><div className="text-[9px] text-muted-foreground">隐含净值</div><div className="mono">{fund.impliedNav === null ? "—" : fund.impliedNav.toFixed(4)}</div></div>
            <div>
              <div className="text-[9px] text-muted-foreground">XIRR{foldedXirr ? "（短期参考）" : ""}</div>
              <div className={`mono ${foldedXirr ? "text-muted-foreground" : signClass(fund.xirr)}`}>{formatPercent(fund.xirr)}</div>
            </div>
            <div><div className="text-[9px] text-muted-foreground">估值份额</div><div className="mono">{fund.valuationShares === null ? "—" : fund.valuationShares.toFixed(2)}</div></div>
            <div>
              <div className="text-[9px] text-muted-foreground">成熟度</div>
              <div>
                {fund.maturity.label}
                {fund.maturity.holdingDays !== null ? ` · 持有 ${fund.maturity.holdingDays} 天` : ""}
              </div>
            </div>
            {fund.postValuationCount > 0 ? (
              <div className="col-span-full text-[9.5px] text-[color:var(--pencil)]">
                有 {fund.postValuationCount} 笔交易晚于估值（{formatCurrency(fund.postValuationAmount)}），未计入市值与 XIRR；份额与区间投入按数据截止日列示。
              </div>
            ) : null}
            {fund.stale ? (
              <div className="col-span-full text-[9.5px] text-[color:var(--amber)]">
                抗跌组与市值使用 {formatDate(fund.valuationDate)} 的估值；估值已陈旧，不把旧市值当作当前事实。
              </div>
            ) : null}
          </div>
        ) : (
          <div className="text-[10.5px] text-muted-foreground">
            {fund.valuationDeferredDate
              ? `估值 ${formatDate(fund.valuationDeferredDate)} 晚于组合共同截止 ${formatDate(fund.valuationCutoff)}，未计入组合市值与 XIRR；执行、份额与成本仍按现金流记录。`
              : "待估值：没有期末市值，不硬算绝对收益率与 XIRR；执行、份额与成本仍按现金流记录。"}
          </div>
        )}
      </div>
    </section>
  );
}

export function ReportPage() {
  const { portfolio, displayPortfolio, source, readOnly, rhythms, loading } = useAppData();
  const location = useLocation();
  const navigate = useNavigate();
  const today = todayISO();
  const initial = useMemo(() => readInitialPeriod(today), [today]);
  const [periodState, setPeriodState] = useState<PeriodState>(initial);
  const [anchor, setAnchor] = useState(initial.anchor);
  const [draftFrom, setDraftFrom] = useState(initial.from);
  const [draftTo, setDraftTo] = useState(initial.to);

  const period = useMemo<ReportPeriod | null>(() => {
    try {
      return resolveReportPeriod(periodState.kind, periodState.anchor, periodState.from, periodState.to);
    } catch {
      return null;
    }
  }, [periodState]);

  const report = useMemo(
    () => (displayPortfolio && period ? computeReport(displayPortfolio, rhythms, period, { today }) : null),
    [displayPortfolio, rhythms, period, today],
  );

  function persist(next: PeriodState) {
    setPeriodState(next);
    setAnchor(next.anchor);
    if (next.kind === "custom") {
      setDraftFrom(next.from);
      setDraftTo(next.to);
    }
    const params = new URLSearchParams();
    params.set("kind", next.kind);
    if (next.kind === "custom") {
      params.set("from", next.from);
      params.set("to", next.to);
    } else {
      params.set("anchor", next.anchor);
    }
    window.history.replaceState(window.history.state, "", `${location.pathname}?${params.toString()}`);
    try {
      const prefs = JSON.parse(localStorage.getItem(PREFS_KEY) ?? "{}") as Record<string, unknown>;
      localStorage.setItem(PREFS_KEY, JSON.stringify({ ...prefs, reportPeriod: next }));
    } catch {
      // A blocked localStorage should not prevent report switching.
    }
  }

  function chooseKind(kind: ReportPeriodKind) {
    persist({ kind, anchor, from: "", to: "" });
  }

  function applyCustom() {
    if (!validDate(draftFrom) || !validDate(draftTo) || draftFrom > draftTo) return;
    persist({ kind: "custom", anchor: draftTo, from: draftFrom, to: draftTo });
  }

  if (loading && !portfolio) {
    return <div className="mx-auto max-w-[900px] px-4 py-16 text-center text-xs text-muted-foreground">正在生成期间报告…</div>;
  }
  if (!portfolio || !report || !period) {
    return (
      <div className="mx-auto max-w-[900px] px-4 py-10">
        <div className="px-1 py-2">
          <h1 className="text-[22px] font-semibold tracking-tight">期间报告</h1>
          <p className="mt-2 text-[12px] text-muted-foreground">还没有可报告的账本数据。</p>
          <Button className="mt-4" onClick={() => navigate(disciplinePath(source))}>返回纪律视图</Button>
        </div>
      </div>
    );
  }

  const activePeriod = period;
  const sourceLabel = source === "real"
    ? "真实演示快照（已脱敏）· 只读"
    : source === "demo"
      ? "模拟演示快照（合成）· 只读"
      : "明账";
  const stale = report.quality.stale;
  const unmanagedCount = report.funds.filter((fund) => fund.execution.segments.length === 0).length;
  const managedCount = report.funds.length - unmanagedCount;

  function exportReport() {
    downloadText(
      `fund-insight-report-${activePeriod.from}-${activePeriod.to}.json`,
      `${JSON.stringify({ ...report, source }, null, 2)}\n`,
      "application/json;charset=utf-8",
    );
  }

  return (
    <div className="report-page mx-auto w-full max-w-[1200px] px-4 py-4 sm:px-6">
      <div className="mb-2 flex flex-wrap items-center gap-2 text-[11px] text-muted-foreground">
        <button type="button" className="inline-flex items-center gap-1 text-[color:var(--site-accent)] hover:underline" onClick={() => navigate(disciplinePath(source))}>
          <ArrowLeft className="size-3.5" />
          纪律视图
        </button>
        <span>/</span>
        <span className="text-ink">期间报告</span>
        <span className="border border-[color:var(--site-border)] px-1 text-[9px]">{sourceLabel}</span>
        {readOnly ? <span className="border border-[color:var(--site-border)] px-1 text-[9px]">只读</span> : null}
      </div>

      <header className="mb-4 border-b border-[color:var(--site-border)] pb-3">
        <div className="flex flex-wrap items-start justify-between gap-2">
          <div>
            <div className="flex flex-wrap items-baseline gap-2">
              <h1 className="text-[22px] font-semibold tracking-tight">期间报告</h1>
              <span className="mono text-[10px] text-muted-foreground">{period.label}</span>
            </div>
            <p className="mt-1 text-[10.5px] leading-relaxed text-muted-foreground">
              数据截止 {formatDate(report.dataCutoff)} · 生成于 {formatDate(report.generatedAt)}
              {report.quality.valuationAsOf ? ` · ${report.quality.staleLabel}` : " · 待估值"}
            </p>
          </div>
          <div className="no-print flex flex-wrap items-center gap-1.5">
            <Button size="xs" variant="outline" className="" onClick={() => navigate(dashboardPath(source))}>
              <LayoutDashboard className="size-3" />
              看仪表盘
            </Button>
            <Button size="xs" variant="outline" className="" onClick={exportReport}>
              <FileJson className="size-3" />
              导出 JSON
            </Button>
            <Button size="xs" variant="outline" className="" onClick={() => window.print()}>
              <Printer className="size-3" />
              打印
            </Button>
          </div>
        </div>

        <div className="no-print mt-2 flex flex-wrap items-end gap-2 border-t border-[color:var(--site-border)] pt-2">
          <label className="grid gap-1 text-[9.5px] text-muted-foreground">
            报告日期
            <input
              type="date"
              value={anchor}
              onChange={(event) => {
                const value = event.target.value;
                setAnchor(value);
                if (validDate(value) && periodState.kind !== "custom") {
                  persist({ kind: periodState.kind, anchor: value, from: "", to: "" });
                }
              }}
              className="mono h-8 border border-input bg-transparent px-2 text-xs"
            />
          </label>
          {KINDS.map((kind) => (
            <button
              key={kind.value}
              type="button"
              className="segmented-item px-2 py-1 text-[10.5px]"
              data-active={periodState.kind === kind.value}
              onClick={() => chooseKind(kind.value)}
            >
              {kind.label}
            </button>
          ))}
          <div className="ml-1 flex items-end gap-1.5">
            <label className="grid gap-1 text-[9.5px] text-muted-foreground">
              自定义起
              <input type="date" value={draftFrom} onChange={(event) => setDraftFrom(event.target.value)} className="mono h-8 border border-input bg-transparent px-2 text-xs" />
            </label>
            <label className="grid gap-1 text-[9.5px] text-muted-foreground">
              自定义止
              <input type="date" value={draftTo} onChange={(event) => setDraftTo(event.target.value)} className="mono h-8 border border-input bg-transparent px-2 text-xs" />
            </label>
            <Button size="xs" variant="outline" className="h-8" onClick={applyCustom} disabled={!validDate(draftFrom) || !validDate(draftTo) || draftFrom > draftTo}>
              应用
            </Button>
          </div>
        </div>
      </header>

      {stale ? (
        <div className="report-card mb-2 border border-[color:var(--amber)]/50 bg-[color:var(--amber)]/5 px-3 py-2 text-[10.5px] text-[color:var(--amber)]">
          估值已超过 30 天：抗跌组与市值只代表 {formatDate(report.quality.valuationAsOf)}，不代表当前事实。
        </div>
      ) : null}

      {report.empty ? (
        <div className="report-card border border-[color:var(--site-border)] bg-[color:var(--site-surface)] px-4 py-8 text-center">
          <div className="text-[16px] font-semibold">该区间无投入记录</div>
          <div className="mt-1 text-[10.5px] text-muted-foreground">
            数据截止 {formatDate(report.dataCutoff)}；可切换区间或回到纪律视图查看累计执行。
          </div>
        </div>
      ) : (
        <>
          <section className="report-card mb-2 border border-[color:var(--site-border)] bg-[color:var(--site-surface)] px-3 py-3">
            <div className="mb-2 flex items-baseline justify-between">
              <span className="text-[14px] font-semibold">区间摘要</span>
              <span className="text-[9.5px] text-muted-foreground">只陈述事实，不评价、不预测</span>
            </div>
            <div className="grid grid-cols-2 gap-x-4 gap-y-3 sm:grid-cols-4 lg:grid-cols-7">
              <Metric
                label="区间执行"
                value={managedCount === 0
                  ? "未设节奏"
                  : report.summary.planned === 0
                    ? "无已判定月份"
                    : `${report.summary.invested}/${report.summary.planned} 笔`}
                hint={managedCount === 0
                  ? "仅列示区间投入"
                  : report.summary.planned === 0
                    ? "区间尚未产生完整判定月"
                    : `跳过 ${report.summary.skipped} · 补投 ${report.summary.madeUp} · 暂停 ${report.summary.paused}${unmanagedCount > 0 ? ` · ${unmanagedCount} 只未设节奏` : ""}`}
              />
              <Metric
                label="区间净投入"
                value={formatCurrency(report.summary.periodNetInvested)}
                hint={report.summary.periodSellAmount > 0 ? "已扣除卖出/转出" : `分红 ${formatCurrency(report.summary.periodDividends)}`}
              />
              <Metric label="期末市值" value={report.summary.marketValue > 0 ? formatCurrency(report.summary.marketValue) : "待估值"} hint={report.quality.staleLabel} />
              <Metric label="绝对收益率" value={formatPercent(report.summary.absoluteReturn)} hint={`估值口径净投入 ${formatCurrency(report.summary.valuedNetInvested)}`} tone={signClass(report.summary.absoluteReturn)} />
              <Metric
                label="XIRR"
                value={formatPercent(report.summary.xirr)}
                hint={report.summary.xirr === null
                  ? report.summary.xirrReason ?? "待估值"
                  : `${report.summary.maturity.label}${report.summary.maturity.holdingDays !== null ? ` · 持有 ${report.summary.maturity.holdingDays} 天` : ""}`}
                tone={report.summary.maturity.xirrEmphasis === "folded" ? "text-muted-foreground" : signClass(report.summary.xirr)}
              />
              <Metric label="连续坚持" value={report.summary.streakEnd === null ? "—" : `${report.summary.streakStart ?? 0} → ${report.summary.streakEnd} 月`} hint="按最弱一只基金" />
              <Metric label="数据截止" value={formatDate(report.dataCutoff)} hint={`估值 ${formatDate(report.quality.valuationAsOf)}`} />
            </div>
            <div className="mt-2 flex flex-wrap gap-x-3 gap-y-0.5 border-t border-[color:var(--site-border)] pt-1.5 text-[9.5px] text-muted-foreground">
              <span>区间买入/转入 {formatCurrency(report.summary.periodBuyAmount)}</span>
              <span>区间卖出/转出 {formatCurrency(report.summary.periodSellAmount)}</span>
              <span>区间分红 {formatCurrency(report.summary.periodDividends)}</span>
              <span>净投入按外部现金流计算；转换转入/转出不改变组合净投入。</span>
            </div>
          </section>

          <div className="grid gap-2">
            {report.funds.map((fund) => <FundSection key={fund.code} fund={fund} />)}
          </div>
        </>
      )}

      <section className="report-card mt-2 border border-[color:var(--site-border)] bg-[color:var(--site-surface)] px-3 py-3">
        <div className="mb-2 flex items-baseline justify-between">
          <span className="text-[14px] font-semibold">数据质量与新鲜度</span>
          <span className="text-[9.5px] text-muted-foreground">报告只读</span>
        </div>
        <div className="grid grid-cols-2 gap-x-4 gap-y-2 text-[10px] sm:grid-cols-4">
          <div><div className="text-[9px] text-muted-foreground">数据截止</div><div className="mono">{formatDate(report.dataCutoff)}</div></div>
          <div><div className="text-[9px] text-muted-foreground">估值截至</div><div className={`mono ${stale ? "text-[color:var(--amber)]" : ""}`}>{formatDate(report.quality.valuationAsOf)}</div></div>
          <div><div className="text-[9px] text-muted-foreground">主口径（区间）</div><div>{report.quality.primaryBasis === "trade" ? "申购日" : "确认日"} · {report.quality.periodFlowCount === 0 ? "区间无现金流" : `真实 ${Math.round(report.quality.realPct * 100)}% · 推断 ${Math.round(report.quality.inferredPct * 100)}%`}</div></div>
          <div><div className="text-[9px] text-muted-foreground">全账本口径差</div><div className="mono">{report.quality.delta === null ? "—" : `${(report.quality.delta * 100).toFixed(2)} pp`}</div></div>
          <div><div className="text-[9px] text-muted-foreground">区间末无共同估值</div><div className={report.quality.missingValuationFundCodes.length > 0 ? "text-[color:var(--amber)]" : ""}>{report.quality.missingValuationFundCodes.join("、") || "无"}</div></div>
          <div><div className="text-[9px] text-muted-foreground">在途</div><div>{report.quality.pendingCount} 笔 · {formatCurrency(report.quality.pendingAmount)}</div></div>
          <div><div className="text-[9px] text-muted-foreground">晚于估值交易</div><div className={report.quality.postValuationCount > 0 ? "text-[color:var(--pencil)]" : ""}>{report.quality.postValuationCount} 笔 · {formatCurrency(report.quality.postValuationAmount)}</div></div>
          <div className="col-span-2"><div className="text-[9px] text-muted-foreground">估值新鲜度</div><div className={stale ? "text-[color:var(--amber)]" : ""}>{report.quality.valuationAsOf === null ? "待估值，不判断新鲜度" : stale ? "估值超过 30 天，抗跌与市值仅代表该日" : "估值在 30 天内"}</div></div>
        </div>
        <p className="mt-2 text-[9px] leading-relaxed text-muted-foreground">
          组合市值与 XIRR 使用共同估值截止；区间末无共同估值的基金不进入组合市值与 XIRR，晚于估值的交易只在单基金披露。报告为本地只读视图；导出 JSON 与打印均不包含截图或账号信息。推断裂算与用户设定见单基金执行分段。
        </p>
      </section>
      <p className="print-only mt-2 text-[9px] leading-relaxed text-muted-foreground">
        免责声明：本报告只做定投记录的计算与呈现，不提供买入、卖出、加仓、减仓或停止投入的建议，不预测走势，不推荐标的。
      </p>
    </div>
  );
}
