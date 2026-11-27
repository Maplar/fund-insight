import { useEffect, useState } from "react";
import "react-grid-layout/css/styles.css";
import { GridLayout, useContainerWidth } from "react-grid-layout";
import { GripVertical, X } from "lucide-react";
import type { DashboardLayout } from "@/src/domain/types";
import type { PortfolioAnalytics } from "@/src/services/analytics";
import { WIDGET_BY_TYPE } from "./widgets";
import { EmptyState } from "@/src/components/common/EmptyState";

function useNarrow() {
  const [narrow, setNarrow] = useState(() =>
    typeof window === "undefined" ? false : window.matchMedia("(max-width: 767px)").matches,
  );
  useEffect(() => {
    const media = window.matchMedia("(max-width: 767px)");
    const listener = () => setNarrow(media.matches);
    media.addEventListener("change", listener);
    return () => media.removeEventListener("change", listener);
  }, []);
  return narrow;
}

export function DashboardGrid({
  analytics,
  layout,
  editing,
  onOpenFund,
  onGridChange,
  onRemove,
}: {
  analytics: PortfolioAnalytics;
  layout: DashboardLayout;
  editing: boolean;
  onOpenFund: (code: string) => void;
  onGridChange: (layout: { i: string; x: number; y: number; w: number; h: number }[]) => void;
  onRemove: (id: string) => void;
}) {
  const { width, containerRef, mounted } = useContainerWidth({ initialWidth: 1200 });
  const narrow = useNarrow();
  const gridLayout = layout.items.map((item) => ({
    i: item.id,
    x: item.x,
    y: item.y,
    w: item.w,
    h: item.h,
    minW: 2,
    minH: 2,
    maxW: 12,
    maxH: 6,
  }));

  if (layout.items.length === 0) {
    return (
      <EmptyState
        title="仪表盘是空的"
        description="点「添加图表」从目录里选择卡片；所有图表只使用你自己的基金数据。"
      />
    );
  }

  const cards = layout.items
    .filter((item) => WIDGET_BY_TYPE.has(item.type))
    .map((item) => {
    const definition = WIDGET_BY_TYPE.get(item.type);
    if (!definition) return null;
    return (
      <div key={item.id} className="dashboard-card overflow-hidden">
        <div className="flex items-center gap-1 border-b border-rule/70 px-2.5 py-1">
          {editing && !layout.locked ? (
            <span className="drag-handle cursor-grab text-muted-foreground" aria-label="拖动卡片">
              <GripVertical className="size-3.5" />
            </span>
          ) : null}
          <span className="truncate text-[11px] font-medium">{definition.title}</span>
          {definition.hint ? (
            <span className="truncate text-[9px] text-muted-foreground">{definition.hint}</span>
          ) : null}
          {editing ? (
            <button
              type="button"
              className="ml-auto text-muted-foreground hover:text-[color:var(--audit)]"
              onClick={() => onRemove(item.id)}
              aria-label={`删除 ${definition.title}`}
            >
              <X className="size-3.5" />
            </button>
          ) : null}
        </div>
        <div className="h-[calc(100%_-_29px)] overflow-hidden p-2">
          {definition.render({ analytics, onOpenFund })}
        </div>
      </div>
    );
  });

  if (narrow) {
    return <div className="space-y-2">{cards}</div>;
  }

  return (
    <div ref={containerRef}>
      {mounted ? (
        <GridLayout
          width={width}
          layout={gridLayout}
          gridConfig={{ cols: 12, rowHeight: 64, margin: [10, 10], containerPadding: [0, 0] }}
          dragConfig={{ enabled: editing && !layout.locked, handle: ".drag-handle", threshold: 3 }}
          resizeConfig={{ enabled: editing && !layout.locked, handles: ["se"] }}
          onDragStop={(next) =>
            onGridChange(next.map((item) => ({ i: item.i, x: item.x, y: item.y, w: item.w, h: item.h })))
          }
          onResizeStop={(next) =>
            onGridChange(next.map((item) => ({ i: item.i, x: item.x, y: item.y, w: item.w, h: item.h })))
          }
          className="min-h-[200px]"
        >
          {cards}
        </GridLayout>
      ) : (
        <div className="h-[400px]" />
      )}
    </div>
  );
}
