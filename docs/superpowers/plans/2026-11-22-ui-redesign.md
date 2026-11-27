# 明账 · FundClear 前端 UI 重设计实现计划

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** 在保留全部路由、领域逻辑与导入/抵消/平台切片规则的前提下，把现有“账本/纸张”界面重构为冷白、单一强调色、混搭极简的现代数据台。

**Architecture:** 先替换全局设计令牌、字体与基础组件外观，再收口侧栏/顶栏骨架，随后逐页套用新系统（组合与纪律、基金页、导入/OCR/手动、报告），最后统一图表主题并做全量回归与截图验收。全部改动位于表现层（`src/globals.css`、`src/app/AppShell.tsx`、`src/components/**`、`src/charts/**`、`components/ui/**`），不改 `src/domain/**`、`src/services/**` 的规则。

**Tech Stack:** React 19、TypeScript、Vite 8、Tailwind CSS 4、shadcn/Radix、ECharts 6、Vitest、Playwright-core；字体使用 `@fontsource/ibm-plex-sans` 本地打包。

**Spec:** `docs/superpowers/specs/2026-11-22-ui-redesign-design.md`

## Global Constraints

- 不改路由、`PortfolioSource`、导入/去重/抵消/平台切片/估值分摊规则。
- 保留所有现有按钮文案、placeholder、`aria-label` 与测试选择器；若确需改文案，必须同步更新对应测试。
- 不新增外部字体/CSS 请求；字体随构建产物本地提供。
- 深色主题保留并通过现有主题开关访问。
- 当前 `D:\Qoder` 不是 git 仓库：每个 Task 的“提交”步骤替换为“构建 + 截图存档”检查点，不执行 git 命令。
- 每个 Task 结束时必须运行：`npx tsc --noEmit`、`npx vitest run`（可先用目标文件）、`npm run build`。

---

### Task 1: 设计令牌、字体与基础排版

**Files:**
- Modify: `fund-insight/package.json`（新增 `@fontsource/ibm-plex-sans`）
- Modify: `fund-insight/src/globals.css`
- Create: `fund-insight/scripts/ui-tokens-check.mjs`
- Test: `fund-insight/scripts/ui-tokens-check.mjs`

**Interfaces:**
- Produces: CSS 变量 `--site-bg`、`--site-surface`、`--site-fg`、`--site-muted`、`--site-accent`、`--site-accent-soft`、`--site-border`、`--site-radius`、`--site-font`；浅色/深色两套值。
- Produces: 基础类 `.app-header`、`.statement-frame`、`.statement-panel`、`.ledger-shell`、`.margin-note` 的新外观（后续任务直接依赖）。

- [ ] **Step 1: 写失败的验证脚本**

Create `fund-insight/scripts/ui-tokens-check.mjs`:

```js
import { createRequire } from "node:module";
const require = createRequire("D:/Qoder/fund-insight/package.json");
const { chromium } = require("playwright-core");

const base = process.env.BASE_URL ?? "http://127.0.0.1:5174";
const browser = await chromium.launch({
  executablePath: "C:/Users/13095/AppData/Local/ms-playwright/chromium-1223/chrome-win64/chrome.exe",
  headless: true,
});
const page = await (await browser.newContext({ viewport: { width: 1440, height: 1000 } })).newPage();
await page.goto(base + "/portfolio", { waitUntil: "networkidle" });
await page.waitForTimeout(500);
const tokens = await page.evaluate(() => {
  const style = getComputedStyle(document.documentElement);
  return {
    bg: style.getPropertyValue("--site-bg").trim(),
    surface: style.getPropertyValue("--site-surface").trim(),
    fg: style.getPropertyValue("--site-fg").trim(),
    accent: style.getPropertyValue("--site-accent").trim(),
    border: style.getPropertyValue("--site-border").trim(),
    radius: style.getPropertyValue("--site-radius").trim(),
    font: style.getPropertyValue("--site-font").trim(),
  };
});
const checks = {
  bg: tokens.bg === "#F7F8F9",
  surface: tokens.surface === "#FFFFFF",
  fg: tokens.fg === "#14161A",
  accent: tokens.accent === "#2563EB",
  border: tokens.border === "#E6E8EB",
  radius: tokens.radius === "12px",
  font: tokens.font.includes("IBM Plex Sans"),
};
console.log(JSON.stringify({ tokens, checks }, null, 2));
if (Object.values(checks).some((value) => !value)) process.exit(1);
await browser.close();
```

