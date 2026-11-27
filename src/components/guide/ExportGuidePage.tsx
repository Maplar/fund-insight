import { useNavigate } from "react-router-dom";
import { ArrowLeft } from "lucide-react";
import { Button } from "@/components/ui/button";

const GUIDES = [
  {
    name: "招商银行 App",
    steps: [
      "打开「招商银行」App，进入「基金」或「我的持仓」。",
      "找到「交易查询 / 历史交易」，选择需要导出的时间范围。",
      "导出或截图时保留：交易日期、基金代码/名称、买入或卖出金额、确认日期。",
    ],
  },
  {
    name: "支付宝 · 基金",
    steps: [
      "打开支付宝「理财 → 基金 → 我的持仓」。",
      "进入单只基金，选择「交易记录」，按时间筛选。",
      "导出明细或截图；若只有截图，请确保交易日期、金额和基金名称清晰可见。",
    ],
  },
  {
    name: "天天基金",
    steps: [
      "登录天天基金，进入「我的基金 → 交易查询」。",
      "选择日期区间，导出 Excel；或在明细页保存截图。",
      "导入前核对基金代码与金额，重复记录会先进入预检，不会直接写入。",
    ],
  },
];

export function ExportGuidePage() {
  const navigate = useNavigate();
  return (
    <div className="mx-auto max-w-[900px] px-4 py-6">
      <button type="button" className="mb-3 inline-flex items-center gap-1 text-[11px] text-pine hover:underline" onClick={() => navigate(-1)}>
        <ArrowLeft className="size-3.5" />
        返回
      </button>
      <header className="statement-frame px-5 py-5">
        <h1 className="serif text-[22px] font-semibold">各平台导出流水指引</h1>
        <p className="mt-2 max-w-[75ch] text-[12px] leading-relaxed text-muted-foreground">
          这是静态说明页，不连接银行、支付宝或天天基金，也不收集账号信息。优先导出 Excel/CSV；只有截图时，请保留交易日期、金额、基金代码/名称和确认日期。
        </p>
      </header>
      <div className="mt-3 grid gap-2 sm:grid-cols-3">
        {GUIDES.map((guide) => (
          <section key={guide.name} className="border border-rule bg-[color:var(--sheet)] px-3 py-3">
            <h2 className="serif text-[15px] font-semibold">{guide.name}</h2>
            <ol className="mt-2 grid gap-2 text-[11px] leading-relaxed text-muted-foreground">
              {guide.steps.map((step, index) => (
                <li key={step}>
                  <span className="mono mr-1 text-pine">{String(index + 1).padStart(2, "0")}</span>
                  {step}
                </li>
              ))}
            </ol>
          </section>
        ))}
      </div>
      <section className="mt-3 border border-rule bg-[color:var(--paper)]/60 px-4 py-3 text-[11px] leading-relaxed text-muted-foreground">
        <div className="font-medium text-ink">导入前检查</div>
        <p className="mt-1">
          一份文件可以包含多只基金；系统会先预检、分账，再由你确认是否写入。截图识别在本机浏览器完成，图片不上传。
        </p>
        <div className="mt-3 flex flex-wrap gap-2">
          <Button className="rounded-none" onClick={() => navigate("/")}>
            回到明账
          </Button>
          <Button variant="outline" className="rounded-none" onClick={() => navigate("/demo/sim")}>
            先看合成长期示例
          </Button>
        </div>
      </section>
      <p className="mt-3 text-[9.5px] leading-relaxed text-muted-foreground">
        免责声明：本页只说明如何导出自己的流水，不提供买入、卖出、加仓、减仓或停止投入的建议，不预测走势，不推荐标的。
      </p>
    </div>
  );
}
