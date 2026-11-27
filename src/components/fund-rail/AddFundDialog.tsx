import { useState } from "react";
import { useNavigate } from "react-router-dom";
import { toast } from "sonner";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { FUND_COLORS, proposeFundMaster, shortNameFor } from "@/src/domain/matching";
import type { Currency, Platform } from "@/src/domain/types";
import { useAppData } from "@/src/app/AppDataProvider";
import { fundPath } from "@/src/app/ledgerRoutes";
import { useUiStore } from "@/src/state/uiStore";

const PLATFORMS: Platform[] = ["招商银行", "摩根资产管理", "支付宝", "天天基金", "手动"];
const CURRENCIES: Currency[] = ["CNY", "USD", "HKD"];

export function AddFundDialog() {
  const { portfolio, source, readOnly, addFund, setFundStatus } = useAppData();
  const open = useUiStore((state) => state.addFundOpen);
  const setOpen = useUiStore((state) => state.setAddFundOpen);
  const navigate = useNavigate();
  const [code, setCode] = useState("");
  const [name, setName] = useState("");
  const [shortName, setShortName] = useState("");
  const [shareClass, setShareClass] = useState("");
  const [currency, setCurrency] = useState<Currency>("CNY");
  const [platform, setPlatform] = useState<Platform>("手动");
  const [color, setColor] = useState(FUND_COLORS[0]);
  const [saving, setSaving] = useState(false);
  const archived = (portfolio?.funds ?? []).filter((book) => book.fund.status === "archived");

  function reset() {
    setCode("");
    setName("");
    setShortName("");
    setShareClass("");
    setCurrency("CNY");
    setPlatform("手动");
    setColor(FUND_COLORS[0]);
  }

  async function submit() {
    if (readOnly) return;
    const trimmedCode = code.trim();
    if (!trimmedCode) {
      toast.error("请填写基金代码");
      return;
    }
    if (portfolio?.funds.some((book) => book.code === trimmedCode)) {
      toast.error(`基金 ${trimmedCode} 已存在`);
      return;
    }
    setSaving(true);
    try {
      const master = proposeFundMaster(
        {
          code: trimmedCode,
          name: name.trim() || trimmedCode,
          currency,
          platform,
        },
        portfolio?.funds.map((book) => book.fund) ?? [],
      );
      await addFund({
        ...master,
        shortName: shortName.trim() || master.shortName || shortNameFor(name || trimmedCode),
        shareClass: shareClass.trim() || master.shareClass,
        color,
        aliases: [],
      });
      toast.success(`已添加 ${trimmedCode}，再导入或录入流水`);
      setOpen(false);
      reset();
      navigate(fundPath(source, trimmedCode));
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "添加基金失败");
    } finally {
      setSaving(false);
    }
  }

  async function restore(fundCode: string) {
    try {
      await setFundStatus(fundCode, "active");
      toast.success(`已恢复 ${fundCode}`);
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "恢复失败");
    }
  }

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogContent className=" border-rule bg-[color:var(--sheet)] sm:max-w-[520px]">
        <DialogHeader>
          <DialogTitle className="serif text-lg">添加基金</DialogTitle>
          <DialogDescription className="text-xs leading-relaxed">
            基金代码是唯一产品键。A/C 类、人民币/美元要作为不同代码分别建立。
          </DialogDescription>
        </DialogHeader>
        <div className="grid gap-3">
          <div className="grid grid-cols-2 gap-3">
            <div className="grid gap-1.5">
              <Label htmlFor="fund-code">基金代码</Label>
              <Input id="fund-code" value={code} onChange={(event) => setCode(event.target.value)} placeholder="如 019172" className="mono" />
            </div>
            <div className="grid gap-1.5">
              <Label htmlFor="fund-short">栏位短名</Label>
              <Input id="fund-short" value={shortName} onChange={(event) => setShortName(event.target.value)} placeholder="留空自动缩短" className="" />
            </div>
          </div>
          <div className="grid gap-1.5">
            <Label htmlFor="fund-name">基金全称</Label>
            <Input id="fund-name" value={name} onChange={(event) => setName(event.target.value)} placeholder="如 摩根纳斯达克100指数（QDII）人民币A" className="" />
          </div>
          <div className="grid grid-cols-3 gap-3">
            <div className="grid gap-1.5">
              <Label htmlFor="fund-class">份额类别</Label>
              <Input id="fund-class" value={shareClass} onChange={(event) => setShareClass(event.target.value)} placeholder="A / C" className="" />
            </div>
            <div className="grid gap-1.5">
              <Label>币种</Label>
              <select
                value={currency}
                onChange={(event) => setCurrency(event.target.value as Currency)}
                className="h-9 border border-input bg-transparent px-2 text-sm"
              >
                {CURRENCIES.map((item) => (
                  <option key={item} value={item}>
                    {item}
                  </option>
                ))}
              </select>
            </div>
            <div className="grid gap-1.5">
              <Label>来源平台</Label>
              <select
                value={platform}
                onChange={(event) => setPlatform(event.target.value as Platform)}
                className="h-9 border border-input bg-transparent px-2 text-sm"
              >
                {PLATFORMS.map((item) => (
                  <option key={item} value={item}>
                    {item}
                  </option>
                ))}
              </select>
            </div>
          </div>
          <div className="grid gap-1.5">
            <Label>身份色</Label>
            <div className="flex items-center gap-2">
              {FUND_COLORS.map((item) => (
                <button
                  key={item}
                  type="button"
                  className="size-6 border"
                  style={{
                    backgroundColor: item,
                    outline: color === item ? "2px solid var(--ink)" : "none",
                    outlineOffset: 2,
                  }}
                  aria-label={`选择颜色 ${item}`}
                  onClick={() => setColor(item)}
                />
              ))}
              <span className="text-[10px] text-muted-foreground">身份色只用于图例，不表示涨跌</span>
            </div>
          </div>
          <div className="flex justify-end gap-2 pt-1">
            <Button variant="outline" className="" onClick={() => setOpen(false)}>
              取消
            </Button>
            <Button className="" disabled={saving} onClick={submit}>
              {saving ? "添加中…" : "添加基金"}
            </Button>
          </div>

          {archived.length > 0 ? (
            <div className="mt-2 border-t border-rule pt-3">
              <div className="mb-2 text-[11px] text-muted-foreground">归档基金（不删除历史）</div>
              <div className="space-y-1">
                {archived.map((book) => (
                  <div key={book.code} className="flex items-center justify-between gap-2 text-xs">
                    <span className="mono">
                      {book.code} {book.fund.shortName}
                    </span>
                    <Button size="xs" variant="outline" className="" onClick={() => restore(book.code)}>
                      恢复
                    </Button>
                  </div>
                ))}
              </div>
            </div>
          ) : null}
        </div>
      </DialogContent>
    </Dialog>
  );
}
