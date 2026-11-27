import { useMemo, useRef, useState } from "react";
import { useVirtualizer } from "@tanstack/react-virtual";
import { ArrowDownUp, Search } from "lucide-react";
import type { FundBook, Transaction, TxStatus, TxType } from "@/src/domain/types";
import { transactionAnchor } from "@/src/domain/dateTruth";
import { offsetInfoForFund } from "@/src/domain/fund";
import { PLATFORM_KIND_LABELS, platformKindOf } from "@/src/domain/platform";
import { formatCurrency, formatDate, formatNav, formatShares } from "@/src/domain/format";
import { sourceLabel } from "@/src/domain/labels";
import { StatusBadge, TypeBadge } from "@/src/components/common/Badges";
import { useAppData } from "@/src/app/AppDataProvider";
import { useUiStore } from "@/src/state/uiStore";

const GRID =
  "grid grid-cols-[42px_78px_74px_64px_108px_82px_56px_70px_58px_78px_58px_46px_minmax(140px,1fr)] items-center gap-1 px-2";

const STATUS_OPTIONS: { value: TxStatus | "all"; label: string }[] = [
  { value: "all", label: "全部状态" },
  { value: "confirmed", label: "已确认" },
  { value: "pending", label: "在途" },
  { value: "failed", label: "失败" },
  { value: "cancelled", label: "撤单" },
  { value: "non_cash", label: "非现金" },
];

const TYPE_OPTIONS: { value: TxType | "all"; label: string }[] = [
  { value: "all", label: "全部类型" },
  { value: "buy", label: "买入" },
  { value: "sell", label: "卖出" },
  { value: "dividend", label: "分红" },
  { value: "conversion_in", label: "转换转入" },
  { value: "conversion_out", label: "转换转出" },
  { value: "corporate_action", label: "非现金事件" },
  { value: "skip", label: "跳过" },
];

const PLATFORM_KIND_OPTIONS: { value: "all" | "direct" | "agency" | "none"; label: string }[] = [
  { value: "all", label: "全部渠道" },
  { value: "direct", label: "直销" },
  { value: "agency", label: "代销" },
  { value: "none", label: "未指定" },
];

