# 测试报告：明账 · FundClear（原定投透视镜）

- 更新日期：2026-11-22。
- 本轮范围：P0 已放行；P1-B1–B5 必做层与 E1/E2/E3 已发布到现有站点，其后导入识别修复、估值按钮修复、现金流抵消/无持仓剔除、图表可读性与平台拆分也均已发布；UI 重设计已完成本地验收、尚未发布。公网桌面/390px 通过，手机用户报告通过（未附新设备/截图）。
- 前次完整回归环境：Windows 10.0.26200 / Node v24.15.0 / Chromium 148.0.7778.96（playwright-core，本地缓存目录 chromium-1223）。

## 0. 2026-11-22 P0 复核（已放行）

### 本轮更新发布（已发布，桌面与真机通过）

- 用户本会话单独确认「先收尾 P0」，只更新现有站点，不新建站点、不启用后端、不改变访问权限；当时 P1 未开始，其后 P1-B1 已完成本地实现。
- 发布前重新验证：`npm test` **27 文件 / 336 项通过，7.80s**；`npm run build` 通过，**Vite 阶段 2.12s**，两条命令退出码均为 0。保留 chunk >500 kB 警告；本轮未重跑本地 E2E，不混同下方历史验证。
- 可恢复副本已保存并逐文件验证 SHA256：269 文件 / 39,594,194 字节，排除 node_modules、tmp、.git。重建后 269 文件内容均未改变；上传前再次核对 32 个 dist 文件哈希一致。
- Qoder Sites 已验证 `published=true`、发布操作 `succeeded` / `committed=true`。站点仍为 <https://fund-insight-d8gdwshgeur.qoder.website>，权限仍为 public，后端仍为 disabled，Functions 为空。
- 本轮 action：`a453a6a5-87fe-45ad-ad15-771394713ea9`；发布操作：`01a1ff59-fa04-7b76-a9b2-9b1573977b52`。后台项目更新时间为 `2026-11-21T18:24:09.471774Z`（北京时间 11-22 02:24:09）；这是后台更新时间，不冒充工具未提供的精确发布完成时刻。
- 02:26 线上 `index`、`FundPage`、`PortfolioPage` 三个脚本均 HTTP 200，SHA256 与本轮已验证构建逐项相同；R4 与备份修复已部署，不再沿用旧发布记录证明本轮上线。
- 独立发布内容检查未发现阻塞；公开内容、同源本地 OCR 资源及静态后端边界已复核，不将此扩大为法律授权或全站流量审计。
- **P0 已放行（2026-11-22 02:52，用户报告）；P1-B1–B5 必做层已完成本地实现、未发布。** 公网桌面专项 17/17 通过，手机真机在 Redmi 12 5G + QQ 内置浏览器完成；两者证据与边界见下两节。桌面与真机均只证明所测环境，不据此外推所有设备。
- 证据目录：[本轮发布记录](../evidence/final-acceptance/P0-release-20261122-0220/release-record.json)、[测试日志](../evidence/final-acceptance/P0-release-20261122-0220/test.log)、[构建日志](../evidence/final-acceptance/P0-release-20261122-0220/build.log)、[备份哈希清单](../evidence/final-acceptance/P0-release-20261122-0220/backup-manifest.json)、[线上产物比对](../evidence/final-acceptance/P0-release-20261122-0220/public-asset-check.json)。本轮文本日志不是真实终端截图，前次两张终端原图继续按原运行时间引用。
- 内置浏览器截图异常：页面结构为 real，首张图却为 sim，未作为验收证据；串行重试返回 `NATIVE_BROWSER_VIEWPORT_UNAVAILABLE`（`visibilityState=hidden`），未生成第二张图。保留[异常记录](../evidence/final-acceptance/P0-release-20261122-0220/builtin-capture-diagnostic.json)，首次截图不匹配根因未确定，不据此判定网站渲染故障；临时页面已关闭。后续视觉验收使用独立 Playwright 原图。

### 发布后公网桌面专项

- 首轮：**14 PASS / 1 FAIL / 2 NOT_RUN，退出码 1**。[原始报告](../evidence/screenshots/20261122-P0-release-desktop-qa1/qa-result.json)与 19 张浏览器原图保留，不覆盖、不算全量通过。
- 失败位于手动估值后的测试定位：脚本精确等待「估值快照」，实际按钮包含计数「估值快照 1」。已由 `FundPage.tsx` 与[失败原图](../evidence/screenshots/20261122-P0-release-desktop-qa1/19-manual-valuation-and-refresh-failure.png)确认；只改临时驱动为匹配完整名称，未改产品代码或结果断言。估值刷新验证未完成，两个演示隔离场景因此未执行。
- 首轮所测流程的 console error/warning、pageerror、意外弹窗、请求失败、HTTP 错误、外部主机均为 0；此统计不替代未执行场景。
- 第二轮：修正按钮定位后从全新目录完整重跑，按钮步骤通过，但估值快照表格中同一 `¥11.00` 同时存在于现金流表与快照表，`getByRole('cell')` 触发 strict mode 两元素冲突；结果仍为 **14 PASS / 1 FAIL / 2 NOT_RUN**。[原始报告](../evidence/screenshots/20261122-P0-release-desktop-qa2/qa-result.json)与 19 张原图保留，估值与演示场景仍未完成。
- 第三轮：仅把该单元格等待限定到含「持仓市值」表头的快照表，未改产品代码或断言，从全新目录完整重跑：**17 PASS / 0 FAIL / 0 NOT_RUN，退出码 0**。console error/warning、pageerror、意外弹窗、请求失败、HTTP 错误、外部主机均为 0；27 张原图逐一校验 SHA256 一致，主控已查看手动估值刷新、真实/合成演示组合、交易只读、手动录入拦截及返回用户账本等关键图。桌面用例覆盖空账本、CSV 首次导入与备份提醒、锁定布局导出、五类非法备份拒绝、取消零写入、同上下文与全新上下文恢复刷新、混合备份仅恢复 user、手动首笔与估值刷新、两种演示只读隔离与返回。
- 三轮脚本均保留：[v1](../evidence/final-acceptance/P0-release-20261122-0220/qa-script-v1.mjs)、[v2](../evidence/final-acceptance/P0-release-20261122-0220/qa-script-v2.mjs)、[v3](../evidence/final-acceptance/P0-release-20261122-0220/qa-script-v3.mjs)（SHA256 `07207cdd…c04613`）。报告中的 `releaseId` 环境值实际是本轮 **actionId**，不是云端 release UUID。
- 通过边界：独立 Chromium 1.65.0 / 148.0.7778.96、桌面 1440×1000、非持久上下文与合成数据，不是手机真机；不覆盖隐藏演示强制上传、内部服务变异调用、旧 ID 碰撞、内存 undo 栈、OCR/PDF 准确率或真实用户迁移。

### 手机真机验收

- 环境：Redmi 12 5G，系统 2.0.205.0.VMWCNX，6GB / 128GB，6.79in 2460×1080；QQ 内置浏览器（用户说明，内核/版本未提供）；验收时间 2026-11-22 02:52（用户报告，北京时间）。
- 用户提供 10 张原始截图，已复制到 [20261122-P0-phone](../evidence/screenshots/20261122-P0-phone) 并在 [发布记录](../evidence/final-acceptance/P0-release-20261122-0220/release-record.json) 逐张记录 SHA256；未生成、未重绘、未裁剪。
- 已核实：真实演示「已脱敏 / 只读 / 固定布局」；019172 与 022436 基金页现金流及图表；模拟演示「合成 / 只读」；返回用户账本仍为空，演示数据未混入；免责声明完整可见；用户确认无遮挡、可点按、无溢出，且没有新增、编辑、回滚或布局修改入口。
- 观察（非阻塞）：确认日/申购日口径切换使组合 XIRR 由 -10.26% 变为 -10.42%，属既有口径行为；022436 短期滚动 XIRR 出现极大年化值，页面已有短期失真提示，本轮不改算法。
- 限制：仅单台 Redmi 12 5G + QQ 内置浏览器，不外推 iOS 或其他 Android；浏览器内核/版本未提供；不覆盖桌面布局编辑、真实用户迁移或 OCR/PDF 准确率。
- 状态：**通过**；P0 放行时间按用户报告记为 2026-11-22 02:52（北京时间）。

