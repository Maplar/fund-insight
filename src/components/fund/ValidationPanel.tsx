import { useUiStore } from "@/src/state/uiStore";
import { issueSeverityLabel } from "@/src/domain/validation";
import type { IssueTabId } from "@/src/domain/types";
import type { FundAnalytics } from "@/src/services/analytics";
import { useAppData } from "@/src/app/AppDataProvider";

const SEVERITY_TONE: Record<string, string> = {
  error: "var(--audit)",
  warning: "var(--amber)",
  info: "var(--pencil)",
};

export function ValidationPanel({
  analytics,
  onTab,
}: {
  analytics: FundAnalytics;
  onTab: (tab: IssueTabId) => void;
}) {
  const { source } = useAppData();
  const setEditing = useUiStore((state) => state.setEditingTransaction);
  const { quality, book } = analytics;

  return (
    <section className="space-y-2">
      <div className="statement-panel flex flex-wrap items-center gap-4 px-3 py-2 text-[11px]">
        <span>
          数据质量分 <span className="mono text-[15px] font-semibold">{quality.score}</span>
        </span>
        <span className="text-[color:var(--audit)]">需修正 {quality.errors}</span>
        <span className="text-[color:var(--amber)]">需核对 {quality.warnings}</span>
        <span className="text-muted-foreground">提示 {quality.infos}</span>
        <span className="ml-auto text-[10px] text-muted-foreground">
          只校验 {source === "demo" ? "模拟演示快照（合成）" : source === "real" ? "真实演示快照（已脱敏）" : "明账"} · {book.code}
        </span>
      </div>

      {quality.issues.length === 0 ? (
        <div className="statement-panel px-4 py-8 text-center text-[11.5px] text-muted-foreground">
          没有发现问题。失败、在途、非现金等记录仍然保留在流水里，只是不计入 XIRR。
        </div>
      ) : (
        <div className="border border-rule">
          {quality.issues.map((issue) => (
            <div key={issue.id} className="flex flex-wrap items-start gap-2 border-b border-rule/60 px-3 py-2 last:border-b-0">
              <span
                className="mt-0.5 shrink-0 border px-1.5 py-0.5 text-[9.5px]"
                style={{
                  color: SEVERITY_TONE[issue.severity],
                  borderColor: `color-mix(in srgb, ${SEVERITY_TONE[issue.severity]} 35%, transparent)`,
                }}
              >
                {issueSeverityLabel(issue.severity)}
              </span>
              <div className="min-w-0 flex-1">
                <div className="text-[11.5px] font-medium">{issue.title}</div>
                <div className="mt-0.5 text-[10.5px] leading-relaxed text-muted-foreground">{issue.detail}</div>
              </div>
              {issue.transactionId ? (
                <button
                  type="button"
                  className="shrink-0 text-[10px] text-pine underline-offset-2 hover:underline"
                  onClick={() => setEditing({ fundCode: book.code, transactionId: issue.transactionId! })}
                >
                  {issue.actionLabel ?? "核对这一笔"}
                </button>
              ) : issue.tab !== "validation" ? (
                <button
                  type="button"
                  className="shrink-0 text-[10px] text-pine underline-offset-2 hover:underline"
                  onClick={() => onTab(issue.tab)}
                >
                  {issue.actionLabel ?? "前往处理"}
                </button>
              ) : null}
            </div>
          ))}
        </div>
      )}
    </section>
  );
}
