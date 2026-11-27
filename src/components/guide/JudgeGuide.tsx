import { useEffect, useLayoutEffect, useRef, useState } from "react";
import { ChevronLeft, ChevronRight, Compass, X } from "lucide-react";
import { Button } from "@/components/ui/button";

const STORAGE_KEY = "fund-insight-judge-guide-v1";

interface Step {
  title: string;
  body: string;
  target: string;
  placement: "bottom" | "top" | "right" | "left" | "center";
}

const STEPS: Step[] = [
  {
    title: "明账是什么",
    body: "把银行、三方代销、基金直销的定投记录整理成一本可核对的大账本。只做计算与呈现，不提供买卖建议。",
    target: ".app-header",
    placement: "bottom",
  },
  {
    title: "真实 / 模拟演示",
    body: "右上角是「真实 / 模拟」切换入口：真实数据已脱敏，模拟数据是 46 个月的合成故事；两者都是只读快照。",
    target: '[data-guide="demo-switch"]',
    placement: "bottom",
  },
  {
    title: "执行对照",
    body: "从流水推断投入节奏，展示每月计划、执行/跳过/补投与连续坚持。减额、超额不会虚增连续。",
    target: "[data-stat-strip]",
    placement: "bottom",
  },
  {
    title: "基金页",
    body: "左侧基金栏：每只基金都有 XIRR、成本与净值、回撤、现金流、费用与分红；平台切片按份额分摊，无持仓自动隐藏。",
    target: ".rail-row",
    placement: "right",
  },
  {
    title: "导入与本机数据",
    body: "在「明账」顶部可导入 Excel / CSV / PDF，或用本机 OCR 识别截图；确认后才入账。数据只存本机，无账号、不上传。",
    target: '[data-guide="more"]',
    placement: "bottom",
  },
];

function clamp(value: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, value));
}

export function markJudgeGuideSeen(): void {
  try {
    localStorage.setItem(STORAGE_KEY, "done");
  } catch {
    // localStorage being blocked should not break the guide.
  }
}

export function judgeGuideDismissed(): boolean {
  try {
    return localStorage.getItem(STORAGE_KEY) === "done";
  } catch {
    return false;
  }
}