export function LedgerGrid({ book, transactions }: { book: FundBook; transactions: Transaction[] }) {
  const { readOnly, source, portfolio } = useAppData();
  const setEditing = useUiStore((state) => state.setEditingTransaction);
  const [search, setSearch] = useState("");
  const [status, setStatus] = useState<TxStatus | "all">("all");
  const [type, setType] = useState<TxType | "all">("all");
  const [platformFilter, setPlatformFilter] = useState<"all" | "direct" | "agency" | "none">("all");
  const [ascending, setAscending] = useState(false);
  const parentRef = useRef<HTMLDivElement>(null);
  const offsets = useMemo(() => offsetInfoForFund(book), [book]);

  const rows = useMemo(() => {
    const keyword = search.trim().toLowerCase();
    const filtered = transactions.filter((tx) => {
      if (status !== "all" && tx.status !== status) return false;
      if (type !== "all" && tx.type !== type) return false;
      if (platformFilter !== "all") {
        const kind = platformKindOf(tx.platform, portfolio?.platformKinds);
        if (platformFilter === "none" ? kind !== null : kind !== platformFilter) return false;
      }
      if (!keyword) return true;
      return [
        tx.tradeDate,
        tx.confirmDate ?? "",
        tx.amount.toFixed(2),
        tx.note ?? "",
        tx.id,
        tx.channel,
        tx.platform,
      ]
        .join(" ")
        .toLowerCase()
        .includes(keyword);
    });
    return filtered.sort((a, b) =>
      ascending
        ? transactionAnchor(a).localeCompare(transactionAnchor(b)) || a.id.localeCompare(b.id)
        : transactionAnchor(b).localeCompare(transactionAnchor(a)) || b.id.localeCompare(a.id),
    );
  }, [transactions, search, status, type, platformFilter, ascending, portfolio?.platformKinds]);

  const virtualizer = useVirtualizer({
    count: rows.length,
    getScrollElement: () => parentRef.current,
    estimateSize: () => 32,
    overscan: 14,
  });

  return (
    <section className="ledger-shell rounded-xl border border-[color:var(--site-border)] bg-[color:var(--site-surface)]">
      <div className="flex flex-wrap items-center gap-2 rounded-t-xl border-b border-[color:var(--site-border)] px-3 py-2">
        <span className="text-[11.5px] font-medium">交易流水</span>
        <span className="mono text-[10px] text-muted-foreground">
          {rows.length}/{transactions.length} 笔 · 只属于 {book.code}
        </span>
        <div className="ml-auto flex flex-wrap items-center gap-1.5">
          <label className="flex items-center gap-1 border border-rule px-1.5">
            <Search className="size-3 text-muted-foreground" />
            <input
              value={search}
              onChange={(event) => setSearch(event.target.value)}
              placeholder="搜索日期/金额/备注"
              className="h-6 w-[140px] bg-transparent text-[11px] outline-none"
            />
          </label>
          <select
            value={status}
            onChange={(event) => setStatus(event.target.value as TxStatus | "all")}
            className="h-7 border border-rule bg-transparent px-1 text-[10.5px]"
          >
            {STATUS_OPTIONS.map((option) => (
              <option key={option.value} value={option.value}>
                {option.label}
              </option>
            ))}
          </select>
          <select
            value={type}
            onChange={(event) => setType(event.target.value as TxType | "all")}
            className="h-7 border border-rule bg-transparent px-1 text-[10.5px]"
          >
            {TYPE_OPTIONS.map((option) => (
              <option key={option.value} value={option.value}>
                {option.label}
              </option>
            ))}
          </select>
          <select
            value={platformFilter}
            onChange={(event) => setPlatformFilter(event.target.value as typeof platformFilter)}
            className="h-7 border border-rule bg-transparent px-1 text-[10.5px]"
            aria-label="按渠道筛选"
          >
            {PLATFORM_KIND_OPTIONS.map((option) => (
              <option key={option.value} value={option.value}>
                {option.label}
              </option>
            ))}
          </select>
          <button
            type="button"
            className="inline-flex h-7 items-center gap-1 border border-rule px-1.5 text-[10.5px]"
            onClick={() => setAscending((value) => !value)}
          >
            <ArrowDownUp className="size-3" />
            {ascending ? "旧→新" : "新→旧"}
          </button>
        </div>
      </div>

      <div className="overflow-x-auto">
        <div className="min-w-[1200px]">
          <div className={`${GRID} ledger-head py-1.5 text-[10px]`}>
            <span className="text-right">#</span>
            <span>日期</span>
            <span>类型</span>
            <span>状态</span>
            <span>平台</span>
            <span className="text-right">金额</span>
            <span className="text-right">费用</span>
            <span className="text-right">份额</span>
            <span className="text-right">净值</span>
            <span>确认日</span>
            <span>来源</span>
            <span className="text-right">置信</span>
            <span>备注</span>
          </div>

          {rows.length === 0 ? (
            <div className="px-4 py-10 text-center text-[11.5px] text-muted-foreground">
              没有匹配的流水。可以清除筛选，或从顶部「导入 / 识别」追加记录。
            </div>
          ) : (
            <div ref={parentRef} className="h-[560px] overflow-y-auto" style={{ contain: "strict" }}>
              <div style={{ height: virtualizer.getTotalSize(), position: "relative" }}>
                {virtualizer.getVirtualItems().map((virtualRow) => {
                  const tx = rows[virtualRow.index];
                  return (
                    <button
                      key={tx.id}
                      type="button"
                      className={`${GRID} absolute left-0 top-0 w-full border-b border-[color:var(--site-border)] py-1 text-left text-[11px] hover:bg-[color:var(--site-accent-soft)]`}
                      style={{ height: virtualRow.size, transform: `translateY(${virtualRow.start}px)` }}
                      data-status={tx.status}
                      onClick={() => setEditing({ fundCode: book.fund.fundCode ?? book.code, transactionId: tx.id })}
                    >
                      <span className="mono text-right text-[10px] text-muted-foreground">{virtualRow.index + 1}</span>
                      <span className="mono">
                        {formatDate(transactionAnchor(tx))}
                        {tx.dateTruth ? (
                          <span
                            className="ml-1 text-[8px] text-muted-foreground"
                            title={tx.dateTruth.level === "L1" ? "双日期真实或用户标注" : tx.dateTruth.level === "L2" ? "单日期工作日推断" : "仅确认日，不冒充申购日"}
                          >
                            {tx.dateTruth.level}
                          </span>
                        ) : null}
                      </span>
                      <TypeBadge type={tx.type} channel={tx.channel} />
                      <StatusBadge status={tx.status} />
                      <span className="flex min-w-0 items-center gap-1">
                        <span className="truncate">{tx.platform}</span>
                        {(() => {
                          const kind = platformKindOf(tx.platform, portfolio?.platformKinds);
                          return kind ? (
                            <span
                              className={`shrink-0 rounded-full border px-1.5 text-[9px] ${
                                kind === "direct"
                                  ? "border-transparent bg-[color:var(--site-accent-soft)] text-[color:var(--site-accent)]"
                                  : "border-[color:var(--site-border)] text-muted-foreground"
                              }`}
                            >
                              {PLATFORM_KIND_LABELS[kind]}
                            </span>
                          ) : null;
                        })()}
                      </span>
                      <span className="mono text-right">{formatCurrency(tx.amount)}</span>
                      <span className="mono text-right text-muted-foreground">{tx.fee ? tx.fee.toFixed(2) : "—"}</span>
                      <span className="mono text-right">{formatShares(tx.shares)}</span>
                      <span className="mono text-right">{formatNav(tx.nav)}</span>
                      <span className="mono text-muted-foreground">{formatDate(tx.confirmDate)}</span>
                      <span className="text-muted-foreground">{sourceLabel(tx.sourceLevel, source)}</span>
                      <span className={`mono text-right ${tx.confidence !== undefined && tx.confidence < 70 ? "text-[color:var(--amber)]" : "text-muted-foreground"}`}>
                        {tx.confidence ?? "—"}
                      </span>
                      <span className="truncate text-muted-foreground">
                        {offsets.ids.has(tx.id) ? (
                          <span
                            className="mr-1 rounded-full border border-[color:var(--site-border)] px-1.5 text-[9px] text-muted-foreground"
                            title={offsets.wash ? "该基金已无持仓，买入与赎回不计入指标" : "同日同额买卖对已抵消，不计入指标"}
                          >
                            已抵消
                          </span>
                        ) : null}
                        {tx.note || "—"}
                      </span>
                    </button>
                  );
                })}
              </div>
            </div>
          )}
        </div>
      </div>
      <div className="border-t border-rule px-2 py-1 text-[10px] text-muted-foreground">
        {readOnly ? "只读演示：点任意一行查看交易详情与编辑历史。" : "点任意一行打开交易抽屉，可修改状态、金额、日期、份额与净值；编辑历史会保留。"}
      </div>
    </section>
  );
}
