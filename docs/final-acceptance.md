# 明账 · FundClear · 最终验收与架构交付

- 赛道：2026 Qoder 高校创造力大赛 · LifeHack（单人）
- 项目：明账 · FundClear（原名：定投透视镜 / Fund Insight）
- 公网：<https://fund-insight-d8gdwshgeur.qoder.website>
- 历史验收日期：2026-11-19；当前状态复核：2026-11-22。
- 历史验收范围：旧 SPEC 的 P0（单一用户大账本、比赛演示只读快照、导入/OCR/手动录入、公网发布）。
- **本轮 SPEC v2.0 的 P0 已放行（2026-11-22 02:52，用户报告）**：P0-BACKUP-01 与 R4 文案已完成本地验证、独立复审并部署至现有站点；公网桌面专项 17/17 通过；手机真机在 Redmi 12 5G + QQ 内置浏览器完成并留 10 张原图。**P1-B1–B5 必做层与 E1 列标记、E2 PDF 文本层与 E3 移动导入已完成本地实现，未发布；PDF 仅验证两份摩根样本。**
- P1 范围以 SPEC v2.0 §15 为准。B1 的 360 项测试、B2 的 379 项、B3 的 384 项、B4 的 398 项、B5 的 403 项、E1–E3 的 421 项测试与构建、E2E、期间报告/演示/列标记/PDF/移动导入证据见 [测试报告 §0.2–§0.10](test-report.md) 及对应证据目录；不得把本地 B1–B5/E1 当作已上线版本。

---

## 1. 结论

**2026-11-22 复核结论：P0-BACKUP-01 与 R4 文案本轮已部署，桌面与手机真机验收通过，本轮 P0 已放行（2026-11-22 02:52，用户报告）。** 已部署版用户 JSON v2 仅含 `portfolios.user`、user 批次与布局；本地自动验证、备份独立复审与前次真实终端补证已完成。用户单独授权后，Sites action `a453a6a5-87fe-45ad-ad15-771394713ea9`、publishOperationId `01a1ff59-fa04-7b76-a9b2-9b1573977b52` 已由 `get_publish_status` 确认 `published=true` / `succeeded` / `committed=true`。现有地址、public 权限不变，backend disabled、Functions 为空；`project.updated_at=2026-11-21T18:24:09.471774Z`（北京时间 11-22 02:24:09）仅为后台更新时间，不是精确发布完成时间。

本轮 preflight：`npm test` 27 文件 / 336 项通过、7.80s；build 通过，Vite 阶段 2.12s（非 npm 全过程），两条命令 exit 0，保留 chunk >500 kB 警告。269 文件备份哈希通过，上传前 32 个 dist 文件一致；02:26 线上 index/FundPage/PortfolioPage 脚本均 HTTP 200，SHA256 与构建一致。源代码未变，本轮未重跑本地 E2E。证据见[发布记录](../evidence/final-acceptance/P0-release-20261122-0220/release-record.json)、[线上产物比对](../evidence/final-acceptance/P0-release-20261122-0220/public-asset-check.json)及[测试报告 §0](test-report.md)。**公网桌面专项 17/17 通过；手机真机验收通过；P0 已放行；P1-B1–B5 必做层与 E1 已完成本地实现、未发布。** 三轮桌面专项使用独立 Chromium、非持久上下文和合成数据；首两轮为测试驱动定位问题（14/1/2，未改产品），第三轮退出码 0，console error/warning、pageerror、意外弹窗、请求失败、HTTP 错误及外部主机均为 0，27 张原图哈希一致并已人工查看关键页面。证据：[qa1](../evidence/screenshots/20261122-P0-release-desktop-qa1/qa-result.json)、[qa2](../evidence/screenshots/20261122-P0-release-desktop-qa2/qa-result.json)、[qa3](../evidence/screenshots/20261122-P0-release-desktop-qa3/qa-result.json)。手机真机：Redmi 12 5G + QQ 内置浏览器，真实/合成演示只读、无写入口、免责声明完整、用户账本未污染，10 张原图在 [20261122-P0-phone](../evidence/screenshots/20261122-P0-phone)；仅证明该单机环境。后续 P1 发布不自动获授权。

