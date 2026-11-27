import { lazy, Suspense, useEffect, useRef, useState } from "react";
import { Outlet, useLocation, useNavigate } from "react-router-dom";
import { toast } from "sonner";
import {
  Check,
  Compass,
  Download,
  Menu,
  Monitor,
  Moon,
  MoreHorizontal,
  Plus,
  Redo2,
  RotateCcw,
  ScanLine,
  Sun,
  Upload,
  Undo2,
} from "lucide-react";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { Button } from "@/components/ui/button";
import { Toaster } from "@/components/ui/sonner";
import { useAppData } from "@/src/app/AppDataProvider";
import { FundRail } from "@/src/components/fund-rail/FundRail";
import { JudgeGuide, judgeGuideDismissed, markJudgeGuideSeen } from "@/src/components/guide/JudgeGuide";
import { useUiStore } from "@/src/state/uiStore";
import { systemMode, useThemeStore } from "@/src/state/themeStore";

const AddFundDialog = lazy(() =>
  import("@/src/components/fund-rail/AddFundDialog").then((module) => ({ default: module.AddFundDialog })),
);
const ImportDialog = lazy(() =>
  import("@/src/components/import/ImportDialog").then((module) => ({ default: module.ImportDialog })),
);
const ReviewDialog = lazy(() =>
  import("@/src/components/import/ReviewDialog").then((module) => ({ default: module.ReviewDialog })),
);
const OcrDialog = lazy(() =>
  import("@/src/components/ocr/OcrDialog").then((module) => ({ default: module.OcrDialog })),
);
const TransactionSheet = lazy(() =>
  import("@/src/components/fund/TransactionSheet").then((module) => ({ default: module.TransactionSheet })),
);
const ManualEntryDialog = lazy(() =>
  import("@/src/components/manual/ManualEntryDialog").then((module) => ({ default: module.ManualEntryDialog })),
);
import { formatDate } from "@/src/domain/format";
import { isDemoSource, dashboardPath, disciplinePath, ledgerSourceFromPath, redirectLegacySource, reportPath } from "@/src/app/ledgerRoutes";
import { useMainView } from "@/src/hooks/useMainView";
import type { BackupFile } from "@/src/storage/types";

