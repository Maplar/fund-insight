import { useEffect, useMemo, useState } from "react";
import { useNavigate } from "react-router-dom";
import { toast } from "sonner";
import { AlertTriangle, Check, Plus, Trash2 } from "lucide-react";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { useAppData } from "@/src/app/AppDataProvider";
import { useUiStore } from "@/src/state/uiStore";
import {
  allDraftRows,
  assignRowsToFund,
  createDraftFund,
  draftToCommitPlan,
  removeDraftFund,
  setDraftFundConfirmed,
  toggleDraftRow,
  toggleDraftValuation,
  updateDraftFundMaster,
  validateDraft,
  type ImportDraft,
  type ImportDraftFundGroup,
  type ImportDraftRow,
} from "@/src/importers";
import { proposeFundMaster, FUND_COLORS } from "@/src/domain/matching";
import { formatCurrency, formatDate, formatNav, formatShares } from "@/src/domain/format";
import { SOURCE_LABELS, STATUS_LABELS, TYPE_LABELS } from "@/src/domain/labels";
import { transactionAnchor } from "@/src/domain/dateTruth";
import { StatusBadge, TypeBadge } from "@/src/components/common/Badges";

const MATCH_LABELS: Record<string, string> = {
  code: "代码",
  alias: "别名",
  name: "名称",
  "short-name": "短名",
  similar: "相似",
  none: "未匹配",
};

function IssueLine({ row }: { row: ImportDraftRow }) {
  if (row.issues.length === 0) return null;
  return (
    <div className="mt-1 flex flex-wrap gap-x-3 gap-y-0.5">
      {row.issues.map((issue) => (
        <span
          key={`${issue.severity}-${issue.message}`}
          className="text-[10px]"
          style={{
            color:
              issue.severity === "error"
                ? "var(--audit)"
                : issue.severity === "warning"
                  ? "var(--amber)"
                  : "var(--muted)",
          }}
        >
          {issue.severity === "error" ? "需修正 · " : issue.severity === "warning" ? "请核对 · " : "提示 · "}
          {issue.message}
        </span>
      ))}
    </div>
  );
}