前次完整本地回归仍有效：`npm run build` 通过（18.79s，保留 chunk >500 KB 与插件耗时警告）；`npm test` 27 个文件 / 336 项通过（9.00s，原 132 项全部保留），含类型结构校验、现存 snapshot 双层同源防护及 4 个可选文本 null 往返；`npm run e2e` 9/9、`npm run e2e:manual` 6/6，均无 console/pageerror。新增第 9 段覆盖真实上传下载、锁定 2 卡跨 context 与刷新、失败恢复不重挂 UI。主控独立真实 UI 10 例通过，warning/error/pageerror=0（含 390px 上传下载与无横向溢出，非真机）。备份独立复审的规格与质量均通过，已报告的 Critical/Important 均关闭；该回归本身不代表 P0 放行，本轮已另行完成发布、桌面与手机真机验收。构建 main 635.24 KB / gzip 170.54 KB，ECharts 562.94 KB / gzip 190.49 KB。

2026-11-22 01:59–02:00 的历史终端补证只重跑 test/build，未重跑 E2E 或浏览器专项（下述耗时不属于本轮发布前校验）：[测试原图](../evidence/screenshots/20261122-0159_P0-terminal_test.png)为 27 文件 / 336 项通过、7.35s；[构建原图](../evidence/screenshots/20261122-0159_P0-terminal_build.png)为 Vite 阶段 1.81s（非整个 npm 命令耗时），两条命令退出码均为 0。本次仍有 chunk >500 kB 警告，图中未见插件耗时警告；前次 18.79s 日志中的插件耗时警告保留，不混同。两张独立原图均为 Windows Terminal 直接抓取，未拼接、未重绘、未缩放，详见 [证据库](../evidence/README.md)。

公网标题为「明账 · FundClear」，host 保持 `fund-insight-d8gdwshgeur.qoder.website` 不变；单一大账本与比赛演示已在线，旧交接中的「公网仍是 11 月 7 日版」已纠正。

§2 自动化结果、§4 存储数量与 §5 勾选记录均为 **2026-11-19 历史证据**，不能用来宣称本轮 P0 或 P1 已通过；§3 架构与 §4 备份/生命周期说明已同步本轮已部署版，公网桌面专项已通过，手机真机验收仍待完成。

---

## 2. 自动化验收结果（2026-11-19 历史）

| 项 | 命令 | 结果 |
|---|---|---|
| 单元测试 | `npm test` | **27 个文件 / 132 项通过**（4.13s） |
| 生产构建 | `npm run build` | 通过（2.30s，`tsc --noEmit` + Vite） |
| 本地 E2E | `npm run e2e` | 用户空账本 → 建基金 → 导入流水 → 估值；演示只读；旧链接；Chromium 390px 模拟（非真机）；8 段通过 |
| 手动录入 E2E | `npm run e2e:manual` | 交易/估值、批次回滚、演示只读、手动新建基金；6 段通过 |
| OCR 冒烟 | `npm run ocr:smoke` | 详情样例进入审核，置信度 82，未匹配行提示正常 |
| 公网 E2E | `npm run e2e:public` | 用户空账本、真实/模拟演示、演示基金页、旧链接、Chromium 390px 模拟（非真机）；6 段通过 |
| 公网写入/刷新 | Playwright 实测 | 新建基金 `999999` → 手动交易 → 手动估值 → 刷新后仍在 |
| 外部依赖 | 公网请求审计 | 无外部基金/指数/分析域名；无控制台错误 |

---

## 3. 架构

```text
Qoder Sites（静态托管，后端配额 0）
        │
Browser（同源 + 同浏览器配置文件）
        │
React 19 + TypeScript + Vite
  ├─ app/            路由、AppShell、AppDataProvider
  ├─ components/     fund-rail / portfolio / fund / import / ocr / manual / common
  ├─ domain/         BigLedger、FundBook、XIRR、现金流、校验、转换、手动录入校验
  ├─ services/       PortfolioService、UserLedgerService、ManualEntryService、
  │                  ImportService、OcrService、DemoSnapshotService、analytics
  ├─ storage/        PortfolioRepository 契约、IndexedDB 适配器、内存兜底、
  │                  seed、用户大账本迁移
  ├─ importers/      Excel / CSV → ImportDraft
  ├─ ocr/            本地 Tesseract 解析
  └─ charts/         ECharts 按需注册与 option
        │
IndexedDB `fund-insight` v2 + localStorage UI 偏好
        │
本地 Tesseract（同源 `/tesseract`，图片不上传）
```

**关键边界**