- [ ] **Step 2: 运行并确认失败**

```bash
cd /d/Qoder/fund-insight
npx vite --host 127.0.0.1 --port 5174   # 若未启动，后台运行
node scripts/ui-tokens-check.mjs
```
Expected: exit 1，`bg/accent/font/radius` 等不符合新值。

- [ ] **Step 3: 安装并引入本地字体**

```bash
cd /d/Qoder/fund-insight
npm install @fontsource/ibm-plex-sans@^5
```

在 `src/globals.css` 顶部、`@import "tailwindcss";` 之后加入：

```css
@import "@fontsource/ibm-plex-sans/latin-400.css";
@import "@fontsource/ibm-plex-sans/latin-500.css";
@import "@fontsource/ibm-plex-sans/latin-600.css";
```

- [ ] **Step 4: 替换站点令牌与基础排版**

在 `src/globals.css` 的 `:root`/浅色主题块中替换站点变量（保留 `--paper/--ink/--rule/--pine/--sheet` 等旧变量名作为映射，避免大面积改类）：

```css
:root {
  --site-bg: #f7f8f9;
  --site-surface: #ffffff;
  --site-fg: #14161a;
  --site-muted: #6b7280;
  --site-accent: #2563eb;
  --site-accent-soft: #eff4ff;
  --site-border: #e6e8eb;
  --site-border-strong: #d5d9de;
  --site-on-accent: #ffffff;
  --site-font: "IBM Plex Sans", "PingFang SC", "Microsoft YaHei", system-ui, sans-serif;
  --site-serif: var(--site-font);
  --site-mono: "IBM Plex Sans", "PingFang SC", "Microsoft YaHei", system-ui, sans-serif;
  --site-radius: 12px;
  --site-space: 1;
  --site-type: 1;
  --site-motion: 1;

  --paper: #f7f8f9;
  --sheet: #ffffff;
  --ink: #14161a;
  --rule: #e6e8eb;
  --pine: #2563eb;
  --pencil: #6b7280;
  --audit: #b42318;
  --amber: #b54708;
  --gain: #d92d20;
  --loss: #0e9f6e;
}
```

在深色主题块（`[data-theme="dark"]` 或现有深色选择器）替换为：

```css
--site-bg: #0f1115;
--site-surface: #16191f;
--site-fg: #f3f4f6;
--site-muted: #9ca3af;
--site-accent: #3b82f6;
--site-accent-soft: rgba(59, 130, 246, 0.14);
--site-border: #262b33;
--site-border-strong: #343a44;
--site-on-accent: #ffffff;
--paper: #0f1115;
--sheet: #16191f;
--ink: #f3f4f6;
--rule: #262b33;
--pine: #3b82f6;
--pencil: #9ca3af;
--audit: #f04438;
--amber: #f79009;
--gain: #f97066;
--loss: #34d399;
```

替换正文与标题的底部样式：

```css
body {
  background: var(--site-bg);
  color: var(--site-fg);
  font-family: var(--site-font);
  font-variant-numeric: tabular-nums;
  -webkit-font-smoothing: antialiased;
}

h1, h2, h3, .serif {
  font-family: var(--site-font);
  letter-spacing: -0.01em;
}

.statement-frame,
.statement-panel,
.ledger-shell {
  background: var(--site-surface);
  border: 1px solid var(--site-border);
  border-radius: 12px;
  box-shadow: none;
}

.margin-note {
  background: var(--site-surface);
  border: 1px solid var(--site-border);
  border-left-width: 2px;
  border-radius: 8px;
}
```

- [ ] **Step 5: 运行验证**

```bash
node scripts/ui-tokens-check.mjs
```
Expected: exit 0，所有 checks 为 true。

- [ ] **Step 6: 检查点**

```bash
npx tsc --noEmit && npm test && npm run build
```
截图存档（可用于后续对比）：

```bash
node scripts/capture.mjs
```

---

### Task 2: 基础组件外观（Button / Input / Dialog / Badge / 表格）

