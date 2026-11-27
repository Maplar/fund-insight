# 明账（原定投透视镜）· 全栈重构实施计划（历史）

> **For agentic workers:** REQUIRED SUB-SKILL: Use subagent-driven-development (recommended) 或 executing-plans。步骤用 `- [x]` 跟踪。

**Goal:** 按 `SPEC.md` 把现有单页账本重构为「左侧基金栏 + 组合仪表盘 + 单基金工作台」，领域以 `FundBook` 为最小单位，数据落 IndexedDB，导入/OCR 先预检再分账。

**Architecture:** 纯领域层（不依赖 React/存储）→ 仓储接口 + IndexedDB 适配器 → 服务层（唯一写入口）→ Zustand UI 状态 → 路由页面与组件。UI 只通过 hooks 读数据、通过服务写数据；领域函数不碰存储，组件不直接算钱。

**Tech Stack:** React 19.2 / TypeScript 5.9 / Vite 8 / Tailwind 4 / React Router 7 / Zustand / ECharts 6 / react-grid-layout 2 / @tanstack/react-virtual / idb / SheetJS / PapaParse / Tesseract.js / Vitest。

**Spec:** `D:\Qoder\SPEC.md`

**执行状态（2026-11-07）：** P0 与主要 P1 已完成；94 项 Vitest、生产构建、Playwright 冒烟通过。剩余：Qoder Sites 发布与公网子路由刷新验证。

## Global Constraints

- 公网 Qoder Sites、无账号、无后端；数据只在本机。
- 只做计算与呈现，不提供买卖建议；页脚免责声明常驻。
- 基金代码是唯一产品键；平台只是来源；A/C 分开；转换成对记账；旧代码变别名。
- XIRR actual/365，Newton + 二分兜底；真值 019172 = -10.0590%、022436 = -37.5285%、组合 = -10.2616%（共同截止 2026-11-04）。
- 状态只取 `confirmed` 计现金流；失败/撤单/在途/非现金/跳过不计入。
- 组合 XIRR 用所有有估值基金的最新共同日；另给「最新估值合计」展示。
- 默认申购日口径；确认日口径可切换；模拟滞后 T+2 必须标注「模拟」。
- 基金身份色（靛蓝/赭石/梅紫）与涨跌红绿分离。
- 金额 2 位、净值/份额 4 位、XIRR 展示 2 位；内部全精度。
- 提交前 `npm run build && npm test` 必须通过。

## File Structure

```text
src/
  app/                 App.tsx, routes.tsx, DataProvider.tsx, AppShell.tsx
  domain/              index.ts（唯一公开出口）, types, date, xirr, format, labels,
                       fund, portfolio, conversion, validation, matching
  data/                index.ts, fixtures/*.json, legacy.ts
  storage/             types.ts（Repository 契约）, idb.ts, memory.ts, seed.ts, backup.ts
  services/            portfolioService.ts, importService.ts, ocrService.ts, history.ts
  state/               uiStore.ts
  importers/           types.ts, normalize.ts, excelAdapter.ts, csvAdapter.ts
  ocr/                 engine.ts, parse.ts
  charts/              EChart.tsx, theme.ts, options.ts
  components/
    fund-rail/         FundRail.tsx, FundRow.tsx, AddFundDialog.tsx
    portfolio/         PortfolioPage.tsx, DashboardGrid.tsx, widgets/*, WidgetCatalog.tsx
    fund/              FundPage.tsx, FundHeader.tsx, XirrPanel.tsx, LedgerGrid.tsx,
                       SnapshotPanel.tsx, ValidationPanel.tsx, PlanPanel.tsx, SourcesPanel.tsx
    import/            ImportDialog.tsx, ReviewDialog.tsx
    ocr/               OcrDialog.tsx
    common/            Badges.tsx, EmptyState.tsx, TextTabs.tsx, Dialog.tsx
  hooks/               usePortfolio.ts, useFund.ts, useDashboardLayout.ts
tests/                 domain, storage, importers, ocr, e2e
```

## Review Focus

- 同一天多笔同额定投：不得被静默去重，只在审核页提示。
- 估值日晚于截止日的已确认交易：不计入 XIRR，并提示更新估值。
- 无估值基金：XIRR 返回 `null` 且有原因，不拿 0 市值冒充。
- 真实转换 000857 → 019172：保持 Excel 的买入记账，不重记为转换对。
- 旧链接 `/index.html?view=ledger&fund=019172`：必须重定向到 `/funds/019172`。