### 发布前历史验证（保留原批次与耗时）

**批次区分**：下表为发布前的完整回归与页面复核；其后 01:59 终端补证只重跑 `npm test` / `npm run build`，当时未重跑 E2E、手动录入 E2E、备份浏览器专项或公网复核，也未重新开展独立审查。终端补证结果单列于下方，不替换前次耗时或冒充全量回归；当前发布后验证以上方记录为准。

| 检查 | 前次结果 | 边界 |
| --- | --- | --- |
| `npm run build` | 通过；最终 Vite 构建 18.79s | 保留大于 500 kB 的 chunk 与插件耗时警告，未屏蔽 |
| `npm test` | **27 个文件 / 336 项通过**，9.00s | 原 132 项保留；覆盖备份隔离、输入边界、快照、历史状态及 4 个可选文本 null 往返 |
| `npm run e2e` | 9 段通过，无控制台错误 | 原 8 段保留；新增真实备份上传下载、锁定 2 卡跨浏览器上下文/刷新保留、失败恢复不重挂页面 |
| `npm run e2e:manual` | 6 段通过，无控制台错误 | 本地手动交易/估值、新建基金、批次回滚、演示写入拦截 |
| R4 文案浏览器核对 | 通过 | 空状态不再写「等待手动录入」；总览/基金/校验页明确「已脱敏」「合成」；免责声明和存储提示保留 |
| 独立 QA 子 Agent 专项 | 4 项通过；所测流程无应用控制台警告、错误或页面异常 | 合成基金/校验页标识及只读写入拦截；手动新基金首笔交易与备份提示、切换演示后数据不变；CSV 新基金导入与备份提示；390px 总览/基金/校验页无页面水平溢出。均使用独立临时浏览器上下文和合成数据，非真机验证 |
| 公网桌面只读复核 | 4 个页面均返回 200，无控制台错误 | `/portfolio`、`/demo/real`、`/demo/sim`、`/demo/real/funds/019172` |
| 本地与公网 390px 动线 | 用户空账本 → 比赛演示 → 返回用户账本通过；文档宽度 390px | Chromium 移动模拟，**不是手机真机验证** |
| 用户 JSON 备份浏览器专项 | **10 项通过**，所测流程无控制台警告/错误或页面异常 | 空/非空账本、跨上下文及刷新、混合备份、旧源-only/伪装源/跨源批次 ID 拒绝、取消、两种演示只读、390px 上传下载；本地隔离上下文与合成数据，非真机 |

**本次真实终端补证（已完成）**：

| 命令 | 补证重跑结果 | 独立原图（均为 1420×960） |
| --- | --- | --- |
| `npm test` | **27 个文件 / 336 项通过**，Duration 7.35s；Command exit code 0 | [测试终端原图](../evidence/screenshots/20261122-0159_P0-terminal_test.png) |
| `npm run build` | 通过，Vite 显示 `built in 1.81s`；Command exit code 0 | [构建终端原图](../evidence/screenshots/20261122-0159_P0-terminal_build.png) |

- 测试捕获于 `2026-11-22T01:59:56.6635921+08:00`，构建捕获于 `2026-11-22T02:00:09.6589832+08:00`；文件名统一使用开始分钟 `0159`，build 实际捕获于 `0200`。
- 1.81s 仅为 **Vite 构建阶段**，不是整个 `npm run build` 命令耗时。main 635.24 kB / gzip 170.54 kB，ECharts 562.94 kB / gzip 190.49 kB；本次仍有 chunk >500 kB 警告，图中未见插件耗时警告。前次 18.79s 完整构建日志中的插件耗时警告保留为前次事实。
- 主控在两个新开的唯一标题 Windows Terminal 窗口分别执行真实命令，以 Win32 `CopyFromScreen` 直接抓取，并已用 Read 视觉核实；原图未拼接、未重绘、未缩放。旧 `scripts/capture-real-terminal.ps1` 未执行，11 月 7 日旧证据未覆盖，也不替代本次证据。

**公网版本纠正**：2026-11-22 前次实测公网已具备「我的大账本＋比赛演示」及只读快照，并非 11 月 7 日旧四源界面；但空状态仍有「等待手动录入」，尚无本地新增的页头脱敏/合成标识。该次复核当时没有执行发布，R4 文案与备份修复尚未上线，不能将该次浏览器复核记为新部署成功或修复发布后验收；11 月 19 日为此前既有发布记录。本轮更新发布及其验证单列于本节开头。

**P0-BACKUP-01：用户备份混入旧演示种子**

- 原复现：全新浏览器上下文打开本地 `/portfolio` →「更多操作」→「导出 JSON 备份」，`version=2` 的 `portfolios` 含 `demo`（2 只基金）、`real`（2 只基金）、`user`（0 只基金）。原根因是服务直通 `repository.exportAll()`；只读演示 UI 隔离不能证明备份隔离。
- 本地修复：`PortfolioService.exportBackup()` 只读取 `user` 账本、用户批次及用户布局；`importBackup()` 只写回有效的用户部分。混合备份忽略旧源；仅含旧源、伪装用户来源、已覆盖的畸形结构/数值、跨源批次 ID 冲突或现存跨源快照引用均在写入前拒绝。拒绝后完整存储与可执行的 undo/redo 保持不变。
- 恢复语义：仍是按键覆盖，备份省略的现有用户批次/布局保留，不清库；成功恢复后仅重挂 Provider 消费树，取消旧布局定时保存并读取恢复布局，失败不重挂。自定义锁定 2 卡布局跨上下文恢复、再次下载及刷新均保留。
- 兼容边界：`BackupFile.version=2`、IndexedDB v2、仓储全库接口及旧种子记录保留；不导出截图、UI 偏好或回滚快照，不伪造快照。跨库恢复后缺失快照的批次不能回滚，并明确报错；现存快照的来源与内部账本来源都必须匹配。
- 过程证据：初版 175 项通过后，独立审查与浏览器发现跨源快照、畸形输入及旧布局覆盖问题；补修后 228 项通过，复审再发现字符串份额导致 `toFixed` 崩溃。第二轮补齐数值及直接消费字段检查后达到 336 项，但终审发现 4 个可选文本的 null 兼容回归。第三轮仅修正 3 处空值判定，将 `Plan.note`、编辑记录 `reason`、来源记录 `platform` / `batchId` 的 4 个错误拒绝预期迁移为恢复 → 分析 → 再导出保留 null 的成功测试：先 4 失败 / 206 通过，再 210 通过；非法对象、必填字段及数值拒绝覆盖保留。
- 最终验证：**336 项单测、9 段 E2E、6 段手动录入 E2E、10 项备份浏览器场景通过**。原 132 项保留，XIRR 真值不变；141 文件基线校验确认本批仅变动预定的 6 个源码/测试/脚本文件，无依赖、配置或 schema 变更。
- 独立复审：快照隔离、份额类型、恢复布局及最后的 null 兼容问题均已确认修复；规格与代码质量通过，无未关闭的 Critical/Important。
- 发布前状态（历史）：**备份本地修复、自动验证、独立复审与真实终端补证已完成；当时尚未发布**。此后用户已单独授权并完成本轮发布，见本节开头；手机真机已于 2026-11-22 02:52 通过，P0 已放行，当时 P1 未开始；其后 P1-B1 已完成本地实现。

前次完整回归原始文本日志暂存于本机 `C:/Users/13095/AppData/Local/Temp/qoder-backup-p0-g0Zt2p/`：`fix3-red.log` / `fix3-green.log` 为最后补修的红绿证据，`fix3-build-test.log` 为前次最终构建与 336 项单测，`fix3-e2e.log` 为 9+6 段回归，`fix3-backup-browser.log` 为 10 项浏览器专项。这些是运行日志，不是真实终端截图。本次补证的临时捕获记录为 `C:/Users/13095/AppData/Local/Temp/qoder-terminal-p0-HGnPcB/capture-results.json`，对应上述两张独立原图；日志未上传公网。