function DraftRow({
  row,
  onToggle,
}: {
  row: ImportDraftRow;
  onToggle: (selected: boolean) => void;
}) {
  const tx = row.transaction;
  const anchor = transactionAnchor(tx);
  return (
    <label className="block cursor-pointer border-t border-rule/60 px-2 py-1.5" data-status={row.status}>
      <div className="flex items-start gap-2">
        <input
          type="checkbox"
          checked={row.selected}
          onChange={(event) => onToggle(event.target.checked)}
          className="mt-0.5 size-4 shrink-0 accent-[color:var(--pine)]"
          aria-label={`选择 ${formatDate(anchor)} 的交易`}
        />
        <div className="flex-1">
          <div className="space-y-1 text-[11px] sm:hidden">
            <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
              <span className="mono">{formatDate(anchor)}</span>
              <TypeBadge type={tx.type} channel={tx.channel} />
              <StatusBadge status={tx.status} />
              <span className="mono ml-auto font-medium">{formatCurrency(tx.amount)}</span>
            </div>
            <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-[10px] text-muted-foreground">
              <span>{formatShares(tx.shares)} 份</span>
              <span>@{formatNav(tx.nav)}</span>
              <span>{row.fundCode && row.matchMethod === "none" ? "新基金" : MATCH_LABELS[row.matchMethod] ?? row.matchMethod}</span>
              {tx.confidence !== undefined ? <span>置信度 {tx.confidence}</span> : null}
              {row.status === "duplicate" ? (
                <span className="text-[color:var(--audit)]">疑似重复</span>
              ) : null}
              {row.status === "unmatched" ? <span className="text-[color:var(--audit)]">未匹配</span> : null}
            </div>
            <div className="flex flex-wrap gap-x-2 gap-y-0.5 text-[9.5px] text-muted-foreground">
              <span>真相 {tx.dateTruth?.level ?? "—"}</span>
              <span>来源 {SOURCE_LABELS[tx.sourceLevel]}</span>
              <span>费用 {formatCurrency(tx.fee)}</span>
              <span>日期 {formatDate(anchor)}</span>
              <span>确认 {tx.confirmDate ? formatDate(tx.confirmDate) : "—"}</span>
            </div>
          </div>
          <div className="hidden flex-wrap items-center gap-x-3 gap-y-1 text-[11px] sm:flex">
            <span className="mono w-[72px]">{formatDate(anchor)}</span>
            <TypeBadge type={tx.type} channel={tx.channel} />
            <StatusBadge status={tx.status} />
            <span className="mono w-[76px] text-right">{formatCurrency(tx.amount)}</span>
            <span className="mono w-[70px] text-right text-muted-foreground">
              {formatShares(tx.shares)} 份
            </span>
            <span className="mono w-[58px] text-right text-muted-foreground">@{formatNav(tx.nav)}</span>
            <span className="text-muted-foreground">
              {row.fundCode && row.matchMethod === "none"
                ? "新基金"
                : MATCH_LABELS[row.matchMethod] ?? row.matchMethod}
            </span>
            <span className="text-muted-foreground">真相 {tx.dateTruth?.level ?? "—"} · {SOURCE_LABELS[tx.sourceLevel]}</span>
            <span className="mono text-muted-foreground">费 {formatCurrency(tx.fee)}</span>
            {tx.confidence !== undefined ? (
              <span className={tx.confidence < 70 ? "text-[color:var(--amber)]" : "text-muted-foreground"}>
                置信度 {tx.confidence}
              </span>
            ) : null}
            {row.status === "duplicate" ? (
              <span className="border border-[color:var(--audit)]/40 px-1 text-[9.5px] text-[color:var(--audit)]">
                疑似重复
              </span>
            ) : null}
            {row.status === "unmatched" ? (
              <span className="border border-[color:var(--audit)]/40 px-1 text-[9.5px] text-[color:var(--audit)]">
                未匹配
              </span>
            ) : null}
          </div>
          <IssueLine row={row} />
        </div>
      </div>
    </label>
  );
}

function NewFundFields({
  group,
  onChange,
}: {
  group: ImportDraftFundGroup;
  onChange: (patch: Parameters<typeof updateDraftFundMaster>[2]) => void;
}) {
  const [code, setCode] = useState(group.master.code);
  const [name, setName] = useState(group.master.name);
  const [shortName, setShortName] = useState(group.master.shortName);

  useEffect(() => {
    setCode(group.master.code);
    setName(group.master.name);
    setShortName(group.master.shortName);
  }, [group.master.code, group.master.name, group.master.shortName]);

  return (
    <div className="mt-2 flex flex-wrap items-end gap-2 border border-[color:var(--amber)]/40 bg-[color:var(--amber)]/5 p-2">
      <label className="grid gap-1 text-[10px] text-muted-foreground">
        代码
        <Input
          value={code}
          onChange={(event) => setCode(event.target.value)}
          onBlur={() => code.trim() && code !== group.master.code && onChange({ code: code.trim() })}
          className="mono h-7 w-[110px] text-xs"
        />
      </label>
      <label className="grid flex-1 gap-1 text-[10px] text-muted-foreground">
        名称
        <Input
          value={name}
          onChange={(event) => setName(event.target.value)}
          onBlur={() => name.trim() && name !== group.master.name && onChange({ name: name.trim() })}
          className="h-7 text-xs"
        />
      </label>
      <label className="grid gap-1 text-[10px] text-muted-foreground">
        短名
        <Input
          value={shortName}
          onChange={(event) => setShortName(event.target.value)}
          onBlur={() => shortName.trim() && shortName !== group.master.shortName && onChange({ shortName: shortName.trim() })}
          className="h-7 w-[110px] text-xs"
        />
      </label>
      <div className="flex items-center gap-1 pb-1">
        {FUND_COLORS.slice(0, 4).map((color) => (
          <button
            key={color}
            type="button"
            className="size-4 border"
            style={{
              backgroundColor: color,
              outline: group.master.color === color ? "2px solid var(--ink)" : "none",
              outlineOffset: 1,
            }}
            onClick={() => onChange({ color })}
            aria-label={`使用颜色 ${color}`}
          />
        ))}
      </div>
    </div>
  );
}

