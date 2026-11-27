# 架构说明：明账 · FundClear

> 对应 `SPEC.md` §10。目标是把「计算」「存储」「导入」「界面」拆开，任何一层替换都不影响其它层。
>
> **2026-11-19 架构重置：** 顶层改为「单一用户大账本 + 比赛演示只读快照」，详见 SPEC §20。本文 `Portfolio` / `FundBook` 的分层仍适用，但旧多源描述以 SPEC §20 为准。

## 1. 依赖方向

```text
components / pages / charts
        │  只读 hooks、只发服务调用
        ▼
hooks + services（PortfolioService / ImportService / analytics）
        │
        ├── domain（纯函数，无 React / 无存储 / 无网络）
        ├── storage（实现 Repository 契约，IndexedDB / 内存）
        ├── importers（File → ParsedFile → ImportDraft）
        └── ocr（图片 → OcrResult → ParsedFile）
```

规则：

- `domain/` 不能 import React、storage、components。
- 组件不直接算钱：金额、XIRR、截止日、校验都调用 `domain`。
- 组件不直接写库：所有写操作走 `PortfolioService`，它负责编辑历史、批次快照和撤销/重做。
- 导入/OCR 只产出 `ImportDraft`，确认后才由 `PortfolioService.commitImport` 写库。

## 2. 模块与公开接口

| 目录 | 职责 | 对外接口 |
| --- | --- | --- |
| `src/domain` | 领域类型、XIRR、现金流、日期口径、校验、基金匹配、转换配对 | `src/domain/index.ts` 统一导出 |
| `src/data` | 真实脱敏 / 合成本地账本、旧数据迁移 | `realPortfolio`、`demoPortfolio`、`migrateLegacyPortfolio` |
| `src/storage` | 持久化契约与实现 | `PortfolioRepository`、`createIdbRepository`、`createMemoryRepository`、`ensureSeeded` |
| `src/services` | 写操作编排、分析结果、导入草稿、OCR 映射 | `PortfolioService`、`buildPortfolioAnalytics`、`buildFundAnalytics`、`buildImportDraft` |
| `src/importers` | Excel / CSV → 中性解析结果 → 审核草稿 | `parseImportFiles`、`buildImportDraft`、`draftToCommitPlan` |
| `src/ocr` | 本地 Tesseract 与字段解析 | `recognizeScreenshot`、`parseOcrText` |
| `src/charts` | ECharts 按需注册与图表 option 纯函数 | `EChart`、`options.ts` |
| `src/components` | 基金栏、组合仪表盘、单基金工作台、导入/OCR 审核 | 只消费 hooks / services |
| `src/app` | 应用壳、路由、数据 Provider | `AppDataProvider`、`AppRoutes` |

## 3. 关键契约

### 3.1 仓储

```ts
interface PortfolioRepository {
  getPortfolio(source): Promise<Portfolio | null>;
  savePortfolio(portfolio): Promise<void>;
  saveFundBook(source, book): Promise<Portfolio>;
  listBatches(source?): Promise<ImportBatch[]>;
  saveBatch(batch): Promise<void>;
  saveSnapshot(record): Promise<void>;
  getSnapshot(id): Promise<SnapshotRecord | null>;
  loadLayout(source): Promise<DashboardLayout | null>;
  saveLayout(layout): Promise<void>;
  exportAll(): Promise<BackupFile>;
  importAll(backup): Promise<void>;
}
```

IndexedDB 对象仓：`portfolios`、`batches`、`snapshots`、`layouts`。对象仓版本从 1 开始，后续 schema 变化必须走 upgrade 迁移，不允许静默清库。

### 3.2 服务

`PortfolioService` 是唯一写入口：

- `updateTransaction` 写入 `EditRecord`（字段、原值、新值、时间、原因）。
- `commitImport` 先保存账本快照，再合并交易/估值，最后记录 `ImportBatch`。
- `rollbackBatch` 只允许回滚最后一批已提交导入，避免覆盖更新的数据。
- `undo/redo` 为会话级历史；刷新后以 IndexedDB 为准，批次回滚仍可追溯。

### 3.3 分析结果

UI 不自行拼装指标，而消费：

```ts
buildPortfolioAnalytics(portfolio, basis): {
  metrics, quality, comparison, chart, monthly, recent, cutoff, valuationTotal, fundByCode
}

buildFundAnalytics(book, basis): {
  metrics, explanation, chart, quality, basisComparison, rollingXirr, transactions, valuations
}
```

### 3.4 导入草稿

```text
ParsedFile[] → buildImportDraft → ImportDraft
  ├─ groups：按基金代码分组（已有基金 / 提议新基金）
  ├─ unmatched：无法匹配的行
  ├─ 重复标记、低置信度、日期/金额问题
  └─ 新基金 confirmed=false，必须显式确认
ImportDraft → validateDraft → draftToCommitPlan → PortfolioService.commitImport
```

Excel、CSV、OCR 共用同一条审核与提交路径，新增来源只需实现 `ParsedFile` 适配器。

## 4. 计算不变量

- 基金代码是唯一产品键；平台只是来源；A/C 分开。
- 只有 `status === "confirmed"` 的现金流参与 XIRR；失败/撤单/在途/非现金/跳过只保留追溯。
- 基金层截止日 = 该基金最新估值日；组合层截止日 = 有估值基金的最新共同日。
- 无估值基金不参与组合 XIRR，也不计入组合市值/净投入合计，并在基金栏标记「待估值」。
- 外币基金不参与组合 XIRR（P0 不做汇率折算），金额按原币保留。
- 转换转入/转出在基金层分别计入；组合层不是外部现金流；转换对由 `pairConversions` 生成。
- 真实账本中 000857 → 019172 保持 Excel 的买入记法，不重记为转换对。
- 日期口径默认申购日；切换确认日时，缺失确认日按 T+2 模拟并显式标注。
- 展示舍入：金额 2 位、净值/份额 4 位、XIRR 2 位；内部保持全精度。

## 5. 扩展指引

- 新增图表：在 `widgets.tsx` 注册 `WidgetDefinition`，option 放到 `charts/options.ts`，布局用 `DEFAULT_ITEMS`/目录添加。
- 新增导入格式：实现 `ParsedFile` 适配器，不要直接构造 `Portfolio`。
- 新增持久化后端：实现 `PortfolioRepository`，替换 `createIdbRepository` 即可，服务与 UI 不变。
- 修改领域规则：先更新 `SPEC.md`，再改 `domain/` 与对应 Vitest。