**Files:**
- Modify: `fund-insight/components/ui/button.tsx`
- Modify: `fund-insight/components/ui/input.tsx`
- Modify: `fund-insight/components/ui/dialog.tsx`
- Modify: `fund-insight/components/ui/drawer.tsx`
- Modify: `fund-insight/src/components/common/Badges.tsx`
- Modify: `fund-insight/src/globals.css`（`.worksheet-table`、`.ledger-head`、`.rail-row`）
- Modify: `fund-insight/scripts/ui-tokens-check.mjs`

**Interfaces:**
- Consumes: Task 1 的 `--site-*` 令牌。
- Produces: 统一 8px 输入/按钮圆角、36px 高度、2px 焦点环；Badge `neutral/platform/accent/warn/danger` 变体。

- [ ] **Step 1: 扩展验证脚本**

在 `scripts/ui-tokens-check.mjs` 的 checks 后追加：

```js
const metrics = await page.evaluate(() => {
  const button = document.querySelector('button[class*="bg-primary"], button[data-slot="button"]');
  const input = document.querySelector('input[type="text"], input:not([type])');
  const dialogTrigger = document.querySelector('button');
  return {
    buttonRadius: button ? getComputedStyle(button).borderRadius : "",
    buttonHeight: button ? getComputedStyle(button).height : "",
    inputRadius: input ? getComputedStyle(input).borderRadius : "",
  };
});
const componentChecks = {
  buttonRadius: metrics.buttonRadius === "8px",
  buttonHeight: ["32px", "36px"].includes(metrics.buttonHeight),
  inputRadius: metrics.inputRadius === "8px",
};
console.log(JSON.stringify({ metrics, componentChecks }, null, 2));
if (Object.values(componentChecks).some((value) => !value)) process.exit(1);
```

- [ ] **Step 2: 运行并确认失败**

`node scripts/ui-tokens-check.mjs` → exit 1（当前按钮/输入多为小圆角或 0）。

- [ ] **Step 3: 统一 Button/Input**

`components/ui/button.tsx` 的 size/变体类改为：

```ts
sm: "h-8 rounded-lg px-3 text-[12px]",
default: "h-9 rounded-lg px-4 text-[13px]",
lg: "h-10 rounded-lg px-5 text-[14px]",
```

主按钮颜色基于 `bg-primary text-primary-foreground hover:bg-primary/90`；焦点统一：

```ts
"focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring/30 focus-visible:ring-offset-1"
```

`components/ui/input.tsx` 输入框类改为：

```ts
"h-9 w-full rounded-lg border border-input bg-transparent px-3 text-[13px] outline-none transition-colors focus-visible:border-ring focus-visible:ring-2 focus-visible:ring-ring/25"
```

- [ ] **Step 4: 统一 Dialog/Drawer/表格/Badge**

`components/ui/dialog.tsx` 内容容器：

```ts
"rounded-2xl border border-border bg-background p-5 shadow-[0_12px_32px_rgba(15,23,42,0.08)]"
```

`components/ui/drawer.tsx` 底部抽屉：`rounded-t-2xl border-border bg-background`，遮罩 `bg-black/40`。

`src/globals.css` 表格：

```css
.worksheet-table { width: 100%; border-collapse: collapse; font-size: 12px; }
.worksheet-table th {
  height: 32px; padding: 0 8px; text-align: left; font-weight: 500;
  color: var(--site-muted); border-bottom: 1px solid var(--site-border);
}
.worksheet-table td { height: 32px; padding: 0 8px; border-bottom: 1px solid var(--site-border); }
.worksheet-table tbody tr:hover { background: var(--site-accent-soft); }
.ledger-head { color: var(--site-muted); background: transparent; }
.rail-row { border-radius: 8px; }
.rail-row[data-active="true"] { background: var(--site-accent-soft); }
```

`Badges.tsx` 增加统一胶囊类（保留原有导出名）：

```tsx
const badgeBase = "inline-flex h-5 items-center rounded-full border px-2 text-[10px] font-medium";
export const neutralBadge = `${badgeBase} border-[color:var(--site-border)] text-muted-foreground`;
export const accentBadge = `${badgeBase} border-transparent bg-[color:var(--site-accent-soft)] text-[color:var(--site-accent)]`;
```

- [ ] **Step 5: 运行验证**

`node scripts/ui-tokens-check.mjs` → exit 0。

- [ ] **Step 6: 检查点**

`npx tsc --noEmit && npm test && npm run build`；截图导入弹窗与流水表。

---

### Task 3: 侧栏与单行顶栏骨架

