import { useEffect, useMemo, useState } from "react";
import { toast } from "sonner";
import { Archive, Download, RotateCcw } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { useAppData } from "@/src/app/AppDataProvider";
import { formatDate } from "@/src/domain/format";
import { PLATFORM_KIND_LABELS, platformKindOf } from "@/src/domain/platform";
import { downloadTransactionsCsv } from "@/src/lib/download";
import type { FundAnalytics } from "@/src/services/analytics";
import type { ImportBatch, PlatformKind } from "@/src/domain/types";

const KIND_LABELS: Record<string, string> = {
  excel: "Excel",
  pdf: "PDF",
  csv: "CSV",
  ocr: "截图识别",
  manual: "手动",
};

const BATCH_STATUS: Record<string, string> = {
  draft: "草稿",
  committed: "已提交",
  rolled_back: "已回滚",
};

export function SourcesPanel({ analytics }: { analytics: FundAnalytics }) {
  const { book, transactions } = analytics;
  const realCode = book.fund.fundCode ?? book.code;
  const data = useAppData();
  const readOnly = data.readOnly;
  const [batches, setBatches] = useState<ImportBatch[]>([]);
  const [name, setName] = useState(book.fund.name);
  const [shortName, setShortName] = useState(book.fund.shortName);
  const [aliases, setAliases] = useState(book.fund.aliases.join("，"));
  const [shareClass, setShareClass] = useState(book.fund.shareClass ?? "");
  const [busy, setBusy] = useState(false);

  async function refreshBatches() {
    try {
      setBatches(await data.listBatches());
    } catch {
      setBatches([]);
    }
  }

  useEffect(() => {
    void refreshBatches();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [data.source, book.code]);

  const fundBatches = useMemo(
    () =>
      batches.filter(
        (batch) => batch.fundCodes.includes(realCode) || batch.newFundCodes.includes(realCode),
      ),
    [batches, book.code],
  );

  const latestCommitted = fundBatches.find((batch) => batch.status === "committed");
  const edits = transactions
    .flatMap((tx) =>
      (tx.edits ?? []).map((edit) => ({ ...edit, transactionId: tx.id, tradeDate: tx.tradeDate })),
    )
    .sort((a, b) => b.at.localeCompare(a.at));
  const lowConfidence = transactions.filter(
    (tx) => tx.confidence !== undefined && tx.confidence < 70,
  );
  const conversionLinks = data.portfolio?.conversionLinks.filter(
    (link) => link.outFundCode === book.code || link.inFundCode === book.code,
  ) ?? [];

  async function saveIdentity() {
    setBusy(true);
    try {
      await data.updateFund(book.code, {
        name: name.trim() || book.fund.name,
        shortName: shortName.trim() || book.fund.shortName,
        aliases: aliases
          .split(/[,，、\s]+/)
          .map((item) => item.trim())
          .filter(Boolean),
        shareClass: shareClass.trim() || undefined,
      });
      toast.success("基金信息已更新");
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "更新失败");
    } finally {
      setBusy(false);
    }
  }

  async function rollback(batchId: string) {
    if (!window.confirm("回滚这一批导入？提交后新增的交易和估值会从当前账本移除，可用撤销恢复。")) return;
    try {
      await data.rollbackBatch(batchId);
      await refreshBatches();
      toast.success("批次已回滚");
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "回滚失败");
    }
  }

  return (
    <div className="grid gap-2 lg:grid-cols-2">
      <section className="statement-panel px-3 py-3">
        <div className="mb-2 flex items-center justify-between">
          <span className="serif text-[14px] font-semibold">基金身份与来源</span>
          <div className="flex items-center gap-1">
            <Button
              size="xs"
              variant="outline"
              className=""
              onClick={() =>
                data.portfolio &&
                downloadTransactionsCsv(
                  { ...data.portfolio, funds: [{ ...book, code: realCode }] },
                  realCode,
                )
              }
            >
              <Download className="size-3" />
              导出该基金
            </Button>
            {!readOnly ? (
              <Button
                size="xs"
                variant="outline"
                className=""
                onClick={() =>
                  data.setFundStatus(book.code, book.fund.status === "archived" ? "active" : "archived")
                }
              >
                <Archive className="size-3" />
                {book.fund.status === "archived" ? "恢复基金" : "归档基金"}
              </Button>
            ) : null}
          </div>
        </div>
        <div className="mb-2 grid grid-cols-2 gap-x-4 gap-y-1 text-[10.5px] text-muted-foreground">
          <span>代码 <span className="mono text-ink">{book.code}</span></span>
          <span>份额类别 <span className="mono text-ink">{book.fund.shareClass ?? "—"}</span></span>
          <span>币种 <span className="mono text-ink">{book.fund.currency}</span></span>
          <span>状态 <span className="text-ink">{book.fund.status === "active" ? "使用中" : book.fund.status === "archived" ? "已归档" : "已合并"}</span></span>
          <span className="col-span-2 flex flex-wrap items-center gap-x-3 gap-y-1">
            平台
            {(book.fund.platform
              ? [book.fund.platform]
              : [...new Set([...book.fund.platforms, ...transactions.map((tx) => tx.platform)])]
            ).map((platform) => {
              const kind = platformKindOf(platform, data.portfolio?.platformKinds);
              return (
                <span key={platform} className="inline-flex items-center gap-1">
                  <span className="text-ink">{platform}</span>
                  <select
                    value={kind ?? ""}
                    disabled={readOnly}
                    aria-label={`${platform} 平台类型`}
                    onChange={async (event) => {
                      const value = event.target.value as "" | PlatformKind;
                      try {
                        await data.setPlatformKind(platform, value || null);
                        toast.success(`${platform} 已标记为${value ? PLATFORM_KIND_LABELS[value] : "未指定"}`);
                      } catch (error) {
                        toast.error(error instanceof Error ? error.message : "平台类型保存失败");
                      }
                    }}
                    className="h-6 border border-input bg-transparent px-1 text-[10px]"
                  >
                    <option value="">未指定</option>
                    <option value="direct">直销</option>
                    <option value="agency">代销</option>
                  </select>
                </span>
              );
            })}
          </span>
        </div>
        <div className="grid gap-2">
          <label className="grid gap-1 text-[10px] text-muted-foreground">
            全称
            <Input value={name} disabled={readOnly} onChange={(event) => setName(event.target.value)} className="h-8 text-xs" />
          </label>
          <div className="grid grid-cols-2 gap-2">
            <label className="grid gap-1 text-[10px] text-muted-foreground">
              短名
              <Input value={shortName} disabled={readOnly} onChange={(event) => setShortName(event.target.value)} className="h-8 text-xs" />
            </label>
            <label className="grid gap-1 text-[10px] text-muted-foreground">
              份额类别
              <Input value={shareClass} disabled={readOnly} onChange={(event) => setShareClass(event.target.value)} className="h-8 text-xs" />
            </label>
          </div>
          <label className="grid gap-1 text-[10px] text-muted-foreground">
            别名（旧代码、OCR 别名，用逗号分隔）
            <Input value={aliases} disabled={readOnly} onChange={(event) => setAliases(event.target.value)} className="h-8 text-xs" placeholder="如 000857" />
          </label>
          <div className="flex justify-end">
            {readOnly ? (
              <span className="text-[10px] text-muted-foreground">只读演示，不能修改基金信息</span>
            ) : (
              <Button size="sm" className="h-8" disabled={busy} onClick={saveIdentity}>
                {busy ? "保存中…" : "保存基金信息"}
              </Button>
            )}
          </div>
        </div>

        {conversionLinks.length > 0 ? (
          <div className="mt-3 border-t border-rule pt-2">
            <div className="mb-1 text-[11px] font-medium">转换配对</div>
            {conversionLinks.map((link) => (
              <div key={link.id} className="text-[10.5px] text-muted-foreground">
                {formatDate(link.date)} · {link.outFundCode || "?"} → {link.inFundCode || "?"} ·{" "}
                {link.status === "matched" ? "已配对（组合层抵消）" : link.note ?? "未配对"}
              </div>
            ))}
          </div>
        ) : null}

        {book.cleaningCases.length > 0 ? (
          <div className="mt-3 border-t border-rule pt-2">
            <div className="mb-1 text-[11px] font-medium">清洗案例</div>
            {book.cleaningCases.map((item) => (
              <div key={item.id} className="mb-1 text-[10.5px] leading-relaxed">
                <span className="text-ink">{item.title}</span>
                <span className="text-muted-foreground"> · {item.expectedHandling}</span>
              </div>
            ))}
          </div>
        ) : null}
      </section>

      <section className="space-y-2">
        <div className="border border-rule">
          <div className="flex items-center justify-between border-b border-rule px-2 py-1.5">
            <span className="text-[11.5px] font-medium">导入批次</span>
            <span className="text-[10px] text-muted-foreground">{fundBatches.length} 批</span>
          </div>
          {fundBatches.length === 0 ? (
            <div className="px-3 py-6 text-[10.5px] text-muted-foreground">
              还没有从这个基金导入过批次。内置真实/示例数据没有批次记录。
            </div>
          ) : (
            fundBatches.map((batch) => (
              <div key={batch.id} className="border-b border-rule/60 px-2 py-2 last:border-b-0">
                <div className="flex flex-wrap items-center gap-2 text-[10.5px]">
                  <span className="mono">{batch.importedAt.slice(0, 16).replace("T", " ")}</span>
                  <span>{KIND_LABELS[batch.kind] ?? batch.kind}</span>
                  <span className="text-muted-foreground">{batch.fileName || "无文件名"}</span>
                  <span
                    className="border px-1 text-[9.5px]"
                    style={{
                      color:
                        batch.status === "committed"
                          ? "var(--pine)"
                          : batch.status === "rolled_back"
                            ? "var(--muted)"
                            : "var(--amber)",
                    }}
                  >
                    {BATCH_STATUS[batch.status]}
                  </span>
                  {!readOnly && batch.status === "committed" && batch.id === latestCommitted?.id ? (
                    <button
                      type="button"
                      className="ml-auto inline-flex items-center gap-1 text-[10px] text-[color:var(--audit)] hover:underline"
                      onClick={() => rollback(batch.id)}
                    >
                      <RotateCcw className="size-3" />
                      回滚整批
                    </button>
                  ) : null}
                </div>
                <div className="mono mt-1 text-[10px] text-muted-foreground">
                  交易 {batch.summary.transactions} · 估值 {batch.summary.valuations} · 跳过 {batch.summary.skipped} ·
                  重复 {batch.summary.duplicates} · 错误 {batch.summary.errors}
                </div>
              </div>
            ))
          )}
        </div>

        <div className="border border-rule">
          <div className="flex items-center justify-between border-b border-rule px-2 py-1.5">
            <span className="text-[11.5px] font-medium">编辑历史</span>
            <span className="text-[10px] text-muted-foreground">{edits.length} 条</span>
          </div>
          <div className="max-h-[220px] overflow-y-auto px-2 py-1">
            {edits.length === 0 ? (
              <div className="py-4 text-[10.5px] text-muted-foreground">还没有本地编辑记录。</div>
            ) : (
              edits.map((edit) => (
                <div key={edit.id} className="border-b border-rule/50 py-1 text-[10px] text-muted-foreground">
                  <span className="mono">{edit.at.slice(0, 16).replace("T", " ")}</span> ·{" "}
                  <span className="mono">{edit.transactionId}</span> · {edit.field}: {String(edit.from ?? "—")} →{" "}
                  {String(edit.to ?? "—")}
                  {edit.reason ? ` · ${edit.reason}` : ""}
                </div>
              ))
            )}
          </div>
        </div>

        {lowConfidence.length > 0 ? (
          <div className="margin-note text-[10.5px]" data-severity="warning">
            {lowConfidence.length} 笔 OCR 记录置信度低于 70，建议在流水里逐笔核对：
            <span className="mono"> {lowConfidence.map((tx) => tx.id).slice(0, 4).join("、")}</span>
            {lowConfidence.length > 4 ? " …" : ""}
          </div>
        ) : null}
      </section>
    </div>
  );
}
