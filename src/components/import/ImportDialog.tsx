import { useEffect, useRef, useState } from "react";
import { toast } from "sonner";
import { FileSpreadsheet, ShieldCheck, Upload } from "lucide-react";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { useAppData } from "@/src/app/AppDataProvider";
import { useUiStore } from "@/src/state/uiStore";
import { CSV_TEMPLATE, buildImportDraft, parseImportFiles } from "@/src/importers";
import {
  createColumnTemplate,
  inspectTableFile,
  parseTableWithMapping,
  type TableInspection,
} from "@/src/importers/columnMarking";
import type { ColumnMapping, ColumnTemplate } from "@/src/domain/types";
import { ColumnMarkingDialog } from "./ColumnMarkingDialog";
import { templateMatches } from "@/src/importers/columnMarking";
import { downloadText } from "@/src/lib/download";

interface MarkingState {
  file: File;
  inspection: TableInspection;
  remaining: File[];
  parsed: Awaited<ReturnType<typeof parseImportFiles>>;
  templates: ColumnTemplate[];
}

export function ImportDialog() {
  const { portfolio, source, loadColumnTemplates, saveColumnTemplate } = useAppData();
  const open = useUiStore((state) => state.importOpen);
  const setOpen = useUiStore((state) => state.setImportOpen);
  const setReview = useUiStore((state) => state.setReview);
  const inputRef = useRef<HTMLInputElement>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [marking, setMarking] = useState<MarkingState | null>(null);

  useEffect(() => {
    if (open) loadColumnTemplates().catch(() => undefined);
  }, [open, loadColumnTemplates]);

  async function finish(parsed: MarkingState["parsed"]) {
    if (!portfolio) return;
    const draft = buildImportDraft(parsed, portfolio, source);
    setReview(draft);
    setOpen(false);
  }

  async function continueFiles(
    files: File[],
    parsed: MarkingState["parsed"],
    templates: ColumnTemplate[],
  ) {
    if (!portfolio) return;
    if (files.length === 0) {
      await finish(parsed);
      setBusy(false);
      return;
    }
    const [file, ...remaining] = files;
    const inspection = await inspectTableFile(file);
    if (inspection) {
      setMarking({ file, inspection, remaining, parsed, templates });
      setBusy(false);
      return;
    }
    parsed.push(...await parseImportFiles([file]));
    await continueFiles(remaining, parsed, templates);
  }

  async function handleFiles(files: FileList | null) {
    if (!files || files.length === 0 || !portfolio) return;
    setBusy(true);
    setError(null);
    try {
      const templates = await loadColumnTemplates().catch(() => []);
      await continueFiles(Array.from(files), [], templates);
    } catch (cause) {
      const message = cause instanceof Error ? cause.message : "无法解析文件";
      setError(message);
      toast.error(message);
      setBusy(false);
    } finally {
      if (inputRef.current) inputRef.current.value = "";
    }
  }

  async function confirmMarking(mapping: ColumnMapping, saveTemplate: boolean) {
    const current = marking;
    if (!current) return;
    setMarking(null);
    setBusy(true);
    setError(null);
    try {
      const parsedFile = parseTableWithMapping(current.inspection, mapping);
      let nextTemplates = current.templates;
      if (saveTemplate) {
        const existing = current.templates.find((template) => templateMatches(template, current.inspection.headers));
        const template = existing
          ? { ...existing, mapping, updatedAt: new Date().toISOString() }
          : createColumnTemplate(current.file.name, current.inspection.headers, mapping);
        await saveColumnTemplate(template);
        nextTemplates = [...current.templates.filter((item) => item.id !== template.id), template];
      }
      await continueFiles(current.remaining, [...current.parsed, parsedFile], nextTemplates);
    } catch (cause) {
      const message = cause instanceof Error ? cause.message : "列标记后无法解析文件";
      setError(message);
      toast.error(message);
      setBusy(false);
    }
  }

  return (
    <>
      <Dialog open={open && !marking} onOpenChange={setOpen}>
        <DialogContent className="rounded-[16px] border-[color:var(--site-border)] bg-[color:var(--site-surface)] sm:max-w-[600px]">
          <DialogHeader>
            <DialogTitle className="text-[18px] font-semibold">导入到明账</DialogTitle>
            <DialogDescription className="text-xs leading-relaxed">
              普通 Excel/CSV 会先确认日期列语义；「流水-*」「快照」「参数」使用内置格式。确认前不会写入账本，一批可以包含多只基金。
            </DialogDescription>
          </DialogHeader>

          <button
            type="button"
            disabled={busy}
            onClick={() => inputRef.current?.click()}
            className="intake-slot flex min-h-[150px] flex-col items-center justify-center gap-2 text-xs text-muted-foreground hover:border-pine hover:text-pine"
          >
            <Upload className="size-6" />
            <span className="text-ink">{busy ? "正在解析…" : "选择 Excel / CSV / PDF 文件"}</span>
            <span>支持「流水-*」「快照」「参数」工作表、CSV 或文本层 PDF</span>
          </button>
          <input
            ref={inputRef}
            type="file"
            accept=".xlsx,.xls,.csv,.txt,.pdf"
            multiple
            hidden
            onChange={(event) => void handleFiles(event.target.files)}
          />

          {error ? <div className="margin-note text-xs" data-severity="error">{error}</div> : null}

          <div className="flex items-center justify-between gap-3 text-[11px] text-muted-foreground">
            <span className="inline-flex items-center gap-1.5">
              <ShieldCheck className="size-3.5" />
              文件只在浏览器内解析，不会上传服务器。
            </span>
            <Button
              size="xs"
              variant="outline"
              className=""
              onClick={() => downloadText("fund-insight-template.csv", `\uFEFF${CSV_TEMPLATE}\r\n`, "text/csv;charset=utf-8")}
            >
              <FileSpreadsheet className="size-3.5" />
              CSV 模板
            </Button>
          </div>
          <div className="flex justify-end">
            <Button variant="outline" className="" onClick={() => setOpen(false)}>取消</Button>
          </div>
        </DialogContent>
      </Dialog>

      <ColumnMarkingDialog
        inspection={marking?.inspection ?? null}
        templates={marking?.templates ?? []}
        onCancel={() => {
          setMarking(null);
          setBusy(false);
        }}
        onConfirm={(mapping, saveTemplate) => void confirmMarking(mapping, saveTemplate)}
      />
    </>
  );
}