export function AppShell() {
  const data = useAppData();
  const navigate = useNavigate();
  const location = useLocation();
  const setImportOpen = useUiStore((state) => state.setImportOpen);
  const setOcrOpen = useUiStore((state) => state.setOcrOpen);
  const setAddFundOpen = useUiStore((state) => state.setAddFundOpen);
  const mobileRailOpen = useUiStore((state) => state.mobileRailOpen);
  const setMobileRailOpen = useUiStore((state) => state.setMobileRailOpen);
  const importOpen = useUiStore((state) => state.importOpen);
  const ocrOpen = useUiStore((state) => state.ocrOpen);
  const addFundOpen = useUiStore((state) => state.addFundOpen);
  const review = useUiStore((state) => state.review);
  const editingTransaction = useUiStore((state) => state.editingTransaction);
  const setReview = useUiStore((state) => state.setReview);
  const setEditingTransaction = useUiStore((state) => state.setEditingTransaction);
  const manualEntryOpen = useUiStore((state) => state.manualEntryOpen);
  const openManualEntry = useUiStore((state) => state.openManualEntry);
  const backupInput = useRef<HTMLInputElement>(null);
  const themePreference = useThemeStore((state) => state.preference);
  const themeResolved = useThemeStore((state) => state.resolved);
  const setThemePreference = useThemeStore((state) => state.setPreference);
  const syncSystem = useThemeStore((state) => state.syncSystem);
  const { mainView, setMainView } = useMainView();
  const [guideOpen, setGuideOpen] = useState(false);

  useEffect(() => {
    if (!data.ready || !isDemoSource(data.source)) return;
    if (typeof navigator !== "undefined" && navigator.webdriver) return;
    if (judgeGuideDismissed()) return;
    setGuideOpen(true);
  }, [data.ready, data.source]);

  function closeGuide() {
    setGuideOpen(false);
    markJudgeGuideSeen();
  }

  useEffect(() => {
    if (!guideOpen) return;
    setGuideOpen(false);
    markJudgeGuideSeen();
  }, [location.pathname, location.search]);
  const onDiscipline = location.pathname === "/" ||
    location.pathname === "/demo/real" || location.pathname === "/demo/sim";
  const onDashboard = location.pathname === "/dashboard" ||
    location.pathname === "/portfolio" || location.pathname.endsWith("/dashboard");
  const onReport = location.pathname.endsWith("/report");

  useEffect(() => {
    if (onDashboard) setMainView("dashboard");
    else if (onDiscipline) setMainView("discipline");
  }, [onDashboard, onDiscipline, setMainView]);

  useEffect(() => {
    const legacyTarget = redirectLegacySource(location.pathname, location.search);
    if (legacyTarget) {
      navigate(legacyTarget, { replace: true });
      return;
    }

    const nextSource = ledgerSourceFromPath(location.pathname);
    if (nextSource !== data.source) data.setSource(nextSource);

    const params = new URLSearchParams(location.search);
    const basis = params.get("basis");
    if ((basis === "trade" || basis === "confirm") && basis !== data.dateBasis) {
      data.setDateBasis(basis);
    }
    if (params.get("ocr") === "1") {
      if (!data.readOnly) setOcrOpen(true);
      params.delete("ocr");
      const next = `${location.pathname}${params.toString() ? `?${params}` : ""}`;
      window.history.replaceState(window.history.state, "", next);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [location.search, location.pathname, data.source, data.dateBasis, data.readOnly]);

  useEffect(() => {
    if (!data.readOnly) return;
    setImportOpen(false);
    setOcrOpen(false);
    setAddFundOpen(false);
    setReview(null);
    setEditingTransaction(null);
  }, [data.readOnly, setImportOpen, setOcrOpen, setAddFundOpen, setReview, setEditingTransaction]);

  useEffect(() => {
    useThemeStore.getState().setResolved(themePreference === "system" ? systemMode() : themePreference);
  }, [themePreference]);

  useEffect(() => {
    const media = window.matchMedia("(prefers-color-scheme: dark)");
    const handler = () => syncSystem();
    media.addEventListener("change", handler);
    return () => media.removeEventListener("change", handler);
  }, [syncSystem]);

  async function reset() {
    if (data.readOnly) return;
    if (!window.confirm("清空明账？当前内容会被覆盖，可用撤销恢复。")) return;
    await data.resetSource();
    toast.success("已清空明账");
  }

  return (
    <div className="min-h-dvh bg-paper text-ink">
      <div className="flex min-h-dvh" inert={guideOpen}>
        <aside className="hidden w-[248px] shrink-0 border-r border-[color:var(--site-border)] bg-[color:var(--site-surface)] lg:block">
          <div className="sticky top-0 h-dvh">
            <FundRail />
          </div>
        </aside>

        {mobileRailOpen ? (
          <div className="fixed inset-0 z-40 lg:hidden">
            <button
              type="button"
              aria-label="关闭基金栏"
              className="absolute inset-0 bg-black/40"
              onClick={() => setMobileRailOpen(false)}
            />
            <aside className="relative h-full w-[248px] border-r border-[color:var(--site-border)] bg-[color:var(--site-surface)] shadow-xl">
              <FundRail />
            </aside>
          </div>
        ) : null}

        <div className="flex min-w-0 flex-1 flex-col">
          <header className="app-header sticky top-0 z-30 flex h-14 items-center border-b border-[color:var(--site-border)] bg-[color:var(--site-bg)]/95 px-3 backdrop-blur sm:px-4">
            <div className="flex min-w-0 flex-1 items-center gap-3 overflow-x-auto scrollbar-none">
              <button
                type="button"
                className="inline-flex items-center gap-1.5 lg:hidden"
                onClick={() => setMobileRailOpen(true)}
                aria-label="打开基金栏"
              >
                <Menu className="size-4" />
                <span className="text-[15px] font-semibold">明账</span>
              </button>
              <div className="hidden lg:block">
                <span className="text-[16px] font-semibold tracking-tight">明账</span>
                <span className="mono ml-2 text-[9px] uppercase tracking-[0.18em] text-muted-foreground">Fundclear</span>
              </div>

              <div className="segmented flex items-center">
                <button
                  type="button"
                  onClick={() => navigate(mainView === "dashboard" ? dashboardPath("user") : disciplinePath("user"))}
                  className="segmented-item px-2 py-0.5 text-[11px]"
                  data-active={data.source === "user"}
                >
                  明账
                </button>
                <button
                  type="button"
                  onClick={() => navigate(mainView === "dashboard" ? dashboardPath("real") : disciplinePath("real"))}
                  className="segmented-item px-2 py-0.5 text-[11px]"
                  data-active={data.readOnly}
                >
                  比赛演示
                </button>
              </div>

              <div className="segmented flex items-center">
                <button
                  type="button"
                  onClick={() => {
                    setMainView("discipline");
                    navigate(disciplinePath(data.source));
                  }}
                  className="segmented-item px-2 py-0.5 text-[11px]"
                  data-active={onDiscipline}
                >
                  纪律
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setMainView("dashboard");
                    navigate(dashboardPath(data.source));
                  }}
                  className="segmented-item px-2 py-0.5 text-[11px]"
                  data-active={onDashboard}
                >
                  仪表盘
                </button>
                <button
                  type="button"
                  onClick={() => navigate(reportPath(data.source))}
                  className="segmented-item px-2 py-0.5 text-[11px]"
                  data-active={onReport}
                >
                  报告
                </button>
              </div>

              {data.readOnly ? (
                <div className="segmented flex items-center" data-guide="demo-switch">
                  <button
                    type="button"
                    onClick={() => navigate(onDashboard ? dashboardPath("real") : disciplinePath("real"))}
                    className="segmented-item px-2 py-0.5 text-[11px]"
                    data-active={data.source === "real"}
                  >
                    真实
                  </button>
                  <button
                    type="button"
                    onClick={() => navigate(onDashboard ? dashboardPath("demo") : disciplinePath("demo"))}
                    className="segmented-item px-2 py-0.5 text-[11px]"
                    data-active={data.source === "demo"}
                  >
                    模拟
                  </button>
                  <span className="px-1 text-[9px] text-[color:var(--audit)]">只读</span>
                </div>
              ) : (
                <span className="px-1 text-[9px] text-[color:var(--pine)]">可录入</span>
              )}

              <div className="segmented flex items-center gap-1">
                <button
                  type="button"
                  className="segmented-item px-2 py-0.5 text-[11px]"
                  data-active={data.dateBasis === "trade"}
                  onClick={() => data.setDateBasis("trade")}
                >
                  申购日
                </button>
                <button
                  type="button"
                  className="segmented-item px-2 py-0.5 text-[11px]"
                  data-active={data.dateBasis === "confirm"}
                  onClick={() => data.setDateBasis("confirm")}
                >
                  确认日
                </button>
                {data.dateBasis === "confirm" ? (
                  <span className="px-1 text-[9px] text-[color:var(--amber)]">模拟 T+2</span>
                ) : null}
              </div>

              <div className="ml-auto flex items-center gap-1.5">
                <span className="mono hidden text-[10px] text-muted-foreground sm:inline">
                  截至 {formatDate(data.analytics?.cutoff)}
                </span>
                {data.readOnly ? (
                  <Button size="sm" variant="outline" className="hidden sm:inline-flex" onClick={() => setGuideOpen(true)}>
                    <Compass className="size-3.5" />
                    评委指引
                  </Button>
                ) : null}
                {!data.readOnly ? (
                  <>
                    <Button size="sm" className="h-8 px-3 text-[12px]" onClick={() => setImportOpen(true)}>
                      <Upload className="size-3.5" />
                      导入
                    </Button>
                    <Button size="sm" variant="outline" className="h-8 px-3 text-[12px]" onClick={() => setOcrOpen(true)}>
                      <ScanLine className="size-3.5" />
                      识别
                    </Button>
                  </>
                ) : null}
                <Button
                  size="icon-sm"
                  variant="outline"
                  aria-label={themeResolved === "dark" ? "切换到浅色" : "切换到深色"}
                  title={themeResolved === "dark" ? "当前：深色" : "当前：浅色"}
                  onClick={() => setThemePreference(themeResolved === "dark" ? "light" : "dark")}
                >
                  {themeResolved === "dark" ? <Sun className="size-4" /> : <Moon className="size-4" />}
                </Button>
                <DropdownMenu>
                  <DropdownMenuTrigger asChild>
                    <Button size="icon-sm" variant="outline" aria-label="更多操作" data-guide="more">
                      <MoreHorizontal className="size-4" />
                    </Button>
                  </DropdownMenuTrigger>
                  <DropdownMenuContent align="end" className="rounded-xl">
                    <DropdownMenuItem onSelect={() => setGuideOpen(true)}>
                      <Compass className="size-3.5" />
                      评委指引
                    </DropdownMenuItem>
                    <DropdownMenuItem onSelect={() => openManualEntry()}>
                      <Plus className="size-3.5" />
                      手动录入
                    </DropdownMenuItem>
                    {!data.readOnly ? (
                      <>
                        <DropdownMenuItem onSelect={() => setAddFundOpen(true)}>
                          <Plus className="size-3.5" />
                          添加基金
                        </DropdownMenuItem>
                        <DropdownMenuItem onSelect={() => data.exportBackup()}>
                          <Download className="size-3.5" />
                          导出 JSON 备份
                        </DropdownMenuItem>
                        <DropdownMenuItem onSelect={() => backupInput.current?.click()}>
                          <Upload className="size-3.5" />
                          从 JSON 备份恢复
                        </DropdownMenuItem>
                        <DropdownMenuSeparator />
                      </>
                    ) : null}
                    {!data.readOnly ? (
                      <>
                        <DropdownMenuItem
                          onSelect={async () => {
                            await data.undo();
                            toast.info("已撤销上一步");
                          }}
                        >
                          <Undo2 className="size-3.5" />
                          撤销
                        </DropdownMenuItem>
                        <DropdownMenuItem
                          onSelect={async () => {
                            await data.redo();
                            toast.info("已重做");
                          }}
                        >
                          <Redo2 className="size-3.5" />
                          重做
                        </DropdownMenuItem>
                        <DropdownMenuSeparator />
                      </>
                    ) : null}
                    <DropdownMenuItem onSelect={() => setThemePreference("light")}>
                      <Sun className="size-3.5" />
                      浅色
                      {themePreference === "light" ? <Check className="ml-auto size-3.5" /> : null}
                    </DropdownMenuItem>
                    <DropdownMenuItem onSelect={() => setThemePreference("dark")}>
                      <Moon className="size-3.5" />
                      深色
                      {themePreference === "dark" ? <Check className="ml-auto size-3.5" /> : null}
                    </DropdownMenuItem>
                    <DropdownMenuItem onSelect={() => setThemePreference("system")}>
                      <Monitor className="size-3.5" />
                      跟随系统
                      {themePreference === "system" ? <Check className="ml-auto size-3.5" /> : null}
                    </DropdownMenuItem>
                    {!data.readOnly ? (
                      <>
                        <DropdownMenuSeparator />
                        <DropdownMenuItem onSelect={reset}>
                          <RotateCcw className="size-3.5" />
                          清空明账
                        </DropdownMenuItem>
                      </>
                    ) : null}
                  </DropdownMenuContent>
                </DropdownMenu>
              </div>
            </div>
            {data.error ? (
              <div className="border-t border-[color:var(--audit)]/30 bg-[color:var(--audit)]/5 px-4 py-1 text-[10.5px] text-[color:var(--audit)]">
                {data.error}
              </div>
            ) : null}
          </header>

          <main className="min-w-0 flex-1">
            <Outlet />
          </main>

          <footer className="border-t border-rule px-4 py-3 text-[10px] leading-relaxed text-muted-foreground">
            只做计算与呈现，不提供买卖建议，不预测走势，不推荐标的。数据只保存在本机浏览器；清除站点数据会丢失，请先导出备份。
            不登录、不上传；截图识别在本机完成。比赛演示中的真实数据已脱敏，模拟数据为合成示例，不代表任何真实基金或收益。
            <button type="button" className="ml-1 text-pine hover:underline" onClick={() => navigate("/guide/export")}>
              如何导出流水
            </button>
          </footer>
        </div>
      </div>

      <input
        ref={backupInput}
        type="file"
        accept="application/json,.json"
        hidden
        onChange={async (event) => {
          const file = event.target.files?.[0];
          event.target.value = "";
          if (!file || data.readOnly) return;
          try {
            const parsed = JSON.parse(await file.text()) as BackupFile;
            if (parsed.version !== 2 || !parsed.portfolios) throw new Error("不是有效的备份文件");
            if (!window.confirm("仅恢复明账：替换用户账本，同 ID 的用户批次及用户布局按键覆盖；备份未包含的现有用户批次和布局保留，旧数据源不变。备份不含回滚快照，恢复后缺少快照的批次无法回滚。确定继续？")) return;
            await data.importBackup(parsed);
            toast.success("备份已恢复");
          } catch (error) {
            toast.error(error instanceof Error ? error.message : "备份文件无法读取");
          }
        }}
      />
      <Suspense fallback={null}>
        {importOpen ? <ImportDialog /> : null}
        {ocrOpen ? <OcrDialog /> : null}
        {review ? <ReviewDialog /> : null}
        {addFundOpen ? <AddFundDialog /> : null}
        {editingTransaction ? <TransactionSheet /> : null}
        {manualEntryOpen ? <ManualEntryDialog /> : null}
      </Suspense>
      <JudgeGuide open={guideOpen} onClose={closeGuide} />
      <Toaster position="bottom-right" richColors closeButton />
    </div>
  );
}
