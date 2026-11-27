import type { CSSProperties } from "react";

export interface StatItem {
  label: string;
  value: string;
  hint?: string;
  tone?: string;
}

export function StatStrip({ items, columns = 4 }: { items: StatItem[]; columns?: number }) {
  return (
    <div
      data-stat-strip
      className="grid grid-cols-2 gap-x-6 gap-y-4 sm:grid-cols-3"
      style={{ "--stat-cols": `repeat(${columns}, minmax(0, 1fr))` } as CSSProperties}
    >
      {items.map((item) => (
        <div key={item.label} className="min-w-0">
          <div className="text-[11px] text-muted-foreground">{item.label}</div>
          <div className={`mt-1 truncate text-[28px] font-semibold leading-none tracking-tight ${item.tone ?? "text-ink"}`}>
            {item.value}
          </div>
          {item.hint ? <div className="mt-1 truncate text-[10px] text-muted-foreground">{item.hint}</div> : null}
        </div>
      ))}
    </div>
  );
}
