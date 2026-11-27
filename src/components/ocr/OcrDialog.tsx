import { useRef, useState } from "react";
import { toast } from "sonner";
import { ScanLine, ShieldCheck } from "lucide-react";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { useAppData } from "@/src/app/AppDataProvider";
import { useUiStore } from "@/src/state/uiStore";
import { buildOcrDraft, recognizeOcrFiles } from "@/src/services/ocrService";
import type { OcrPageType } from "@/src/ocr/parse";

const PAGE_TYPES: { value: OcrPageType; label: string }[] = [
  { value: "auto", label: "自动判断" },
  { value: "cmb_detail", label: "招行详情" },
  { value: "cmb_list", label: "招行列表" },
  { value: "jpm_detail", label: "摩根详情" },
];

export function OcrDialog() {
  const { portfolio, source } = useAppData();
  const open = useUiStore((state) => state.ocrOpen);
  const setOpen = useUiStore((state) => state.setOcrOpen);
  const setReview = useUiStore((state) => state.setReview);
  const openManualEntry = useUiStore((state) => state.openManualEntry);
  const inputRef = useRef<HTMLInputElement>(null);
  const [pageType, setPageType] = useState<OcrPageType>("auto");
  const [busy, setBusy] = useState(false);
  const [progress, setProgress] = useState<{ file: string; status: string; value: number } | null>(null);
  const [error, setError] = useState<string | null>(null);

  async function handleFiles(files: FileList | null) {
    if (!files || files.length === 0 || !portfolio) return;
    setBusy(true);
    setError(null);
    setProgress(null);
    try {
      const masters = portfolio.funds.map((book) => book.fund);
      const outcomes = await recognizeOcrFiles(
        Array.from(files),
        masters,
        pageType,
        (file, status, value) => setProgress({ file, status, value }),
      );
      const rowCount = outcomes.reduce((sum, outcome) => sum + outcome.result.rows.length, 0);
      if (rowCount === 0) {
        const message = "没有从截图里解析出交易行；可以换一张更清晰的截图，或改用详情页/Excel。";
        setError(message);
        toast.error(message);
        return;
      }
      const draft = buildOcrDraft(outcomes, portfolio, source);
      setReview(draft);
      setOpen(false);
    } catch (cause) {
      const message = cause instanceof Error ? cause.message : "识别失败，请重试";
      setError(message);
      toast.error(message);
    } finally {
      setBusy(false);
      setProgress(null);
      if (inputRef.current) inputRef.current.value = "";
    }
  }

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogContent className="rounded-[16px] border-[color:var(--site-border)] bg-[color:var(--site-surface)] sm:max-w-[600px]">
        <DialogHeader>
          <DialogTitle className="text-[18px] font-semibold">识别截图</DialogTitle>
          <DialogDescription className="text-xs leading-relaxed">
            浏览器本地 Tesseract 识别，图片不上传。列表截图一次可识别多行，日期通常按确认日记录。
          </DialogDescription>
        </DialogHeader>

        <div className="flex items-center gap-2 text-xs">
          <span className="text-muted-foreground">页面类型</span>
          <select
            value={pageType}
            onChange={(event) => setPageType(event.target.value as OcrPageType)}
            className="h-8 border border-input bg-transparent px-2 text-xs"
          >
            {PAGE_TYPES.map((item) => (
              <option key={item.value} value={item.value}>
                {item.label}
              </option>
            ))}
          </select>
        </div>

        <button
          type="button"
          disabled={busy}
          onClick={() => inputRef.current?.click()}
          className="intake-slot flex min-h-[150px] flex-col items-center justify-center gap-2 text-xs text-muted-foreground hover:border-pine hover:text-pine"
        >
          <ScanLine className="size-6" />
          <span className="text-ink">{busy ? "正在识别…" : "选择一张或多张截图"}</span>
          <span>首次识别需加载约 10 MB 语言包，之后浏览器会缓存</span>
        </button>
        <input
          ref={inputRef}
          type="file"
          accept="image/*"
          multiple
          hidden
          onChange={(event) => handleFiles(event.target.files)}
        />

        {progress ? (
          <div className="space-y-1">
            <div className="flex justify-between text-[11px] text-muted-foreground">
              <span className="truncate">{progress.file}</span>
              <span>{progress.status}</span>
            </div>
            <div className="h-1.5 w-full bg-[color:var(--rule)]">
              <div className="h-full bg-pine" style={{ width: `${Math.round(progress.value * 100)}%` }} />
            </div>
          </div>
        ) : null}

        {error ? <div className="margin-note text-xs" data-severity="error">{error}</div> : null}

        <div className="flex items-center justify-between gap-3 text-[11px] text-muted-foreground">
          <span className="inline-flex items-center gap-1.5">
            <ShieldCheck className="size-3.5" />
            不保存原始图片，原始文本脱敏后仅供核对。
          </span>
          <div className="flex gap-2">
            <Button
              variant={error ? "default" : "outline"}
              className=""
              onClick={() => {
                setOpen(false);
                openManualEntry();
              }}
            >
              {error ? "改为手动录入" : "手动录入"}
            </Button>
            <Button variant="outline" className="" onClick={() => setOpen(false)}>
              取消
            </Button>
          </div>
        </div>
      </DialogContent>
    </Dialog>
  );
}