export function ReviewDialog() {
  const draft = useUiStore((state) => state.review);
  const setReview = useUiStore((state) => state.setReview);
  const { commitImport, portfolio } = useAppData();
  const openManualEntry = useUiStore((state) => state.openManualEntry);
  const navigate = useNavigate();
  const [working, setWorking] = useState<ImportDraft | null>(draft);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    setWorking(draft);
  }, [draft]);

  const blockers = useMemo(() => (working ? validateDraft(working) : []), [working]);
  const unconfirmedNew = working ? working.groups.filter((group) => group.isNew && !group.confirmed) : [];
  const availableFunds = working?.availableFunds ?? [];
  const activeFunds = availableFunds.filter(
    (master) => portfolio?.funds.find((book) => book.code === master.code)?.fund.status !== "archived",
  );

  if (!draft || !working) return null;

  function patch(update: (draftValue: ImportDraft) => ImportDraft) {
    setWorking((current) => (current ? update(current) : current));
  }

  async function submit() {
    if (!working) return;
    if (blockers.length > 0) return;
    setBusy(true);
    try {
      const plan = draftToCommitPlan(working);
      const result = await commitImport(plan);
      toast.success(
        `已导入 ${result.transactionCount} 笔交易、${result.valuationCount} 个估值；如有疑似重复或错误，可在流水里点行修改，或整批回滚。数据只在本机，建议导出 JSON 备份。`,
      );
      setReview(null);
      if (result.newFundCodes.length === 1) {
        navigate(`/funds/${encodeURIComponent(result.newFundCodes[0])}?tab=sources`);
      }
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "提交失败");
    } finally {
      setBusy(false);
    }
  }

  return (
    <Dialog open onOpenChange={(open) => (!open ? setReview(null) : null)}>
      <DialogContent className="flex max-h-[92dvh] min-h-0 flex-col overflow-hidden rounded-[16px] border-[color:var(--site-border)] bg-[color:var(--site-surface)] sm:max-w-[1080px]">
        <DialogHeader className="shrink-0">
          <DialogTitle className="text-[18px] font-semibold">导入审核</DialogTitle>
          <DialogDescription className="text-[11px]">
            {working.files.join("、")} · 确认前不写库 · 新基金必须显式确认
          </DialogDescription>
        </DialogHeader>

        <div className="grid shrink-0 grid-cols-4 gap-2 border-y border-[color:var(--site-border)] py-3 text-center sm:grid-cols-8">
          {[
            ["识别行", working.summary.rows],
            ["待新增", working.summary.newRows],
            ["重复", working.summary.duplicates],
            ["未匹配", working.summary.unmatched],
            ["新基金", working.summary.newFunds],
            ["错误", working.summary.errors],
            ["涉及基金", working.summary.fundsAffected],
            ["估值", working.summary.valuations],
          ].map(([label, value]) => (
            <div key={label} className="rounded-xl border border-[color:var(--site-border)] bg-[color:var(--site-surface)] px-2 py-1.5">
              <div className="text-[10px] text-muted-foreground">{label}</div>
              <div className="mono mt-0.5 text-[14px] font-semibold">{value}</div>
            </div>
          ))}
        </div>

        {working.warnings.length > 0 ? (
          <div className="margin-note max-h-16 shrink-0 overflow-y-auto text-[10.5px]" data-severity="warning">
            {working.warnings.map((warning) => (
              <div key={warning}>{warning}</div>
            ))}
          </div>
        ) : null}

        <div className="min-h-0 flex-1 space-y-3 overflow-y-auto pr-1">
          {working.groups.map((group) => {
            const selected = group.rows.filter((row) => row.selected).length;
            return (
              <section key={group.code} className="rounded-xl border border-[color:var(--site-border)] bg-[color:var(--site-surface)]">
                <div className="flex flex-wrap items-center gap-2 border-b border-[color:var(--site-border)] px-3 py-2">
                  <span
                    className="size-2 rounded-full"
                    style={{ backgroundColor: group.master.color }}
                    aria-hidden="true"
                  />
                  <span className="mono text-[12px] font-semibold">{group.code}</span>
                  <span title={group.master.name} className="min-w-0 break-words text-[11px] text-muted-foreground">{group.master.name}</span>
                  <span className="mono text-[10px] text-muted-foreground">
                    {selected}/{group.rows.length} 选中 · {group.valuations.length} 估值
                  </span>
                  {group.isNew ? (
                    <label className="inline-flex cursor-pointer items-center gap-1 border border-[color:var(--amber)]/40 px-1.5 py-0.5 text-[9.5px] text-[color:var(--amber)]">
                      <input
                        type="checkbox"
                        checked={group.confirmed}
                        onChange={(event) => patch((draftValue) => setDraftFundConfirmed(draftValue, group.code, event.target.checked))}
                        className="size-4 accent-[color:var(--amber)]"
                      />
                      确认新建基金
                    </label>
                  ) : null}
                  {group.isNew ? (
                    <button
                      type="button"
                      className="ml-auto inline-flex items-center gap-1 py-1 text-[10px] text-muted-foreground hover:text-[color:var(--audit)]"
                      onClick={() => patch((draftValue) => removeDraftFund(draftValue, group.code))}
                    >
                      <Trash2 className="size-3" />
                      移除
                    </button>
                  ) : (
                    <button
                      type="button"
                      className="ml-auto text-[10px] text-muted-foreground hover:text-ink"
                      onClick={() =>
                        patch((draftValue) => {
                          const allSelected = group.rows.every((row) => row.selected);
                          return group.rows.reduce(
                            (next, row) => toggleDraftRow(next, row.id, !allSelected),
                            draftValue,
                          );
                        })
                      }
                    >
                      {group.rows.every((row) => row.selected) ? "取消全选" : "全选"}
                    </button>
                  )}
                </div>

                {group.isNew ? (
                  <div className="px-2">
                    <NewFundFields
                      group={group}
                      onChange={(nextPatch) => {
                        try {
                          patch((draftValue) => updateDraftFundMaster(draftValue, group.code, nextPatch));
                        } catch (error) {
                          toast.error(error instanceof Error ? error.message : "无法更新新基金");
                        }
                      }}
                    />
                  </div>
                ) : null}

                <div className="px-2">
                  {group.rows.map((row) => (
                    <DraftRow
                      key={row.id}
                      row={row}
                      onToggle={(value) => patch((draftValue) => toggleDraftRow(draftValue, row.id, value))}
                    />
                  ))}
                  {group.rows.length === 0 ? (
                    <div className="py-2 text-[10.5px] text-muted-foreground">没有交易行，只导入估值/计划。</div>
                  ) : null}
                  {group.valuations.length > 0 ? (
                    <div className="border-t border-rule/60 py-1.5">
                      {group.valuations.map((valuation) => (
                        <label key={valuation.id} className="flex items-center gap-2 text-[10.5px]">
                          <input
                            type="checkbox"
                            checked={valuation.selected}
                            onChange={(event) =>
                              patch((draftValue) => toggleDraftValuation(draftValue, valuation.id, event.target.checked))
                            }
                            className="size-3.5 accent-[color:var(--pine)]"
                          />
                          <span className="mono w-[72px]">{formatDate(valuation.date)}</span>
                          <span>估值</span>
                          <span className="mono">{formatCurrency(valuation.marketValue)}</span>
                          <span className="mono text-muted-foreground">{formatShares(valuation.shares)} 份</span>
                          {valuation.duplicate ? (
                            <span className="text-[color:var(--amber)]">同日已有估值，默认跳过</span>
                          ) : null}
                        </label>
                      ))}
                    </div>
                  ) : null}
                </div>
              </section>
            );
          })}

          {working.unmatched.length > 0 ? (
            <section className="border border-[color:var(--audit)]/40 bg-[color:var(--audit)]/5">
              <div className="flex items-center gap-2 border-b border-[color:var(--audit)]/30 px-2 py-1.5 text-[11px] text-[color:var(--audit)]">
                <AlertTriangle className="size-3.5" />
                未匹配行 {working.unmatched.length}
              </div>
              <div className="px-2">
                {working.unmatched.map((row) => (
                  <div key={row.id} className="border-t border-rule/60 py-2">
                    <DraftRow row={row} onToggle={(value) => patch((draftValue) => toggleDraftRow(draftValue, row.id, value))} />
                    <div className="mt-1 flex items-center gap-2 pl-5 text-[10.5px]">
                      <span className="text-muted-foreground">分配到</span>
                      <select
                        value=""
                        onChange={(event) => {
                          const value = event.target.value;
                          if (!value) return;
                          try {
                            if (value === "__new__") {
                              const master = proposeFundMaster(
                                {
                                  code: row.transaction.fundCode || undefined,
                                  name: row.fundName || row.transaction.fundCode || "新基金",
                                  platform: row.transaction.platform,
                                },
                                availableFunds,
                              );
                              patch((draftValue) => createDraftFund(draftValue, master, [row.id]));
                            } else {
                              patch((draftValue) => assignRowsToFund(draftValue, [row.id], value));
                            }
                          } catch (error) {
                            toast.error(error instanceof Error ? error.message : "分配失败");
                          }
                        }}
                        className="h-7 border border-input bg-transparent px-1 text-[11px]"
                      >
                        <option value="">选择已有基金…</option>
                        {activeFunds.map((master) => (
                          <option key={master.code} value={master.code}>
                            {master.code} {master.shortName}
                          </option>
                        ))}
                        <option value="__new__">＋ 新建基金并分配</option>
                      </select>
                    </div>
                  </div>
                ))}
              </div>
            </section>
          ) : null}
        </div>

        <div className="flex shrink-0 flex-wrap items-center justify-between gap-2 border-t border-rule pt-2">
          <div className="text-[10.5px] text-muted-foreground">
            {blockers.length > 0 ? (
              <span className="text-[color:var(--audit)]">{blockers.join("；")}</span>
            ) : (
              <span className="inline-flex items-center gap-1 text-[color:var(--pine)]">
                <Check className="size-3.5" />
                可以提交；提交后会记录批次，可整批回滚
              </span>
            )}
          </div>
          <div className="flex items-center gap-2">
            {unconfirmedNew.length > 0 ? (
              <Button
                variant="outline"
                className=""
                onClick={() =>
                  patch((draftValue) =>
                    unconfirmedNew.reduce(
                      (next, group) => setDraftFundConfirmed(next, group.code, true),
                      draftValue,
                    ),
                  )
                }
              >
                一键确认新基金 ({unconfirmedNew.length})
              </Button>
            ) : null}
            <Button
              variant="outline"
              className=""
              onClick={() => {
                setReview(null);
                openManualEntry();
              }}
            >
              手动补录
            </Button>
            <Button variant="outline" className="" onClick={() => setReview(null)}>
              取消
            </Button>
            <Button className="" disabled={busy || blockers.length > 0} onClick={submit}>
              {busy ? "提交中…" : "提交导入"}
            </Button>
          </div>
        </div>
      </DialogContent>
    </Dialog>
  );
}
