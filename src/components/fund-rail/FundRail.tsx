import { useMemo, useState } from "react";
import { useLocation, useNavigate } from "react-router-dom";
import { ArrowDownWideNarrow, Archive, Plus, Search } from "lucide-react";
import { useAppData } from "@/src/app/AppDataProvider";
import { disciplinePath, fundCodeFromPath, fundPath } from "@/src/app/ledgerRoutes";
import { useUiStore } from "@/src/state/uiStore";
import {
  analyzeRhythm,
  diffDays,
  formatCurrency,
  formatDate,
  formatPercent,
  formatSignedCurrency,
  hasOpenPosition,
  signClass,
  todayISO,
  type FundBook,
} from "@/src/domain";

type SortKey = "xirr" | "value" | "name" | "valuation";

const SORT_LABELS: Record<SortKey, string> = {
  xirr: "XIRR",
  value: "市值",
  name: "名称",
  valuation: "估值日",
};

function statusOf(
  book: FundBook,
  metrics: ReturnType<typeof useAppData>["analytics"],
): { tone: string; label: string } {
  const fundMetrics = metrics?.metrics.fundMetrics.find((item) => item.code === book.code);
  if (!fundMetrics?.hasValuation) return { tone: "missing", label: "待估值" };
  if ((metrics?.quality.byFund[book.code] ?? []).some((item) => item.severity === "error")) {
    return { tone: "issue", label: "有问题" };
  }
  if (fundMetrics.pendingCount > 0) return { tone: "pending", label: "有待确认" };
  if (fundMetrics.lastValuationDate && metrics && diffDays(fundMetrics.lastValuationDate, metrics.portfolio.asOfDate) > 7) {
    return { tone: "stale", label: "估值滞后" };
  }
  return { tone: "ok", label: "正常" };
}

