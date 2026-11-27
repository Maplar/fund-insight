import { describe, expect, it } from "vitest";
import {
  addWidget,
  applyGridLayout,
  createDefaultLayout,
  DEFAULT_ITEMS,
  removeWidget,
  resetLayout,
} from "@/src/components/portfolio/layout";

describe("dashboard layout", () => {
  it("creates the six default cards", () => {
    const layout = createDefaultLayout("real");
    expect(layout.items).toHaveLength(6);
    expect(new Set(layout.items.map((item) => item.type)).size).toBe(6);
    expect(layout.items.map((item) => item.type)).toEqual(DEFAULT_ITEMS.map((item) => item.type));
    expect(layout.locked).toBe(false);
  });

  it("does not overlap the default cards", () => {
    const layout = createDefaultLayout("real");
    for (let i = 0; i < layout.items.length; i += 1) {
      for (let j = i + 1; j < layout.items.length; j += 1) {
        const a = layout.items[i];
        const b = layout.items[j];
        const overlap = a.x < b.x + b.w && b.x < a.x + a.w && a.y < b.y + b.h && b.y < a.y + a.h;
        expect(overlap).toBe(false);
      }
    }
  });

  it("adds a widget below the existing cards and refuses duplicates", () => {
    const layout = createDefaultLayout("demo");
    const withDrawdown = addWidget(layout, "drawdown", { w: 6, h: 3 });
    expect(withDrawdown.items).toHaveLength(7);
    const added = withDrawdown.items.at(-1)!;
    expect(added.y).toBeGreaterThanOrEqual(9);
    expect(addWidget(withDrawdown, "drawdown", { w: 6, h: 3 })).toBe(withDrawdown);
  });

  it("clamps widget size into the 12-column grid", () => {
    const layout = addWidget(createDefaultLayout("real"), "fund-comparison", { w: 20, h: 9 });
    const added = layout.items.at(-1)!;
    expect(added.w).toBe(12);
    expect(added.h).toBe(6);
  });

  it("removes, re-applies and resets", () => {
    let layout = createDefaultLayout("real");
    layout = removeWidget(layout, "allocation");
    expect(layout.items).toHaveLength(5);
    layout = applyGridLayout(layout, [{ i: "core-metrics", x: 6, y: 0, w: 6, h: 3 }]);
    expect(layout.items.find((item) => item.id === "core-metrics")).toMatchObject({ x: 6, y: 0 });
    layout = resetLayout(layout);
    expect(layout.items).toHaveLength(6);
    expect(layout.items.find((item) => item.id === "allocation")).toBeTruthy();
  });

  it("fills the gap left by a removed card", () => {
    const layout = removeWidget(createDefaultLayout("real"), "allocation");
    expect(layout.items.find((item) => item.id === "core-metrics")).toMatchObject({ x: 0, y: 0 });
    expect(layout.items.find((item) => item.id === "invested-vs-value")).toMatchObject({ x: 6, y: 0 });
    expect(layout.items).toHaveLength(5);
  });

  it("puts a newly added card into the first free slot", () => {
    let layout = removeWidget(createDefaultLayout("real"), "allocation");
    layout = addWidget(layout, "drawdown", { w: 6, h: 3 });
    expect(layout.items.find((item) => item.id === "drawdown")).toMatchObject({ x: 6, y: 6 });
  });

  it("keeps layouts independent per source", () => {
    const real = addWidget(createDefaultLayout("real"), "drawdown", { w: 6, h: 3 });
    const demo = createDefaultLayout("demo");
    expect(real.source).toBe("real");
    expect(demo.items).toHaveLength(6);
  });
});