**Files:**
- Modify: `fund-insight/src/app/AppShell.tsx`
- Modify: `fund-insight/src/components/fund-rail/FundRail.tsx`
- Create: `fund-insight/src/components/common/PageHeader.tsx`
- Create: `fund-insight/src/components/common/StatStrip.tsx`
- Modify: `fund-insight/scripts/ui-tokens-check.mjs`

**Interfaces:**
- Produces: `PageHeader({ title, meta, actions, children? })`；`StatStrip({ items }: { items: { label: string; value: string; hint?: string; tone?: string }[] })`。
- 保留：所有导航按钮文案（纪律/仪表盘/报告/导入/识别）与 `FundRail` 选择器。

- [ ] **Step 1: 扩展验证脚本**

```js
const shell = await page.evaluate(() => {
  const aside = document.querySelector("aside");
  const header = document.querySelector(".app-header");
  return {
    asideWidth: aside ? Math.round(aside.getBoundingClientRect().width) : 0,
    headerHeight: header ? Math.round(header.getBoundingClientRect().height) : 0,
  };
});
const shellChecks = { asideWidth: shell.asideWidth === 248, headerHeight: shell.headerHeight === 56 };
console.log(JSON.stringify({ shell, shellChecks }, null, 2));
if (Object.values(shellChecks).some((value) => !value)) process.exit(1);
```

- [ ] **Step 2: 运行并确认失败**

`node scripts/ui-tokens-check.mjs` → exit 1（当前侧栏 300px、顶栏高度不是 56）。

- [ ] **Step 3: 创建 PageHeader 与 StatStrip**

`src/components/common/PageHeader.tsx`：

```tsx
import type { ReactNode } from "react";

export function PageHeader({
  title,
  meta,
  actions,
}: {
  title: ReactNode;
  meta?: ReactNode;
  actions?: ReactNode;
}) {
  return (
    <div className="mb-4 flex flex-wrap items-end justify-between gap-3 border-b border-[color:var(--site-border)] pb-3">
      <div className="min-w-0">
        <h1 className="text-[22px] font-semibold tracking-tight text-ink">{title}</h1>
        {meta ? <div className="mt-1 text-[11px] text-muted-foreground">{meta}</div> : null}
      </div>
      {actions ? <div className="flex flex-wrap items-center gap-2">{actions}</div> : null}
    </div>
  );
}
```

`src/components/common/StatStrip.tsx`：

```tsx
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
```

在 `src/globals.css` 末尾补充桌面列数：

```css
@media (min-width: 1024px) {
  [data-stat-strip] {
    grid-template-columns: var(--stat-cols);
  }
}
```

- [ ] **Step 4: 收窄侧栏与单行顶栏**

`AppShell.tsx`：

```tsx
<aside className="hidden w-[248px] shrink-0 border-r border-[color:var(--site-border)] bg-[color:var(--site-surface)] lg:block">
```
```tsx
<header className="app-header sticky top-0 z-30 flex h-14 items-center gap-4 border-b border-[color:var(--site-border)] bg-[color:var(--site-bg)]/95 px-4 backdrop-blur">
```
把导航改为分段胶囊（保留文案与按钮角色）：

```tsx
<div className="flex items-center gap-1 rounded-full border border-[color:var(--site-border)] bg-[color:var(--site-surface)] p-0.5">
  {/* 现有三个导航按钮：纪律 / 仪表盘 / 报告，激活态 bg-[color:var(--site-accent-soft)] text-[color:var(--site-accent)] */}
</div>
```
主操作「导入」使用默认 primary Button，识别保持 outline。

`FundRail.tsx`：品牌区去掉衬线类，改为 `text-[15px] font-semibold`；搜索与基金行沿用 Task 2 的 `.rail-row` 样式；基金行高度 36px，平台标签用 `neutralBadge`。

- [ ] **Step 5: 运行验证与主流程**

```bash
node scripts/ui-tokens-check.mjs
node scripts/e2e-smoke-r2.mjs
```
Expected: tokens 检查 exit 0；E2E 11 段通过。

- [ ] **Step 6: 检查点**

`npx tsc --noEmit && npm test && npm run build`；截图组合页与基金页。

---

### Task 4: 组合 / 纪律页

