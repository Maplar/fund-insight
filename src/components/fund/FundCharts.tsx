import { useMemo } from "react";
import { EChart } from "@/src/charts/EChart";
import { useChartOption } from "@/src/charts/useChartOption";
import {
  cashFlowTimelineOption,
  drawdownOption,
  feesDividendsOption,
  investedVsValueOption,
  monthlyOption,
  navVsCostOption,
  sharesOption,
} from "@/src/charts/options";
import {
  formatCurrency,
  formatNav,
  formatPercent,
  formatShares,
  transactionAnchor,
  type MonthlyInvestment,
} from "@/src/domain";
import { buildFundTimeline } from "@/src/domain/fund";
import { EmptyState } from "@/src/components/common/EmptyState";
import type { FundAnalytics } from "@/src/services/analytics";

function ChartCard({
  title,
  hint,
  children,
}: {
  title: string;
  hint?: string;
  children: React.ReactNode;
}) {
  return (
    <section className="rounded-xl border border-[color:var(--site-border)] bg-[color:var(--site-surface)]">
      <div className="flex items-baseline justify-between gap-2 border-b border-[color:var(--site-border)] px-3 py-2">
        <span className="text-[12px] font-semibold">{title}</span>
        {hint ? <span className="truncate text-[10px] text-muted-foreground">{hint}</span> : null}
      </div>
      <div className="p-1.5">{children}</div>
    </section>
  );
}

export function FundCharts({ analytics }: { analytics: FundAnalytics }) {
  const { book, chart, explanation } = analytics;
  const monthly = useMemo<MonthlyInvestment[]>(() => {
    const months = new Map<string, MonthlyInvestment>();
    for (const tx of book.transactions) {
      if (tx.status !== "confirmed" || tx.type !== "buy") continue;
      const anchor = transactionAnchor(tx);
      if (!anchor) continue;
      const month = anchor.slice(0, 7);
      const entry = months.get(month) ?? { month, total: 0, byFund: {} };
      entry.byFund[book.code] = (entry.byFund[book.code] ?? 0) + tx.amount;
      entry.total += tx.amount;
      months.set(month, entry);
    }
    return [...months.values()].sort((a, b) => a.month.localeCompare(b.month));
  }, [book]);

  const timeline = useMemo(() => buildFundTimeline(book), [book]);

  const options = useChartOption(
    () => ({
      nav: navVsCostOption(timeline, book.fund.color),
      value: investedVsValueOption(timeline, book.fund.color),
      cash: cashFlowTimelineOption(explanation.rows),
      drawdown: drawdownOption(chart),
      monthly: monthlyOption(monthly, [book]),
      shares: sharesOption(timeline, book.fund.color),
      fees: feesDividendsOption(timeline),
    }),
    [timeline, chart, book, explanation.rows, monthly],
  );

  if (chart.length === 0) {
    return (
      <EmptyState
        title="还没有估值点"
        description="XIRR 和曲线都需要期末市值。先更新一次估值，图表就会按历史快照生长。"
      />
    );
  }

  const metrics = analytics.metrics;
  const buyTotal = explanation.rows.filter((row) => row.type === "buy").reduce((sum, row) => sum + row.amount, 0);
  const sellTotal = explanation.rows.filter((row) => row.type === "sell").reduce((sum, row) => sum + row.amount, 0);
  const monthlyTotal = monthly.reduce((sum, item) => sum + item.total, 0);
  const lastPoint = timeline[timeline.length - 1];
  const hints = {
    nav: `最新净值 ${formatNav(metrics.impliedNav ?? undefined)} · 成本 ${metrics.unitCost ? metrics.unitCost.toFixed(4) : "—"}`,
    value: `市值 ${formatCurrency(metrics.marketValue)} · 净投入 ${formatCurrency(metrics.netInvested)}`,
    cash: `买入 ${formatCurrency(buyTotal)} · 赎回 ${formatCurrency(sellTotal)}`,
    drawdown: `最大回撤 ${formatPercent(metrics.maxDrawdown)}${chart.length <= 1 ? "（需至少两次估值）" : ""}`,
    monthly: monthly.length > 0 ? `近 ${monthly.length} 个月 ${formatCurrency(monthlyTotal)}` : "暂无申购",
    shares: `当前 ${formatShares(metrics.shares)} 份`,
    fees: `累计费用 ${formatCurrency(lastPoint?.fees ?? 0)} · 累计分红 ${formatCurrency(lastPoint?.dividends ?? 0)}`,
  };

  return (
    <div className="space-y-2">
      {chart.length === 1 ? (
        <div className="border border-rule bg-[color:var(--sheet)] px-2 py-1 text-[10px] text-muted-foreground">
          当前只有 1 个估值日：净值与市值只有 1 个点，成本、净投入与份额已按流水连成线；再更新一次估值即可补全净值曲线。
        </div>
      ) : null}
      <div className="grid gap-2 lg:grid-cols-2 xl:grid-cols-3">
        <ChartCard title="单位净值 vs 单位成本" hint={hints.nav}>
          <EChart option={options.nav} height={180} ariaLabel={`单位净值与单位成本走势。${hints.nav}`} />
        </ChartCard>
        <ChartCard title="累计投入 vs 市值" hint={hints.value}>
          <EChart option={options.value} height={180} ariaLabel={`累计投入与市值对比。${hints.value}`} />
        </ChartCard>
        <ChartCard title="现金流时间轴" hint={hints.cash}>
          <EChart option={options.cash} height={180} ariaLabel={`现金流时间轴，负数为买入、正数为赎回或期末市值。${hints.cash}`} />
        </ChartCard>
        <ChartCard title="回撤" hint={hints.drawdown}>
          <EChart option={options.drawdown} height={180} ariaLabel={`基于单位净值的回撤。${hints.drawdown}`} />
        </ChartCard>
        <ChartCard title="月度投入" hint={hints.monthly}>
          <EChart option={options.monthly} height={180} ariaLabel={`按月堆叠的申购金额。${hints.monthly}`} />
        </ChartCard>
        <ChartCard title="份额变化" hint={hints.shares}>
          <EChart option={options.shares} height={180} ariaLabel={`累计确认份额走势。${hints.shares}`} />
        </ChartCard>
        <div className="lg:col-span-2 xl:col-span-3">
          <ChartCard title="累计费用 vs 累计分红" hint={hints.fees}>
            <EChart option={options.fees} height={180} ariaLabel={`累计费用与累计分红走势。${hints.fees}`} />
          </ChartCard>
        </div>
      </div>
    </div>
  );
}
