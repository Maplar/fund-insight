import type { ReactNode } from "react";
import { EChart } from "@/src/charts/EChart";
import { useChartOption } from "@/src/charts/useChartOption";
import {
  allocationOption,
  assetGrowthOption,
  cashFlowTimelineOption,
  dateBasisOption,
  drawdownOption,
  fundComparisonRows,
  fundXirrBarOption,
  investedVsValueOption,
  monthlyOption,
  multiNavOption,
  multiSharesOption,
  returnContributionOption,
} from "@/src/charts/options";
import { buildFundChart, hasOpenPosition } from "@/src/domain/fund";
import { portfolioMaturity } from "@/src/domain/portfolio";
import { transactionAnchor } from "@/src/domain/dateTruth";
import {
  diffDays,
  formatCurrency,
  formatDate,
  formatMonth,
  formatPercent,
  formatShares,
  formatSignedCurrency,
  signClass,
  type DashboardWidgetType,
} from "@/src/domain";
import { buildPortfolioNavSeries, type PortfolioAnalytics } from "@/src/services/analytics";

export interface WidgetContext {
  analytics: PortfolioAnalytics;
  onOpenFund: (code: string) => void;
}

export interface WidgetDefinition {
  type: DashboardWidgetType;
  title: string;
  hint?: string;
  category: "核心" | "图表" | "表格";
  defaultSize: { w: number; h: number };
  render: (context: WidgetContext) => ReactNode;
}

function Metric({
  label,
  value,
  hint,
  className,
  large,
}: {
  label: string;
  value: string;
  hint?: string;
  className?: string;
  large?: boolean;
}) {
  return (
    <div className="min-w-0">
      <div className="text-[9.5px] text-muted-foreground">{label}</div>
      <div className={`mono mt-0.5 truncate font-semibold ${large ? "text-[24px] leading-tight" : "text-[14px]"} ${className ?? ""}`}>
        {value}
      </div>
      {hint ? <div className="truncate text-[9px] text-muted-foreground">{hint}</div> : null}
    </div>
  );
}

function CoreMetrics({ analytics }: WidgetContext) {
  const maturity = portfolioMaturity(analytics.portfolio, analytics.portfolio.asOfDate);
  return (
    <div className="grid h-full grid-cols-2 gap-x-3 gap-y-1.5 sm:grid-cols-3">
      <Metric label="总市值" value={formatCurrency(analytics.metrics.totalMarketValue)} hint={`共同截止 ${formatDate(analytics.cutoff)}`} large />
      <Metric label="净投入" value={formatCurrency(analytics.metrics.totalNetInvested)} hint="买入 − 卖出" large />
      <Metric
        label={maturity.xirrEmphasis === "folded" ? "XIRR（短期参考）" : "XIRR"}
        value={formatPercent(analytics.metrics.xirr)}
        hint={analytics.metrics.xirr === null
          ? analytics.metrics.xirrReason ?? undefined
          : `${maturity.label}${maturity.holdingDays === null ? "" : ` · 持有 ${maturity.holdingDays} 天`}`}
        className={maturity.xirrEmphasis === "folded" ? "text-muted-foreground" : signClass(analytics.metrics.xirr)}
        large
      />
      <Metric label="累计收益" value={formatSignedCurrency(analytics.metrics.totalPnl)} hint={formatPercent(analytics.metrics.totalReturn)} className={signClass(analytics.metrics.totalPnl)} />
      <Metric label="在途" value={formatCurrency(analytics.metrics.pendingAmount)} hint={`${analytics.metrics.pendingCount} 笔未确认`} />
      <Metric label="数据质量" value={`${analytics.quality.score} 分`} hint={`需修正 ${analytics.quality.errors} · 需核对 ${analytics.quality.warnings}`} />
    </div>
  );
}