**Files:**
- Modify: `fund-insight/src/components/portfolio/PortfolioPage.tsx`
- Modify: `fund-insight/src/components/portfolio/widgets.tsx`
- Modify: `fund-insight/src/components/portfolio/DashboardGrid.tsx`
- Modify: `fund-insight/src/components/discipline/DisciplinePage.tsx`
- Modify: `fund-insight/src/components/common/EmptyState.tsx`
- Modify: `fund-insight/src/components/common/TextTabs.tsx`

**Interfaces:**
- Consumes: `PageHeader`、`StatStrip`、`neutralBadge`。
- Produces: 组合页与纪律页的无框页头 + 数值条 + 轻边框组件。

- [ ] **Step 1: 写页级验证**

扩展 `scripts/ui-tokens-check.mjs`：

```js
await page.goto(base + "/portfolio", { waitUntil: "networkidle" });
await page.waitForTimeout(500);
const portfolio = await page.evaluate(() => ({
  overflow: document.documentElement.scrollWidth > document.documentElement.clientWidth + 1,
  statCount: document.querySelectorAll("[data-stat-strip] > div").length,
}));
const portfolioChecks = { noOverflow: !portfolio.overflow, stats: portfolio.statCount >= 4 };
console.log(JSON.stringify({ portfolio, portfolioChecks }, null, 2));
if (Object.values(portfolioChecks).some((value) => !value)) process.exit(1);
```

在 `PortfolioPage` 的指标条容器上加 `data-stat-strip`（`StatStrip` 根节点已包含）。

- [ ] **Step 2: 运行并确认失败**

`node scripts/ui-tokens-check.mjs` → exit 1（无 `data-stat-strip`）。

- [ ] **Step 3: 替换页头与指标条**

`PortfolioPage.tsx`：用 `PageHeader` 替换现有 `header.statement-frame`；指标改用 `StatStrip`，保留全部原字段与文案：

```tsx
<PageHeader
  title="组合总览"
  meta={`${analytics.portfolio.funds.filter(hasOpenPosition).length} 只基金 · 共同截止 ${formatDate(analytics.cutoff)}`}
  actions={actions}
/>
<StatStrip
  columns={5}
  items={[
    { label: "总市值", value: formatCurrency(metrics.totalMarketValue) },
    { label: "净投入", value: formatCurrency(metrics.totalNetInvested), hint: "买入 − 卖出" },
    { label: "XIRR", value: formatPercent(metrics.xirr), tone: signClass(metrics.xirr) },
    { label: "累计收益", value: formatSignedCurrency(metrics.totalPnl), tone: signClass(metrics.totalPnl) },
    { label: "数据质量", value: `${analytics.quality.score} 分` },
  ]}
/>
```
外层容器加 `data-stat-strip`（`StatStrip` 根节点已包含，无需重复）。

`widgets.tsx`：仪表盘组件外层统一 `border border-[color:var(--site-border)] bg-[color:var(--site-surface)] rounded-xl`，去掉阴影与纸张色；标题字号 12px/600；图例字号 10px。

`DisciplinePage.tsx`：标题用 `PageHeader`；顶部指标用 `StatStrip`；月历/列表保留结构与文案。

`EmptyState.tsx`：去掉大边框，使用：

```tsx
<div className="mx-auto flex max-w-[520px] flex-col items-center gap-2 px-4 py-10 text-center">
  <div className="text-[13px] font-semibold text-ink">{title}</div>
  <p className="text-[11.5px] leading-relaxed text-muted-foreground">{description}</p>
  {action}
</div>
```

- [ ] **Step 4: 验证**

```bash
node scripts/ui-tokens-check.mjs
node scripts/e2e-smoke-r2.mjs
```
Expected: exit 0；E2E 11 段通过。

- [ ] **Step 5: 检查点**

`npx tsc --noEmit && npm test && npm run build`；截图 `/portfolio`、`/`（纪律）。

---

### Task 5: 基金页

**Files:**
- Modify: `fund-insight/src/components/fund/FundPage.tsx`
- Modify: `fund-insight/src/components/fund/FundCharts.tsx`
- Modify: `fund-insight/src/components/fund/LedgerGrid.tsx`
- Modify: `fund-insight/src/components/fund/SnapshotPanel.tsx`
- Modify: `fund-insight/src/components/fund/SourcesPanel.tsx`
- Modify: `fund-insight/src/components/fund/RhythmPanel.tsx`
- Modify: `fund-insight/src/components/fund/XirrPanel.tsx`
- Modify: `fund-insight/src/components/common/Badges.tsx`（如需平台/抵消胶囊）

