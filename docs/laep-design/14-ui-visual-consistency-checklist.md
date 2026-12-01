# 14 · UI 视觉一致性清单（client.js 面板）

> 状态：**已实施**（B1 `34ae58c`、批 1 `64b223f`、批 2 `1422e31`、批 3 `5843e43`，217 tests 全绿，after 截图 37 张全量对比通过）。
> 截图 harness 与全部 before/after 截图在 `/tmp/laep-ui/`（不进仓库，计划 Q8）。
> 实施中的两处偏离：EmptyState 左对齐（弃「居中」，长文案居中难看）；说明文字统一 FS.meta 11，FS.hint 10 仅用于时间戳/id/计数等辅助小字。

## 0. 目标与边界

- **只统一，不换风格**：`T.*` 令牌、`--dsw-alias-*` 映射、现有深色观感、信息架构全部不动。
- **范围**：仅 `client.js`（13 个 tab + 3 个详情视图 + 新建工单 modal = 17 个视图单位 + 全局头部）。`platform/ui/index.html` 另一套控制台不在范围内。
- **双语**：zh 全量过一遍；en 抽查 dash / issues / settings，顺带修发现的翻译缺漏。

## 1. 发现的现存 bug（顺带修复，单独 commit）

| #   | 位置                           | 问题                                                                                                                                          | 修法                                        |
| --- | ------------------------------ | --------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------- |
| B1  | `client.js:618`（createModal） | `PORTAL(node)` 单参调用 `createPortal`，缺 container。PRIM 可用的真实宿主里点「新建工单」必白屏；本地恒等回退掩盖了它（harness 已复现崩溃栈） | 改为 `PORTAL(node, document.body)`          |
| B2  | relTime（en）                  | 英文单复数错误：`1 days ago` / `1 hr ago` 混用                                                                                                | 单数去 s；分钟/小时/天三档统一              |
| B3  | en 缺漏                        | dash 两卡标题「工作流运行 (3)」「工程工单 (4)」、头部「等待人工 ×N」徽章无 EN 条目，英文态混排（before `en-dash.png` 可见）                   | 补 `STATIC_EN` / I18N 条目                  |
| B4  | en 头部                        | 英文 tab 行变宽导致「＋New issue / ⟳」换行，头部高度不稳定                                                                                    | tab 行允许横向滚动 / 收紧间距，头部保持单行 |

## 2. 统一规格（新常量 + 共享组件）

### 2.1 设计常量（client.js 顶部集中定义，消除散布魔法数）

| 常量                                  | 值                 | 统一对象                                                  |
| ------------------------------------- | ------------------ | --------------------------------------------------------- |
| `R.card / R.inner / R.chip / R.modal` | 10 / 8 / 4 / 12    | 圆角现状 5·6·7·8·9·10·12 七种 → 四档                      |
| `PAD.row / PAD.rowSub`                | `11px 0` / `8px 0` | 列表行 padding 现状 5·7·8·9·10·11px 六种 → 两档           |
| `FS.title / FS.meta / FS.hint`        | 13 / 11 / 10       | 列表行标题 12·13·缺省(b) → 13；说明文字统一 10 或 11 两档 |

### 2.2 新共享组件 / 改造现有组件

| 组件         | 现状                                                                                                                    | 统一后                                                                                   |
| ------------ | ----------------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------- |
| `StatCard`   | dash `statsRow()`（25px 数值+3px accent 竖条，client.js:295）与 analytics `metric()`（24px 数值、无竖条、radius 9）两套 | 抽一个 StatCard（竖条版为基准），dash 与 analytics 共用；accent 色规则保留               |
| `EmptyState` | 4 种写法：inline div（3 处，padding/字号各异）、`className:"empty"`（runs/knowledge，依赖宿主 CSS）、logs 无空态        | 一个组件：居中、`fontSize 12 / T.fg3 / padding 18px 0`，可选动作按钮；全部空列表改用     |
| `Card`       | 已有（client.js:173），extra 用途混杂（按钮组/副题/搜索框/提示）                                                        | 保留；约定 extra 只放「操作或简短元信息」，说明文字一律 `hint` 样式（10-11px fg3）放卡底 |
| `Pill`       | 已有，颜色走 STATUS 映射                                                                                                | 保留；`gate_ready/gate_blocked/pending` 等派生状态确保同表                               |
| 列表行头     | 字号 12/13/缺省混用                                                                                                     | 主标题 `b 13px`，meta `11px fg3`，辅助 `10px fg3`；行 `PAD.row`                          |
| `field()`    | 已有（client.js:645），仅 modal 用                                                                                      | 保留并让 schedules / gitlab 表单共用，标签 11px fg3                                      |

## 3. 逐视图调整点

图例：**[S]=共享件替换，[C]=常量统一，[T]=文案/翻译，[B]=bug 修复**。行号为当前 HEAD 粗略位置，以函数名为准。

### 批 1：共享组件 + dash + issues + modal

1. **全局头部**（client.js:702-727）：tab 按钮 padding/borderRadius 6→`R.chip+`、字号 12 统一；徽章「等待人工 ×N」补 EN；[B4] 单行约束。
2. **dash 总览**（client.js:295-299, 652-655）：statsRow→`StatCard`；两卡标题补 EN [B3]；runRow/workItemRow 保持复用（行样式统一随 §2.2）。
3. **issues 工单中心**（client.js:655-…）：Legacy 卡与工单卡行距统一 `PAD.row`；「立即扫描上游」按钮组样式；空态→`EmptyState`。
4. **issueDetailView 工单详情**（client.js:347-401）：h2 19px 保留；概览 meta 行（创建/更新时间）统一格式与字号；流程图节点卡与 team 的 DAG 节点卡共用同一节点样式（radius 8、padding 统一）；「查看对话/运行详情」按钮尺寸统一；PatchSet 行与 review 的 patchCard 行头样式对齐。
5. **legacy issue 详情**（openWorkItem 的 legacy 分支）：worktree 卡、log `pre` 样式统一（同 patchCard 的 mono 区块风格）。
6. **createModal**（client.js:618-648）：[B1] PORTAL container；表单统一走 `field()`；按钮组间距统一；遮罩/radius 12 保留。