export function FundRail() {
  const { analytics, displayPortfolio, source, readOnly, rhythms } = useAppData();
  const navigate = useNavigate();
  const location = useLocation();
  const setAddFundOpen = useUiStore((state) => state.setAddFundOpen);
  const setImportOpen = useUiStore((state) => state.setImportOpen);
  const setOcrOpen = useUiStore((state) => state.setOcrOpen);
  const setMobileRailOpen = useUiStore((state) => state.setMobileRailOpen);
  const [search, setSearch] = useState("");
  const [sort, setSort] = useState<SortKey>("xirr");
  const [showArchived, setShowArchived] = useState(false);

  const currentCode = fundCodeFromPath(location.pathname);
  const onPortfolio =
    location.pathname === "/" ||
    location.pathname === "/portfolio" ||
    location.pathname === "/dashboard" ||
    location.pathname === "/demo/real" ||
    location.pathname === "/demo/sim" ||
    location.pathname === "/demo/real/dashboard" ||
    location.pathname === "/demo/sim/dashboard";

  const books = useMemo(() => {
    const list = (displayPortfolio?.funds ?? []).filter((book) => {
      if (book.fund.status === "merged") return false;
      if (showArchived) return true;
      return book.fund.status === "active" && hasOpenPosition(book);
    });
    const keyword = search.trim().toLowerCase();
    const filtered = keyword
      ? list.filter(
          (book) =>
            book.code.toLowerCase().includes(keyword) ||
            (book.fund.fundCode ?? "").toLowerCase().includes(keyword) ||
            (book.fund.platform ?? "").toLowerCase().includes(keyword) ||
            book.fund.platforms.some((platform) => platform.toLowerCase().includes(keyword)) ||
            book.fund.name.toLowerCase().includes(keyword) ||
            book.fund.shortName.toLowerCase().includes(keyword) ||
            book.fund.aliases.some((alias) => alias.toLowerCase().includes(keyword)),
        )
      : list;
    const metricsByCode = new Map(
      (analytics?.metrics.fundMetrics ?? []).map((metrics) => [metrics.code, metrics]),
    );
    return [...filtered].sort((a, b) => {
      const left = metricsByCode.get(a.code);
      const right = metricsByCode.get(b.code);
      if (sort === "name") return a.fund.shortName.localeCompare(b.fund.shortName, "zh-CN");
      if (sort === "value") return (right?.marketValue ?? 0) - (left?.marketValue ?? 0);
      if (sort === "valuation") {
        return (right?.lastValuationDate ?? "").localeCompare(left?.lastValuationDate ?? "");
      }
      const leftXirr = left?.xirr ?? Number.NEGATIVE_INFINITY;
      const rightXirr = right?.xirr ?? Number.NEGATIVE_INFINITY;
      return rightXirr - leftXirr;
    });
  }, [displayPortfolio, search, sort, showArchived, analytics]);

  function openFund(code: string) {
    navigate(fundPath(source, code));
    setMobileRailOpen(false);
  }

  function openPortfolio() {
    navigate(disciplinePath(source));
    setMobileRailOpen(false);
  }

  return (
    <div className="flex h-full min-h-0 flex-col bg-[color:var(--site-surface)] text-ink">
      <div className="border-b border-[color:var(--site-border)] px-3 pt-3">
        <div className="flex items-center justify-between gap-2">
          <div>
            <div className="text-[15px] font-semibold tracking-tight">明账</div>
            <div className="mono mt-0.5 text-[10px] text-muted-foreground">
              {displayPortfolio?.funds.filter(hasOpenPosition).length ?? 0} 只基金 ·{" "}
              {source === "real" ? "真实演示 · 只读" : source === "demo" ? "模拟演示 · 只读" : "可录入"}
            </div>
          </div>
          {!readOnly ? (
            <div className="flex items-center gap-1">
              <button type="button" className="rail-action" onClick={() => setImportOpen(true)} title="导入数据">
                导入
              </button>
              <button type="button" className="rail-action" onClick={() => setOcrOpen(true)} title="识别截图">
                识别
              </button>
            </div>
          ) : null}
        </div>

        <div className="mt-3 flex items-center gap-1.5 rounded-lg border border-[color:var(--site-border)] bg-[color:var(--site-surface)] px-2.5">
          <Search className="size-3.5 text-muted-foreground" />
          <input
            value={search}
            onChange={(event) => setSearch(event.target.value)}
            placeholder="搜索代码 / 名称"
            className="h-8 w-full bg-transparent text-[12px] outline-none placeholder:text-muted-foreground"
          />
        </div>

        <div className="mt-2 flex items-center justify-between pb-2 text-[10px] text-muted-foreground">
          <span className="inline-flex items-center gap-1">
            <ArrowDownWideNarrow className="size-3" />
            {Object.entries(SORT_LABELS).map(([key, label]) => (
              <button
                key={key}
                type="button"
                data-active={sort === key}
                className="rail-sort"
                onClick={() => setSort(key as SortKey)}
              >
                {label}
              </button>
            ))}
          </span>
          <button
            type="button"
            className="rail-sort inline-flex items-center gap-1"
            data-active={showArchived}
            title={showArchived ? "隐藏归档与已清仓基金" : "显示归档与已清仓基金"}
            onClick={() => setShowArchived((value) => !value)}
          >
            <Archive className="size-3" />
            归档
          </button>
        </div>
      </div>

      <div className="rail-head">
        <span>代码 / 名称</span>
        <span className="text-right">XIRR</span>
        <span className="text-right">市值</span>
      </div>

      <div className="min-h-0 flex-1 overflow-y-auto">
        <button
          type="button"
          className="rail-row rail-row-portfolio"
          data-active={onPortfolio}
          onClick={openPortfolio}
        >
          <span className="min-w-0">
            <span className="block whitespace-nowrap text-[13px] font-semibold">全部基金</span>
            <span className="mono block text-[10px] text-muted-foreground">
              {displayPortfolio?.funds.filter(hasOpenPosition).length ?? 0} 只 · 截至 {formatDate(analytics?.cutoff)}
            </span>
          </span>
          <span className={`mono text-right text-[12px] font-semibold ${signClass(analytics?.metrics.xirr)}`}>
            {formatPercent(analytics?.metrics.xirr ?? null)}
          </span>
          <span className="mono text-right text-[11px]">{formatCurrency(analytics?.metrics.totalMarketValue ?? 0)}</span>
        </button>

        {books.map((book) => {
          const metrics = analytics?.metrics.fundMetrics.find((item) => item.code === book.code);
          const status = statusOf(book, analytics);
          const analysis = analyzeRhythm(
            book,
            readOnly && displayPortfolio ? displayPortfolio.asOfDate : todayISO(),
            rhythms.find((record) => record.fundCode === (book.fund.fundCode ?? book.code)),
          );
          const latestJudgment = analysis.months.filter((month) => month.status !== "no-data").at(-1);
          const execution = analysis.mode !== "none" && latestJudgment
            ? latestJudgment.status === "skipped"
              ? { tone: "issue", label: "跳过" }
              : latestJudgment.status === "made-up"
                ? { tone: "pending", label: "补投" }
                : latestJudgment.status === "paused"
                  ? { tone: "stale", label: "暂停" }
                  : { tone: "ok", label: "执行" }
            : null;
          const displayStatus = execution ?? status;
          const archived = book.fund.status === "archived";
          return (
            <button
              key={book.code}
              type="button"
              className="rail-row"
              data-active={currentCode === book.code}
              data-archived={archived}
              onClick={() => openFund(book.code)}
            >
              <span className="min-w-0 overflow-hidden">
                <span className="flex min-w-0 items-center gap-1.5">
                  <span
                    className="size-2 shrink-0 rounded-full"
                    style={{ backgroundColor: book.fund.color }}
                    aria-hidden="true"
                  />
                  <span className="mono truncate text-[11px] font-semibold">{book.fund.fundCode ?? book.code}</span>
                </span>
                <span className="mt-1 flex min-w-0 items-center gap-1">
                  {book.fund.platform ? (
                    <span className="shrink-0 whitespace-nowrap text-[9px] text-muted-foreground" title={book.fund.platform}>
                      {book.fund.platform}
                    </span>
                  ) : null}
                  <span className="min-w-0 truncate text-[10px] text-muted-foreground">{book.fund.shortName}</span>
                  <span
                    className="rail-status shrink-0"
                    data-tone={displayStatus.tone}
                    title={displayStatus.label}
                    aria-label={displayStatus.label}
                  >
                    <span aria-hidden="true" />
                  </span>
                </span>
              </span>
              <span className={`mono text-right text-[12px] font-semibold ${signClass(metrics?.xirr ?? null)}`}>
                {formatPercent(metrics?.xirr ?? null)}
              </span>
              <span className="mono text-right text-[11px]">
                {formatCurrency(metrics?.marketValue ?? 0)}
                <span className={`block text-[9.5px] ${signClass(metrics?.pnl ?? null)}`}>
                  {formatSignedCurrency(metrics?.pnl ?? 0)}
                </span>
              </span>
            </button>
          );
        })}

        {books.length === 0 ? (
          <div className="px-4 py-8 text-center text-[11px] leading-relaxed text-muted-foreground">
            没有匹配的基金。
            <br />
            可以清除搜索或添加一只基金。
          </div>
        ) : null}
      </div>

      {!readOnly ? (
        <div className="border-t border-rule px-3 py-2">
          <button
            type="button"
            className="flex w-full items-center justify-center gap-1 border border-dashed border-rule py-1.5 text-[11px] text-muted-foreground hover:border-pine hover:text-pine"
            onClick={() => setAddFundOpen(true)}
          >
            <Plus className="size-3.5" />
            添加基金
          </button>
        </div>
      ) : null}
    </div>
  );
}
