import { useEffect, useMemo, useRef, useState } from "react";
import { Navigate, useNavigate, useParams, useSearchParams } from "react-router-dom";
import { ArrowLeft, CalendarPlus, Archive } from "lucide-react";
import { Button } from "@/components/ui/button";
import { useAppData } from "@/src/app/AppDataProvider";
import { disciplinePath, fundPath } from "@/src/app/ledgerRoutes";
import { useFundAnalytics } from "@/src/hooks/useFundAnalytics";
import { EmptyState } from "@/src/components/common/EmptyState";
import { PageHeader } from "@/src/components/common/PageHeader";
import { StatStrip } from "@/src/components/common/StatStrip";
import { XirrPanel } from "./XirrPanel";
import { FundCharts } from "./FundCharts";
import { LedgerGrid } from "./LedgerGrid";
import { SnapshotPanel } from "./SnapshotPanel";
import { ValidationPanel } from "./ValidationPanel";import { RhythmPanel } from "./RhythmPanel";
import { SourcesPanel } from "./SourcesPanel";
import {
  diffDays,
  todayISO,
  formatCurrency,
  formatDate,
  formatPercent,
  formatShares,
  formatSignedCurrency,
  formatSignedPercent,
  signClass,
  type IssueTabId,
} from "@/src/domain";
import { maturityOf } from "@/src/domain/maturity";
import { bookAsOf, fundFirstBuyDate, offsetInfoForFund } from "@/src/domain/fund";
import { realFundCode } from "@/src/domain/platformSplit";
import { useUiStore } from "@/src/state/uiStore";

const TABS: { value: IssueTabId; label: string }[] = [
  { value: "ledger", label: "流水" },
  { value: "snapshots", label: "估值快照" },
  { value: "validation", label: "数据校验" },
  { value: "plan", label: "节奏" },
  { value: "sources", label: "来源与批次" },
];