export function JudgeGuide({ open, onClose }: { open: boolean; onClose: () => void }) {
  const [step, setStep] = useState(0);
  const [layout, setLayout] = useState<{ left: number; top: number; line: { x1: number; y1: number; x2: number; y2: number } } | null>(null);
  const cardRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (open) setStep(0);
  }, [open]);

  useEffect(() => {
    if (open) cardRef.current?.focus();
  }, [open]);

  useEffect(() => {
    if (!open) return;
    const onKey = (event: KeyboardEvent) => {
      if (event.key === "Escape") onClose();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [open, onClose]);

  useLayoutEffect(() => {
    if (!open) return;
    function place() {
      const active = STEPS[step];
      const target = document.querySelector(active.target) as HTMLElement | null;
      const card = cardRef.current;
      if (!card) return;
      const vw = window.innerWidth;
      const vh = window.innerHeight;
      const width = Math.min(344, vw - 32);
      const height = card.offsetHeight || 220;
      if (!target) {
        setLayout({ left: (vw - width) / 2, top: Math.max(16, vh - height - 24), line: { x1: 0, y1: 0, x2: 0, y2: 0 } });
        return;
      }
      const rect = target.getBoundingClientRect();
      const targetX = clamp(rect.left + rect.width / 2, 12, vw - 12);
      const targetY = clamp(rect.top + rect.height / 2, 12, vh - 12);
      let left = (vw - width) / 2;
      let top = 16;
      if (active.placement === "bottom") {
        left = clamp(rect.left + rect.width / 2 - width / 2, 16, vw - width - 16);
        top = rect.bottom + 16;
        if (top + height > vh - 16) top = rect.top - height - 16;
      } else if (active.placement === "top") {
        left = clamp(rect.left + rect.width / 2 - width / 2, 16, vw - width - 16);
        top = rect.top - height - 16;
      } else if (active.placement === "right") {
        left = rect.right + 16;
        top = clamp(rect.top + rect.height / 2 - height / 2, 16, vh - height - 16);
      } else if (active.placement === "left") {
        left = rect.left - width - 16;
        top = clamp(rect.top + rect.height / 2 - height / 2, 16, vh - height - 16);
      } else {
        left = (vw - width) / 2;
        top = clamp(vh / 2 - height / 2, 16, vh - height - 16);
      }
      left = clamp(left, 12, vw - width - 12);
      top = clamp(top, 12, vh - height - 12);
      setLayout({
        left,
        top,
        line: { x1: left + width / 2, y1: top + height / 2, x2: targetX, y2: targetY },
      });
    }
    place();
    window.addEventListener("resize", place);
    window.addEventListener("scroll", place, true);
    const timer = window.setTimeout(place, 120);
    return () => {
      window.removeEventListener("resize", place);
      window.removeEventListener("scroll", place, true);
      window.clearTimeout(timer);
    };
  }, [open, step]);

  if (!open) return null;
  const active = STEPS[step];
  const last = step === STEPS.length - 1;

  return (
    <div className="fixed inset-0 z-[70] pointer-events-none" aria-live="polite">
      <div className="pointer-events-auto absolute inset-0 bg-[color:var(--site-fg)]/5" aria-hidden="true" />
      {layout ? (
        <svg className="absolute inset-0 size-full" aria-hidden="true">
          <line
            x1={layout.line.x1}
            y1={layout.line.y1}
            x2={layout.line.x2}
            y2={layout.line.y2}
            stroke="var(--site-accent)"
            strokeWidth="1.5"
            strokeDasharray="5 5"
            opacity="0.7"
          />
          <circle cx={layout.line.x2} cy={layout.line.y2} r="5" fill="var(--site-accent)" opacity="0.9" />
        </svg>
      ) : null}
      <div
        ref={cardRef}
        role="dialog"
        aria-modal="true"
        aria-label="评委指引"
        tabIndex={-1}
        className="pointer-events-auto fixed w-[344px] max-w-[calc(100vw-32px)] rounded-2xl border border-[color:var(--site-border)] bg-[color:var(--site-surface)] p-4 shadow-[0_18px_48px_rgba(15,23,42,0.16)] outline-none"
        style={{ left: layout?.left ?? 16, top: layout?.top ?? 16 }}
      >
        <div className="mb-2 flex items-center gap-2">
          <span className="inline-flex size-6 items-center justify-center rounded-full bg-[color:var(--site-accent-soft)] text-[color:var(--site-accent)]">
            <Compass className="size-3.5" />
          </span>
          <span className="text-[10px] font-medium text-muted-foreground">评委指引 {step + 1} / {STEPS.length}</span>
          <button
            type="button"
            onClick={onClose}
            aria-label="关闭评委指引"
            className="ml-auto rounded-md p-1 text-muted-foreground hover:bg-[color:var(--site-accent-soft)] hover:text-[color:var(--site-fg)]"
          >
            <X className="size-3.5" />
          </button>
        </div>

        <div className="mb-3 flex gap-1" aria-hidden="true">
          {STEPS.map((item, index) => (
            <span
              key={item.title}
              className={`h-0.5 flex-1 rounded-full ${index <= step ? "bg-[color:var(--site-accent)]" : "bg-[color:var(--site-border)]"}`}
            />
          ))}
        </div>

        <div className="text-[15px] font-semibold">{active.title}</div>
        <p className="mt-1.5 text-[11.5px] leading-relaxed text-muted-foreground">{active.body}</p>

        <div className="mt-4 flex items-center gap-2">
          <button
            type="button"
            className="text-[11px] text-muted-foreground hover:text-[color:var(--site-fg)]"
            onClick={onClose}
          >
            跳过
          </button>
          <div className="ml-auto flex items-center gap-1.5">
            <Button
              size="sm"
              variant="outline"
              disabled={step === 0}
              onClick={() => setStep((value) => Math.max(0, value - 1))}
            >
              <ChevronLeft className="size-3.5" />
              上一步
            </Button>
            <Button
              size="sm"
              onClick={() => {
                if (last) {
                  onClose();
                  return;
                }
                setStep((value) => Math.min(STEPS.length - 1, value + 1));
              }}
            >
              {last ? "开始体验" : "下一步"}
              {last ? null : <ChevronRight className="size-3.5" />}
            </Button>
          </div>
        </div>
      </div>
    </div>
  );
}