专项浏览器测试曾修正两处测试等待假设：当前安装的 Playwright 对返回 Promise 的 `waitForFunction` 谓词提前结束，改为同步读取异步回调状态；演示上传入口本来会直接忽略文件，改验「无确认弹窗且全库不变」，不再等待不存在的错误弹窗。这些只调整临时测试驱动，不改产品行为或零写入要求。

**OCR 验证边界**（本次只重跑解析器测试，未重新跑真实图片 OCR）：

| 证据层 | 样本 | 可声明的结论 |
| --- | --- | --- |
| 详情文本解析 | 5 份 OCR 文本 fixture | 字段解析回归通过，不等于 5 张图片经过本次 OCR |
| 列表文本解析 | 3 份合成/脱敏文本 fixture | 行解析回归通过，不代表真实列表图片准确率 |
| 真实详情图片 | 历史 1 张脱敏样例（已于 2026-11-28 隐私清理删除） | 历史浏览器链路已验证，整体置信度 82；不是「82% 字段准确率」。仓库不再内置真实交易截图 |
| 真实列表图片 | 无验证证据 | **未验证，不宣称准确率** |

**前次页面复核原图**：

- [本地真实演示：已脱敏标识](../evidence/screenshots/20261122-0037_P0-local_demo-real.png)
- [本地合成演示](../evidence/screenshots/20261122-0037_P0-local_demo-sim.png)
- [公网用户空账本：单一大账本已存在](../evidence/screenshots/20261122-0037_P0-public_portfolio.png)
- [公网真实演示](../evidence/screenshots/20261122-0037_P0-public_demo-real.png)
- [公网 390px 模拟](../evidence/screenshots/20261122-0039_P0-public_mobile-390-demo.png)

上述发布前页面截图直接取自浏览器，未生成或重绘；前次备份专项未新增页面截图。01:59 补证批次仅新增上述测试/构建两张真实终端原图，终端证据缺口已关闭；本轮发布后原图另行记录，不与历史截图混用。手机真机已于 2026-11-22 02:52 通过（390px 模拟仅作辅助），P0 已放行，当时 P1 未开始；其后 P1-B1 已完成本地实现。

### 0.1 2026-11-19 历史记录（R1–R3 与旧验收）

> 以下记录保留供追溯；不代表 SPEC v2.0 本轮 P0 已完成。第 1–7 节为 2026-11-07 历史基线，其中 P0/P1 的范围以当时旧 SPEC 为准。

- 单元测试：27 个文件 / 132 项通过；构建通过（约 2.1s）。
- 历史 E2E：`npm run e2e`（8 段）、`npm run e2e:manual`（6 段）、`npm run e2e:public`（6 段）记载为通过。
- 历史发布记录：2026-11-19「明账 · FundClear」发布至 <https://fund-insight-d8gdwshgeur.qoder.website>；本次只核实可见页面，不重新确认后台发布事件。
- 历史截图：`evidence/screenshots/20261119-public/`；390px 图片为浏览器窄屏模拟。
- 验收与存储说明：[`docs/final-acceptance.md`](final-acceptance.md)，本轮待办以本报告 §0 为准。

| 新增测试 | 覆盖 |
| --- | --- |
| `tests/domain/bigLedger.test.ts` | 用户大账本身份与空账本 |
| `tests/storage/migration.test.ts` | `imported` → `blank` → 空、幂等、旧记录保留 |
| `tests/services/userLedger.test.ts` | 用户大账本写入、manual 批次回滚、重置隔离 |
| `tests/services/demoSnapshot.test.ts` | `demo-real` / `demo-sim` 只读、固定布局 |
| `tests/domain/manualEntry.test.ts` | 必填、未来日期、日期顺序、金额/份额/净值一致性、重复、币种、估值覆盖 |
| `tests/services/manualEntry.test.ts` | manual 批次、快照、LIFO、新建基金 + 首笔交易 |
| `tests/app/ledgerRoutes.test.ts` | 用户/演示路由与旧 `?source=` 重定向 |

**R2/R3 E2E 已验证**：用户空账本 → 添加基金 → 导入流水 → 估值；演示真实/模拟只读；旧链接重定向；手动录入交易/估值、保存并继续、新建基金、manual 批次回滚；演示中手动入口引导回到用户大账本。

**真实抓取证据**：

- `evidence/screenshots/20261119-r2/`：用户空账本、真实/模拟演示、只读基金页、Chromium 390px 模拟（非真机）。
- `evidence/screenshots/20261119-r3/`：手动录入窗口、演示只读提示。

**OCR 表述边界不变**：详情真实样例已验证；列表只有 3 份文本 fixture，真实列表图片未验证，不得声称列表准确率。

## 0.2 2026-11-22 P1-B1 日期真相（本地完成，未发布）

- 范围：`DateTruth`（L1/L2/L3）、`rawDates`、中国工作日日历、`flowDate` 演进、IndexedDB v3 幂等迁移、JSON 备份兼容、跨源日期合并升 L1、双口径主从/构成/差值、数据质量卡与逐笔等级标识。
- 日历覆盖 2023–2026 年官方安排（含调休上班日）；缺失年份降级为仅周末并标注「推断精度受限 ±1 天」。来源见[节假日来源](../evidence/final-acceptance/B1-date-truth-20261122/holiday-sources.md)。
- 验证：`npm test` **29 文件 / 360 项通过，7.13s，exit 0**；`npm run build` exit 0，Vite 阶段 2.47s，保留 chunk >500 kB 警告；`npm run e2e` 9 段与 `npm run e2e:manual` 6 段通过，无 console error。日志：[测试](../evidence/final-acceptance/B1-date-truth-20261122/test.log)、[构建](../evidence/final-acceptance/B1-date-truth-20261122/build.log)、[主 E2E](../evidence/final-acceptance/B1-date-truth-20261122/e2e.log)、[手动 E2E](../evidence/final-acceptance/B1-date-truth-20261122/e2e-manual.log)。
- 浏览器验收：真实演示主口径为申购日，组合 XIRR **-10.26%**、019172 **-10.06%**，与既有真值一致；确认日口径真实 5% / 推断 95%，口径差 -0.20 pp。流水可见 L2 标识 28 个；模拟演示全部 L1 双日期，真实占比并列时主口径默认为确认日，组合展示 7.74%（原申购日口径 7.72%），属规格规定的主从切换。截图与结果：[20261122-B1-date-truth](../evidence/screenshots/20261122-B1-date-truth)、[ui-check.json](../evidence/screenshots/20261122-B1-date-truth/ui-check.json)。
- AC-9/10/16：双口径主从与构成、确认日-only L3 不伪造申购日、trade-only + confirm-only 合并升 L1 且不重复计现金流、既有 XIRR 真值不回退，均有测试；汇总见[结果](../evidence/final-acceptance/B1-date-truth-20261122/results.json)。
- 迁移与备份：IndexedDB 升至 v3（新增空 `rhythms`/`column-templates`），旧账本惰性迁移且幂等、原始交易/确认日不重写；JSON 备份仍为 v2，兼容旧备份并校验/导出 `dateTruth`/`rawDates`，保留 P0 跨源拒绝、恢复布局与 null 兼容。
- 改前可恢复副本：[备份清单](../evidence/final-acceptance/B1-date-truth-20261122/backup-manifest.json)；实际改动范围：[changed-files.json](../evidence/final-acceptance/B1-date-truth-20261122/changed-files.json)。未新增依赖、未改领域 XIRR 求解器。
- 独立复审两轮：首轮发现 1 Critical（选中合并行会重复计现金流）、3 Important（卖出确认口径、旧用户加载未迁移、L1 + confirm-only 漏判重）与 2 Minor，均已修复并补测；次轮确认主要修复成立，并补充修正“重新分配基金后仍用旧 T+1”和 assumedLag 未按截止日过滤。L1 卖出在申购口径沿用确认日一项按 AC-16 与旧 §7.6 保留并用测试锁定；基金层构成含内部转换、组合层剔除，属预期差异。修复后 360 测试、构建、9+6 段 E2E 与 UI 验收全绿。
- 边界：B1 **未发布**，公网仍为已验收 P0 版本；未做 B1 手机真机验收；其后 B2–B5 也已完成本地。

