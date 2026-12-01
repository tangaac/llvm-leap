# 07. 产品信息架构与 UI/UX 规格

## 1. 产品体验目标

控制台首先回答：现在平台在做什么？为什么这么做？哪里有风险？我需要做什么？用户不应通过阅读 Agent 原始聊天记录才能理解任务状态。

采用桌面端优先、信息密度高、可逐层深入的研发工具风格。页面可以深色/浅色主题；颜色必须同时配合文字和图标，不能只靠颜色表达状态。

## 2. 一级导航

1. Command Center
2. Work Items
3. Workflow Runs
4. Patch Review
5. Team & Agents
6. Knowledge
7. Analytics
8. System & Settings

## 3. Command Center

顶部 KPI：Active Runs、Blocked、Needs Human、Review Queue、CI Failed、System Health。

主区域：

- 左：我的待办（审批、Review、澄清、救援）。
- 中：活跃 WorkItem/Run 时间线。
- 右：系统健康、队列、Harness/GitLab/Runner 状态。
- 底部：近期失败、成本趋势、工作流成功率。

每个 KPI 点击进入带过滤条件的列表。

## 4. Work Items 页面

支持 Table、Kanban、按子系统/工作流/状态/优先级/负责人过滤。列表列：ID、标题、Kind、Source、Subsystem、Priority、Status、Active Run、Owner、Last Activity、Next Action。

详情页 Tab：Overview、Plan、Runs、Artifacts、Patchsets、Reviews、Timeline、Related Items。

Overview 显示用户目标、验收条件、当前阻塞、当前负责人和下一动作。

## 5. Workflow Runs 页面

列表显示 Run ID、Workflow/Version、WorkItem、状态、耗时、预算、失败原因。详情页提供：

- DAG 视图：节点状态、依赖、重试和阻塞。
- Timeline：事件顺序和 Actor。
- Task Drawer：输入/输出 Artifact、Agent Session、工具摘要、日志、验收条件。
- Recovery Panel：Checkpoint、工作区、未完成 Outbox、建议恢复动作。

聊天记录是诊断细节，不是主视图。默认展示摘要，授权用户可展开原始事件/工具记录；敏感信息先脱敏。

## 6. Patch Review 页面

三栏：文件树 / Diff / Findings。顶部固定 PatchSet、Commit SHA、Build/Test 状态和 Review 状态。支持 Unified/Split Diff、行级评论、Finding 定位、版本比较、历史 Thread、Check 详情。

Review 动作：Approve、Request Changes、Comment、Abstain。AI Reviewer 不展示人类 Approve 按钮。人类 Approve 必须确认当前 SHA。

## 7. Team & Agents 页面

展示角色目录、能力、权限、模型路由、Prompt 版本、当前任务、健康状态、历史质量指标。不要用拟人化头像/动画掩盖真实工作状态。Agent 详情显示：

- Role Contract
- Allowed/Forbidden Tools
- Model & Prompt Version
- 当前/历史 Task
- 成功率、重试率、成本、平均耗时
- 失败类型和人工纠正率

## 8. Knowledge 页面

分类：LLVM 子系统、LoongArch、ABI/ISA、Build/Test、Design RFC、Historical Fixes、Coding Rules、Lessons Learned。

每条知识展示：来源、适用版本/Commit、置信度、验证状态、最后审核人、关联 WorkItem。提供“候选知识”审核队列；Agent 自动生成的知识不能直接成为高可信常驻规则。

## 9. Analytics 页面

- 工作流漏斗：Discovered → Accepted → Run → Patch → Review → MR → Merged。
- Run 成功率、失败分类、恢复成功率。
- Patch 首轮通过率、Review Finding 分布、误报/漏报。
- 各角色成本、耗时、返工率。
- 构建耗时、缓存命中、Runner 利用率。
- 按子系统、工作流、模型版本、Prompt 版本分组。

## 10. System & Settings

- Source Connections：GitHub、GitLab、Inbox、CI。
- Harness：版本、Session Provider、Model Routing、Tool Gateway。
- Runners：Build Worker、Review Worker、资源限制。
- Workflow Registry：版本、启用/停用、校验。
- Policies：风险策略、权限、审批门槛、预算。
- Secrets：仅设置/轮换，不回显明文。
- Webhooks：密钥、事件、最近投递、失败重放。
- Audit Log：管理员操作与敏感动作。

## 11. 全局交互规范

- 每个状态旁边提供语义说明和“为什么处于此状态”。
- 每个阻塞项必须展示责任人、阻塞原因、解除条件。
- 所有危险动作确认；合并/删除/覆盖操作二次确认。
- 列表过滤状态写入 URL，方便分享。
- 自动刷新不应打断编辑；有未保存内容时提示。
- 错误信息给出可操作下一步，不只显示堆栈。
- 提供键盘导航和可访问性。
- 空状态给出明确的下一步动作。

## 12. UI 与 API 分工

UI 不直接调用 DSH `ctx.tools`，不读本地 pipeline 文件，不自行推导业务状态。所有操作通过 API Command；页面通过 Query Read Model 获取聚合数据。可用 SSE/WebSocket 推送事件；断线后通过 cursor 恢复。