- UI 不直接改账本；所有账本写入经过 `PortfolioService` / `UserLedgerService`。
- 正常使用的 UI 只编辑用户大账本 `BigLedger`；基金账本 `FundBook` 是最小单位。本轮已部署的用户备份/恢复入口仅处理 user；底层 repository `exportAll/importAll` 全库契约未改，不能把「唯一可写」扩大为所有底层接口均禁止旧源写入。
- 比赛演示 `DemoSnapshotService` 从构建产物加载 `demo-real` / `demo-sim`，演示 UI 只读、不写用户大账本；启动 seed 仍将旧 `real` / `demo` 写入 `portfolios`，但本轮已部署版用户 JSON 不再带出种子。两处演示均隐藏备份菜单，强制上传被忽略、零写入。
- 以上备份隔离已于 **2026-11-22 本轮发布中部署**；IDB v2、旧种子与领域 XIRR 未改。本地验证与线上产物一致性不代替发布后验收；桌面与手机真机专项均已另行通过。
- 服务端：无账号、无 API、无服务器数据库；Qoder Sites 仅托管静态文件。

**路由**

- `/portfolio`、`/funds/:code`：用户大账本。
- `/demo/real`、`/demo/sim`、`/demo/:snapshot/funds/:code`：比赛演示只读。
- 旧 `?source=real|demo` → 对应演示路由；`?source=blank|imported` → 用户大账本。
- 旧 `?view=ledger&fund=...` 重定向保留。

---

## 4. 数据库与数据存放位置

### 4.1 IndexedDB `fund-insight`（版本 2）

| 对象仓库 | Key | 内容 | 2026-11-19 历史验收观察 |
|---|---|---|---|
| `big-ledger` | `user` | 用户大账本：基金、交易、估值、计划、清洗案例、来源、批次 ID | 1 条，key=`user` |
| `portfolios` | `real` / `demo` / 旧 `imported` / 旧 `blank` | 旧四源种子与迁移备份；不作为演示 UI 的读取源 | 新环境 2 条：`real`、`demo` |
| `batches` | 批次 ID | 导入/手动录入批次，含 kind、状态、回滚快照 ID | 手动录入后 2 条 |
| `snapshots` | 快照 ID | 批次提交前的账本快照，用于 LIFO 回滚 | 手动录入后 2 条 |
| `layouts` | `user` | 用户大账本的统一可视化账本布局 | 1 条，key=`user` |
| `meta` | — | 预留 schema/迁移标记 | 0 条 |

说明：比赛演示页面读取构建产物中的 fixtures，不读取 `portfolios.demo`；`portfolios` 中的 real/demo 是旧版种子/兼容记录，保留用于迁移与底层全库备份，但不进入本轮已部署版用户 JSON。

### 4.2 localStorage

| Key | 内容 |
|---|---|
| `fund-insight-ui` | 日期口径等 UI 偏好（当前 `{"dateBasis":"trade"}`） |
| `fund-insight-theme` | 主题偏好（浅色/深色/跟随系统） |
| `fund-insight-store` | 旧版导入账本；启动时尝试解析、迁入 IndexedDB，`ensureSeeded()` 末尾删除此键；代码并非仅在解析成功时删除。新环境不存在，历史原值的保留需另行核查 |

### 4.3 构建产物与其他文件

| 位置 | 内容 |
|---|---|
| `dist/` | 公网静态产物：HTML、JS、CSS、fixtures、`/tesseract` |
| `src/data/fixtures/real-portfolio.json` | 真实脱敏演示快照来源 |
| `src/data/fixtures/long-term-portfolio.json` | 模拟演示快照来源 |
| `public/tesseract/` | 本地 OCR worker、core、中英文语言包 |
| `public/samples/` | 仅保留合成 CSV 样例；真实交易截图已于 2026-11-28 隐私清理删除，不随仓库或构建产物分发 |
| 用户导出 JSON | 本轮已部署版 JSON v2：仅 `portfolios.user`、user 批次与 user 布局；不含截图、UI 偏好、回滚快照；公网验收待完成 |

### 4.4 实际存储证据（2026-11-19 历史）

- 本地存储结构：`evidence/final-acceptance/local-storage.json`
- 公网写入后存储结构：`evidence/final-acceptance/public-storage.json`
- 公网写入验收摘要：`big-ledger` 1 条（`user`），基金 `999999` 含 1 笔交易 / 1 个估值；`batches` 2 条、`snapshots` 2 条；刷新后仍在。

### 4.5 数据生命周期

