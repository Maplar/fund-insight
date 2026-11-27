import { useEffect, useMemo, useState } from "react";
import { useNavigate } from "react-router-dom";
import { toast } from "sonner";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { useAppData } from "@/src/app/AppDataProvider";
import { fundPath } from "@/src/app/ledgerRoutes";
import { todayISO } from "@/src/domain/date";
import { FUND_COLORS } from "@/src/domain/matching";
import {
  hasErrors,
  issueMessage,
  validateManualTransaction,
  validateManualValuation,
  type ManualIssue,
} from "@/src/domain/manualEntry";
import { STATUS_LABELS, TYPE_LABELS } from "@/src/domain/labels";
import { useUiStore } from "@/src/state/uiStore";
import type {
  Channel,
  Currency,
  FundMaster,
  Platform,
  Transaction,
  TxStatus,
  TxType,
} from "@/src/domain/types";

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
const CURRENCIES: Currency[] = ["CNY", "USD", "HKD"];

function newId(prefix: string): string {
  if (typeof crypto !== "undefined" && "randomUUID" in crypto) return `${prefix}-${crypto.randomUUID()}`;
  return `${prefix}-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}`;
}

function Issues({ issues }: { issues: ManualIssue[] }) {
  if (issues.length === 0) return null;
  return (
    <div className="space-y-1 border border-rule bg-[color:var(--paper)]/40 px-2 py-1.5 text-[10.5px]">
      {issues.map((issue) => (
        <div
          key={`${issue.code}-${issue.field}`}
          className={issue.severity === "error" ? "text-[color:var(--audit)]" : "text-[color:var(--amber)]"}
        >
          {issue.severity === "error" ? "错误：" : "注意："}
          {issue.message}
        </div>
      ))}
    </div>
  );
}

