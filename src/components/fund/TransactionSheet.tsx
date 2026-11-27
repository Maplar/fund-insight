import { useEffect, useState } from "react";
import { toast } from "sonner";
import { History } from "lucide-react";
import { Sheet, SheetContent, SheetDescription, SheetHeader, SheetTitle } from "@/components/ui/sheet";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { useAppData } from "@/src/app/AppDataProvider";
import { useUiStore } from "@/src/state/uiStore";
import type { Channel, Platform, Transaction, TxStatus, TxType } from "@/src/domain/types";
import { transactionAnchor } from "@/src/domain/dateTruth";
import { formatDate } from "@/src/domain/format";
import { STATUS_LABELS, TYPE_LABELS } from "@/src/domain/labels";

const TYPES: TxType[] = [
  "buy",
  "sell",
  "dividend",
  "conversion_in",
  "conversion_out",
  "corporate_action",
  "skip",
];
const STATUSES: TxStatus[] = ["confirmed", "pending", "failed", "cancelled", "non_cash"];
const CHANNELS: Channel[] = [
  "定投",
  "申购",
  "赎回",
  "转换转入",
  "转换转出",
  "红利",
  "分红方式变更",
  "跳过",
];
const PLATFORMS: Platform[] = ["招商银行", "摩根资产管理", "支付宝", "天天基金", "手动"];

interface FormState {
  type: TxType;
  status: TxStatus;
  channel: Channel;
  platform: Platform;
  amount: string;
  fee: string;
  shares: string;
  nav: string;
  tradeDate: string;
  confirmDate: string;
  availableDate: string;
  note: string;
}

function toForm(tx: Transaction): FormState {
  return {
    type: tx.type,
    status: tx.status,
    channel: tx.channel,
    platform: tx.platform,
    amount: String(tx.amount),
    fee: String(tx.fee),
    shares: tx.shares === undefined ? "" : String(tx.shares),
    nav: tx.nav === undefined ? "" : String(tx.nav),
    tradeDate: tx.tradeDate ?? "",
    confirmDate: tx.confirmDate ?? "",
    availableDate: tx.availableDate ?? "",
    note: tx.note ?? "",
  };
}