## 0.3 2026-11-22 P1-B2 节奏引擎（本地完成，未发布）

- 范围：`inferRhythm`、`judgeMonths`、`streakStats`、`explainJudgment`、`analyzeRhythm`、`aggregateMonthJudgments`；跳过/补投、三态金额、主动暂停、节奏分段、自动扣款、多基金聚合；旧 Plan 迁移、IndexedDB `rhythms`、JSON 备份含节奏。
- 验证：`npm test` **31 文件 / 379 项通过，7.56s，exit 0**；`npm run build` exit 0，Vite 阶段 2.00s，保留 chunk 警告；`npm run e2e` 9 段、`npm run e2e:manual` 6 段通过，无 console error。日志：[测试](../evidence/final-acceptance/B2-rhythm-20261122/test.log)、[构建](../evidence/final-acceptance/B2-rhythm-20261122/build.log)、[主 E2E](../evidence/final-acceptance/B2-rhythm-20261122/e2e.log)、[手动 E2E](../evidence/final-acceptance/B2-rhythm-20261122/e2e-manual.log)。
- 规则覆盖：最少 3 个月/≥60% 门槛、锚点中位数与窗口截断、参考额 ±30% 三态、窗口执行、跳过+次月 1–10 补投、补投计入连续、主动暂停不打断、锚点 >7 天或金额 >50% 分段且旧段保留、连续 3 月同日同额自动扣款、多基金月度聚合、用户设置 segment、旧 Plan 迁移。逐项测试在 [rhythm.test.ts](../tests/domain/rhythm.test.ts)。
- 持久化与备份：`loadRhythms/saveRhythms` 已接入 memory 与 IndexedDB；旧 Plan 保存后重载生成 `user:888888` 的 user-set monthly segment（anchor 21、reference 100），浏览器无 console error；[迁移结果](../evidence/screenshots/20261122-B2-rhythm/plan-migration.json)、[计划面板截图](../evidence/screenshots/20261122-B2-rhythm/01-plan-panel.png)。JSON 备份有节奏时导出 `rhythms`，旧备份无该字段仍兼容，非 user key/段基金代码不一致/窗口越界拒绝；省略 rhythms 的恢复保留现有节奏，与 P0 upsert 语义一致。
- 独立复审一轮：**0 Critical / 4 Important / 3 Minor**。已修复分段后连续月数未重置、自动扣款未校验连续月、分段要求连续自然月、性能重复计算、override 证据/解释、备份节奏范围校验；性能改为按账本缓存历史，5000 笔 20 基金测试在全量并行下通过。用户修改 segment 会重算该段历史，属 AC-4；IDB 备份导入未做 fake-indexeddb 套件，已用 memory 测试+浏览器迁移验证，边界见[结果](../evidence/final-acceptance/B2-rhythm-20261122/results.json)。
- 既有 XIRR 真值与本轮无关且未回退：019172 -10.0590%、022436 -37.5285%、组合 -10.2616%。
- 边界：B2 **未发布**，公网仍为已验收 P0 版本；B3–B5 已完成本地，demo-sim 判定真值随 B5 完成。

## 0.4 2026-11-22 P1-B3 纪律主屏（本地完成，未发布）

- 范围：`/` 执行对照纪律视图；`/dashboard` 仪表盘、`/portfolio` 兼容别名；`/demo/real|sim` 只读纪律视图与 `/demo/:snapshot/dashboard`；主视图切换偏好；基金栏执行状态点；12 个月执行月历；判定依据/关窗交易/补投归属；锚点/窗口/参考额修正与单月改判；当月无数据也可暂停/跳过；单基金「节奏」tab（旧 PlanPanel 退役）；390px 单列。
- 验证：`npm test` **32 文件 / 384 项通过，6.95s，exit 0**；`npm run build` exit 0，Vite 阶段 2.09s；`npm run e2e` 9 段、`npm run e2e:manual` 6 段通过，无 console error。日志：[测试](../evidence/final-acceptance/B3-discipline-20261122/test.log)、[构建](../evidence/final-acceptance/B3-discipline-20261122/build.log)、[主 E2E](../evidence/final-acceptance/B3-discipline-20261122/e2e.log)、[手动 E2E](../evidence/final-acceptance/B3-discipline-20261122/e2e-manual.log)。
- 浏览器：真实/模拟演示纪律视图只读，12 个月月历，判定弹窗无保存按钮，390px 无横向溢出；用户 10 个月数据修正锚点 20→25、10 月与 11 月主动暂停后重载，IDB `rhythms` 保留 user-set segment、2 条 override 与 3 条 edits；`/dashboard`↔`/` 与演示真实/模拟在仪表盘内切换正常。证据：[演示/只读](../evidence/screenshots/20261122-B3-discipline/ui-check.json)、[用户修正](../evidence/screenshots/20261122-B3-discipline/user-check.json)、[截图目录](../evidence/screenshots/20261122-B3-discipline)。
- 布局迁移：既有用户仪表盘布局与刷新持久保留；`/portfolio` 继续作为仪表盘兼容入口，`/dashboard` 为规范路径；旧 `PlanPanel` 移除，旧 Plan 数据由 B2 迁移为用户设定节奏。
- 独立复审一轮：**0 Critical / 5 Important / 1 Minor**。已修复整月金额与关窗依据不一致（弹窗列出全部本月交易并标窗口内外）、矛盾确认改用窗口交易且暂停也校验、当月无数据可暂停/跳过、演示真实/模拟切换保留仪表盘视图、旧源跳转保留仪表盘、清空账本保留节奏以支持撤销；demo fixture 的旧 Plan 迁移留 B5 演示重做。
- 既有 XIRR 真值未回退：019172 -10.0590%、022436 -37.5285%、组合 -10.2616%。
- 边界：B3 **未发布**，公网仍为已验收 P0 版本；B4/B5 已完成本地。

## 0.5 2026-11-22 P1-B4 期间报告（本地完成，未发布）

- 范围：`resolveReportPeriod`/`computeReport`；`/report?from=&to=&kind=&anchor=` 与 `/demo/real|sim/report`；月/季/年/自定义区间；区间执行汇总、连续月数、买入节奏、份额、成本摊薄、双收益率与成熟度；共同估值截止；数据质量/新鲜度；空报告；JSON 导出与打印；390px 单列；演示只读。
- 口径：`effectiveTo=min(区间末,账本 asOfDate)`；组合市值/XIRR 使用各基金最新估值的共同截止；估值晚于共同截止的基金不进入组合市值/XIRR，并在单基金披露“估值晚于共同截止”；晚于估值的已确认交易不计入市值、XIRR、份额与区间投入，只披露；未设节奏基金显示“未设节奏·仅列示区间投入”，不显示计划 0/连续 0；区间买入/转入与卖出/转出并列，净投入按外部现金流；短期 XIRR 灰显并标注“短期参考”和持有天数。
- 验证：`npx tsc --noEmit` exit 0；`npm test` **34 文件 / 398 项通过，13.14s，exit 0**；`npm run build` exit 0，**Vite 阶段 2.46s**，保留 chunk >500 kB 警告；`npm run e2e` 10 段、`npm run e2e:manual` 6 段通过，无 console error。日志：[测试](../evidence/final-acceptance/B4-report-20261122/test.log)、[构建](../evidence/final-acceptance/B4-report-20261122/build.log)、[主 E2E](../evidence/final-acceptance/B4-report-20261122/e2e.log)、[手动 E2E](../evidence/final-acceptance/B4-report-20261122/e2e-manual.log)。
- 浏览器：真实演示年度报告组合 XIRR **-10.26%**、019172 **-10.06%**、022436 **-37.53%**，执行 8/8；019172 区间买入/转入 ¥1,400.00、卖出/转出 ¥163.35、净投入 ¥1,236.65；022436 无节奏，仅列示投入 ¥64.00，晚于估值的 ¥21.00 未计入；数据截止 2026/11/04 后不再出现 12 月空柱。季度切换、2025 空区间、过期估值、JSON 导出与 390px 无横向溢出均通过，console/pageerror 为 0。证据：[报告截图与文本](../evidence/screenshots/20261122-B4-report)、[浏览器校验](../evidence/screenshots/20261122-B4-report/report-check.json)。
- 打印：打印媒体下隐藏顶栏/侧栏/交互，`.print-only` 免责声明可见；打印校验见 [print-check.json](../evidence/final-acceptance/B4-report-20261122/print-check.json) 与 [打印截图](../evidence/screenshots/20261122-B4-report/07-real-report-print.png)。
- 独立复审一轮：**3 Critical / 5 Important / 5 Minor**。已修复：无估值基金被误计入“晚于估值交易”、基金市值与组合共同估值截止不一致、区间净投入未披露卖出/转出（C1–C3）；短期 XIRR 加持有天数并灰显、连续月数取同一只最弱基金、有节奏但无已判定月份不再显示 0/0、质量口径改为区间真相占比并标明全账本口径差、打印补免责声明（I4–I8）。Minor 中已修非法日期（如 2026-02-31）与旧 `?source=` 报告参数丢失；成熟度 1095 天边界、报告区间 replaceState 不参与浏览器前进后退重算仍留 backlog，冻结前若纳入再补测。
- 既有 XIRR 真值未回退：019172 -10.0590%、022436 -37.5285%、组合 -10.2616%。
- 边界：B4 **未发布**，公网仍为已验收 P0 版本；其后 B5 已完成本地。证据汇总见 [results.json](../evidence/final-acceptance/B4-report-20261122/results.json) 与 [changed-files.json](../evidence/final-acceptance/B4-report-20261122/changed-files.json)。