export function ManualEntryDialog() {
  const open = useUiStore((state) => state.manualEntryOpen);
  const initialFundCode = useUiStore((state) => state.manualEntryFundCode);
  const initialMode = useUiStore((state) => state.manualEntryMode);
  const close = useUiStore((state) => state.closeManualEntry);
  const { portfolio, source, readOnly, saveManualEntry } = useAppData();
  const navigate = useNavigate();
  const funds = portfolio?.funds ?? [];

  const [mode, setMode] = useState<"transaction" | "valuation">("transaction");
  const [newFund, setNewFund] = useState(false);
  const [fundCode, setFundCode] = useState("");

  const [newCode, setNewCode] = useState("");
  const [newName, setNewName] = useState("");
  const [newShortName, setNewShortName] = useState("");
  const [newShareClass, setNewShareClass] = useState("");
  const [newCurrency, setNewCurrency] = useState<Currency>("CNY");
  const [newPlatform, setNewPlatform] = useState<Platform>("手动");

  const [txType, setTxType] = useState<TxType>("buy");
  const [txStatus, setTxStatus] = useState<TxStatus>("confirmed");
  const [channel, setChannel] = useState<Channel>("定投");
  const [platform, setPlatform] = useState<Platform>("手动");
  const [amount, setAmount] = useState("");
  const [fee, setFee] = useState("0");
  const [txShares, setTxShares] = useState("");
  const [txNav, setTxNav] = useState("");
  const [tradeDate, setTradeDate] = useState(todayISO());
  const [confirmDate, setConfirmDate] = useState("");
  const [note, setNote] = useState("");

  const [valuationDate, setValuationDate] = useState(todayISO());
  const [marketValue, setMarketValue] = useState("");
  const [valuationShares, setValuationShares] = useState("");
  const [valuationNav, setValuationNav] = useState("");
  const [valuationNote, setValuationNote] = useState("");
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    if (!open) return;
    setMode(initialMode);
    const first = initialFundCode ?? funds.find((book) => book.fund.status === "active")?.code ?? "";
    setFundCode(first);
    setNewFund(funds.length === 0);
    setTradeDate(todayISO());
    setValuationDate(todayISO());
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, initialFundCode, initialMode, funds.length]);

  const newMaster: FundMaster | undefined = newFund
    ? {
        code: newCode.trim(),
        name: newName.trim(),
        shortName: newShortName.trim() || newName.trim() || newCode.trim(),
        aliases: [],
        shareClass: newShareClass.trim() || undefined,
        currency: newCurrency,
        color: FUND_COLORS[0],
        status: "active",
        platforms: [newPlatform],
        createdAt: todayISO(),
      }
    : undefined;
  const effectiveCode = newFund ? newCode.trim() : fundCode;

  const txCandidate: Transaction = useMemo(
    () => ({
      id: newId("manual-tx"),
      fundCode: effectiveCode,
      platform,
      channel,
      type: txType,
      status: txStatus,
      currency: "CNY",
      amount: Number(amount) || 0,
      fee: Number(fee) || 0,
      shares: txShares.trim() === "" ? undefined : Number(txShares),
      nav: txNav.trim() === "" ? undefined : Number(txNav),
      tradeDate,
      confirmDate: confirmDate || undefined,
      sourceLevel: "manual",
      dateBasis: "trade",
      note: note || undefined,
    }),
    [effectiveCode, platform, channel, txType, txStatus, amount, fee, txShares, txNav, tradeDate, confirmDate, note],
  );

  const valuationCandidate = useMemo(
    () => ({
      id: `val-${effectiveCode}-${valuationDate}`,
      date: valuationDate,
      marketValue: Number(marketValue) || 0,
      shares: valuationShares.trim() === "" ? undefined : Number(valuationShares),
      nav: valuationNav.trim() === "" ? undefined : Number(valuationNav),
      source: "manual" as const,
      note: valuationNote || undefined,
    }),
    [effectiveCode, valuationDate, marketValue, valuationShares, valuationNav, valuationNote],
  );

  const issues = portfolio
    ? mode === "transaction"
      ? validateManualTransaction(
          { fundCode: effectiveCode, transaction: txCandidate, newFund: newMaster },
          portfolio,
        )
      : validateManualValuation(
          { fundCode: effectiveCode, valuation: valuationCandidate, newFund: newMaster },
          portfolio,
        )
    : [];
  const blocked = hasErrors(issues);
  const warnings = issues.filter((issue) => issue.severity === "warning");

  async function save(continueAfter = false) {
    if (readOnly || !portfolio) return;
    if (blocked) {
      toast.error(issueMessage(issues));
      return;
    }
    if (!effectiveCode) {
      toast.error("请选择或新建基金");
      return;
    }
    if (warnings.length > 0) {
      const confirmed = window.confirm(
        `请注意：\n${warnings.map((issue) => `· ${issue.message}`).join("\n")}\n\n仍然保存？`,
      );
      if (!confirmed) return;
    }
    setBusy(true);
    try {
      const entry =
        mode === "transaction"
          ? { mode: "transaction" as const, fundCode: effectiveCode, transaction: txCandidate, newFund: newMaster }
          : { mode: "valuation" as const, fundCode: effectiveCode, valuation: valuationCandidate, newFund: newMaster };
      await saveManualEntry(entry);
      toast.success("已保存到明账。数据只在本机，建议导出 JSON 备份。");
      if (newFund) navigate(fundPath(source, effectiveCode));
      if (continueAfter) {
        setNewFund(false);
        setFundCode(effectiveCode);
        setAmount("");
        setFee("0");
        setTxShares("");
        setTxNav("");
        setNote("");
        setMarketValue("");
        setValuationShares("");
        setValuationNav("");
        setValuationNote("");
      } else {
        close();
      }
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "保存失败");
    } finally {
      setBusy(false);
    }
  }

  if (!open) return null;

  if (readOnly) {
    return (
      <Dialog open onOpenChange={(next) => (!next ? close() : null)}>
        <DialogContent className="rounded-[16px] border-[color:var(--site-border)] bg-[color:var(--site-surface)] sm:max-w-[480px]">
          <DialogHeader>
            <DialogTitle className="text-[18px] font-semibold">手动录入</DialogTitle>
            <DialogDescription className="text-xs leading-relaxed">
              比赛演示是只读快照，不能在演示里录入。请回到「明账」后录入。
            </DialogDescription>
          </DialogHeader>
          <div className="flex justify-end">
            <Button
              className=""
              onClick={() => {
                close();
                navigate("/");
              }}
            >
              回到明账
            </Button>
          </div>
        </DialogContent>
      </Dialog>
    );
  }

  return (
    <Dialog open onOpenChange={(next) => (!next ? close() : null)}>
      <DialogContent className="max-h-[92dvh] w-[calc(100vw-1rem)] overflow-y-auto rounded-[16px] border-[color:var(--site-border)] bg-[color:var(--site-surface)] max-sm:h-dvh max-sm:max-h-none max-sm:w-screen max-sm:max-w-none sm:max-w-[680px]">
        <DialogHeader>
          <DialogTitle className="text-[18px] font-semibold">手动录入</DialogTitle>
          <DialogDescription className="text-xs">
            写入明账 · 生成 manual 批次 · 保存后可回滚
          </DialogDescription>
        </DialogHeader>

        <div className="flex gap-1 border-b border-rule pb-1">
          {(
            [
              ["transaction", "交易"],
              ["valuation", "估值"],
            ] as const
          ).map(([value, label]) => (
            <button
              key={value}
              type="button"
              className="text-tab px-2 pb-1 text-[11px]"
              data-active={mode === value}
              onClick={() => setMode(value)}
            >
              {label}
            </button>
          ))}
        </div>

        <div className="grid gap-3">
          <div className="flex flex-wrap items-end gap-2">
            {!newFund ? (
              <label className="grid flex-1 gap-1 text-[10px] text-muted-foreground">
                基金
                <select
                  value={fundCode}
                  onChange={(event) => setFundCode(event.target.value)}
                  className="h-8 border border-input bg-transparent px-2 text-xs"
                >
                  <option value="">选择基金…</option>
                  {funds.map((book) => (
                    <option key={book.code} value={book.code}>
                      {book.code} {book.fund.shortName}
                    </option>
                  ))}
                </select>
              </label>
            ) : null}
            <label className="flex items-center gap-1.5 pb-1 text-[11px] text-muted-foreground">
              <input
                type="checkbox"
                checked={newFund}
                onChange={(event) => setNewFund(event.target.checked)}
                className="size-3.5 accent-[color:var(--pine)]"
              />
              新建基金
            </label>
          </div>

          {newFund ? (
            <div className="grid gap-2 border border-rule/70 p-2">
              <div className="grid grid-cols-2 gap-2">
                <label className="grid gap-1 text-[10px] text-muted-foreground">
                  基金代码
                  <Input value={newCode} onChange={(event) => setNewCode(event.target.value)} className="mono h-8 text-xs" />
                </label>
                <label className="grid gap-1 text-[10px] text-muted-foreground">
                  份额类别
                  <Input value={newShareClass} onChange={(event) => setNewShareClass(event.target.value)} className="h-8 text-xs" />
                </label>
              </div>
              <label className="grid gap-1 text-[10px] text-muted-foreground">
                基金全称
                <Input value={newName} onChange={(event) => setNewName(event.target.value)} className="h-8 text-xs" />
              </label>
              <div className="grid grid-cols-3 gap-2">
                <label className="grid gap-1 text-[10px] text-muted-foreground">
                  短名
                  <Input value={newShortName} onChange={(event) => setNewShortName(event.target.value)} className="h-8 text-xs" />
                </label>
                <label className="grid gap-1 text-[10px] text-muted-foreground">
                  币种
                  <select
                    value={newCurrency}
                    onChange={(event) => setNewCurrency(event.target.value as Currency)}
                    className="h-8 border border-input bg-transparent px-1 text-xs"
                  >
                    {CURRENCIES.map((currency) => (
                      <option key={currency} value={currency}>
                        {currency}
                      </option>
                    ))}
                  </select>
                </label>
                <label className="grid gap-1 text-[10px] text-muted-foreground">
                  平台
                  <select
                    value={newPlatform}
                    onChange={(event) => setNewPlatform(event.target.value as Platform)}
                    className="h-8 border border-input bg-transparent px-1 text-xs"
                  >
                    {PLATFORMS.map((item) => (
                      <option key={item} value={item}>
                        {item}
                      </option>
                    ))}
                  </select>
                </label>
              </div>
            </div>
          ) : null}

          {mode === "transaction" ? (
            <>
              <div className="grid grid-cols-2 gap-2">
                <label className="grid gap-1 text-[10px] text-muted-foreground">
                  类型
                  <select value={txType} onChange={(event) => setTxType(event.target.value as TxType)} className="h-8 border border-input bg-transparent px-1 text-xs">
                    {TYPES.map((type) => (
                      <option key={type} value={type}>
                        {TYPE_LABELS[type]}
                      </option>
                    ))}
                  </select>
                </label>
                <label className="grid gap-1 text-[10px] text-muted-foreground">
                  状态
                  <select value={txStatus} onChange={(event) => setTxStatus(event.target.value as TxStatus)} className="h-8 border border-input bg-transparent px-1 text-xs">
                    {STATUSES.map((status) => (
                      <option key={status} value={status}>
                        {STATUS_LABELS[status]}
                      </option>
                    ))}
                  </select>
                </label>
              </div>
              <div className="grid grid-cols-2 gap-2">
                <label className="grid gap-1 text-[10px] text-muted-foreground">
                  平台
                  <select value={platform} onChange={(event) => setPlatform(event.target.value as Platform)} className="h-8 border border-input bg-transparent px-1 text-xs">
                    {PLATFORMS.map((item) => (
                      <option key={item} value={item}>
                        {item}
                      </option>
                    ))}
                  </select>
                </label>
                <label className="grid gap-1 text-[10px] text-muted-foreground">
                  渠道
                  <select value={channel} onChange={(event) => setChannel(event.target.value as Channel)} className="h-8 border border-input bg-transparent px-1 text-xs">
                    {CHANNELS.map((item) => (
                      <option key={item} value={item}>
                        {item}
                      </option>
                    ))}
                  </select>
                </label>
              </div>
              <div className="grid grid-cols-2 gap-2">
                <label className="grid gap-1 text-[10px] text-muted-foreground">
                  金额
                  <Input value={amount} onChange={(event) => setAmount(event.target.value)} inputMode="decimal" className="mono h-8 text-xs" />
                </label>
                <label className="grid gap-1 text-[10px] text-muted-foreground">
                  费用
                  <Input value={fee} onChange={(event) => setFee(event.target.value)} inputMode="decimal" className="mono h-8 text-xs" />
                </label>
              </div>
              <div className="grid grid-cols-2 gap-2">
                <label className="grid gap-1 text-[10px] text-muted-foreground">
                  份额
                  <Input value={txShares} onChange={(event) => setTxShares(event.target.value)} inputMode="decimal" className="mono h-8 text-xs" />
                </label>
                <label className="grid gap-1 text-[10px] text-muted-foreground">
                  净值
                  <Input value={txNav} onChange={(event) => setTxNav(event.target.value)} inputMode="decimal" className="mono h-8 text-xs" />
                </label>
              </div>
              <div className="grid grid-cols-2 gap-2">
                <label className="grid gap-1 text-[10px] text-muted-foreground">
                  交易日期
                  <Input type="date" value={tradeDate} onChange={(event) => setTradeDate(event.target.value)} className="mono h-8 text-xs" />
                </label>
                <label className="grid gap-1 text-[10px] text-muted-foreground">
                  确认日期
                  <Input type="date" value={confirmDate} onChange={(event) => setConfirmDate(event.target.value)} className="mono h-8 text-xs" />
                </label>
              </div>
            </>
          ) : (
            <>
              <div className="grid grid-cols-2 gap-2">
                <label className="grid gap-1 text-[10px] text-muted-foreground">
                  估值日期
                  <Input type="date" value={valuationDate} onChange={(event) => setValuationDate(event.target.value)} className="mono h-8 text-xs" />
                </label>
                <label className="grid gap-1 text-[10px] text-muted-foreground">
                  持仓市值
                  <Input value={marketValue} onChange={(event) => setMarketValue(event.target.value)} inputMode="decimal" className="mono h-8 text-xs" />
                </label>
              </div>
              <div className="grid grid-cols-2 gap-2">
                <label className="grid gap-1 text-[10px] text-muted-foreground">
                  份额
                  <Input value={valuationShares} onChange={(event) => setValuationShares(event.target.value)} inputMode="decimal" className="mono h-8 text-xs" />
                </label>
                <label className="grid gap-1 text-[10px] text-muted-foreground">
                  净值（可选）
                  <Input value={valuationNav} onChange={(event) => setValuationNav(event.target.value)} inputMode="decimal" className="mono h-8 text-xs" />
                </label>
              </div>
            </>
          )}

          <label className="grid gap-1 text-[10px] text-muted-foreground">
            备注
            <Input
              value={mode === "transaction" ? note : valuationNote}
              onChange={(event) => (mode === "transaction" ? setNote(event.target.value) : setValuationNote(event.target.value))}
              className="h-8 text-xs"
            />
          </label>

          <Issues issues={issues} />

          <div className="border border-rule/70 bg-[color:var(--paper)]/30 px-2 py-1.5 text-[10.5px] text-muted-foreground">
            {mode === "transaction" ? (
              <>
                预览：{TYPE_LABELS[txType]} · {STATUS_LABELS[txStatus]} ·{" "}
                {txStatus === "confirmed" ? "计入 XIRR" : "不计入 XIRR"} · {effectiveCode || "未选择基金"}
              </>
            ) : (
              <>
                预览：估值 {valuationDate} · 市值 {marketValue || "0"} · {effectiveCode || "未选择基金"}
              </>
            )}
          </div>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-2 border-t border-rule pt-2">
          <span className="text-[10px] text-muted-foreground">手动录入不替代批量导入</span>
          <div className="flex gap-2">
            <Button variant="outline" className="" onClick={close}>
              取消
            </Button>
            <Button variant="outline" className="" disabled={busy || blocked} onClick={() => save(true)}>
              保存并继续
            </Button>
            <Button className="" disabled={busy || blocked} onClick={() => save(false)}>
              {busy ? "保存中…" : "保存"}
            </Button>
          </div>
        </div>
      </DialogContent>
    </Dialog>
  );
}
