import type { ReactNode } from "react";
import { cn } from "@/lib/utils";

export function EmptyState({
  icon,
  title,
  description,
  action,
  className,
}: {
  icon?: ReactNode;
  title: string;
  description?: string;
  action?: ReactNode;
  className?: string;
}) {
  return (
    <div
      className={cn(
        "flex flex-col items-center justify-center gap-2 px-6 py-10 text-center",
        className,
      )}
    >
      {icon ? <div className="text-muted-foreground">{icon}</div> : null}
      <div className="text-[13px] font-semibold text-foreground">{title}</div>
      {description ? (
        <div className="max-w-md text-[11.5px] leading-relaxed text-muted-foreground">{description}</div>
      ) : null}
      {action}
    </div>
  );
}