function Allocation({ analytics }: WidgetContext) {
  const option = useChartOption(() => allocationOption(analytics.metrics), [analytics.metrics]);
  return (
    <div className="grid h-full grid-cols-[1fr_1.1fr] items-center gap-2">
      <EChart option={option} height={168} />
      <div className="space-y-1">
        {analytics.metrics.fundMetrics.filter((item) => item.hasOpenPosition).map((item) => {
          const share = analytics.metrics.totalMarketValue > 0 ? item.marketValue / analytics.metrics.totalMarketValue : 0;
          return (
            <div key={item.code}>
              <div className="flex items-center gap-1.5 text-[10px]">
                <span className="size-2 shrink-0" style={{ backgroundColor: item.fund.color }} />
                <span className="truncate">{fundLabel(item)}</span>
                <span className="mono ml-auto">{formatPercent(share, 1)}</span>
              </div>
              <div className="mono pl-3.5 text-[9.5px] text-muted-foreground">
                {formatCurrency(item.marketValue)}
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}

function InvestedValue({ analytics }: WidgetContext) {
  const option = useChartOption(() => investedVsValueOption(analytics.chart), [analytics.chart]);
  return <EChart option={option} height={160} />;
}

function FundXirr({ analytics }: WidgetContext) {
  const option = useChartOption(() => fundXirrBarOption(analytics.metrics), [analytics.metrics]);
  return <EChart option={option} height={160} />;
}

function Monthly({ analytics }: WidgetContext) {
  const option = useChartOption(
    () => monthlyOption(analytics.monthly, analytics.portfolio.funds.filter(hasOpenPosition)),
    [analytics.monthly, analytics.portfolio.funds],
  );
  return <EChart option={option} height={160} />;
}

function fundLabel(book: { fund: { shortName: string; platform?: string } }): string {
  return book.fund.platform ? `${book.fund.shortName}·${book.fund.platform}` : book.fund.shortName;
}

function fundCodeForTransaction(
  analytics: WidgetContext["analytics"],
  fundCode: string,
  platform: string,
): string {
  return (
    analytics.portfolio.funds.find(
      (book) =>
        (book.fund.fundCode ?? book.code) === fundCode &&
        (!book.fund.platform || book.fund.platform === platform),
    )?.code ?? fundCode
  );
}

function transactionLabel(
  analytics: WidgetContext["analytics"],
  fundCode: string,
  platform: string,
): string {
  const book = analytics.portfolio.funds.find(
    (item) =>
      (item.fund.fundCode ?? item.code) === fundCode &&
      (!item.fund.platform || item.fund.platform === platform),
  );
  return book ? fundLabel(book) : fundCode;
}

function RecentQuality({ analytics, onOpenFund }: WidgetContext) {
  return (
    <div className="grid h-full grid-cols-[1.2fr_1fr] gap-2">
      <div className="min-h-0 space-y-1 overflow-y-auto">
        <div className="text-[9.5px] text-muted-foreground">最近流水</div>
        {analytics.recent.slice(0, 5).map((tx) => (
          <button
            key={tx.id}
            type="button"
            className="flex w-full items-center gap-1.5 text-left text-[10px] hover:text-pine"
            onClick={() => onOpenFund(fundCodeForTransaction(analytics, tx.fundCode, tx.platform))}
          >
            <span className="mono text-muted-foreground">{transactionAnchor(tx).slice(5)}</span>
            <span className="truncate">{transactionLabel(analytics, tx.fundCode, tx.platform)}</span>
            <span className="mono ml-auto">{formatCurrency(tx.amount)}</span>
          </button>
        ))}
        {analytics.recent.length === 0 ? <div className="text-[10px] text-muted-foreground">还没有流水。</div> : null}
      </div>
      <div className="min-h-0 overflow-y-auto border-l border-rule pl-2">
        <div className="text-[9.5px] text-muted-foreground">数据质量</div>
        <div className="mono text-[15px] font-semibold">{analytics.quality.score} 分</div>
        <div className="text-[9px] text-muted-foreground">
          主口径：{analytics.comparison.primaryBasis === "trade" ? "申购日" : "确认日"} · 真实{" "}
          {Math.round(analytics.comparison.portfolioRow[analytics.comparison.primaryBasis === "trade" ? "tradeComposition" : "confirmComposition"].realPct * 100)}%
        </div>
        <div className="text-[9px] text-muted-foreground">
          口径差 {analytics.comparison.portfolioRow.delta === null ? "—" : `${(analytics.comparison.portfolioRow.delta * 100).toFixed(2)} pp`}
        </div>
        <div className="text-[9px] text-muted-foreground">
          待估值 {analytics.metrics.missingValuationFundCodes.length} 只 · 截至 {formatDate(analytics.cutoff)}
        </div>
        {analytics.comparison.abnormal ? <div className="text-[9px] text-[color:var(--amber)]">差异常，请核对大额日期</div> : null}
        {analytics.quality.issues.slice(0, 2).map((issue) => (
          <div key={issue.id} className="truncate text-[9.5px]" style={{ color: issue.severity === "error" ? "var(--audit)" : issue.severity === "warning" ? "var(--amber)" : "var(--muted)" }}>
            {issue.title}
          </div>
        ))}
        {analytics.quality.issues.length === 0 ? <div className="text-[9.5px] text-muted-foreground">没有发现问题。</div> : null}
      </div>
    </div>
  );
}

function Drawdown({ analytics }: WidgetContext) {
  const series = useChartOption(() => buildPortfolioNavSeries(analytics.chart), [analytics.chart]);
  const option = useChartOption(() => drawdownOption(series), [series]);
  return <EChart option={option} height={160} />;
}

function CashflowCalendar({ analytics }: WidgetContext) {
  const option = useChartOption(
    () => monthlyOption(analytics.monthly, analytics.portfolio.funds.filter(hasOpenPosition)),
    [analytics.monthly, analytics.portfolio.funds],
  );
  return <EChart option={option} height={160} />;
}

function DateBasis({ analytics }: WidgetContext) {
  const option = useChartOption(() => dateBasisOption(analytics.comparison), [analytics.comparison]);
  return (
    <div className="flex h-full flex-col">
      <EChart option={option} height={150} />
      <div className="mt-1 space-y-0.5 text-[9.5px] text-muted-foreground">
        <div>
          主口径：{analytics.comparison.primaryBasis === "trade" ? "申购日" : "确认日"} ·
          真实 {Math.round(analytics.comparison.portfolioRow[analytics.comparison.primaryBasis === "trade" ? "tradeComposition" : "confirmComposition"].realPct * 100)}%
        </div>
        <div>
          口径差 {analytics.comparison.portfolioRow.delta === null ? "—" : `${(analytics.comparison.portfolioRow.delta * 100).toFixed(2)} pp`}
          {analytics.comparison.abnormal ? " · 差异常，请核对大额日期" : ""}
        </div>
        <div>
          待估值 {analytics.metrics.missingValuationFundCodes.length} 只 · 数据截至 {formatDate(analytics.cutoff)}
        </div>
        {analytics.comparison.calendarPrecision === "weekend-only" ? <div>日历未覆盖年份，推断精度受限 ±1 天</div> : null}
        {analytics.comparison.assumedLagFundCodes.length > 0 ? <div>基金类型未知，按 T+1 假设</div> : null}
      </div>
    </div>
  );
}

function FundComparison({ analytics, onOpenFund }: WidgetContext) {
  const rows = useChartOption(() => fundComparisonRows(analytics.metrics), [analytics.metrics]);
  return (
    <div className="h-full overflow-auto">
      <table className="worksheet-table min-w-[520px]">
        <thead>
          <tr>
            <th>基金</th>
            <th className="text-right">XIRR</th>
            <th className="text-right">收益</th>
            <th className="text-right">市值</th>
            <th className="text-right">份额</th>
            <th className="text-right">单位成本</th>
            <th className="text-right">最大回撤</th>
          </tr>
        </thead>
        <tbody>
          {rows.map((row) => (
            <tr key={row.code} className="cursor-pointer" onClick={() => onOpenFund(row.code)}>
              <td>
                <span className="inline-flex items-center gap-1.5">
                  <span className="size-1.5" style={{ backgroundColor: row.color }} />
                  {row.name}
                </span>
              </td>
              <td className={`mono text-right ${signClass(row.xirr)}`}>{formatPercent(row.xirr)}</td>
              <td className={`mono text-right ${signClass(row.pnl)}`}>{formatSignedCurrency(row.pnl)}</td>
              <td className="mono text-right">{formatCurrency(row.marketValue)}</td>
              <td className="mono text-right">{formatShares(row.shares)}</td>
              <td className="mono text-right">{row.unitCost?.toFixed(4) ?? "—"}</td>
              <td className="mono text-right">{formatPercent(row.maxDrawdown)}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

function PlanVsActual({ analytics }: WidgetContext) {
  const lastMonth = analytics.monthly.at(-1);
  return (
    <div className="h-full overflow-auto">
      <table className="worksheet-table">
        <thead>
          <tr>
            <th>基金</th>
            <th className="text-right">月计划</th>
            <th className="text-right">最近月实投</th>
            <th className="text-right">缺口</th>
          </tr>
        </thead>
        <tbody>
          {analytics.portfolio.funds.map((book) => {
            const plan = book.plan?.monthlyPlan ?? 0;
            const actual = lastMonth?.byFund[book.code] ?? 0;
            return (
              <tr key={book.code}>
                <td>{book.fund.shortName}</td>
                <td className="mono text-right">{plan ? formatCurrency(plan) : "—"}</td>
                <td className="mono text-right">{formatCurrency(actual)}</td>
                <td className="mono text-right">{plan ? formatCurrency(Math.max(0, plan - actual)) : "—"}</td>
              </tr>
            );
          })}
        </tbody>
      </table>
      {lastMonth ? <div className="px-2 py-1 text-[9.5px] text-muted-foreground">最近月份 {formatMonth(lastMonth.month)}</div> : null}
    </div>
  );
}

function SharesChange({ analytics }: WidgetContext) {
  const series = useChartOption(
    () =>
      analytics.portfolio.funds.filter(hasOpenPosition).map((book) => ({
        name: fundLabel(book),
        color: book.fund.color,
        points: buildFundChart(book),
      })),
    [analytics.portfolio.funds],
  );
  const option = useChartOption(() => multiSharesOption(series), [series]);
  return <EChart option={option} height={160} />;
}

function AssetGrowth({ analytics }: WidgetContext) {
  const option = useChartOption(() => assetGrowthOption(analytics.chart), [analytics.chart]);
  return <EChart option={option} height={160} />;
}

function NavComparison({ analytics }: WidgetContext) {
  const series = useChartOption(
    () =>
      analytics.portfolio.funds.filter(hasOpenPosition).map((book) => ({
        name: fundLabel(book),
        color: book.fund.color,
        points: buildFundChart(book),
      })),
    [analytics.portfolio.funds],
  );
  const option = useChartOption(() => multiNavOption(series), [series]);
  return <EChart option={option} height={160} />;
}

function QualityDetail({ analytics }: WidgetContext) {
  return (
    <div className="h-full space-y-1 overflow-y-auto">
      {analytics.quality.issues.slice(0, 8).map((issue) => (
        <div key={issue.id} className="border-b border-rule/50 pb-1">
          <div className="text-[10px] font-medium" style={{ color: issue.severity === "error" ? "var(--audit)" : issue.severity === "warning" ? "var(--amber)" : "var(--muted)" }}>
            {issue.title}
          </div>
          <div className="text-[9.5px] leading-snug text-muted-foreground">{issue.detail}</div>
        </div>
      ))}
      {analytics.quality.issues.length === 0 ? <div className="text-[10px] text-muted-foreground">没有发现问题。</div> : null}
    </div>
  );
}

function Freshness({ analytics, onOpenFund }: WidgetContext) {
  return (
    <div className="h-full overflow-auto">
      <table className="worksheet-table">
        <thead>
          <tr>
            <th>基金</th>
            <th>最近估值</th>
            <th className="text-right">滞后</th>
            <th>状态</th>
          </tr>
        </thead>
        <tbody>
          {analytics.metrics.fundMetrics.map((item) => {
            const days = item.lastValuationDate ? diffDays(item.lastValuationDate, analytics.portfolio.asOfDate) : null;
            return (
              <tr key={item.code} className="cursor-pointer" onClick={() => onOpenFund(item.code)}>
                <td>{item.fund.shortName}</td>
                <td className="mono">{formatDate(item.lastValuationDate)}</td>
                <td className="mono text-right">{days === null ? "—" : `${days} 天`}</td>
                <td>{!item.hasValuation ? "待估值" : days !== null && days > 7 ? "估值滞后" : item.pendingCount > 0 ? "有待确认" : "正常"}</td>
              </tr>
            );
          })}
        </tbody>
      </table>
    </div>
  );
}

function ReturnContribution({ analytics }: WidgetContext) {
  const option = useChartOption(() => returnContributionOption(analytics.metrics), [analytics.metrics]);
  return <EChart option={option} height={160} />;
}

function XirrSensitivity({ analytics }: WidgetContext) {
  const rows = [...analytics.comparison.rows, analytics.comparison.portfolioRow];
  return (
    <div className="h-full overflow-auto">
      <table className="worksheet-table">
        <thead>
          <tr>
            <th>范围</th>
            <th className="text-right">申购日</th>
            <th className="text-right">确认日</th>
            <th className="text-right">口径差</th>
          </tr>
        </thead>
        <tbody>
          {rows.map((row) => (
            <tr key={row.key}>
              <td>{row.label}</td>
              <td className="mono text-right">{formatPercent(row.tradeRate)}</td>
              <td className="mono text-right">{formatPercent(row.confirmRate)}</td>
              <td className="mono text-right">
                {row.delta === null ? "—" : `${row.delta > 0 ? "+" : ""}${(row.delta * 100).toFixed(2)} pp`}
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

function LatestTransactions({ analytics, onOpenFund }: WidgetContext) {
  return (
    <div className="h-full space-y-1 overflow-y-auto">
      {analytics.recent.map((tx) => (
        <button key={tx.id} type="button" className="flex w-full items-center gap-2 text-left text-[10.5px] hover:text-pine" onClick={() => onOpenFund(fundCodeForTransaction(analytics, tx.fundCode, tx.platform))}>
          <span className="mono text-muted-foreground">{transactionAnchor(tx).slice(5)}</span>
          <span className="truncate">{transactionLabel(analytics, tx.fundCode, tx.platform)}</span>
          <span className="mono ml-auto">{formatCurrency(tx.amount)}</span>
          <span className="w-[52px] text-right text-muted-foreground">{tx.channel}</span>
        </button>
      ))}
    </div>
  );
}

function EmptyGuide() {
  return (
    <div className="h-full text-[10.5px] leading-relaxed text-muted-foreground">
      <div className="text-[11px] font-medium text-ink">从这里开始</div>
      <ol className="mt-1 list-decimal space-y-0.5 pl-4">
        <li>左侧基金栏选一只基金，进入单基金工作台。</li>
        <li>先在「估值快照」更新一次市值，XIRR 才有期末现金流。</li>
        <li>顶部「导入 / 识别」会把新记录先放进审核页，确认后才写库。</li>
        <li>点「编辑布局」可以拖动、缩放、添加或删除卡片。</li>
      </ol>
    </div>
  );
}

export const WIDGETS: WidgetDefinition[] = [
  { type: "core-metrics", title: "组合核心指标", hint: "市值 · 净投入 · XIRR · 在途 · 质量", category: "核心", defaultSize: { w: 6, h: 3 }, render: (context) => <CoreMetrics {...context} /> },
  { type: "allocation", title: "基金配置占比", hint: "只含自己的基金", category: "图表", defaultSize: { w: 6, h: 3 }, render: (context) => <Allocation {...context} /> },
  { type: "invested-vs-value", title: "累计投入 vs 市值", hint: "面积 + 阶梯线", category: "图表", defaultSize: { w: 6, h: 3 }, render: (context) => <InvestedValue {...context} /> },
  { type: "fund-xirr", title: "基金 XIRR 对比", hint: "按 XIRR 排序", category: "图表", defaultSize: { w: 6, h: 3 }, render: (context) => <FundXirr {...context} /> },
  { type: "monthly-investment", title: "月度投入", hint: "按基金堆叠", category: "图表", defaultSize: { w: 6, h: 3 }, render: (context) => <Monthly {...context} /> },
  { type: "recent-and-quality", title: "最近流水 / 数据质量", hint: "点击进入基金", category: "表格", defaultSize: { w: 6, h: 3 }, render: (context) => <RecentQuality {...context} /> },
  { type: "drawdown", title: "回撤曲线", hint: "组合净值口径", category: "图表", defaultSize: { w: 6, h: 3 }, render: (context) => <Drawdown {...context} /> },
  { type: "cashflow-calendar", title: "现金流日历", hint: "按月投入", category: "图表", defaultSize: { w: 6, h: 3 }, render: (context) => <CashflowCalendar {...context} /> },
  { type: "date-basis", title: "日期口径差", hint: "申购日 vs 确认日", category: "图表", defaultSize: { w: 6, h: 3 }, render: (context) => <DateBasis {...context} /> },
  { type: "fund-comparison", title: "基金对比表", hint: "XIRR · 收益 · 回撤", category: "表格", defaultSize: { w: 12, h: 3 }, render: (context) => <FundComparison {...context} /> },
  { type: "plan-vs-actual", title: "计划 vs 实投", hint: "计划缺口单独显示", category: "表格", defaultSize: { w: 6, h: 3 }, render: (context) => <PlanVsActual {...context} /> },
  { type: "shares-change", title: "份额变化", hint: "累计确认份额", category: "图表", defaultSize: { w: 6, h: 3 }, render: (context) => <SharesChange {...context} /> },
  { type: "asset-growth", title: "资产增长曲线", hint: "组合市值 + 投入", category: "图表", defaultSize: { w: 6, h: 3 }, render: (context) => <AssetGrowth {...context} /> },
  { type: "nav-comparison", title: "基金净值走势对比", hint: "仅自己的基金", category: "图表", defaultSize: { w: 6, h: 3 }, render: (context) => <NavComparison {...context} /> },
  { type: "quality-detail", title: "数据质量详情", hint: "按严重级别", category: "表格", defaultSize: { w: 6, h: 3 }, render: (context) => <QualityDetail {...context} /> },
  { type: "valuation-freshness", title: "估值新鲜度", hint: "最近估值与滞后", category: "表格", defaultSize: { w: 6, h: 3 }, render: (context) => <Freshness {...context} /> },
  { type: "return-contribution", title: "收益贡献分解", hint: "按基金", category: "图表", defaultSize: { w: 6, h: 3 }, render: (context) => <ReturnContribution {...context} /> },
  { type: "xirr-sensitivity", title: "XIRR 口径敏感性", hint: "申购日 / 确认日", category: "表格", defaultSize: { w: 6, h: 3 }, render: (context) => <XirrSensitivity {...context} /> },
  { type: "latest-transactions", title: "最新交易带", hint: "最近 8 笔", category: "表格", defaultSize: { w: 6, h: 3 }, render: (context) => <LatestTransactions {...context} /> },
  { type: "empty-guide", title: "使用引导", hint: "五步内进入单基金", category: "核心", defaultSize: { w: 6, h: 3 }, render: () => <EmptyGuide /> },
];

export const WIDGET_BY_TYPE = new Map(WIDGETS.map((widget) => [widget.type, widget]));