**Interfaces:**
- Consumes: `PageHeader`、`StatStrip`、Task 2 的表格与胶囊样式。
- Produces: 无框摘要 + 发丝线工作台/图表/流水；保留平台切片与“整只基金估值”入口。

- [ ] **Step 1: 写页级验证**

```js
await page.goto(base + "/demo/real/funds/019172", { waitUntil: "networkidle" });
await page.waitForTimeout(600);
const fund = await page.evaluate(() => ({
  headerBorder: getComputedStyle(document.querySelector("[data-fund-header]") ?? document.body).borderTopWidth,
  stats: document.querySelectorAll("[data-stat-strip] > div").length,
  tabs: document.querySelectorAll(".text-tab").length,
}));
const fundChecks = { noFrameBorder: fund.headerBorder === "0px", stats: fund.stats >= 7, tabs: fund.tabs >= 5 };
console.log(JSON.stringify({ fund, fundChecks }, null, 2));
if (Object.values(fundChecks).some((value) => !value)) process.exit(1);
```

- [ ] **Step 2: 运行并确认失败**

`node scripts/ui-tokens-check.mjs` → exit 1（`statement-frame` 仍有边框、无 7 项 `data-stat-strip`）。

- [ ] **Step 3: 摘要区无框 + 指标条**

`FundPage.tsx`：移除 `header` 的 `statement-frame` 类，改为：

```tsx
<header data-fund-header className="mb-4 border-b border-[color:var(--site-border)] pb-3">
```
将现有 7 个 `Stat` 替换为：

```tsx
<StatStrip
  columns={7}
  items={[
    { label: "XIRR", value: formatPercent(metrics.xirr), hint: maturity.label, tone: signClass(metrics.xirr) },
    { label: "市值", value: metrics.hasValuation ? formatCurrency(metrics.marketValue) : "待估值" },
    { label: "净投入", value: formatCurrency(metrics.netInvested) },
    { label: "累计收益", value: metrics.hasValuation ? formatSignedCurrency(metrics.pnl) : "待估值", tone: signClass(metrics.pnl) },
    { label: "确认份额", value: formatShares(metrics.shares) },
    { label: "单位成本", value: metrics.unitCost ? metrics.unitCost.toFixed(4) : "—" },
    { label: "最大回撤", value: metrics.maxDrawdown === null ? "—" : formatPercent(metrics.maxDrawdown) },
  ]}
/>
```
页签改为 `TextTabs` 现有的下划线样式：容器 `border-b border-[color:var(--site-border)]`，激活项 `text-ink border-b-2 border-[color:var(--site-accent)]`，未激活 `text-muted-foreground`。

- [ ] **Step 4: 容器与流水**

`XirrPanel`、`FundCharts`、`LedgerGrid` 外层统一：

```tsx
className="rounded-xl border border-[color:var(--site-border)] bg-[color:var(--site-surface)]"
```
流水：行高 32px（Task 2 已设），平台/已抵消使用 `neutralBadge`；金额/份额列加 `tabular-nums`（全局已设）。

`SnapshotPanel`：锁定提示保留，用 11px 中性文字；估值表沿用 `.worksheet-table`。

`SourcesPanel`：平台类型下拉使用统一 Input/Select 高度 28px；批次表沿用新表格样式。

`RhythmPanel`：节奏卡片去掉纸张底，改用 surface + hairline；保留所有文案与判定。

- [ ] **Step 5: 验证**

```bash
node scripts/ui-tokens-check.mjs
node scripts/e2e-smoke-r2.mjs
node scripts/e2-pdf-check.mjs
```
Expected: tokens exit 0；E2E 通过；PDF 审核可打开（79 行）。

- [ ] **Step 6: 检查点**

`npx tsc --noEmit && npm test && npm run build`；截图基金页（019172 与 022436）。

---

### Task 6: 导入审核 / OCR / 手动录入 / 交易抽屉

**Files:**
- Modify: `fund-insight/src/components/import/ReviewDialog.tsx`
- Modify: `fund-insight/src/components/import/ImportDialog.tsx`
- Modify: `fund-insight/src/components/manual/ManualEntryDialog.tsx`
- Modify: `fund-insight/src/components/ocr/OcrDialog.tsx`
- Modify: `fund-insight/src/components/fund/TransactionSheet.tsx`
- Modify: `fund-insight/src/components/import/ColumnMarkingDialog.tsx`