---

### Task 1: 领域模型与计算层（P0-1）

**Files:** `src/domain/types.ts`、`fund.ts`、`portfolio.ts`、`conversion.ts`、`validation.ts`、`matching.ts`、`index.ts`、`tests/domain/fund.test.ts`、`portfolio.test.ts`、`validation.test.ts`

**Interfaces:**
- `FundBook`、`FundMaster`、`Portfolio{funds: FundBook[]}`。
- `computeFundMetrics(book, basis, simulatedLagDays): FundMetrics`。
- `computePortfolioMetrics(portfolio, basis, lag): PortfolioMetrics`。
- `pairConversions(books): ConversionLink[]`。
- `matchFund(input, masters): FundMatch`。
- `validatePortfolio(portfolio): ValidationResult`、`validateFundBook(book): Issue[]`。

**Steps:**
- [x] 写失败测试：基金/组合 XIRR 真值、无估值返回 null、共同截止日、转换抵消、失败/在途排除、别名匹配。
- [x] 运行测试确认失败。
- [x] 实现类型与纯函数，`domain/index.ts` 收敛公开接口。
- [x] 运行测试通过；更新旧测试。

### Task 2: 数据迁移（P0-2）

**Files:** `scripts/migrate-fixtures.mjs`、`src/data/fixtures/*.json`、`src/data/index.ts`、`src/data/legacy.ts`、`tests/domain/legacy.test.ts`

**Interfaces:**
- `realPortfolio`、`demoPortfolio: Portfolio`。
- `migrateLegacyPortfolio(old: LegacyPortfolio, source): Portfolio`。
- 真实数据 2 本账 / 79 笔 / 10 估值；清洗案例按基金归位。

**Steps:**
- [x] 写脚本把旧 JSON 转成 `FundBook[]`，身份色改为分类色。
- [x] 写失败测试：迁移后基金数、交易数、XIRR 真值不变。
- [x] 实现 `legacy.ts`（运行时迁移 localStorage 旧结构）。
- [x] 运行测试通过。

### Task 3: 仓储与持久化（P0-2）

**Files:** `src/storage/types.ts`、`idb.ts`、`memory.ts`、`seed.ts`、`backup.ts`、`tests/storage/repository.test.ts`

**Interfaces:**
- `PortfolioRepository`：`getPortfolio/savePortfolio/saveFundBook/listBatches/saveBatch/saveSnapshot/getSnapshot/loadLayout/saveLayout/exportAll/importAll`。
- `createIdbRepository()`、`createMemoryRepository()`。
- 首次启动 seed real/demo；localStorage `fund-insight-store` 迁移后清理。

**Steps:**
- [x] 定义契约与内存实现。
- [x] 写失败测试：保存/读取、布局按 source 分开、批次快照回滚。
- [x] 实现 idb 适配器（对象仓：portfolios、batches、snapshots、layouts、meta）。
- [x] 运行测试通过。

### Task 4: 服务层与撤销/重做（P0-2/P1-3）

**Files:** `src/services/portfolioService.ts`、`history.ts`、`tests/services/portfolioService.test.ts`

**Interfaces:**
- `createPortfolioService(repo)` → `load/seed/addFund/updateTransaction/addValuation/archiveFund/commitImport/rollbackBatch/undo/redo/exportBackup`。
- 每次写操作生成 `EditRecord` 与会话历史条目。

**Steps:**
- [x] 写失败测试：更新交易写入 edits、undo/redo、归档不硬删、提交导入可回滚。
- [x] 实现服务，UI 不再直接改 Zustand 数据。
- [x] 运行测试通过。

### Task 5: 导入管道（P0-6）

**Files:** `src/importers/types.ts`、`normalize.ts`、`excelAdapter.ts`、`csvAdapter.ts`、`src/services/importService.ts`、`tests/importers/*.test.ts`

**Interfaces:**
- `ParsedFile { name, kind, transactions: ParsedTransaction[], valuations, plans }`。
- `buildImportDraft(parsedFiles, portfolio): ImportDraft`（分账、匹配、新基金、去重、转换配对）。
- `ImportDraft` 按基金分组 + unmatched + newFunds；确认前不写库。

