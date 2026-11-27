import type { CSSProperties } from "react";
import { cn } from "@/lib/utils";
import {
  DATE_BASIS_LABELS,
  ISSUE_SEVERITY_LABELS,
  SOURCE_LABELS,
  STATUS_LABELS,
  TYPE_LABELS,
} from "@/src/domain/labels";
import type { DateBasis, FundMaster, SourceLevel, TxStatus, TxType } from "@/src/domain/types";

const TYPE_DOTS: Record<TxType, string> = {
  buy: "var(--gain)",
  sell: "var(--loss)",
  dividend: "var(--warn)",
  conversion_in: "var(--brand)",
  conversion_out: "var(--brand)",
  corporate_action: "var(--muted-foreground)",
  skip: "var(--muted-foreground)",
  valuation: "var(--info)",
};

const STATUS_COLORS: Record<TxStatus, string> = {
  confirmed: "var(--brand)",
  pending: "var(--warn)",
  failed: "var(--destructive)",
  cancelled: "var(--muted-foreground)",
  non_cash: "var(--muted-foreground)",
};

const badgeBase = "inline-flex h-5 items-center rounded-full border px-2 text-[10px] font-medium";
export const neutralBadge = `${badgeBase} border-[color:var(--site-border)] text-muted-foreground`;
export const accentBadge = `${badgeBase} border-transparent bg-[color:var(--site-accent-soft)] text-[color:var(--site-accent)]`;

function colorStyle(color: string): CSSProperties {
  return {
    color,
    borderColor: `color-mix(in srgb, ${color} 24%, transparent)`,
    backgroundColor: `color-mix(in srgb, ${color} 9%, transparent)`,
  };
}

export function TypeBadge({
  type,
  channel,
  className,
}: {
  type: TxType;
  channel?: string;
  className?: string;
}) {
  const label =
    type === "buy" && channel === "定投"
      ? "定投"
      : type === "buy" && channel === "申购"
        ? "买入"
        : type === "sell" && channel === "赎回"
          ? "赎回"
          : TYPE_LABELS[type];
  return (
    <span
      className={cn(
        "inline-flex items-center gap-1.5 whitespace-nowrap text-xs font-medium text-foreground",
        className,
      )}
    >
      <span
        className="size-1.5 rounded-full"
        style={{ backgroundColor: TYPE_DOTS[type] }}
        aria-hidden="true"
      />
      {label}
    </span>
  );
}

export function StatusBadge({
  status,
  rawStatusText,
  className,
}: {
  status: TxStatus;
  rawStatusText?: string;
  className?: string;
}) {
  const color = STATUS_COLORS[status];
  return (
    <span
      title={rawStatusText}
      className={cn(
        "inline-flex items-center rounded-none border px-1.5 py-0.5 mono text-[10px] font-medium whitespace-nowrap",
        className,
      )}
      style={colorStyle(color)}
    >
      {STATUS_LABELS[status]}
    </span>
  );
}

export function SourceBadge({ source, className }: { source: SourceLevel; className?: string }) {
  return (
    <span
      className={cn(
        "inline-flex items-center rounded-none border border-border px-1.5 py-0.5 mono text-[10px] font-medium whitespace-nowrap text-muted-foreground",
        className,
      )}
    >
      {SOURCE_LABELS[source]}
    </span>
  );
}

export function DateBasisBadge({ basis, className }: { basis: DateBasis; className?: string }) {
  return (
    <span
      className={cn(
        "inline-flex items-center gap-1 rounded-none border px-1.5 py-0.5 mono text-[10px] font-medium whitespace-nowrap",
        basis === "confirm"
          ? "border-[color:var(--warn)]/30 bg-[color:var(--warn)]/8 text-[color:var(--warn)]"
          : "border-border text-muted-foreground",
        className,
      )}
    >
      {DATE_BASIS_LABELS[basis]}
    </span>
  );
}

export function FundLabel({
  fund,
  showCode = true,
  className,
}: {
  fund: FundMaster;
  showCode?: boolean;
  className?: string;
}) {
  return (
    <span className={cn("inline-flex min-w-0 items-center gap-2", className)}>
      <span
        className="size-2 shrink-0 rounded-full"
        style={{ backgroundColor: fund.color }}
        aria-hidden="true"
      />
      <span className="truncate font-medium text-foreground">{fund.shortName}</span>
      {showCode ? (
        <span className="shrink-0 font-mono text-[11px] text-muted-foreground">{fund.code}</span>
      ) : null}
    </span>
  );
}

const SEVERITY_COLORS = {
  error: "var(--destructive)",
  warning: "var(--warn)",
  info: "var(--info)",
} as const;

export function SeverityBadge({ severity }: { severity: keyof typeof SEVERITY_COLORS }) {
  return (
    <span
      className="inline-flex items-center rounded-none border px-1.5 py-0.5 mono text-[10px] font-medium whitespace-nowrap"
      style={colorStyle(SEVERITY_COLORS[severity])}
    >
      {ISSUE_SEVERITY_LABELS[severity]}
    </span>
  );
}