**Interfaces:**
- Consumes: Task 2 的 Dialog/Input/Button/表格样式、`neutralBadge`。
- Produces: 1080px 审核弹窗、胶囊统计条、发丝线分组、固定底部操作区；保留所有文案与“一键确认新基金”。

- [ ] **Step 1: 写验证**

```js
await page.goto(base + "/portfolio", { waitUntil: "networkidle" });
await page.getByRole("banner").getByRole("button", { name: "导入" }).click();
await page.locator('input[type="file"][accept*=".pdf"]').setInputFiles(["D:/下载/Checksheet (2).pdf"]);
await page.getByRole("heading", { name: "导入审核" }).waitFor({ timeout: 60000 });
const dialog = page.getByRole("dialog").last();
const review = await dialog.evaluate((node) => ({
  width: Math.round(node.getBoundingClientRect().width),
  radius: getComputedStyle(node).borderRadius,
}));
const reviewChecks = { width: review.width >= 1000, radius: review.radius === "16px" };
console.log(JSON.stringify({ review, reviewChecks }, null, 2));
if (Object.values(reviewChecks).some((value) => !value)) process.exit(1);
```

- [ ] **Step 2: 运行并确认失败**

`node scripts/ui-tokens-check.mjs` → exit 1（当前弹窗宽度/圆角不符）。

- [ ] **Step 3: 审核弹窗**

`ReviewDialog.tsx`：`DialogContent` 改为：

```tsx
className="flex max-h-[92dvh] min-h-0 flex-col overflow-hidden rounded-2xl border border-[color:var(--site-border)] bg-[color:var(--site-surface)] p-0 sm:max-w-[1080px]"
```
统计网格改为 8 个胶囊：`rounded-full border border-[color:var(--site-border)] px-3 py-1 text-[11px]`；数字 13px/600。
基金分组：`border-t border-[color:var(--site-border)]`，组头 36px；行保持 32px。
底部：`sticky bottom-0 border-t ... bg-[color:var(--site-surface)] px-4 py-3`。
保留「一键确认新基金」按钮与所有文案。

- [ ] **Step 4: 其他弹层**

`ImportDialog`、`ManualEntryDialog`、`OcrDialog`：内容容器统一 `rounded-2xl`；输入 36px；主按钮 primary；OCR 进度条用 accent；说明文字 11px muted。
`TransactionSheet`：抽屉白面 + 顶部 16px 圆角；字段网格间距 12px；保存按钮 primary 36px。

- [ ] **Step 5: 验证**

```bash
node scripts/ui-tokens-check.mjs
node scripts/e2-pdf-check.mjs
node scripts/e2e-manual-r3.mjs
node scripts/e3-mobile-check.mjs
```
Expected: 全部通过；390px 审核页无溢出。

- [ ] **Step 6: 检查点**

`npx tsc --noEmit && npm test && npm run build`；截图审核页、手动录入、OCR、交易抽屉。

---

### Task 7: 报告页与图表主题

**Files:**
- Modify: `fund-insight/src/charts/theme.ts`
- Modify: `fund-insight/src/charts/options.ts`
- Modify: `fund-insight/src/components/report/ReportPage.tsx`

**Interfaces:**
- Consumes: `--site-*` 颜色；现有 `endLabelFor` 与图表数据结构。
- Produces: 新图表色板、网格/轴/tooltip 样式；报告页使用 `PageHeader`/`StatStrip`。

- [ ] **Step 1: 写验证**

扩展脚本：打开 `/report`（用户页或 demo），断言图表容器背景透明、页面无横向溢出；390px 下 `scrollWidth <= clientWidth + 1`。

```js
await page.goto(base + "/demo/sim/report", { waitUntil: "networkidle" });
await page.waitForTimeout(600);
const report = await page.evaluate(() => {
  const canvas = document.querySelector("canvas");
  return {
    overflow: document.documentElement.scrollWidth > document.documentElement.clientWidth + 1,
    hasCanvas: Boolean(canvas),
  };
});
const reportChecks = { noOverflow: !report.overflow, chart: report.hasCanvas };
console.log(JSON.stringify({ report, reportChecks }, null, 2));
if (Object.values(reportChecks).some((value) => !value)) process.exit(1);
```