### 批 2：runs / review / workflows / team / schedules

7. **runs 工作流运行**（client.js:529-550）：行 padding→`PAD.row`；「处理事件队列」extra 规范为 hint 文案；调度执行历史行 7px→`PAD.rowSub`；空态→EmptyState（现 `className:"empty"` 依赖宿主 CSS）。
8. **review 代码审查**（client.js:414-450）：patchCard 行头统一 13/11/10 三级；质量门 ✓/— 行与按钮组（审查通过/要求修改/记录测试通过/Maintainer 批准/查看 Diff）统一按钮尺寸与 gap；Findings 列表 SEV 色保留；展开区 radius 8。
9. **workflows 工作流编辑器**（client.js:571-577）：定义行 8px→`PAD.row`；「载入并创建下一版本」「发布版本化」按钮与 textarea（rows 22）布局对齐；空态→EmptyState。
10. **team Agent 与流程**（client.js:… team 分支）：DAG 节点卡样式（radius 8, minWidth 130）定为共享节点样式（与 issue 详情流程图共用）；角色按钮卡 selected 态（accent 边+layer2 底）保留但 radius 统一；提示词 details/pre 统一为 patchCard 同款 mono 区块。
11. **schedules 定时任务**（client.js:495-527）：grid 1.6fr/0.8fr 保留；调度行 11px→`PAD.row`；14 字段表单统一 `field()`；说明文案 10px→hint 统一；空态→EmptyState。

### 批 3：gitlab / sessions / knowledge / analytics / logs / settings + 详情视图收尾

12. **gitlab**（client.js:472-493）：grid 2fr 保留；表单走 `field()`；hook 行 / Delivery History / MR 行 padding 统一；「连接测试」结果卡条件渲染样式。
13. **sessions AI 会话**（client.js:452-470）：列表行与「查看轨迹/复制 ID」按钮统一；右栏时间线行 8px borderTop→`PAD.rowSub`；「加载更多事件」按钮统一；conversationUnavailable 提示卡样式统一（hint）。
14. **sessionTrace 详情**：时间线行、task 卡、meta 头统一（随 13）。
15. **knowledge**（client.js:579-584）：行 10px→`PAD.row`；tags chips radius 5→`R.chip`；搜索框进 extra 统一尺寸；脚注 hint；空态→EmptyState。
16. **analytics**（client.js:552-560）：`metric()`→`StatCard`；`bars()` 保留（height 7 accent）；脚注 10px→hint。
17. **logs 可观测性**（client.js:562-569）：三列 explain 卡文案保留、样式 hint；三个数据卡行 7px→`PAD.rowSub`；**补空态**（现无）。
18. **settings**（client.js:586-618）：5 卡 grid 保留；开关行 padding 统一；说明卡 hint；[B2] relTime 复数。

## 4. 批次与验证流程

| 批  | 内容                         | 验证                                                                                                         |
| --- | ---------------------------- | ------------------------------------------------------------------------------------------------------------ |
| 1   | §2 全部常量与组件 + 视图 1-6 | `node --check client.js`；`npm test`（node --test tests/\*.spec.js）全绿；34 张截图矩阵重拍，逐张对比 before |
| 2   | 视图 7-11                    | 同上                                                                                                         |
| 3   | 视图 12-18 + B2/B3/B4        | 同上，en 三张必看                                                                                            |

每批一个 commit；commit message 按硬规则 10 记录「为什么 / 不做什么 / 代价」；B1 单独成 commit（行为修复）。

## 5. 截图评审说明（局限性）

- **PRIM 回退**：harness 故意让 `@deepseek-ai/dsh-client-ui-primitives` require 失败，截图全部是本地回退观感（PrimInput/PrimButton 自绘）。真实 DSH 宿主的 prim 组件观感不同——按钮/输入的**布局与间距**结论有效，**控件本身观感**以宿主为准。
- **主题近似**：`--dsw-alias-*` 在 harness 里是近似深色值；真实宿主由 DSW 主题控制。颜色**对比与层级**结论有效，具体色值以宿主为准。
- **数据为 mock**（`/tmp/laep-ui/mocks.mjs`）：构造了 full（典型数据）/ empty（全空）两套，详情端点（work-items/:id、patchsets/:id、sessions 等）均有对应 mock。
- **浏览器**：firefox-esr headless，1440×1600；截图时机由同步 script 阻塞解析锚定（drive 完成→POST /ready→放行 load），已验证稳定。
- **发现**：harness 搭建中发现并绕过了 B1（portal 崩溃）；截图矩阵发现「App 不接收 initialView」（client.js:174 固定 dash），harness 改为真实点击 tab 切换。

## 6. before 截图索引（/tmp/laep-ui/shots/before/，34 张）

- full×21：`dash` `dash-modal` `issues` `issues-detail` `issues-detail-run` `issues-detail-patch` `runs` `runs-expand` `review` `review-expand` `workflows` `team` `team-role` `schedules` `gitlab` `sessions` `sessions-trace` `knowledge` `analytics` `logs` `settings`
- empty×10：`empty-{dash,issues,runs,review,workflows,team,schedules,sessions,knowledge,logs}`
- en×3：`en-dash` `en-issues` `en-settings`