## 0.6 2026-11-22 P1-B5 演示与冷启动（本地完成，未发布）

- 范围：demo-sim 3 基金（含非宽基 `DEMO-BOND`）46 个月月度故事；`tests/fixtures/demo-sim-judgments.json` 逐月真值；demo-real 保持 2 基金/79 笔/10 估值并展示短期成熟度；短期 XIRR 折叠与双收益率/成本卡；空状态演示引导、样例 CSV 审核导入、招商/支付宝/天天基金导出指引；390px。
- demo-sim 数据：137 笔（136 确认买入 + 1 在途）/138 估值；主基金 2024-01 跳过、2026-08 补投、2026-09 跳过、2025-06 节奏变更，2 段，最长连续 16 月；2025-01-31→04-30 明确下跌；所有确认交易迁移后 L1；演示判定统一按快照 `asOfDate=2026-10-30`，不随真实 today 漂移。
- 验证：`npx tsc --noEmit` exit 0；`npm test` **35 文件 / 403 项通过，8.13s，exit 0**；`npm run build` exit 0，Vite 阶段 2.64s，保留 chunk >500 kB 警告；`npm run e2e` 10 段、`npm run e2e:manual` 6 段通过。日志：[测试](../evidence/final-acceptance/B5-story-20261122/test.log)、[构建](../evidence/final-acceptance/B5-story-20261122/build.log)、[主 E2E](../evidence/final-acceptance/B5-story-20261122/e2e.log)、[手动 E2E](../evidence/final-acceptance/B5-story-20261122/e2e-manual.log)。
- 浏览器：空状态显示“先看一份坚持了 46 个月的账本”、样例 CSV 进入审核且取消不写、三平台导出指引；demo-sim 显示 3 只基金、双收益率与成本、长期年化、变更标记、补投/跳过月历格；demo-real 短期 XIRR 折叠、231 天；报告自定义区间显示节奏变更；390px 无横向溢出；console/pageerror 0。证据：[截图与文本](../evidence/screenshots/20261122-B5-story)、[浏览器检查](../evidence/screenshots/20261122-B5-story/ui-check.json)。
- 独立复审一轮：**1 Critical / 7 Important / 4 Minor**。已修复无估值基金显示 -100%（C1）；周末买入、演示判定漂移、布局锁定、成熟度口径、部分待估值披露、样例估值/测试参数等；`READ_ONLY_SOURCE` vs `READ_ONLY_DEMO` 为既有内部错误码差异，用户可见只读文案不变，留 backlog。基金栏紧凑 XIRR 列仍显示短期数值，主双收益率卡已折叠。
- 既有 XIRR 真值未回退：019172 -10.0590%、022436 -37.5285%、组合 -10.2616%。
- 边界：B5 **未发布**，公网仍为已验收 P0 版本；未做 B5 手机真机验收，390px 为 Chromium 模拟。证据汇总见 [results.json](../evidence/final-acceptance/B5-story-20261122/results.json) 与 [changed-files.json](../evidence/final-acceptance/B5-story-20261122/changed-files.json)。

## 0.7 2026-11-22 必做层本地检查点（提前，非最终 11-25 检查点）

- 状态：**本地代码级必做层通过；P1 公网与手机真机未验证，弹性层不启动。** 本检查点使用 B5 收尾后的当前源码与证据；最终 2026-11-25 18:00 检查点仍需在用户授权的 P1 发布与真机走查后复核。
- 必做层验证：35 文件 / **403 项 Vitest 通过，8.13s，exit 0**；生产构建 exit 0，Vite 阶段 2.64s；主 E2E 10 段、手动 E2E 6 段通过；B5 浏览器检查 14 项通过、console/pageerror 0；既有 XIRR 真值 019172=-10.0590%、022436=-37.5285%、组合=-10.2616% 未回退。
- 覆盖：AC-1/2/3/4/5/17/18（节奏与修正）、AC-9/10/16（日期与双口径）、AC-11/12/13（成熟度、待估值、报告新鲜度）、AC-15（演示故事）、AC-14 的本地 390px 只读动线。AC-14 的公网手机走查需 P1 发布后进行；当前只有 P0 真机证据与 B5 390px 模拟，不冒充。
- 弹性门禁：检查点当时 E1/E2/E3 均未启动；其后用户明确「继续」启动 E1 并完成本地实现（见 §0.8）。E2 的脱敏招行 PDF 样本未到位（11-24 截止），E3 依赖移动导入，均未启动。
- 证据：[B5 结果](../evidence/final-acceptance/B5-story-20261122/results.json)、[B5 截图与浏览器检查](../evidence/screenshots/20261122-B5-story/ui-check.json)、[B5 测试日志](../evidence/final-acceptance/B5-story-20261122/test.log)、[构建日志](../evidence/final-acceptance/B5-story-20261122/build.log)、[主 E2E](../evidence/final-acceptance/B5-story-20261122/e2e.log)、[手动 E2E](../evidence/final-acceptance/B5-story-20261122/e2e-manual.log)。
- 边界：P1 **未发布**，公网仍为已验收 P0；本检查点不改变发布授权。E1 与 E3 已在用户后续「继续」中完成本地；E2 后在用户提供两份摩根 PDF 后完成本地。

## 0.8 2026-11-22 P1-弹性 E1 Excel/CSV 列语义标记（本地完成，未发布）

- 触发：用户在必做层本地检查点后明确「继续」，启动 E1；其后 E3 也已完成本地。E2 后用两份摩根 PDF 完成本地；未验证招行样本。
- 范围：普通 Excel/CSV 导入前确认日期列语义（申购/确认/双日期）、金额/份额/净值/代码/名称/类型列；单日期标记为 L1 user-marked，另一口径推断；双日期保留 L1；审核前不写库；列模板保存/同列头复用/列头变化失效；模板随 JSON 备份往返。
- 验证：`npx tsc --noEmit` exit 0；`npm test` **37 文件 / 415 项通过，10.28s，exit 0**；`npm run build` exit 0，Vite 2.29s；主 E2E 10 段、手动 6 段通过；列标记浏览器检查通过（标记弹窗、确认前无审核、提交后 L1、模板复用），console/pageerror 0。
- 测试：AC-6 单日期申购/确认与双日期、AC-7 审核前阻断、改基金名保持 L1、模板匹配/备份往返。证据：[E1 结果](../evidence/final-acceptance/E1-column-marking-20261122/results.json)、[截图](../screenshots/20261122-E1-column-marking)、[浏览器检查](../screenshots/20261122-E1-column-marking/ui-check.json)。
- 独立复审一轮：2 Critical / 6 Important / 5 Minor；已修复确认日期被误识别为申购日、审核改派覆盖用户 L1、确认日卖出另一口径误标真实、模板覆盖时序与语义切换。保留限制：特殊工作簿走内置适配器；去重跨源日期升级仍按 AC-10 处理；模板无删除 UI；样例 CSV 直接进审核。
- 边界：E1 **未发布**，公网仍为 P0；其后 E3/E2 已完成本地。

