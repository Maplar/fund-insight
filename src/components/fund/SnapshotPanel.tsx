import { useEffect, useRef, useState } from "react";
import { toast } from "sonner";
import { Plus } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { useAppData } from "@/src/app/AppDataProvider";
import { todayISO } from "@/src/domain/date";
import { formatCurrency, formatDate, formatNav, formatShares } from "@/src/domain/format";
import { SOURCE_LABELS } from "@/src/domain/labels";
import type { FundAnalytics } from "@/src/services/analytics";

export function SnapshotPanel({
  analytics,
  openSignal = 0,
  valuationLocked = false,
}: {
  analytics: FundAnalytics;
  openSignal?: number;
  valuationLocked?: boolean;
}) {
  const { book, metrics, valuations } = analytics;
  const { addValuation, readOnly } = useAppData();
  const [open, setOpen] = useState(!readOnly && !valuationLocked && valuations.length === 0);
  const [date, setDate] = useState(todayISO());
  const [marketValue, setMarketValue] = useState("");
  const [shares, setShares] = useState(String(metrics.shares || ""));
  const [note, setNote] = useState("");
  const [busy, setBusy] = useState(false);
  const formRef = useRef<HTMLDivElement>(null);
  const handledSignal = useRef(0);

  useEffect(() => {
    if (readOnly || valuationLocked || openSignal <= handledSignal.current) return;
    handledSignal.current = openSignal;
    setOpen(true);
    const timer = window.setTimeout(() => {
      formRef.current?.scrollIntoView({ behavior: "smooth", block: "center" });
    }, 80);
    return () => window.clearTimeout(timer);
  }, [openSignal, readOnly, valuationLocked]);

  const computedNav = Number(marketValue) > 0 && Number(shares) > 0
    ? Number(marketValue) / Number(shares)
    : undefined;

  async function submit() {
    if (readOnly) return;
    if (!date || !(Number(marketValue) > 0)) {
      toast.error("请填写估值日期和大于 0 的市值");
      return;
    }
    setBusy(true);
    try {
      await addValuation(book.code, {
        id: `val-${book.code}-${date}`,
        date,
        marketValue: Number(marketValue),
        shares: Number(shares) > 0 ? Number(shares) : undefined,
        nav: computedNav,
        source: "manual",
        note: note || "手动更新估值",
      });
      toast.success("估值已保存，XIRR 已重算");
      setOpen(false);
      setMarketValue("");
      setNote("");
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "保存估值失败");
    } finally {
      setBusy(false);
    }
  }

  return (
    <section className="space-y-2">
      <div className="statement-panel px-3 py-2">
        <div className="flex flex-wrap items-center gap-3 text-[11px]">
          <span>
            最近估值 <span className="mono">{formatDate(metrics.lastValuationDate)}</span>
          </span>
          <span>
            市值 <span className="mono font-medium">{formatCurrency(metrics.marketValue)}</span>
          </span>
          <span>
            份额 <span className="mono">{formatShares(metrics.shares)}</span>
          </span>
          <span>
            隐含净值 <span className="mono">{formatNav(metrics.impliedNav ?? undefined)}</span>
          </span>
          {readOnly ? (
            <span className="ml-auto text-[10px] text-muted-foreground">只读演示</span>
          ) : valuationLocked ? (
            <span className="ml-auto text-[10px] text-muted-foreground">平台切片分摊 · 整只基金更新</span>
          ) : (
            <Button size="xs" variant="outline" className="ml-auto" onClick={() => setOpen((value) => !value)}>
              <Plus className="size-3" />
              更新估值
            </Button>
          )}
        </div>
        <p className="mt-1 text-[10px] text-muted-foreground">
          估值是 XIRR 的期末现金流。没有估值就不计算；估值日晚于交易日的流水会被提示，但不会静默改日期。
          {valuationLocked ? " 当前为平台切片，估值按各平台份额比例分摊；如需更新，请进入「整只基金估值」。" : ""}
        </p>
      </div>

      {!readOnly && !valuationLocked && open ? (
        <div ref={formRef} className="statement-panel flex flex-wrap items-end gap-2 px-3 py-2">
          <label className="grid gap-1 text-[10px] text-muted-foreground">
            估值日期
            <Input type="date" value={date} onChange={(event) => setDate(event.target.value)} className="mono h-8 text-xs" />
          </label>
          <label className="grid gap-1 text-[10px] text-muted-foreground">
            持仓市值
            <Input
              value={marketValue}
              onChange={(event) => setMarketValue(event.target.value)}
              inputMode="decimal"
              placeholder="如 1183.82"
              className="mono h-8 w-[120px] text-xs"
            />
          </label>
          <label className="grid gap-1 text-[10px] text-muted-foreground">
            份额
            <Input
              value={shares}
              onChange={(event) => setShares(event.target.value)}
              inputMode="decimal"
              className="mono h-8 w-[110px] text-xs"
            />
          </label>
          <label className="grid gap-1 text-[10px] text-muted-foreground">
            隐含净值
            <Input value={computedNav ? computedNav.toFixed(4) : ""} readOnly className="mono h-8 w-[90px] bg-muted/30 text-xs" />
          </label>
          <label className="grid flex-1 gap-1 text-[10px] text-muted-foreground">
            备注
            <Input value={note} onChange={(event) => setNote(event.target.value)} className="h-8 text-xs" placeholder="如 招行 App 截图" />
          </label>
          <Button size="sm" className="h-8" disabled={busy} onClick={submit}>
            {busy ? "保存中…" : "保存估值"}
          </Button>
        </div>
      ) : null}

      <div className="border border-rule">
        <table className="worksheet-table">
          <thead>
            <tr>
              <th>估值日</th>
              <th className="text-right">持仓市值</th>
              <th className="text-right">份额</th>
              <th className="text-right">净值</th>
              <th>来源</th>
              <th>备注</th>
              <th>批次</th>
            </tr>
          </thead>
          <tbody>
            {valuations.map((valuation) => (
              <tr key={valuation.id}>
                <td className="mono">{formatDate(valuation.date)}</td>
                <td className="mono text-right">{formatCurrency(valuation.marketValue)}</td>
                <td className="mono text-right">{formatShares(valuation.shares)}</td>
                <td className="mono text-right">{formatNav(valuation.nav)}</td>
                <td>{SOURCE_LABELS[valuation.source]}</td>
                <td className="text-muted-foreground">{valuation.note || "—"}</td>
                <td className="mono text-[10px] text-muted-foreground">{valuation.batchId ?? "—"}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </section>
  );
}