- 数据作用域：同源 + 同浏览器配置文件；清站点数据、无痕、换设备/域名均不可见。
- 跨设备只能导出 JSON 再导入；无服务器副本、无自动同步。
- **本轮已部署版（公网验收待完成）**：用户 JSON v2 仅导出 `portfolios.user`、user 批次与 user 布局；不含旧演示种子、截图、UI 偏好或回滚快照，异地缺快照时回滚明确拒绝。
- 混合旧备份只恢复有效 user、旧源不变；缺有效 user（含 legacy-only、伪装 `user.source`）整次拒绝。旧四源备份不会自动合并进用户大账本；可用 Excel/CSV/手动录入重新导入，或使用有效的用户大账本备份。
- 恢复按键 upsert，省略的现有 user 批次与布局保留，不清库、不删旧源；类型结构校验与现存 snapshot 双层同源防护生效，现存跨源快照引用或跨源 batch ID 碰撞会使整次恢复被拒绝。
- 有效恢复后重挂消费树，防止旧布局覆盖恢复结果；失败不改用户库/history、不重挂 UI，取消零写入。底层 repository `exportAll/importAll` 全库契约、IDB v2 与种子均保留。
- 清除站点数据会丢失用户账本；页面常驻提示先导出。本轮修复已发布，上述行为的历史本地验证不等于发布后公网验收完成。

---

## 5. 验收清单

- [x] 公网无需登录/积分/会员；静态站可打开。
- [x] 用户大账本首次为空，三步引导；建基金 → 导入/手动流水 → 估值 → XIRR/图表。
- [x] 用户大账本写入只走服务层；导入和手动提交生成批次与回滚快照，JSON 恢复不包含快照。
- [x] `demo-real` / `demo-sim` 只读；无添加/编辑/导入/回滚入口；固定布局。
- [x] 旧 `?source=` 链接重定向；演示路由可直接刷新。
- [x] 手动录入：交易、估值、新建基金、保存并继续；演示中引导回到用户大账本。
- [x] Chromium 390px 模拟视口下只读单列，无编辑布局；非手机真机验证。
- [x] 无外部基金/指数数据、无买卖建议；免责声明与存储提示可见。
- [x] 数据位置与导出方式可说明、可核对（本文件 + 两份 JSON 证据）。
- [x] 迁移：旧 `imported` 优先、`blank` 次之、否则空；`real/demo` 只作演示，旧记录保留。

---

## 6. 已知限制与后续范围

- **旧 SPEC 遗留、仍未实现**：`DEMO-BOND` 合成债券基金、成本线 vs 净值线卡片（默认仍 6 卡）、相关 Corporate 动效。
- **P1-B1–B5 必做层与 E1–E3 已发布**：完整范围以 SPEC v2.0 §15 为准；手机用户报告无问题（未附新设备/截图）。
- **P0 已放行（2026-11-22 02:52，用户报告）**：备份隔离与 R4 文案已通过本地验证并部署；公网桌面专项 17/17 通过；手机真机在 Redmi 12 5G + QQ 内置浏览器通过并留 10 张原图。仅证明该单机环境，不外推 iOS/其他 Android；P1-B1–B5 必做层与 E1 已完成本地实现、未发布。
- 真实列表截图未验证：列表 OCR 只有 3 份文本 fixture；详情真实样例已验证，作品帖不得声称列表准确率。
- 仅人民币；USD/HKD 保留字段但不折算。
- 无账号/云同步/多设备；数据只在本机，清除即丢。
- 旧四源 JSON 备份不自动并入用户大账本（见 §4.5）。
- `.定投透视镜.qoder.site` 是 Qoder Sites 工具生成的绑定文件名，站点显示名已改为「明账 · FundClear」，未手动改文件名以免断绑定。

---

## 7. 关联交付物

- 规格：[`SPEC.md`](../SPEC.md)
- 任务清单：[`tasks/plan-2026-11-15.md`](../tasks/plan-2026-11-15.md)
- 测试报告：[`docs/test-report.md`](test-report.md)
- 作品帖：[`docs/competition-post.md`](competition-post.md)
- 架构说明：[`docs/architecture.md`](architecture.md)
- 证据库：[`evidence/README.md`](../evidence/README.md)
- 公网截图：[`evidence/screenshots/20261119-public/`](../evidence/screenshots/20261119-public/)
- 存储证据：[`evidence/final-acceptance/`](../evidence/final-acceptance/)