## 0.9 2026-11-22 P1-弹性 E3 移动导入与窄屏审核（本地完成，未发布）

- 触发：E1 后在用户「继续」下启动 E3；E2 仍因脱敏 PDF 样本未到位而未启动。
- 范围：390px 导入入口、列语义弹窗、移动审核卡片（日期/类型/状态/金额/份额/净值/真相/来源/费用/申购/确认）、新基金确认与提交；桌面审核保留原行布局。
- 验证：`npx tsc --noEmit` exit 0；`npm test` **37 文件 / 415 项通过，8.82s，exit 0**；`npm run build` exit 0，Vite 2.16s；主 E2E 10 段、手动 6 段通过；`scripts/e3-mobile-check.mjs` 在 390×844/667/600 三高度通过，无横向/document 溢出，footer 可见，console/pageerror 0。
- 独立复审一轮：2 Critical / 4 Important / 3 Minor；已修复审核 footer 越界、列语义弹窗内部横向溢出、勾选热区、新基金 label、证据脚本覆盖不足。证据：[E3 结果](../evidence/final-acceptance/E3-mobile-import-20261122/results.json)、[截图](../screenshots/20261122-E3-mobile-import)、[脚本](../scripts/e3-mobile-check.mjs)。
- 边界：E3 **未发布**，公网仍为 P0；390px 为 Chromium 移动模拟，不是新手机真机验收；其后 E2 已完成本地。

## 0.10 2026-11-22 P1-弹性 E2 PDF 文本层（本地完成，未发布）

- 输入：用户提供的 `AccountStatement.pdf`（摩根持仓，1 页，2 基金）与 `Checksheet (2).pdf`（摩根对账单，7 页，交易+余额）；原始 PDF 未复制进仓库/证据，测试使用脱敏 positions fixture。
- 范围：pdfjs-dist 文本层提取（不渲染整页 OCR）；持仓/余额/交易表；确认日-only → L3/confirm、trade 口径推断，不伪造申购日；未知基金行进审核“待裁定”；未知类型/失败状态警告；无文本层拒绝；PDF 批次备份；PDF 来源标签。
- 验证：`npx tsc --noEmit` exit 0；`npm test` **38 文件 / 421 项通过，7.35s，exit 0**；`npm run build` exit 0，Vite 2.01s，pdfjs 懒加载 chunk；主 E2E 10 段、手动 6 段通过；真实 PDF 浏览器审核 83 行/4 估值，取消不写，无 PII，console/pageerror 0。脚本：[e2-pdf-check.mjs](../scripts/e2-pdf-check.mjs)；证据：[E2 结果](../evidence/final-acceptance/E2-pdf-20261122/results.json)、[截图](../screenshots/20261122-E2-pdf)、[浏览器检查](../screenshots/20261122-E2-pdf/ui-check.json)。
- 独立复审一轮：3 Critical / 5 Important / 3 Minor；已修复 PDF 批次备份白名单、未知行待裁定、PII 清理、同批重复估值标记、伪代码与来源标签。保留边界：仅验证用户提供的两份摩根样本，无招行脱敏样例，不外推其他银行；审核不提供类型/日期语义编辑。
- 边界：E2 **未发布**，公网仍为 P0；E1/E3 已完成本地。

## 0.11 2026-11-22 P1 发布（已上线）

- 授权：用户选择「授权发布（推荐）」，仅更新现有 FundClear 站点，不新建站点、不启用后端、不改变 public 访问权限。
- 发布：action `740e1fe2-9d35-4045-a00b-928992c84a9b`，publishOperation `01a2019d-139c-7065-abbb-b975329c3989`；`published=true` / `succeeded` / `committed=true`，access public，backend/functions/storage disabled。站点仍为 <https://fund-insight-d8gdwshgeur.qoder.website>。
- 发布前：260 文件可恢复副本 / 19,761,183 字节；`npm test` 38 文件 / 421 项、10.35s、exit 0；build exit 0（24.98s，含 pdfjs worker）；10+6 段 E2E 通过；dist 49 文件 / 21,883,136 字节，无原始 PDF、PII、source map。
- 公网复核：首页纪律视图、导入入口、sim 3 基金、报告、真实演示只读、E1 列标记通过；390px 无横向溢出；console/pageerror 0；index/button/css 三个脚本 HTTP 200 且 SHA256 与 dist 一致。
- 证据：[发布记录](../evidence/final-acceptance/P1-release-20261122/release-record.json)、[dist 清单](../evidence/final-acceptance/P1-release-20261122/dist-manifest.json)、[公网资产比对](../evidence/final-acceptance/P1-release-20261122/public-asset-check.json)、[公网截图](../screenshots/20261122-P1-public)。
- 手机：用户报告「手机无问题」，未附新设备/浏览器信息或截图；记录见 [phone-report.json](../evidence/final-acceptance/P1-release-20261122/phone-report.json)。E2 仅验证两份摩根 PDF；原始 PDF 未复制进站点/证据。

## 0.12 2026-11-22 导入识别修复发布（已上线）

- 范围：同批次同名新基金合并、PDF 断行/同行名称提取、022436 名称补全为「摩根中证A500ETF联接A」、未识别行留作待分配、按份数去重 + 高可信来源默认保留并逐条确认、快速过户出 0 金额显式提示。仅更新现有站点，静态、public、无后端。
- 发布：action `09ddd1a8-f915-4db4-98a6-be8b25355bb2`，publishOperation `01a201ce-7ab6-7042-a782-951718e3ddb8`；`published=true` / `succeeded` / `committed=true`，access public，backend/functions/storage disabled。站点仍为 <https://fund-insight-d8gdwshgeur.qoder.website>。
- 发布前：`npm test` 38 文件 / 428 项、exit 0；`tsc --noEmit` 与 build exit 0（保留 chunk >500 kB 警告）；10 段主流程 E2E、6 段手动录入 E2E、390×844/667/600 三档窄屏通过；dist 49 文件 / 21,886,438 字节，无 source map、无 PII、无原始 PDF。
- 公网复核：`index-hMQIMLyN.js`、`button-jVvCgtuZ.js`、`index-DMYr9Ohg.css` 均 HTTP 200 且 SHA256 与 dist 一致（index 仅多平台水印脚本）；公网 e2e-smoke-r2 10 段通过；桌面与 390px 截图无 console/pageerror；390px 无横向溢出。
- 证据：[发布记录](../evidence/final-acceptance/importfix-release-20261122/release-record.json)、[公网资产比对](../evidence/final-acceptance/importfix-release-20261122/public-asset-check.json)、[公网截图与检查](../screenshots/20261122-importfix-public)。
- 边界：公网 390px 为 Chromium 移动模拟，不是新手机真机验收；本轮未改动 P1 功能；两份原始 PDF 仅本地使用，未复制进站点或证据。

## 0.13 2026-11-22 估值按钮与现金流抵消发布（已上线）