export function TransactionSheet() {
  const editing = useUiStore((state) => state.editingTransaction);
  const setEditing = useUiStore((state) => state.setEditingTransaction);
  const { portfolio, readOnly, updateTransaction } = useAppData();
  const book = editing ? portfolio?.funds.find((item) => item.code === editing.fundCode) : null;
  const transaction = book?.transactions.find((item) => item.id === editing?.transactionId) ?? null;
  const [form, setForm] = useState<FormState | null>(transaction ? toForm(transaction) : null);
  const [reason, setReason] = useState("");
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    setForm(transaction ? toForm(transaction) : null);
    setReason("");
  }, [transaction?.id]);

  if (!editing || !book || !transaction || !form) return null;
  const fundCode = editing.fundCode;

  function set<K extends keyof FormState>(key: K, value: FormState[K]) {
    setForm((current) => (current ? { ...current, [key]: value } : current));
  }

  async function save() {
    if (!form || !transaction || readOnly) return;
    setBusy(true);
    try {
      const patch: Partial<Transaction> = {
        type: form.type,
        status: form.status,
        channel: form.channel,
        platform: form.platform,
        amount: Number(form.amount) || 0,
        fee: Number(form.fee) || 0,
        shares: form.shares === "" ? undefined : Number(form.shares),
        nav: form.nav === "" ? undefined : Number(form.nav),
        tradeDate: form.tradeDate || undefined,
        confirmDate: form.confirmDate || undefined,
        availableDate: form.availableDate || undefined,
        note: form.note,
      };
      await updateTransaction(fundCode, transaction.id, patch, {
        reason: reason || undefined,
        label: "编辑交易",
      });
      toast.success("交易已更新，相关指标已重算");
      setEditing(null);
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "保存失败");
    } finally {
      setBusy(false);
    }
  }

  return (
    <Sheet open onOpenChange={(open) => (!open ? setEditing(null) : null)}>
      <SheetContent className="w-full overflow-y-auto rounded-l-2xl border-[color:var(--site-border)] bg-[color:var(--site-surface)] p-6 sm:max-w-[480px]">
        <SheetHeader>
          <SheetTitle className="text-[18px] font-semibold">
            {book.code} · {formatDate(transactionAnchor(transaction))}
          </SheetTitle>
          <SheetDescription className="mono text-[11px]">
            {transaction.id} · {transaction.sourceLevel} · {transaction.dateTruth ? `${transaction.dateTruth.level} 日期真相` : "日期真相待迁移"}
          </SheetDescription>
        </SheetHeader>

        <div className="mt-4 space-y-3">
          <fieldset disabled={readOnly} className="grid gap-3 border-0 p-0">
          <div className="grid grid-cols-2 gap-3">
            <label className="grid gap-1.5">
              <Label>类型</Label>
              <select
                value={form.type}
                onChange={(event) => set("type", event.target.value as TxType)}
                className="h-9 border border-input bg-transparent px-2 text-sm"
              >
                {TYPES.map((type) => (
                  <option key={type} value={type}>
                    {TYPE_LABELS[type]}
                  </option>
                ))}
              </select>
            </label>
            <label className="grid gap-1.5">
              <Label>状态</Label>
              <select
                value={form.status}
                onChange={(event) => set("status", event.target.value as TxStatus)}
                className="h-9 border border-input bg-transparent px-2 text-sm"
              >
                {STATUSES.map((status) => (
                  <option key={status} value={status}>
                    {STATUS_LABELS[status]}
                  </option>
                ))}
              </select>
            </label>
          </div>

          <div className="grid grid-cols-2 gap-3">
            <label className="grid gap-1.5">
              <Label>渠道</Label>
              <select
                value={form.channel}
                onChange={(event) => set("channel", event.target.value as Channel)}
                className="h-9 border border-input bg-transparent px-2 text-sm"
              >
                {CHANNELS.map((channel) => (
                  <option key={channel} value={channel}>
                    {channel}
                  </option>
                ))}
              </select>
            </label>
            <label className="grid gap-1.5">
              <Label>平台</Label>
              <select
                value={form.platform}
                onChange={(event) => set("platform", event.target.value as Platform)}
                className="h-9 border border-input bg-transparent px-2 text-sm"
              >
                {PLATFORMS.map((platform) => (
                  <option key={platform} value={platform}>
                    {platform}
                  </option>
                ))}
              </select>
            </label>
          </div>

          <div className="grid grid-cols-2 gap-3">
            <label className="grid gap-1.5">
              <Label>金额</Label>
              <Input className="mono" value={form.amount} onChange={(event) => set("amount", event.target.value)} inputMode="decimal" />
            </label>
            <label className="grid gap-1.5">
              <Label>费用</Label>
              <Input className="mono" value={form.fee} onChange={(event) => set("fee", event.target.value)} inputMode="decimal" />
            </label>
          </div>
          <div className="grid grid-cols-2 gap-3">
            <label className="grid gap-1.5">
              <Label>份额</Label>
              <Input className="mono" value={form.shares} onChange={(event) => set("shares", event.target.value)} inputMode="decimal" />
            </label>
            <label className="grid gap-1.5">
              <Label>净值</Label>
              <Input className="mono" value={form.nav} onChange={(event) => set("nav", event.target.value)} inputMode="decimal" />
            </label>
          </div>
          <div className="grid grid-cols-3 gap-3">
            <label className="grid gap-1.5">
              <Label>交易日期</Label>
              <Input type="date" className="mono" value={form.tradeDate} onChange={(event) => set("tradeDate", event.target.value)} />
            </label>
            <label className="grid gap-1.5">
              <Label>确认日期</Label>
              <Input type="date" className="mono" value={form.confirmDate} onChange={(event) => set("confirmDate", event.target.value)} />
            </label>
            <label className="grid gap-1.5">
              <Label>到账日期</Label>
              <Input type="date" className="mono" value={form.availableDate} onChange={(event) => set("availableDate", event.target.value)} />
            </label>
          </div>
          <label className="grid gap-1.5">
            <Label>备注</Label>
            <Input className="" value={form.note} onChange={(event) => set("note", event.target.value)} />
          </label>
          <label className="grid gap-1.5">
            <Label>修改原因（写入编辑历史）</Label>
            <Input className="" value={reason} onChange={(event) => setReason(event.target.value)} placeholder="如 核对截图 / 补登确认日" />
          </label>

          </fieldset>

          <div className="flex items-center justify-between border-t border-rule pt-3">
            <span className="text-[10px] text-muted-foreground">
              {readOnly ? "只读演示，不能保存" : "金额一律填正数，方向由类型决定"}
            </span>
            <div className="flex gap-2">
              <Button variant="outline" className="" onClick={() => setEditing(null)}>
                {readOnly ? "关闭" : "取消"}
              </Button>
              {!readOnly ? (
                <Button className="" disabled={busy} onClick={save}>
                  {busy ? "保存中…" : "保存"}
                </Button>
              ) : null}
            </div>
          </div>

          {(transaction.edits?.length ?? 0) > 0 ? (
            <div className="border-t border-rule pt-3">
              <div className="mb-1.5 inline-flex items-center gap-1 text-[11px] text-muted-foreground">
                <History className="size-3.5" />
                编辑历史
              </div>
              <div className="space-y-1">
                {[...(transaction.edits ?? [])].reverse().map((edit) => (
                  <div key={edit.id} className="text-[10.5px] text-muted-foreground">
                    <span className="mono">{edit.at.slice(0, 16).replace("T", " ")}</span>{" "}
                    {edit.field}: {String(edit.from ?? "—")} → {String(edit.to ?? "—")}
                    {edit.reason ? ` · ${edit.reason}` : ""}
                  </div>
                ))}
              </div>
            </div>
          ) : null}
        </div>
      </SheetContent>
    </Sheet>
  );
}
