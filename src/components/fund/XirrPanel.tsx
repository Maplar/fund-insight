import { ChevronDown } from "lucide-react";
import type { FundAnalytics } from "@/src/services/analytics";
import {
  formatCurrency,
  formatDate,
  formatNav,
  formatPercent,
  formatShares,
  formatSignedCurrency,
  signClass,
} from "@/src/domain/format";
import { sourceLabel, STATUS_LABELS, TYPE_LABELS } from "@/src/domain/labels";
import { useAppData } from "@/src/app/AppDataProvider";
import { StatusBadge, TypeBadge } from "@/src/components/common/Badges";

function Fact({ label, value, hint }: { label: string; value: string; hint?: string }) {
  return (
    <div className="min-w-0">
      <div className="text-[10px] text-muted-foreground">{label}</div>
      <div className="mono mt-0.5 truncate text-[13px] font-medium">{value}</div>
      {hint ? <div className="mt-0.5 text-[10px] text-muted-foreground">{hint}</div> : null}
    </div>
  );
}

export function XirrPanel({ analytics }: { analytics: FundAnalytics }) {
  const { source } = useAppData();
  const { explanation, metrics, basisComparison, book } = analytics;
  const flowCount = explanation.rows.filter((row) => row.type !== "terminal").length;

  return (
    <details open className="statement-panel group">
      <summary className="flex cursor-pointer list-none items-center gap-2 border-b border-rule px-3 py-2">
        <ChevronDown className="size-3.5 transition-transform group-open:rotate-0 group-[&:not([open])]:-rotate-90" />
        <span className="serif text-[14px] font-semibold">XIRR 工作台</span>
        <span className="mono text-[10px] text-muted-foreground">
          现金流 · 期末市值 · 日期口径 · 求解过程
        </span>
        <span className={`mono ml-auto text-[16px] font-semibold ${signClass(explanation.result)}`}>
          {formatPercent(explanation.result)}
        </span>
      </summary>

      <div className="grid gap-4 px-3 py-3">
        <div className="min-w-0 space-y-3">
          <div className="grid grid-cols-2 gap-x-4 gap-y-2 sm:grid-cols-4">
            <Fact label="期末市值" value={formatCurrency(explanation.terminalValue)} hint={formatDate(explanation.terminalDate)} />
            <Fact label="现金流笔数" value={`${flowCount} 笔`} hint={`首笔 ${formatDate(explanation.firstFlowDate)}`} />
            <Fact
              label="持有天数"
              value={explanation.holdingDays === null ? "—" : `${explanation.holdingDays} 天`}
              hint={explanation.shortTerm ? "不足 365 天，年化仅供参考" : "actual/365"}
            />
            <Fact
              label="求解状态"
              value={explanation.result === null ? "无解" : "已收敛"}
              hint={explanation.reason ?? explanation.method}
            />
          </div>

          <div className="border border-rule bg-[color:var(--paper)]/60 p-2.5 text-[11px] leading-relaxed text-muted-foreground">
            <div className="mono text-ink">{explanation.expression}</div>
            <div className="mt-1">
              把每笔买入、卖出、分红和期末市值按实际天数折现，求净现值为 0 的年化利率。
              这样不同日期、不同金额的投入可以放在同一条时间轴上比较。
            </div>
            <div className="mt-1">
              期末市值来自 {formatDate(explanation.terminalDate)} 的估值快照；没有估值就不硬算，
              也不会用 0 市值冒充。
            </div>
          </div>

          <div className="border border-rule">
            <div className="flex items-center justify-between border-b border-rule px-2 py-1.5">
              <span className="text-[11px] font-medium">日期口径对照</span>
              <span className="text-[10px] text-muted-foreground">
                主口径：{basisComparison.primaryBasis === "trade" ? "申购日" : "确认日"}
              </span>
            </div>
            <div className="grid grid-cols-3 gap-2 px-2 py-2 text-[11px]">
              <div className={basisComparison.primaryBasis === "trade" ? "border-l-2 border-pine pl-2" : ""}>
                <div className="text-[10px] text-muted-foreground">申购日口径</div>
                <div className="mono text-[13px]">{formatPercent(basisComparison.tradeRate)}</div>
                <div className="text-[9px] text-muted-foreground">
                  真实 {Math.round(basisComparison.tradeComposition.realPct * 100)}% · 推断 {Math.round(basisComparison.tradeComposition.inferredPct * 100)}%
                </div>
              </div>
              <div className={basisComparison.primaryBasis === "confirm" ? "border-l-2 border-pine pl-2" : ""}>
                <div className="text-[10px] text-muted-foreground">确认日口径</div>
                <div className="mono text-[13px]">{formatPercent(basisComparison.confirmRate)}</div>
                <div className="text-[9px] text-muted-foreground">
                  真实 {Math.round(basisComparison.confirmComposition.realPct * 100)}% · 推断 {Math.round(basisComparison.confirmComposition.inferredPct * 100)}%
                </div>
              </div>
              <div>
                <div className="text-[10px] text-muted-foreground">口径差</div>
                <div className={`mono text-[13px] ${signClass(basisComparison.delta)}`}>
                  {basisComparison.delta === null
                    ? "—"
                    : `${basisComparison.delta > 0 ? "+" : ""}${(basisComparison.delta * 100).toFixed(2)} pp`}
                </div>
                <div className="text-[9px] text-muted-foreground">
                  {basisComparison.delta !== null && Math.abs(basisComparison.delta) > 0.01 ? "差异常，请核对大额日期" : "日期不确定性影响有限"}
                </div>
              </div>
            </div>
            {basisComparison.calendarPrecision === "weekend-only" ? (
              <div className="border-t border-rule px-2 py-1 text-[10px] text-[color:var(--amber)]">
                部分年份不在已核验节假日表内，推断精度受限 ±1 天，不硬猜具体日期。
              </div>
            ) : null}
            {basisComparison.assumedLag ? (
              <div className="border-t border-rule px-2 py-1 text-[10px] text-[color:var(--amber)]">
                基金类型未知，确认滞后按 T+1 假设，可在基金资料中修正。
              </div>
            ) : null}
          </div>

          {explanation.reason ? (
            <div className="margin-note text-[11px]" data-severity="warning">
              {explanation.reason}。请先在「估值快照」更新市值，或检查是否只有失败/跳过记录。
            </div>
          ) : null}
          {explanation.shortTerm ? (
            <div className="margin-note text-[11px]" data-severity="info">
              持有不足 365 天，年化利率对短期波动非常敏感，仅作参考，不当作长期收益。
            </div>
          ) : null}
        </div>

        <div className="min-w-0">
          <div className="mb-1 flex items-center justify-between text-[11px]">
            <span className="font-medium">现金流表</span>
            <span className="text-[10px] text-muted-foreground">只含已确认交易 + 期末市值</span>
          </div>
          <div className="max-h-[320px] overflow-auto border border-rule">
            <table className="worksheet-table min-w-[720px]">
              <thead>
                <tr>
                  <th>日期</th>
                  <th>类型</th>
                  <th className="text-right">金额</th>
                  <th className="text-right">现金流</th>
                  <th className="text-right">份额</th>
                  <th className="text-right">净值</th>
                  <th>确认日</th>
                  <th>来源</th>
                </tr>
              </thead>
              <tbody>
                {explanation.rows.map((row) => (
                  <tr key={row.key} data-status={row.status === "valuation" ? undefined : row.status}>
                    <td className="mono">
                      {formatDate(row.date)}
                      {row.inferredDate ? <span className="ml-1 text-[8px] text-[color:var(--amber)]">推断</span> : null}
                    </td>
                    <td>{row.type === "terminal" ? "期末市值" : TYPE_LABELS[row.type]}</td>
                    <td className="mono text-right">{formatCurrency(row.amount)}</td>
                    <td className={`mono text-right ${signClass(row.signedCashFlow)}`}>
                      {formatSignedCurrency(row.signedCashFlow)}
                    </td>
                    <td className="mono text-right">{formatShares(row.shares)}</td>
                    <td className="mono text-right">{formatNav(row.nav)}</td>
                    <td className="mono">
                      {formatDate(row.confirmDate ?? row.valuation?.date)}
                      {row.transaction?.dateTruth?.inferredFields.includes("confirmDate") ? (
                        <span className="ml-1 text-[8px] text-[color:var(--amber)]">推断</span>
                      ) : null}
                    </td>
                    <td>{row.type === "terminal" ? "估值" : sourceLabel(row.sourceLevel, source)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <div className="mt-2 text-[10px] leading-relaxed text-muted-foreground">
            {book.fund.shortName} 当前 {metrics.transactionCount} 笔已确认现金流；失败、撤单、在途、非现金和跳过
            都不计入。金额一律记正数，现金流方向由类型决定。
          </div>
          {analytics.rollingXirr.length > 1 ? (
            <details className="mt-2 border border-rule">
              <summary className="cursor-pointer px-2 py-1 text-[10.5px] text-muted-foreground">
                滚动 XIRR（按每个估值日截止，默认折叠）
              </summary>
              <div className="max-h-[160px] overflow-auto border-t border-rule">
                <table className="worksheet-table min-w-[320px]">
                  <thead>
                    <tr>
                      <th>估值日</th>
                      <th className="text-right">市值</th>
                      <th className="text-right">XIRR</th>
                    </tr>
                  </thead>
                  <tbody>
                    {analytics.rollingXirr.map((point) => (
                      <tr key={point.date}>
                        <td className="mono">{formatDate(point.date)}</td>
                        <td className="mono text-right">{formatCurrency(point.marketValue)}</td>
                        <td className={`mono text-right ${signClass(point.xirr)}`}>{formatPercent(point.xirr)}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </details>
          ) : null}
        </div>
      </div>
    </details>
  );
}
