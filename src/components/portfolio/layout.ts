import type { DashboardItem, DashboardLayout, DashboardWidgetType, PortfolioSource } from "@/src/domain/types";

export const LAYOUT_VERSION = 2;

export const DEFAULT_ITEMS: DashboardItem[] = [
  { id: "core-metrics", type: "core-metrics", x: 0, y: 0, w: 6, h: 3 },
  { id: "allocation", type: "allocation", x: 6, y: 0, w: 6, h: 3 },
  { id: "invested-vs-value", type: "invested-vs-value", x: 0, y: 3, w: 6, h: 3 },
  { id: "fund-xirr", type: "fund-xirr", x: 6, y: 3, w: 6, h: 3 },
  { id: "monthly-investment", type: "monthly-investment", x: 0, y: 6, w: 6, h: 3 },
  { id: "recent-and-quality", type: "recent-and-quality", x: 6, y: 6, w: 6, h: 3 },
];

function packItems(items: DashboardItem[], columns: number, preferColumns: boolean): DashboardItem[] {
  const sorted = [...items].sort((a, b) => a.y - b.y || a.x - b.x);
  const placed: DashboardItem[] = [];
  const collides = (candidate: DashboardItem) =>
    placed.some(
      (item) =>
        candidate.x < item.x + item.w &&
        item.x < candidate.x + candidate.w &&
        candidate.y < item.y + item.h &&
        item.y < candidate.y + candidate.h,
    );

  for (const item of sorted) {
    const width = Math.min(columns, Math.max(1, item.w));
    const height = Math.max(1, item.h);
    const preferred = Math.min(columns - width, Math.max(0, item.x));
    const allColumns = Array.from({ length: columns - width + 1 }, (_, index) => index);
    const columnsToTry = preferColumns ? [preferred, ...allColumns.filter((x) => x !== preferred)] : allColumns;
    let position: { x: number; y: number } | null = null;
    for (let y = 0; y < 500 && !position; y += 1) {
      for (const x of columnsToTry) {
        const candidate = { ...item, x, y, w: width, h: height };
        if (!collides(candidate)) {
          position = { x, y };
          break;
        }
      }
    }
    placed.push(position ? { ...item, x: position.x, y: position.y, w: width, h: height } : { ...item, w: width, h: height });
  }
  return placed;
}

export function compactItems(items: DashboardItem[], columns = 12): DashboardItem[] {
  return packItems(items, columns, true);
}

export function compactDense(items: DashboardItem[], columns = 12): DashboardItem[] {
  return packItems(items, columns, false);
}

export function createDefaultLayout(source: PortfolioSource): DashboardLayout {
  return {
    source,
    version: LAYOUT_VERSION,
    locked: false,
    items: compactDense(DEFAULT_ITEMS),
  };
}

export function addWidget(
  layout: DashboardLayout,
  type: DashboardWidgetType,
  size: { w: number; h: number },
): DashboardLayout {
  if (layout.items.some((item) => item.type === type)) return layout;
  const maxY = layout.items.reduce((max, item) => Math.max(max, item.y + item.h), 0);
  return {
    ...layout,
    items: compactDense([
      ...layout.items,
      {
        id: type,
        type,
        x: 0,
        y: maxY,
        w: Math.min(12, Math.max(2, size.w)),
        h: Math.max(2, Math.min(6, size.h)),
      },
    ]),
  };
}

export function removeWidget(layout: DashboardLayout, id: string): DashboardLayout {
  return { ...layout, items: compactDense(layout.items.filter((item) => item.id !== id)) };
}

export function applyGridLayout(
  layout: DashboardLayout,
  next: { i: string; x: number; y: number; w: number; h: number }[],
): DashboardLayout {
  const byId = new Map(next.map((item) => [item.i, item]));
  return {
    ...layout,
    items: layout.items.map((item) => {
      const grid = byId.get(item.id);
      return grid ? { ...item, x: grid.x, y: grid.y, w: grid.w, h: grid.h } : item;
    }),
  };
}

export function resetLayout(layout: DashboardLayout): DashboardLayout {
  return {
    ...layout,
    items: compactDense(DEFAULT_ITEMS),
  };
}
