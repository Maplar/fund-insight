import { useState } from "react";
import { useNavigate } from "react-router-dom";
import { toast } from "sonner";
import { Download, LayoutGrid, Lock, LockOpen, Plus, RotateCcw, SlidersHorizontal } from "lucide-react";
import { Button } from "@/components/ui/button";
import { useAppData } from "@/src/app/AppDataProvider";
import { fundPath } from "@/src/app/ledgerRoutes";
import { downloadTransactionsCsv } from "@/src/lib/download";
import { useDashboardLayout } from "@/src/hooks/useDashboardLayout";
import { useUiStore } from "@/src/state/uiStore";
import { DashboardGrid } from "./DashboardGrid";
import { WidgetCatalog } from "./WidgetCatalog";
import type { WidgetDefinition } from "./widgets";
import {
  formatCurrency,
  formatDate,
  formatPercent,
  formatSignedCurrency,
  hasOpenPosition,
  signClass,
} from "@/src/domain";
import { EmptyState } from "@/src/components/common/EmptyState";
import { ColdStart } from "@/src/components/common/ColdStart";
import { PageHeader } from "@/src/components/common/PageHeader";
import { StatStrip } from "@/src/components/common/StatStrip";
import { portfolioMaturity } from "@/src/domain/portfolio";

export function PortfolioPage() {
  const { analytics, source, loading, portfolio, readOnly } = useAppData();
  const navigate = useNavigate();
  const setCatalogOpen = useUiStore((state) => state.setCatalogOpen);
  const [editing, setEditing] = useState(false);
  const { layout, loaded, add, remove, reset, toggleLock, applyGrid } = useDashboardLayout(source);

  if (!loading && source === "user" && portfolio && portfolio.funds.length === 0) {
    return (
      <div className="mx-auto max-w-[900px] px-4 py-10">
        <div className="px-1 py-2">
          <h1 className="text-[24px] font-semibold tracking-tight">明账</h1>
          <p className="mt-2 max-w-[70ch] text-[12px] leading-relaxed text-muted-foreground">
            正常使用只有这一本大账本。先从一只基金开始，基金账本是最小单位；统一可视化账本会自动汇总它们。
          </p>
          <div className="mt-6">
            <ColdStart />
          </div>
        </div>
      </div>
    );
  }

  if (!analytics) {
    return (
      <div className="mx-auto max-w-[900px] px-4 py-10">
        <EmptyState
          title={loading ? "正在读取账本…" : "还没有组合数据"}
          description={
            loading
              ? "数据从浏览器 IndexedDB 读取。"
              : "导入一份 Excel/CSV，或识别一张交易截图；确认后会进入基金栏与组合仪表盘。"
          }
        />
      </div>
    );
  }

  const { metrics } = analytics;
  const maturity = portfolioMaturity(analytics.portfolio, analytics.portfolio.asOfDate);
  const present = new Set(layout.items.map((item) => item.type));

  function addWidget(widget: WidgetDefinition) {
    if (present.has(widget.type)) {
      toast.info(`${widget.title} 已在仪表盘`);
      return;
    }
    add(widget.type, widget.defaultSize);
    toast.success(`已添加「${widget.title}」`);
  }

  return (
    <div className="mx-auto w-full max-w-[1440px] px-4 py-4 sm:px-6">
      <PageHeader
        title="组合总览"
        meta={`${analytics.portfolio.funds.filter(hasOpenPosition).length} 只基金 · 共同截止 ${formatDate(analytics.cutoff)}`}
        actions={
          <>
            {readOnly ? (
              <>
                <span className="rounded-full border border-[color:var(--site-border)] px-2.5 py-1 text-[10px] text-muted-foreground">
                  {source === "real" ? "真实演示快照（已脱敏）" : "模拟演示快照（合成）"} · 只读 · 固定布局
                </span>
                <Button size="sm" variant="outline" onClick={() => downloadTransactionsCsv(analytics.portfolio)}>
                  <Download className="size-3.5" />
                  导出当前演示
                </Button>
              </>
            ) : (
              <>
                <Button size="sm" variant={editing ? "default" : "outline"} className="hidden sm:inline-flex" onClick={() => setEditing((value) => !value)}>
                  <SlidersHorizontal className="size-3.5" />
                  {editing ? "完成编辑" : "编辑布局"}
                </Button>
                {editing ? (
                  <>
                    <Button size="sm" variant="outline" onClick={() => setCatalogOpen(true)}>
                      <Plus className="size-3.5" />
                      添加图表
                    </Button>
                    <Button
                      size="sm"
                      variant="outline"
                      onClick={() => {
                        reset();
                        toast.success("已恢复默认 6 个卡片");
                      }}
                    >
                      <RotateCcw className="size-3.5" />
                      恢复默认
                    </Button>
                    <Button size="sm" variant="outline" onClick={toggleLock}>
                      {layout.locked ? <Lock className="size-3.5" /> : <LockOpen className="size-3.5" />}
                      {layout.locked ? "已锁定" : "锁定"}
                    </Button>
                  </>
                ) : null}
              </>
            )}
          </>
        }
      />
      <p className="mb-4 max-w-[75ch] text-[11px] leading-relaxed text-muted-foreground">
        把银行、三方代销、基金直销的定投记录，清洗成一份以基金代码为单位、可逐笔核对的账本。
        组合 XIRR 使用所有基金都有估值的最新共同日；「最新估值合计」只作展示，不冒充官方 XIRR。
      </p>
      <div className="mb-4">
        <StatStrip
          columns={6}
          items={[
            { label: "总市值", value: formatCurrency(metrics.totalMarketValue), hint: `共同截止日 ${formatDate(analytics.cutoff)}` },
            { label: "最新估值合计", value: formatCurrency(analytics.valuationTotal), hint: "B 口径 · 仅展示" },
            { label: "净投入", value: formatCurrency(metrics.totalNetInvested), hint: "买入 − 卖出" },
            {
              label: maturity.xirrEmphasis === "folded" ? "XIRR（短期参考）" : "XIRR",
              value: formatPercent(metrics.xirr),
              hint: metrics.xirr === null
                ? metrics.xirrReason ?? "资金加权年化"
                : `${maturity.label}${maturity.holdingDays === null ? "" : ` · 持有 ${maturity.holdingDays} 天`}`,
              tone: maturity.xirrEmphasis === "folded" ? "text-muted-foreground" : signClass(metrics.xirr),
            },
            {
              label: "累计收益",
              value: formatSignedCurrency(metrics.totalPnl),
              hint: formatPercent(metrics.totalReturn),
              tone: signClass(metrics.totalPnl),
            },
            {
              label: "数据质量",
              value: `${analytics.quality.score} 分`,
              hint: `需修正 ${analytics.quality.errors} · 需核对 ${analytics.quality.warnings}`,
            },
          ]}
        />
      </div>

      {!loaded ? (
        <div className="py-10 text-center text-xs text-muted-foreground">正在恢复上次的卡片布局…</div>
      ) : (
        <DashboardGrid
          analytics={analytics}
          layout={layout}
          editing={editing && !readOnly}
          onOpenFund={(code) => navigate(fundPath(source, code))}
          onGridChange={applyGrid}
          onRemove={(id) => {
            remove(id);
            toast.info("已移除卡片");
          }}
        />
      )}

      {editing && !readOnly ? (

        <div className="mt-2 flex items-center gap-2 text-[10px] text-muted-foreground">
          <LayoutGrid className="size-3.5" />
          拖动卡片标题栏移动，拖右下角缩放；布局保存在明账。窄屏为只读单列。
        </div>
      ) : null}

      {!readOnly ? <WidgetCatalog present={present} onAdd={addWidget} /> : null}
    </div>
  );
}