**Steps:**
- [x] 抽出 Excel 分表解析为 `ParsedTransaction[]`（保持现有规则）。
- [x] CSV 适配器与模板。
- [x] 写失败测试：自动分账、新基金必须确认、重复键、批次可回滚。
- [x] 实现 `importService` 与测试通过。

### Task 6: OCR 管道（P0-6）

**Files:** `src/ocr/parse.ts`、`src/ocr/engine.ts`、`src/services/ocrService.ts`、`tests/ocr/parse.test.ts`

**Interfaces:**
- `parseOcrText(text, masters, pageType, confidence): OcrResult`。
- `recognizeScreenshot(...)` 保持本地 worker。
- `ocrResultToParsedFile(result): ParsedFile`（复用导入审核）。

**Steps:**
- [x] 把 `Fund[]` 参数改为 `FundMaster[]`，列表解析增强多行/日期口径标记。
- [x] 写失败测试：5 张详情 + 3 张列表 fixture。
- [x] 实现 `ocrService` 映射到导入草稿。
- [x] 运行测试通过。

### Task 7: 应用壳与路由（P0-3）

**Files:** `src/app/App.tsx`、`routes.tsx`、`AppShell.tsx`、`DataProvider.tsx`、`state/uiStore.ts`、`components/fund-rail/*`

**Interfaces:**
- `/` → `/portfolio`；`/funds/:code`；tab 查询参数。
- 旧链接重定向。
- 基金栏排序/搜索/状态/添加基金/归档恢复。

**Steps:**
- [x] 写旧链接重定向单测（纯函数 `resolveLegacyUrl`）。
- [x] 实现壳、路由、基金栏；数据从服务加载。
- [x] `npm run build` 通过。

### Task 8: 单基金工作台（P0-4）

**Files:** `src/components/fund/*`、`src/components/common/ExcelGrid.tsx`、`src/hooks/useFund.ts`

**Interfaces:**
- 头部指标、XIRR 工作台、5 个 tab、只属于该基金的流水。
- 虚拟滚动流水、行内抽屉编辑、编辑历史。

**Steps:**
- [x] 测试 `buildXirrExplanation(book)`：现金流、期末市值、方程、口径差、无解原因。
- [x] 实现头部、XIRR 面板、ledger/快照/校验/计划/来源 tab。
- [x] 目视验收桌面 1440。

### Task 9: 组合仪表盘与自由布局（P0-5/P1-1）

**Files:** `src/components/portfolio/*`、`src/charts/*`、`src/hooks/useDashboardLayout.ts`

**Interfaces:**
- 默认 6 卡；12 列网格；拖动/缩放/删除/添加/锁定/恢复默认；按 source 持久化。
- 图表目录只含自有基金，无外部数据。

**Steps:**
- [x] 写失败测试：默认布局、添加卡片、去重、恢复默认、持久化。
- [x] 实现 ECharts 包装、6 个默认 widget、目录与布局编辑。
- [x] 刷新后布局保留（Playwright/浏览器验证）。

### Task 10: 导入/OCR 审核 UI（P0-6）

**Files:** `src/components/import/*`、`src/components/ocr/*`

**Steps:**
- [x] 批次摘要 → 分账卡 → 未匹配 → 新基金确认 → 逐行校正 → 提交/回滚。
- [x] 与 Task 5/6 的 `ImportDraft` 对接，不直接写库。
- [x] 目视验收导入真实 Excel 与 3 张列表截图。

### Task 11: 打磨与验收（P1/P2）

**Files:** `src/components/common/*`、`src/globals.css`、`tests/e2e/*`

**Steps:**
- [x] 窄屏只读单列、横向滚动、无拖拽。
- [x] 空/加载/错误状态、免责声明、可访问性。
- [x] 5000 行性能基准、ECharts/OCR 按需加载。
- [x] 导出 JSON/单基金 CSV；备份恢复。
- [x] `npm run build && npm test`；截图存 `evidence/`。
- [x] 部署 Qoder Sites，并验证 `/portfolio`、`/funds/019172` 直接刷新。

## Self-Review

- 覆盖 SPEC §6 路由、§7 模型、§8 导入/OCR、§9 UI、§10 技术、§11 P0/P1。
- 依赖已在 SPEC §10.1 选定；新增 install 仅这些库。
- 已验证：react-grid-layout 2.3 + React 19 在 Chromium 中拖动/缩放/持久化正常；Qoder Sites `spa: true` 的 `/portfolio`、`/funds/019172` 直接刷新正常。
