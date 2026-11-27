import { useState } from "react";
import { useNavigate } from "react-router-dom";
import { FileDown, FileSpreadsheet, PlayCircle, Plus } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { useAppData } from "@/src/app/AppDataProvider";
import { disciplinePath } from "@/src/app/ledgerRoutes";
import { demoStoryMonths } from "@/src/data";
import { buildImportDraft, parseImportFiles } from "@/src/importers";
import { useUiStore } from "@/src/state/uiStore";

export function ColdStart() {
  const { portfolio, source } = useAppData();
  const navigate = useNavigate();
  const setAddFundOpen = useUiStore((state) => state.setAddFundOpen);
  const setImportOpen = useUiStore((state) => state.setImportOpen);
  const setOcrOpen = useUiStore((state) => state.setOcrOpen);
  const setReview = useUiStore((state) => state.setReview);
  const openManualEntry = useUiStore((state) => state.openManualEntry);
  const [sampleBusy, setSampleBusy] = useState(false);

  async function importSample() {
    if (!portfolio || sampleBusy) return;
    setSampleBusy(true);
    try {
      const response = await fetch(`${import.meta.env.BASE_URL}samples/fund-insight-sample.csv`);
      if (!response.ok) throw new Error("样例文件不可用");
      const text = await response.text();
      const file = new File([text], "fund-insight-sample.csv", { type: "text/csv" });
      const parsed = await parseImportFiles([file]);
      setReview(buildImportDraft(parsed, portfolio, source));
      setImportOpen(false);
    } catch (cause) {
      toast.error(cause instanceof Error ? cause.message : "样例导入失败");
    } finally {
      setSampleBusy(false);
    }
  }

  return (
    <>
      <div className="border border-[color:var(--pine)]/40 bg-[color:var(--pine)]/5 px-3 py-3">
        <div className="serif text-[16px] font-semibold">先看一份坚持了 {demoStoryMonths} 个月的账本</div>
        <p className="mt-1 max-w-[75ch] text-[11.5px] leading-relaxed text-muted-foreground">
          不用先录入自己的数据。合成示例包含月度节奏、跳过与补投、下跌期和节奏变更；看完再回到明账。
        </p>
        <div className="mt-2 flex flex-wrap gap-2">
          <Button className="rounded-none" onClick={() => navigate(disciplinePath("demo"))}>
            <PlayCircle className="size-3.5" />
            看合成长期示例
          </Button>
          <Button variant="outline" className="rounded-none" onClick={() => navigate(disciplinePath("real"))}>
            看真实脱敏演示
          </Button>
        </div>
      </div>

      <ol className="mt-5 grid gap-3 text-[12px] leading-relaxed">
        <li>
          <span className="mono mr-2 text-pine">01</span>
          <span className="font-medium text-ink">建立基金账本</span>
          <span className="text-muted-foreground">：填写基金代码、名称、份额类别和币种。</span>
        </li>
        <li>
          <span className="mono mr-2 text-pine">02</span>
          <span className="font-medium text-ink">录入第一笔交易</span>
          <span className="text-muted-foreground">：导入 Excel/CSV、识别截图，或手动录入。</span>
        </li>
        <li>
          <span className="mono mr-2 text-pine">03</span>
          <span className="font-medium text-ink">更新一次估值</span>
          <span className="text-muted-foreground">：有估值后才会出现 XIRR、市值与图表。</span>
        </li>
      </ol>

      <div className="mt-5 flex flex-wrap gap-2">
        <Button className="rounded-none" onClick={() => setAddFundOpen(true)}>
          <Plus className="size-3.5" />
          添加基金
        </Button>
        <Button variant="outline" className="rounded-none" onClick={() => setImportOpen(true)}>
          导入数据
        </Button>
        <Button variant="outline" className="rounded-none" onClick={() => setOcrOpen(true)}>
          识别截图
        </Button>
        <Button variant="outline" className="rounded-none" onClick={() => openManualEntry()}>
          手动录入
        </Button>
      </div>

      <div className="mt-2 flex flex-wrap gap-2">
        <Button variant="outline" className="rounded-none" onClick={() => void importSample()} disabled={sampleBusy || !portfolio}>
          <FileSpreadsheet className="size-3.5" />
          {sampleBusy ? "正在准备样例…" : "导入样例 CSV"}
        </Button>
        <Button variant="outline" className="rounded-none" onClick={() => navigate("/guide/export")}>
          <FileDown className="size-3.5" />
          各平台导出指引
        </Button>
      </div>
      <p className="mt-2 text-[9.5px] leading-relaxed text-muted-foreground">
        样例与指引均为静态内容，不上传、不收集信息；样例会先进入导入审核，确认后才写入大账本。
      </p>
    </>
  );
}