- 范围：头部「更新估值」强制展开表单并滚动定位；同日同额买入/卖出对抵消；期末无持仓的基金整只不计入（XIRR、净投入、累计收益、单位成本、已确认现金流笔数与报告口径）；无持仓基金从默认基金列表、占比图与图例中剔除，仍可从「归档」找回。静态、public、无后端。
- 发布：action `9a845772-8c1a-4496-8242-5bff3629b898`，publishOperation `01a201f4-d83c-7bf7-a237-75714e7ea87c`；`published=true` / `succeeded` / `committed=true`，access public，backend/functions/storage disabled。站点仍为 <https://fund-insight-d8gdwshgeur.qoder.website>。
- 发布前：`npm test` 39 文件 / 434 项、exit 0；`tsc --noEmit` 与 build exit 0（保留 chunk >500 kB 警告）；11 段主流程 E2E（含头部更新估值回归）、6 段手动录入 E2E、390×844/667/600 三档窄屏通过；dist 49 文件 / 21,889,149 字节，无 source map、无 PII、无原始 PDF。
- 公网复核：`index-BAgIIXCH.js`、`button-jVvCgtuZ.js`、`index-CizE9vhW.css` 均 HTTP 200 且 SHA256 与 dist 一致；公网 e2e-smoke-r2 11 段通过；真实对账单导入后审核提示正常，提交后列表 2 只基金 / 3 行，天添盈与标普500 不再出现在指标、计数、默认列表和图表图例中；头部更新估值可重新展开表单；390px 无横向溢出；console/pageerror 0。
- 证据：[发布记录](../evidence/final-acceptance/offset-release-20261122/release-record.json)、[公网资产比对](../evidence/final-acceptance/offset-release-20261122/public-asset-check.json)、[公网截图与检查](../screenshots/20261122-offset-public)。
- 边界：公网 390px 为 Chromium 移动模拟，不是新手机真机验收；无持仓基金仍保留在「归档」视图中，历史可查；两份原始 PDF 仅本地使用。

## 0.14 2026-11-22 图表可读性与平台拆分发布（已上线）

- 范围：单估值点显示圆点与末端标值；份额/成本/净投入改按流水时间轴，净值/市值仍只用估值点；新增累计费用 vs 累计分红图与图表无障碍描述；平台类型由用户指定（未指定只显示平台名），流水新增平台列与直/代销筛选；同代码多平台自动拆为派生切片，估值按份额比例分摊、无持仓切片隐藏、负份额切片时暂不拆分并提示。静态、public、无后端。
- 发布：action `1f7d1541-467c-42cf-8b81-365a3267a28b`，publishOperation `01a20264-44e2-78a6-bc0a-91597aa05042`；`published=true` / `succeeded` / `committed=true`，access public，backend/functions/storage disabled。站点仍为 <https://fund-insight-d8gdwshgeur.qoder.website>。
- 发布前：`npm test` 42 文件 / 448 项、exit 0；`tsc --noEmit` 与 build exit 0（保留 chunk >500 kB 警告）；11 段主流程 E2E、6 段手动录入 E2E、390×844/667/600 三档窄屏通过；dist 49 文件 / 21,899,796 字节，无 source map、无 PII、无原始 PDF。
- 公网复核：`index-PPZN8Urp.js`、`button-jVvCgtuZ.js`、`index-BrW37ixt.css` 均 HTTP 200 且 SHA256 与 dist 一致；公网 e2e-smoke-r2 11 段通过；真实对账单（保留重复行）导入后 `019172` 拆为 `019172·招商银行` 与 `019172·摩根资产管理`，后者净 0 份额默认隐藏、归档可见；切片估值快照只读并标注"按平台份额拆分"，「整只基金估值」可打开合并视图表单；单估值点图表显示圆点与末端数值；console/pageerror 0。
- 证据：[发布记录](../evidence/final-acceptance/slices-release-20261122/release-record.json)、[公网资产比对](../evidence/final-acceptance/slices-release-20261122/public-asset-check.json)、[公网截图与检查](../screenshots/20261122-slices-public)。
- 边界：平台切片为读取时派生，存储与备份格式不变；估值分摊为推断并已标注；负份额渠道保持合并并提示，不输出误导性 XIRR；演示快照保持合并只读；公网 390px 为 Chromium 模拟；原始 PDF 仅本地使用。

## 0.15 2026-11-22 UI 重设计（本地验收，未发布）

- 范围：冷白数据台视觉系统；本地 IBM Plex Sans（400/500/600，含 OFL 许可）；248px 侧栏 + 56px 单行顶栏；组合/纪律/基金/报告/导入审核/OCR/手动录入/交易抽屉的页面与组件重做；图表新色板与末端标签偏移；深色主题同步。未改路由、领域规则、导入/抵消/平台切片逻辑；执行对照已同步基金栏的无持仓隐藏规则。
- 规格与计划：[设计规格](superpowers/specs/2026-11-22-ui-redesign-design.md)、[实现计划](superpowers/plans/2026-11-22-ui-redesign.md)。
- 回归：`npm test` 43 文件 / **453 项**通过；`tsc --noEmit` 与 build 通过；主流程 11 段、手动录入 6 段、390×844/667/600 三档、真实 PDF 审核（79 行 / 4 估值）全部通过；无控制台错误。
- 视觉验收：`ui-tokens-check` 校验令牌、字体真实加载、248/56 骨架、7 项数值条、审核弹窗宽度/圆角、报告页与深色令牌，全部通过；`ui-redesign-capture` 输出 8 张原图（纪律、仪表盘、基金、报告、深色仪表盘、390 组合、390 基金、导入审核）与 `ui-check.json`，console/pageerror 为 0。
- 资源边界：`dist/fonts` 含 3 个 woff2 + 许可文件；构建产物无 `fonts.googleapis` / `fonts.gstatic` 外链；字体离线可用。
- 证据：[截图与检查](../evidence/screenshots/20261122-ui-redesign)、[ui-check.json](../evidence/screenshots/20261122-ui-redesign/ui-check.json)。
- 边界：**仅本地验收，未发布**；演示快照仍只读；390px 为 Chromium 模拟，不是新手机真机验收；图表数据与业务规则未变化。

## 0.16 2026-11-28 执行判定规则更新（本地，未发布）

- 规则（方案 B）：窗口仍为锚点 ±5 天；窗口后 7 天为宽限，宽限内足额买入记为「迟投」，不打断连续；补投截止由次月 10 日延至 15 日；当前月窗口+宽限结束仍无买入时直接判「跳过」，不再一直显示待执行。
- 连续口径：只认「执行/迟投/补投」；「减额/超额」保留展示但不再计入连续，也不清零；「跳过」清零；「暂停/无数据」不计数也不清零。
- 影响：真实账本的 8 月由「跳过」变为宽限判定，3/4/7 月减额/超额不再虚增连续；当前连续与历史最长按新口径计算。
- 验证：`npm test` 43 文件 / **457 项**通过；`tsc` 与 build 通过；UI 检查通过。证据：[discipline-rules-b.png](../evidence/screenshots/20261122-ui-redesign/discipline-rules-b.png)。
- 边界：仅本地生效，公网未发布；判定依据与解释文案保留，月度汇总的「已执行」仍包含减额/超额买入，连续坚持按新口径。

## 0.17 2026-11-28 评委指引（本地，未发布）

- 交互：5 步悬浮气泡卡 + 虚线指向目标元素；步骤条、上一步/下一步、跳过，最后「开始体验」；关闭后写入 `localStorage`，之后可通过顶栏「评委指引」按钮或更多菜单重开。
- 触发：首次进入 `/demo/real` 或 `/demo/sim` 自动弹出；自动化浏览器（`navigator.webdriver`）不自动弹出，避免遮挡 E2E。
- 大纲：明账是什么 → 真实/模拟演示 → 执行对照 → 基金页 → 导入与本机数据。
- 验证：`scripts/judge-guide-check.mjs` 通过（自动打开、5 步、开始体验、关闭、写入标记、按钮重开，console 0）；全量 **457 项**测试、类型检查、构建与主流程 E2E 通过。
- 证据：[自动第 1 步](../evidence/screenshots/20261122-judge-guide/01-auto-step1.png)、[第 5 步](../evidence/screenshots/20261122-judge-guide/02-final-step5.png)、[按钮重开](../evidence/screenshots/20261122-judge-guide/03-reopened.png)。
- 边界：仅演示页自动弹出；用户账本不自动打扰；公网未发布。

## 0.18 2026-11-28 隐私清理与最终校验（本地，未发布）