export function FundPage() {
  const { code = "" } = useParams();
  const { portfolio, displayPortfolio, source, readOnly, setFundStatus } = useAppData();
  const navigate = useNavigate();
  const [params, setParams] = useSearchParams();
  const [valuationSignal, setValuationSignal] = useState(0);
  const openedFromValuationQuery = useRef(false);

  useEffect(() => {
    if (openedFromValuationQuery.current || params.get("valuation") !== "1") return;
    openedFromValuationQuery.current = true;
    setValuationSignal((value) => value + 1);
  }, [params]);
  const setImportOpen = useUiStore((state) => state.setImportOpen);
  const openManualEntry = useUiStore((state) => state.openManualEntry);

  const decoded = decodeURIComponent(code);
  const display = displayPortfolio ?? portfolio;
  const book =
    display?.funds.find((item) => item.code === decoded) ??
    portfolio?.funds.find((item) => item.code === decoded) ??
    null;
  const aliasTarget = !book
    ? display?.funds.find((item) => item.fund.aliases.includes(decoded)) ??
      portfolio?.funds.find((item) => item.fund.aliases.includes(decoded))
    : undefined;
  const realCode = book ? book.fund.fundCode ?? realFundCode(book.code) : decoded;
  const isSlice = book ? book.code !== realCode : false;
  const analytics = useFundAnalytics(book);
  const requestedTab = (params.get("tab") ?? "ledger") as IssueTabId;
  const tab = TABS.some((item) => item.value === requestedTab) ? requestedTab : "ledger";

  const status = useMemo(() => {
    if (!book || !analytics) return null;
    if (!analytics.metrics.hasValuation) return { tone: "missing", label: "待估值" };
    if (analytics.quality.errors > 0) return { tone: "issue", label: "有问题" };
    if (analytics.metrics.pendingCount > 0) return { tone: "pending", label: "有待确认" };
    if (
      analytics.metrics.lastValuationDate &&
      diffDays(analytics.metrics.lastValuationDate, todayISO()) > 7
    ) {
      return { tone: "stale", label: "估值滞后" };
    }
    return { tone: "ok", label: "正常" };
  }, [book, analytics]);

  const offsets = useMemo(() => (book ? offsetInfoForFund(book) : null), [book]);

  if (aliasTarget) {
    return <Navigate to={fundPath(source, aliasTarget.code)} replace />;
  }

  if (!book || !analytics || !status) {
    return (
      <div className="mx-auto max-w-[900px] px-4 py-10">
        <EmptyState
          title={`没有找到基金 ${decoded}`}
          description="它可能已被合并或删除。基金删除采用归档，不会硬删除历史；可在基金栏打开「归档」查看，或回到全部基金。"
          action={
            <Button variant="outline" className="" onClick={() => navigate(disciplinePath(source))}>
              返回全部基金
            </Button>
          }
        />
      </div>
    );
  }

  const { metrics } = analytics;
  const maturity = maturityOf(fundFirstBuyDate(book), bookAsOf(book));
  const validationCount = analytics.quality.issues.length;

  function setTab(next: IssueTabId) {
    const nextParams = new URLSearchParams(params);
    if (next === "ledger") nextParams.delete("tab");
    else nextParams.set("tab", next);
    setParams(nextParams, { replace: true });
  }

  return (
    <div className="mx-auto w-full max-w-[1440px] px-4 py-4 sm:px-6">
      <div className="mb-3 flex flex-wrap items-center gap-2 text-[11px] text-muted-foreground">
        <button type="button" className="inline-flex items-center gap-1 text-[color:var(--site-accent)] hover:underline" onClick={() => navigate(disciplinePath(source))}>
          <ArrowLeft className="size-3.5" />
          全部基金
        </button>
        <span>/</span>
        <span className="mono text-ink">{realCode}</span>
        <span className="rail-status" data-tone={status.tone}>
          <span aria-hidden="true" />
          {status.label}
        </span>
        {book.fund.status === "archived" ? (
          <span className="rounded-full border border-[color:var(--site-border)] px-2 py-0.5 text-[9.5px]">已归档</span>
        ) : null}
        <span className="ml-auto text-[10px]">
          {source === "real" ? "真实演示快照（已脱敏）· 只读" : source === "demo" ? "模拟演示快照（合成）· 只读" : "明账"}
        </span>
      </div>

      <header data-fund-header className="mb-4 border-b border-[color:var(--site-border)] pb-3">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-2">
              <span className="size-2.5 rounded-full" style={{ backgroundColor: book.fund.color }} aria-hidden="true" />
              <h1 className="mono text-[22px] font-semibold tracking-tight">{realCode}</h1>
              {book.fund.platform ? (
                <span className="rounded-full border border-[color:var(--site-border)] px-2 py-0.5 text-[10px] text-muted-foreground">
                  {book.fund.platform}
                </span>
              ) : null}
              <span className="truncate text-[13px] font-medium">{book.fund.name}</span>
              {book.fund.shareClass ? (
                <span className="rounded-full border border-[color:var(--site-border)] px-2 py-0.5 text-[10px] text-muted-foreground">
                  {book.fund.shareClass} 类
                </span>
              ) : null}
              <span className="rounded-full border border-[color:var(--site-border)] px-2 py-0.5 text-[10px] text-muted-foreground">
                {book.fund.currency}
              </span>
              <span className="rounded-full border border-[color:var(--site-border)] px-2 py-0.5 text-[9.5px] text-muted-foreground">
                {maturity.band === "short"
                  ? "短期年化·仅供参考"
                  : maturity.band === "building"
                    ? "年化尚未稳定"
                    : maturity.band === "mature"
                      ? "长期年化"
                      : "无投入"}
              </span>
            </div>
            <div className="mt-1.5 text-[10.5px] text-muted-foreground">
              {isSlice
                ? book.fund.platform
                : [...new Set([...book.fund.platforms, ...book.transactions.map((tx) => tx.platform)])].join("、")}{" "}
              · 最近估值 {formatDate(metrics.lastValuationDate)}
              {maturity.holdingDays !== null ? ` · 持有 ${maturity.holdingDays} 天` : ""}
              {metrics.postValuationCount > 0
                ? ` · ${metrics.postValuationCount} 笔交易晚于估值，已排除`
                : ""}
              {offsets?.wash
                ? " · 已无持仓，买入与赎回不计入指标"
                : offsets && offsets.ids.size > 0
                  ? ` · 已抵消 ${offsets.ids.size} 笔不计入`
                  : ""}
              {book.sliceBlocked === "negative-shares" ? " · 有渠道负份额（期初持仓未知），暂未按平台拆分" : ""}
            </div>
          </div>
          <div className="flex flex-wrap items-center gap-1.5">
            {readOnly ? (
              <span className="rounded-full border border-[color:var(--site-border)] px-2.5 py-1 text-[10px] text-muted-foreground">只读演示</span>
            ) : (
              <>
                <Button
                  size="sm"
                  variant="outline"
                  onClick={() => {
                    if (isSlice) {
                      navigate(`${fundPath(source, realCode)}?tab=snapshots&valuation=1`);
                      return;
                    }
                    setTab("snapshots");
                    setValuationSignal((value) => value + 1);
                  }}
                >
                  <CalendarPlus className="size-3.5" />
                  {isSlice ? "整只基金估值" : "更新估值"}
                </Button>
                <Button
                  size="sm"
                  variant="outline"
                  onClick={() => setFundStatus(realCode, book.fund.status === "archived" ? "active" : "archived")}
                >
                  <Archive className="size-3.5" />
                  {book.fund.status === "archived" ? "恢复" : "归档"}
                </Button>
              </>
            )}
          </div>
        </div>

        <div className="mt-4">
          <StatStrip
            columns={7}
            items={[
              {
                label: maturity.xirrEmphasis === "folded" ? "XIRR（短期参考）" : "XIRR",
                value: formatPercent(metrics.xirr),
                hint:
                  metrics.xirr === null
                    ? metrics.xirrReason ?? "待估值"
                    : `${maturity.label}${maturity.holdingDays === null ? "" : ` · 持有 ${maturity.holdingDays} 天`}`,
                tone: maturity.xirrEmphasis === "folded" ? "text-muted-foreground" : signClass(metrics.xirr),
              },
              {
                label: "市值",
                value: metrics.hasValuation ? formatCurrency(metrics.marketValue) : "待估值",
                hint: metrics.hasValuation ? `截至 ${formatDate(metrics.lastValuationDate)}` : "没有期末估值",
              },
              { label: "净投入", value: formatCurrency(metrics.netInvested), hint: "买入 − 卖出" },
              {
                label: "累计收益",
                value: metrics.hasValuation ? formatSignedCurrency(metrics.pnl) : "待估值",
                hint: metrics.hasValuation ? formatSignedPercent(metrics.simpleReturn) : "没有期末估值",
                tone: metrics.hasValuation ? signClass(metrics.pnl) : "text-muted-foreground",
              },
              {
                label: "确认份额",
                value: formatShares(metrics.shares),
                hint: `${metrics.transactionCount} 笔已确认现金流`,
              },
              { label: "单位成本", value: metrics.unitCost ? metrics.unitCost.toFixed(4) : "—", hint: "净投入 / 份额" },
              {
                label: "最大回撤",
                value: metrics.maxDrawdown === null ? "—" : formatPercent(metrics.maxDrawdown),
                hint: "基于单位净值",
              },
            ]}
          />
        </div>
      </header>

      <div className="space-y-2">
        <XirrPanel analytics={analytics} />
        <FundCharts analytics={analytics} />

        <div className="mt-4 border-b border-[color:var(--site-border)]">
          <div className="flex flex-wrap items-center gap-4 overflow-x-auto">
            {TABS.map((item) => {
              const count =
                item.value === "ledger"
                  ? analytics.transactions.length
                  : item.value === "snapshots"
                    ? book.valuations.length
                    : item.value === "validation"
                      ? validationCount
                      : undefined;
              return (
                <button
                  key={item.value}
                  type="button"
                  className="text-tab flex-none pb-2 text-[12px]"
                  data-active={tab === item.value}
                  onClick={() => setTab(item.value)}
                >
                  {item.label}
                  {count !== undefined ? (
                    <span className="mono ml-1 rounded-full bg-[color:var(--site-bg)] px-1.5 py-0.5 text-[10px] text-muted-foreground">
                      {count}
                    </span>
                  ) : null}
                </button>
              );
            })}
          </div>
        </div>

        {tab === "ledger" ? (
          <>
            <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-[color:var(--site-border)] bg-[color:var(--site-surface)] px-3 py-2">
              <span className="text-[10.5px] text-muted-foreground">
                只属于这只基金的流水；支持手动补录一笔或导入批量数据。
              </span>
              <div className="flex items-center gap-1.5">
                <Button size="sm" variant="outline" onClick={() => openManualEntry({ fundCode: realCode })}>
                  手动录入
                </Button>
                {!readOnly ? (
                  <Button size="sm" variant="outline" onClick={() => setImportOpen(true)}>
                    导入数据
                  </Button>
                ) : null}
              </div>
            </div>
            {book.transactions.length === 0 ? (
              <EmptyState
                title="还没有流水"
                description="手动录入第一笔交易，或导入这个基金的 Excel/CSV、识别一张交易截图。"
                action={
                  <div className="flex flex-wrap justify-center gap-2">
                    <Button className="" onClick={() => openManualEntry({ fundCode: realCode })}>
                      手动录入第一笔交易
                    </Button>
                    {!readOnly ? (
                      <Button variant="outline" className="" onClick={() => setImportOpen(true)}>
                        导入数据
                      </Button>
                    ) : null}
                  </div>
                }
              />
            ) : (
              <LedgerGrid book={book} transactions={analytics.transactions} />
            )}
          </>
        ) : null}
        {tab === "snapshots" ? (
          <SnapshotPanel analytics={analytics} openSignal={valuationSignal} valuationLocked={isSlice} />
        ) : null}
        {tab === "validation" ? <ValidationPanel analytics={analytics} onTab={setTab} /> : null}
        {tab === "plan" ? <RhythmPanel analytics={analytics} /> : null}
        {tab === "sources" ? <SourcesPanel analytics={analytics} /> : null}
      </div>
    </div>
  );
}
