import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { useUiStore } from "@/src/state/uiStore";
import { WIDGETS, type WidgetDefinition } from "./widgets";
import type { DashboardWidgetType } from "@/src/domain/types";

export function WidgetCatalog({
  present,
  onAdd,
}: {
  present: Set<DashboardWidgetType>;
  onAdd: (widget: WidgetDefinition) => void;
}) {
  const open = useUiStore((state) => state.catalogOpen);
  const setOpen = useUiStore((state) => state.setCatalogOpen);
  const categories = ["核心", "图表", "表格"] as const;

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogContent className="max-h-[88dvh] overflow-y-auto rounded-none border-rule bg-[color:var(--sheet)] sm:max-w-[760px]">
        <DialogHeader>
          <DialogTitle className="serif text-lg">添加图表</DialogTitle>
          <DialogDescription className="text-xs leading-relaxed">
            所有图表只使用你自己的基金数据，不接入外部基金、指数、PE/PB 或推荐。重复卡片不会添加两次。
          </DialogDescription>
        </DialogHeader>
        {categories.map((category) => {
          const widgets = WIDGETS.filter((widget) => widget.category === category);
          return (
            <div key={category} className="space-y-1.5">
              <div className="text-[11px] font-medium text-muted-foreground">{category}</div>
              <div className="grid gap-1.5 sm:grid-cols-2">
                {widgets.map((widget) => {
                  const exists = present.has(widget.type);
                  return (
                    <button
                      key={widget.type}
                      type="button"
                      disabled={exists}
                      onClick={() => {
                        onAdd(widget);
                        setOpen(false);
                      }}
                      className="border border-rule bg-[color:var(--paper)]/40 px-2 py-1.5 text-left transition-colors hover:border-pine disabled:cursor-not-allowed disabled:opacity-45"
                    >
                      <div className="text-[11.5px] font-medium">{widget.title}</div>
                      <div className="text-[10px] text-muted-foreground">
                        {widget.hint}{exists ? " · 已在仪表盘" : ""}
                      </div>
                    </button>
                  );
                })}
              </div>
            </div>
          );
        })}
        <div className="flex justify-end">
          <Button variant="outline" className="rounded-none" onClick={() => setOpen(false)}>
            关闭
          </Button>
        </div>
      </DialogContent>
    </Dialog>
  );
}