- 清理：删除仓库、`dist/` 与全部历史证据备份中的真实交易截图 `cmb-detail.png`（共 14 份，当前计数 0）；银行卡尾号 `0775` 与合同号在 OCR fixture、临时文本及备份副本中统一替换为 `****`。
- OCR 冒烟：`scripts/ocr-smoke.mjs` 改为默认跳过，需 `OCR_SAMPLE=<本机脱敏图片>` 才运行；项目不再内置真实交易截图。
- 扫描：当前源码/公开资源仅命中脱敏规则与说明文字，无姓名、证件号、账号、卡号、合同号；`dist` 中 `0775` 唯一命中为 PDF 库的 SHA 常量（`4290775857`），非业务数据。
- 验证：`tsc --noEmit` 通过；`vitest run` 43 文件 / **457 项**通过；`npm run build` 通过且 `dist` 无 png 样例；主流程 11 段、手动录入 6 段、移动端三档、真实 PDF 审核（79 行 / 4 估值 / 无 PII）、`ui-tokens-check` 23 项、`judge-guide-check` 全部通过，无控制台错误。
- 边界：**公网旧版仍托管 `/samples/cmb-detail.png`，需下一次发布才会消失**；在获得单独发布授权前不部署。

## 1. 自动化测试（2026-11-07 基线）

命令：`npm test`

```text
Test Files  16 passed (16)
Tests       94 passed (94)
```

| 文件 | 覆盖 |
| --- | --- |
| `tests/domain/fund.test.ts` | XIRR 真值、基金/组合指标、现金流表、滚动 XIRR、无估值原因、转换/失败/在途排除 |
| `tests/domain/portfolio.test.ts`（合并于 fund） | 组合共同截止日、B 口径、日期口径、月度投入 |
| `tests/domain/conversion.test.ts` | 转换配对、组号、组合层抵消 |
| `tests/domain/validation.test.ts` | 真实清洗案例、按基金问题分组、演示数据无阻塞错误 |
| `tests/domain/no-valuation.test.ts` | 无估值基金排除出组合 XIRR 与合计 |
| `tests/domain/foreign.test.ts` | 外币基金不参与组合 XIRR |
| `tests/domain/legacy.test.ts` | 旧 localStorage Portfolio → FundBook[]，XIRR 真值不变 |
| `tests/domain/matching.test.ts` | 代码/别名/名称/OCR 文本匹配、新基金推断 |
| `tests/domain/scale.test.ts` | 20 只基金 / 5000 笔流水的指标 + 图表 + 校验基准 |
| `tests/storage/repository.test.ts` | 保存/读取、布局分源、快照裁剪、备份恢复、seed、旧数据迁移 |
| `tests/services/portfolioService.test.ts` | 编辑历史、undo/redo、加基金/估值、导入提交与批次回滚 |
| `tests/importers/importService.test.ts` | 自动分账、新基金确认、未匹配分配、批内/跨批重复 |
| `tests/importers/adapters.test.ts` | Excel 流水/快照/参数、通用表头、CSV 模板 |
| `tests/ocr/parse.test.ts` | 5 份详情 + 3 份列表 OCR 文本 fixture、置信度、脱敏、映射到审核草稿；非真实图片准确率测试 |
| `tests/app/legacyRoutes.test.ts` | 旧链接重定向 |
| `tests/app/layout.test.ts` | 默认 6 卡、不重叠、添加/去重/删除/恢复、删除后密排补齐、分源 |
| `tests/app/charts.test.ts` | XIRR 对比图从左到右按 XIRR 排序、负值向下 |

## 2. XIRR 真值

使用真实脱敏账本（2 只基金、79 笔交易、10 个估值点）：

| 范围 | 截止日 | XIRR |
| --- | --- | --- |
| 019172 摩根纳斯达克100（QDII）人民币A | 2026-11-04 | **-10.0590%**（-0.100589990491052，9 位小数） |
| 022436 摩根中证A500ETF联接A | 2026-11-04 | **-37.5285%**（-0.375284845597028，9 位小数） |
| 组合（共同截止） | 2026-11-04 | **-10.2616%** |

金额/份额复核：019172 净投入 ¥1,236.65、市值 ¥1,183.82、份额 711.56；022436 净投入 ¥64、市值 ¥62.57；组合净投入 ¥1,300.65、市值 ¥1,246.39、收益 -¥54.26。

## 3. 浏览器端到端

命令：`node scripts/e2e-smoke.mjs`（开发服务器 `http://127.0.0.1:5174`）

已验证：

1. `/portfolio` 打开，基金栏显示 019172 / 022436，组合 XIRR 为 -10.26%。
2. 编辑布局 → 添加「回撤曲线」→ 刷新后卡片仍在（IndexedDB）。
3. 拖动卡片与右下角缩放有效，刷新后位置保留。
4. 旧链接 `/?view=ledger&fund=019172` → `/funds/019172?tab=ledger`。
5. 单基金工作台显示 XIRR -10.06%、61 笔现金流；点击流水行打开交易抽屉。
6. CSV 导入：自动分成 019172 + 新基金 999999；未确认新基金时提交被阻止；确认后提交成功并跳转新基金；回滚整批后新基金与批次记录被移除。
7. 删除仪表盘卡片后，后续卡片自动向前补齐；刷新后保持密排。旧版有空洞的布局在加载时自动整理一次。
8. 390px 窄屏：只读单列，无「编辑布局」按钮。
9. 浅色 → 深色手动切换生效并在刷新后保留；深色下图表轴、提示框、卡片同步换色。
10. 浏览器控制台无错误。

OCR 真实链路：`node scripts/ocr-smoke.mjs`。仓库已于 2026-11-28 隐私清理移除真实交易样例图，脚本默认跳过；如需复验，用 `OCR_SAMPLE=<本机脱敏图片路径>` 指定样例，图片仍只在浏览器本地识别、不上传：

- 识别结果进入「导入审核」，未上传图片。
- 字段：019172、买入、¥10.00、5.77 份、净值 1.7311、申购日 2026-10-29、确认日 2026-11-02、置信度 82。
- 因样例与真实账本已有记录相同，审核页正确标记「疑似重复」并默认不勾选。

## 4. 性能

- 20 只基金 / 5000 笔流水：`computePortfolioMetrics + buildPortfolioChart + buildMonthlyInvestments + validatePortfolio` 单次约 **0.44s**（本机测试进程，断言上限 1.5s）。
- 流水表使用 `@tanstack/react-virtual`，只渲染可视区行。
- 构建拆分：
  - 首屏 `index` 约 **165.5 KB gzip**；
  - 组合页约 27.5 KB、单基金页约 22.2 KB；
  - ECharts option/运行时按页面懒加载（约 190 KB gzip）；
  - Excel 解析与 OCR/导入对话框按需加载。

## 5. 构建

命令：`npm run build`

```text
tsc --noEmit 通过
vite build 通过（约 2.3s）
```

说明：Vite 提示个别 chunk 超过 500 KB（ECharts、Excel 适配器），均为按需加载，不影响首屏；未引入外部基金/指数数据。

## 6. 公网验证

- 地址：<https://fund-insight-d8gdwshgeur.qoder.website>（public）
- 直接打开 `/portfolio`、`/funds/019172` 并刷新：通过（`spa: true`）。
- 旧链接 `/?view=ledger&fund=019172` → `/funds/019172`：通过。
- 390px 窄屏只读单列：通过。
- 控制台无错误；页面请求未出现外部基金/指数/分析域名。
- 线上截图位于 `evidence/screenshots/20261107_v2_public_*.png`。

## 7. 已知限制

- Qoder Sites 后端配额为 0：无账号、无云同步、无云端 OCR；数据只在本机。
- 当时的列表解析评测集为 3 份合成/脱敏 OCR 文本 fixture；不是真实列表截图，不能给出真实图片的字段准确率。详情 OCR 曾用 1 张真实样例图验证，该图已于 2026-11-28 隐私清理删除。
- 2026-11-07 当时将 PDF 对账单适配、基金合并/别名管理 UI、更多平台模板列入 P2。当前 PDF 仍未实现；新排期以 SPEC v2.0 为准，其文本层适配属于条件启动的 P1-弹性 E2。
- 拖拽/缩放在桌面 Chromium 验证；未做 Safari/Firefox 交叉验证。
- `npm audit` 报告的 high 风险均来自 Vite/source-map-js 等开发依赖，不进入生产运行时。
