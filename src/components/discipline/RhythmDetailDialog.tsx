import { useEffect, useState } from "react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { applyMonthOverride, applyUserSegment, explainJudgment, rhythmSegmentForMonth, type RhythmAnalysis } from "@/src/domain/rhythm";
import { transactionAnchor } from "@/src/domain/dateTruth";
import { formatCurrency, formatDate } from "@/src/domain/format";
import { TYPE_LABELS } from "@/src/domain/labels";
import type { FundBook, MonthJudgment, MonthJudgmentStatus, RhythmRecord } from "@/src/domain/types";
import { judgmentLabel, latestSegment, monthLabel, STATUS_LABELS } from "./model";

function Fact({ label, value, hint }: { label: string; value: string; hint?: string }) {
  return (
    <div>
      <div className="text-[9.5px] text-muted-foreground">{label}</div>
      <div className="mono text-[12px]">{value}</div>
      {hint ? <div className="text-[9px] text-muted-foreground">{hint}</div> : null}
    </div>
  );
}

export function RhythmDetailDialog({
  open,
  onOpenChange,
  book,
  analysis,
  judgment,
  record,
  readOnly,
  onSave,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  book: FundBook;
  analysis: RhythmAnalysis;
  judgment: MonthJudgment | null;
  record?: RhythmRecord;
  readOnly: boolean;
  onSave: (record: RhythmRecord) => Promise<void>;
}) {
  const segment = judgment
    ? rhythmSegmentForMonth(analysis.segments, judgment.month) ?? latestSegment(analysis.segments)
    : latestSegment(analysis.segments);
  const [anchor, setAnchor] = useState("1");
  const [windowDays, setWindowDays] = useState("5");
  const [reference, setReference] = useState("0");
  const [reason, setReason] = useState("");
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    setAnchor(String(segment?.anchorDay ?? 1));
    setWindowDays(String(segment?.windowDays ?? 5));
    setReference(String(segment?.referenceAmount ?? 0));
    setReason("");
  }, [judgment?.month, book.code, segment?.id, segment?.anchorDay, segment?.windowDays, segment?.referenceAmount]);

  if (!judgment) return null;
  const activeMonth = judgment.month;
  const explanation = explainJudgment(judgment, analysis.segments);
  const monthTxs = book.transactions
    .filter((tx) => tx.status === "confirmed" && (tx.type === "buy" || tx.type === "conversion_in") &&
      transactionAnchor(tx).slice(0, 7) === activeMonth)
    .sort((a, b) => transactionAnchor(a).localeCompare(transactionAnchor(b)) || a.id.localeCompare(b.id));
  const inWindow = (tx: (typeof book.transactions)[number]) => {
    const date = transactionAnchor(tx);
    return date >= explanation.windowStart && date <= explanation.windowEnd;
  };
  const windowTxIds = monthTxs.filter(inWindow).map((tx) => tx.id);
  const makeupTxs = judgment.status === "made-up"
    ? judgment.txIds
      .map((id) => book.transactions.find((tx) => tx.id === id))
      .filter((tx): tx is NonNullable<typeof tx> => Boolean(tx) && !monthTxs.some((item) => item.id === tx!.id))
    : [];
  const baseRecord: RhythmRecord = record ?? {
    key: `user:${book.code}`,
    fundCode: book.code,
    segments: analysis.segments,
    overrides: [],
  };

  async function saveSegment() {
    if (readOnly) return;
    setBusy(true);
    try {
      const patch = {
        anchorDay: Number(anchor) || 1,
        windowDays: Number(windowDays) || 0,
        referenceAmount: Number(reference) || 0,
        ...(analysis.mode === "none" ? { mode: "monthly" as const } : {}),
      };
      await onSave(applyUserSegment(
        baseRecord,
        patch,
        new Date().toISOString(),
        reason || "用户修正节奏",
        segment?.id,
      ));
      toast.success("节奏参数已保存，判定已重算");
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "保存节奏失败");
    } finally {
      setBusy(false);
    }
  }

  async function saveOverride(status: MonthJudgmentStatus) {
    if (readOnly) return;
    const windowCount = windowTxIds.length;
    if (status === "executed" && windowCount === 0 &&
      !window.confirm("本月窗口内没有买入。强制标记执行会与交易事实矛盾，仍要继续？")) return;
    if (status === "skipped" && windowCount > 0 &&
      !window.confirm("本月窗口内有买入。强制标记跳过会与交易事实矛盾，仍要继续？")) return;
    if (status === "paused" && windowCount > 0 &&
      !window.confirm("本月窗口内有买入。强制标记暂停会与交易事实矛盾，仍要继续？")) return;
    setBusy(true);
    try {
      await onSave(applyMonthOverride(
        baseRecord,
        activeMonth,
        status,
        reason || "用户改判",
        new Date().toISOString(),
      ));
      toast.success("本月判定已保存，并保留修正记录");
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "保存改判失败");
    } finally {
      setBusy(false);
    }
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-h-[90vh] overflow-y-auto rounded-none border-rule bg-[color:var(--sheet)] sm:max-w-[640px]">
        <DialogHeader>
          <DialogTitle className="serif text-lg">
            {book.code} · {monthLabel(judgment.month)}执行依据
          </DialogTitle>
          <DialogDescription className="text-[10.5px]">
            {book.fund.shortName} · {judgmentLabel(judgment)} · 锚点 {segment?.anchorDay ?? "—"} 日 · 窗口 ±{segment?.windowDays ?? "—"} 天
          </DialogDescription>
        </DialogHeader>

        <div className="grid grid-cols-2 gap-2 border border-rule bg-[color:var(--paper)]/50 p-2 sm:grid-cols-4">
          <Fact label="窗口" value={`${explanation.windowStart || "—"} 至 ${explanation.windowEnd || "—"}`} />
          <Fact label="参考额" value={formatCurrency(segment?.referenceAmount ?? 0)} hint="±30% 三态" />
          <Fact label="本月状态" value={judgmentLabel(judgment)} hint={judgment.makeupFor ? "补投归属" : undefined} />
          <Fact label="节奏来源" value={segment?.origin === "user-set" ? "用户设定" : "推断"} hint={segment?.changeNote} />
        </div>

        <div className="border border-rule p-2.5 text-[11px] leading-relaxed">
          <div className="font-medium">依据</div>
          <div className="mt-1 text-muted-foreground">{explanation.reason}</div>
          {judgment.override ? (
            <div className="mt-1 text-[10px] text-[color:var(--pencil)]">
              用户改判：{judgment.override.reason}
            </div>
          ) : null}
        </div>

        <div className="border border-rule">
          <div className="border-b border-rule px-2 py-1 text-[10.5px] font-medium">本月交易与关窗归属</div>
          {monthTxs.length === 0 ? (
            <div className="px-2 py-3 text-[10.5px] text-muted-foreground">本月没有买入交易。</div>
          ) : (
            <table className="worksheet-table">
              <thead>
                <tr>
                  <th>日期</th>
                  <th>类型</th>
                  <th className="text-right">金额</th>
                  <th>渠道</th>
                  <th>窗口</th>
                </tr>
              </thead>
              <tbody>
                {monthTxs.map((tx) => (
                  <tr key={tx.id}>
                    <td className="mono">{formatDate(transactionAnchor(tx))}</td>
                    <td>{TYPE_LABELS[tx.type]}</td>
                    <td className="mono text-right">{formatCurrency(tx.amount)}</td>
                    <td>{tx.channel}</td>
                    <td className="text-[9.5px]">{inWindow(tx) ? "窗口内" : "窗口外"}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
          {makeupTxs.length > 0 ? (
            <div className="border-t border-rule">
              <div className="px-2 py-1 text-[9.5px] text-muted-foreground">补投归属交易（次月 1–15 日，归属本月）</div>
              <table className="worksheet-table">
                <tbody>
                  {makeupTxs.map((tx) => (
                    <tr key={tx.id}>
                      <td className="mono">{formatDate(transactionAnchor(tx))}</td>
                      <td>{TYPE_LABELS[tx.type]}</td>
                      <td className="mono text-right">{formatCurrency(tx.amount)}</td>
                      <td>{tx.channel}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          ) : null}
          <div className="border-t border-rule px-2 py-1 text-[9px] text-muted-foreground">
            执行只看窗口内是否有买入；足额/减额/超额按本月买入合计与参考额比较。
          </div>
        </div>

        {readOnly ? (
          <div className="text-[10.5px] text-muted-foreground">只读演示：不能修改节奏或判定。</div>
        ) : (
          <div className="grid gap-3 border-t border-rule pt-3">
            <div>
              <div className="mb-1 flex items-baseline justify-between gap-2">
                <span className="text-[11px] font-medium">修正节奏参数</span>
                <span className="text-[9.5px] text-muted-foreground">
                  {segment ? `${formatDate(segment.startDate)} 起` : ""} · 保存后标用户设定，并重算判定
                </span>
              </div>
              <div className="grid grid-cols-3 gap-2">
                <label className="grid gap-1 text-[9.5px] text-muted-foreground">
                  锚点日 1–28
                  <Input value={anchor} onChange={(event) => setAnchor(event.target.value)} inputMode="numeric" className="mono h-8 rounded-none text-xs" />
                </label>
                <label className="grid gap-1 text-[9.5px] text-muted-foreground">
                  窗口天数
                  <Input value={windowDays} onChange={(event) => setWindowDays(event.target.value)} inputMode="numeric" className="mono h-8 rounded-none text-xs" />
                </label>
                <label className="grid gap-1 text-[9.5px] text-muted-foreground">
                  参考额
                  <Input value={reference} onChange={(event) => setReference(event.target.value)} inputMode="decimal" className="mono h-8 rounded-none text-xs" />
                </label>
              </div>
              <div className="mt-2 flex items-center gap-2">
                <Input value={reason} onChange={(event) => setReason(event.target.value)} placeholder="修正原因（留痕）" className="h-8 rounded-none text-xs" />
                <Button size="sm" className="h-8 rounded-none" disabled={busy} onClick={saveSegment}>
                  保存节奏参数
                </Button>
              </div>
            </div>

            <div>
              <div className="mb-1 text-[11px] font-medium">单月改判</div>
              <div className="flex flex-wrap gap-1.5">
                <Button size="xs" variant="outline" className="rounded-none" disabled={busy} onClick={() => saveOverride("executed")}>执行</Button>
                <Button size="xs" variant="outline" className="rounded-none" disabled={busy} onClick={() => saveOverride("skipped")}>跳过</Button>
                <Button size="xs" variant="outline" className="rounded-none" disabled={busy} onClick={() => saveOverride("paused")}>主动暂停</Button>
              </div>
              <div className="mt-1 text-[9.5px] text-muted-foreground">
                与交易事实矛盾时会再次确认；改判原因写入节奏编辑记录。
              </div>
            </div>
          </div>
        )}

        {record?.edits?.length ? (
          <div className="border-t border-rule pt-2">
            <div className="text-[10.5px] font-medium">修正记录</div>
            <div className="mt-1 max-h-[120px] space-y-1 overflow-y-auto">
              {[...record.edits].reverse().map((edit) => (
                <div key={edit.id} className="text-[9.5px] text-muted-foreground">
                  <span className="mono">{edit.at.slice(0, 16).replace("T", " ")}</span>
                  {" · "}
                  {edit.field === "rhythmSegment" ? "节奏参数" : "单月改判"}
                  {edit.reason ? ` · ${edit.reason}` : ""}
                </div>
              ))}
            </div>
          </div>
        ) : null}
      </DialogContent>
    </Dialog>
  );
}