- [ ] **Step 2: 运行并确认失败**

`node scripts/ui-tokens-check.mjs` → exit 1（报告页路由或 canvas 检查不满足）。

- [ ] **Step 3: 图表主题**

`charts/theme.ts`：

```ts
const LIGHT: ChartPalette = {
  ink: "#14161A",
  sheet: "#FFFFFF",
  rule: "#EEF0F2",
  muted: "#6B7280",
  pine: "#2563EB",
  audit: "#D92D20",
  pencil: "#6B7280",
  gain: "#D92D20",
  loss: "#0E9F6E",
  amber: "#B54708",
  fundA: "#2563EB",
  fundB: "#6B7280",
  fundC: "#0E9F6E",
};
```
深色对应 Task 1 的深色值；`baseOption()` 的 `grid` 右侧留白保持 58–64，tooltip `borderRadius: 12`、`boxShadow: 0 12px 32px rgba(15,23,42,.08)`；轴标签字号 9.5–10。

- [ ] **Step 4: 报告页**

`ReportPage.tsx`：用 `PageHeader` 替换页头；区间指标用 `StatStrip`；表格沿用 `.worksheet-table`；图表卡片用 hairline 容器；所有文案与区间逻辑不变。

- [ ] **Step 5: 验证 + 390px**

```bash
node scripts/ui-tokens-check.mjs
BASE_URL=http://127.0.0.1:5174 node scripts/e3-mobile-check.mjs
```
Expected: tokens exit 0；三档窄屏无溢出。

- [ ] **Step 6: 检查点**

`npx tsc --noEmit && npm test && npm run build`；截图报告页桌面与 390px。

---

### Task 8: 深色主题、全量回归与验收证据

**Files:**
- Modify: `fund-insight/scripts/ui-tokens-check.mjs`（深色断言）
- Create: `fund-insight/scripts/ui-redesign-capture.mjs`
- Update: `docs/test-report.md`（新增 UI 重设计验收小节）
- Evidence: `evidence/screenshots/20261122-ui-redesign/`

**Interfaces:**
- Consumes: Task 1–7 的全部页面与令牌。
- Produces: 可发布的验收记录与截图。

- [ ] **Step 1: 深色断言**

在脚本中切换主题（点击主题按钮或设置 `document.documentElement.dataset.theme = "dark"`）后断言：

```js
const dark = await page.evaluate(() => {
  document.documentElement.dataset.theme = "dark";
  const style = getComputedStyle(document.documentElement);
  return { bg: style.getPropertyValue("--site-bg").trim(), fg: style.getPropertyValue("--site-fg").trim() };
});
if (dark.bg !== "#0F1115" || dark.fg !== "#F3F4F6") process.exit(1);
```

- [ ] **Step 2: 写截图脚本**

`scripts/ui-redesign-capture.mjs`：使用 Playwright 打开以下页面并保存 1440 截图：
`/`（纪律）、`/portfolio`、`/demo/sim`、`/demo/real/funds/019172`、`/demo/sim/report`；再开 390×844 截 `/portfolio` 与基金页；另导入真实 PDF 打开审核页并截图。
每页记录 console/pageerror 数量，写入 `evidence/screenshots/20261122-ui-redesign/ui-check.json`。

- [ ] **Step 3: 全量回归**

```bash
cd /d/Qoder/fund-insight
npx tsc --noEmit
npm test -- --run
npm run build
node scripts/e2e-smoke-r2.mjs
node scripts/e2e-manual-r3.mjs
node scripts/e3-mobile-check.mjs
node scripts/e2-pdf-check.mjs
node scripts/ui-tokens-check.mjs
node scripts/ui-redesign-capture.mjs
```
Expected: 全部 exit 0；451 项测试通过；截图无 console 错误。

- [ ] **Step 4: 文档与验收**

在 `docs/test-report.md` 新增“UI 重设计（本地验收）”小节，列出：
- 规格路径、测试计数、构建耗时
- 截图目录与关键页面
- 对比度/焦点/触控抽检结论
- 边界：未发布、演示快照只读、无外部字体请求

- [ ] **Step 5: 检查点**

确认 `dist` 无新增外部 URL 引用（`grep -r "fonts.googleapis\|fonts.gstatic" dist` 无结果），产物中有 IBM Plex Sans woff2。构建通过后等待用户确认是否发布。
